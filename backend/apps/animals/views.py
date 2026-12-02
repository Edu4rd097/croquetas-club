from django.db import transaction
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.audit.services import audit
from apps.core.geo import approximate
from apps.core.permissions import IsVerifiedFeeder, IsVerifiedFeederOrReadOnly
from apps.gamification.services import evaluate_badges
from apps.moderation.services import auto_flag

from . import selectors
from .models import Animal, AnimalFollower, AnimalPhoto
from .serializers import (
    AnimalCardSerializer,
    AnimalDetailSerializer,
    AnimalPhotoSerializer,
    AnimalPhotoUploadSerializer,
    AnimalWriteSerializer,
)

MAX_PHOTOS = 12


class AnimalViewSet(viewsets.ModelViewSet):
    lookup_field = "slug"
    permission_classes = [IsVerifiedFeederOrReadOnly]
    parser_classes = [JSONParser, MultiPartParser, FormParser]
    http_method_names = ["get", "post", "patch", "delete"]

    def get_queryset(self):
        user = self.request.user
        if self.action in ("list", "map"):
            return selectors.apply_filters(selectors.public_animals(user), self.request.query_params)
        if self.action == "retrieve":
            return selectors.visible_for(user).prefetch_related("photos")
        return selectors.managed_animals(user) if user.is_authenticated else Animal.objects.none()

    def get_serializer_class(self):
        if self.action in ("create", "partial_update", "update"):
            return AnimalWriteSerializer
        if self.action == "retrieve":
            return AnimalDetailSerializer
        return AnimalCardSerializer

    @extend_schema(parameters=[
        OpenApiParameter("species", str, enum=["DOG", "CAT"]),
        OpenApiParameter("city", str),
        OpenApiParameter("q", str),
        OpenApiParameter("needs_sponsors", bool),
        OpenApiParameter("featured", bool),
        OpenApiParameter("ordering", str, enum=["recent", "least_sponsored", "needs_most", "most_followed"]),
    ])
    def list(self, request, *args, **kwargs):
        return super().list(request, *args, **kwargs)

    def _location(self, serializer, slug_hint):
        lat = serializer.validated_data.pop("lat", None)
        lng = serializer.validated_data.pop("lng", None)
        if lat is not None and lng is not None:
            return dict(zip(("approx_lat", "approx_lng"), approximate(lat, lng, salt=slug_hint), strict=False))
        return {}

    @transaction.atomic
    def perform_create(self, serializer):
        user = self.request.user
        if not user.is_verified_feeder and not user.is_platform_admin:
            raise PermissionDenied("Necesitas ser alimentador verificado.")
        loc = self._location(serializer, f"{user.pk}-{serializer.validated_data.get('name')}")
        animal = serializer.save(feeder=user, **loc)
        auto_flag("ANIMAL", animal.pk, animal.name, animal.short_story, animal.story)
        audit("animal.created", actor=user, obj=animal, request=self.request)

    def get_object(self):
        obj = super().get_object()
        if self.request.method not in ("GET", "HEAD", "OPTIONS") and not obj.can_manage(self.request.user):
            raise PermissionDenied("No puedes modificar un animal que no administras.")
        return obj

    @transaction.atomic
    def perform_update(self, serializer):
        loc = self._location(serializer, f"{serializer.instance.pk}-{serializer.instance.slug}")
        animal = serializer.save(**loc)
        auto_flag("ANIMAL", animal.pk, animal.name, animal.short_story, animal.story)
        audit("animal.updated", actor=self.request.user, obj=animal, request=self.request,
              fields=",".join(sorted(serializer.validated_data)))

    def perform_destroy(self, instance):
        # Nunca se borra: el animal tiene historial financiero. Se archiva.
        instance.status = Animal.Status.ARCHIVED
        instance.save(update_fields=["status", "updated_at"])
        audit("animal.archived", actor=self.request.user, obj=instance, request=self.request)

    def retrieve(self, request, *args, **kwargs):
        instance = get_object_or_404(self.get_queryset(), slug=kwargs["slug"])
        return Response(self.get_serializer(instance).data)

    # ---------------------------------------------------------------- acciones

    @action(detail=False, methods=["get"], permission_classes=[])
    def map(self, request):
        qs = self.get_queryset().exclude(approx_lat=None)[:500]
        data = [
            {"slug": a.slug, "name": a.name, "species": a.species, "city": a.city, "area": a.area,
             "lat": a.approx_lat, "lng": a.approx_lng, "cover": request.build_absolute_uri(a.cover.url) if a.cover
             else None, "progress": AnimalCardSerializer(a, context={"request": request}).data["progress"]}
            for a in qs
        ]
        return Response(data)

    @action(detail=False, methods=["get"], permission_classes=[])
    def cities(self, request):
        cities = (Animal.objects.filter(status=Animal.Status.ACTIVE).values_list("city", flat=True)
                  .distinct().order_by("city"))
        return Response(list(cities))

    @action(detail=False, methods=["get"], permission_classes=[IsVerifiedFeeder])
    def mine(self, request):
        base = selectors.managed_animals(request.user)
        if request.user.is_platform_admin:
            base = base.filter(feeder=request.user)
        qs = selectors.public_animals(request.user, base=base).order_by("name")
        return Response(AnimalCardSerializer(qs, many=True, context={"request": request}).data)

    @action(detail=True, methods=["post", "delete"], permission_classes=[IsAuthenticated])
    def follow(self, request, slug=None):
        animal = get_object_or_404(Animal, slug=slug, status=Animal.Status.ACTIVE)
        if request.method == "POST":
            AnimalFollower.objects.get_or_create(animal=animal, user=request.user)
            evaluate_badges(request.user.pk)
        else:
            AnimalFollower.objects.filter(animal=animal, user=request.user).delete()
        return Response({"following": request.method == "POST",
                         "followers_count": animal.followers.count()})

    @action(detail=True, methods=["get"], permission_classes=[])
    def followers(self, request, slug=None):
        animal = get_object_or_404(Animal, slug=slug, status=Animal.Status.ACTIVE)
        visible = animal.followers.filter(user__profile__public_supporter=True).select_related("user")[:30]
        return Response({
            "count": animal.followers.count(),
            "recent": [{"id": f.user_id, "display_name": f.user.display_name} for f in visible],
        })

    @action(detail=True, methods=["post"], url_path="photos", permission_classes=[IsVerifiedFeeder])
    def add_photo(self, request, slug=None):
        animal = get_object_or_404(Animal, slug=slug)
        if not animal.can_manage(request.user):
            raise PermissionDenied("No administras este animal.")
        if animal.photos.count() >= MAX_PHOTOS:
            raise ValidationError({"detail": f"Máximo {MAX_PHOTOS} fotos en la galería."})
        serializer = AnimalPhotoUploadSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        photo = serializer.save(animal=animal)
        return Response(AnimalPhotoSerializer(photo, context={"request": request}).data,
                        status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["delete"], url_path=r"photos/(?P<photo_id>\d+)",
            permission_classes=[IsVerifiedFeeder])
    def delete_photo(self, request, slug=None, photo_id=None):
        animal = get_object_or_404(Animal, slug=slug)
        if not animal.can_manage(request.user):
            raise PermissionDenied("No administras este animal.")
        photo = get_object_or_404(AnimalPhoto, pk=photo_id, animal=animal)
        photo.image.delete(save=False)
        photo.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
