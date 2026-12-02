from django.db import transaction
from django.db.models import Count, Exists, OuterRef, Q
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated, IsAuthenticatedOrReadOnly
from rest_framework.response import Response

from apps.animals.models import Animal, AnimalFollower
from apps.audit.services import audit
from apps.core.pagination import FeedCursorPagination
from apps.core.validators import detect_media_kind
from apps.moderation.services import auto_flag
from apps.notifications.services import notify, notify_many

from .models import Comment, Like, Post, PostMedia
from .serializers import CommentSerializer, PostCreateSerializer, PostSerializer


def feed_queryset(user):
    qs = (
        Post.objects.filter(status=Post.Status.PUBLISHED, animal__status=Animal.Status.ACTIVE)
        .select_related("animal", "author", "author__profile")
        .prefetch_related("media")
        .annotate(
            likes_count=Count("likes", distinct=True),
            comments_count=Count("comments", filter=Q(comments__status=Comment.Status.VISIBLE), distinct=True),
        )
    )
    if user.is_authenticated:
        qs = qs.annotate(liked=Exists(Like.objects.filter(post=OuterRef("pk"), user=user)))
    return qs


class PostViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, mixins.CreateModelMixin,
                  mixins.DestroyModelMixin, viewsets.GenericViewSet):
    """Feed social. `?animal=<slug>` filtra por animal; `?following=1` muestra solo animales seguidos."""

    serializer_class = PostSerializer
    permission_classes = [IsAuthenticatedOrReadOnly]
    pagination_class = FeedCursorPagination
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get_queryset(self):
        qs = feed_queryset(self.request.user)
        animal = self.request.query_params.get("animal")
        if animal:
            qs = qs.filter(animal__slug=animal)
        species = self.request.query_params.get("species")
        if species in ("DOG", "CAT"):
            qs = qs.filter(animal__species=species)
        if self.request.query_params.get("following") in ("1", "true") and self.request.user.is_authenticated:
            qs = qs.filter(animal__followers__user=self.request.user)
        return qs

    @extend_schema(parameters=[OpenApiParameter("animal", str), OpenApiParameter("following", bool),
                               OpenApiParameter("species", str)])
    def list(self, request, *args, **kwargs):
        return super().list(request, *args, **kwargs)

    @extend_schema(request=PostCreateSerializer, responses={201: PostSerializer})
    def create(self, request, *args, **kwargs):
        data = PostCreateSerializer(data={"animal": request.data.get("animal"), "body": request.data.get("body"),
                                          "files": request.FILES.getlist("files")})
        data.is_valid(raise_exception=True)
        animal = get_object_or_404(Animal, slug=data.validated_data["animal"])
        if not animal.can_manage(request.user):
            raise PermissionDenied("Solo el alimentador responsable puede publicar en este perfil.")
        files = data.validated_data.get("files") or []
        kinds = []
        for f in files:
            try:
                kinds.append(detect_media_kind(f))
            except Exception as exc:  # ValidationError de Django → DRF
                raise ValidationError({"files": getattr(exc, "messages", [str(exc)])}) from exc
        with transaction.atomic():
            post = Post.objects.create(animal=animal, author=request.user, body=data.validated_data["body"])
            for i, (f, kind) in enumerate(zip(files, kinds, strict=False)):
                PostMedia.objects.create(post=post, file=f, kind=kind, order=i)
            auto_flag("POST", post.pk, post.body)
            followers = AnimalFollower.objects.filter(animal=animal).exclude(user=request.user)
            notify_many(followers.values_list("user_id", flat=True), "POST",
                        f"{animal.name} tiene una nueva publicación", post.body[:120], f"/animales/{animal.slug}")
        audit("post.created", actor=request.user, obj=post, request=request)
        return Response(self.get_serializer(feed_queryset(request.user).get(pk=post.pk)).data,
                        status=status.HTTP_201_CREATED)

    def perform_destroy(self, instance):
        if not instance.animal.can_manage(self.request.user):
            raise PermissionDenied("No puedes borrar esta publicación.")
        audit("post.deleted", actor=self.request.user, obj=instance, request=self.request)
        for m in instance.media.all():
            m.file.delete(save=False)
        instance.delete()

    @action(detail=True, methods=["post", "delete"], permission_classes=[IsAuthenticated])
    def like(self, request, pk=None):
        post = get_object_or_404(Post, pk=pk, status=Post.Status.PUBLISHED)
        if request.method == "POST":
            Like.objects.get_or_create(post=post, user=request.user)
        else:
            Like.objects.filter(post=post, user=request.user).delete()
        return Response({"liked": request.method == "POST", "likes_count": post.likes.count()})

    @action(detail=True, methods=["get", "post"], permission_classes=[IsAuthenticatedOrReadOnly])
    def comments(self, request, pk=None):
        post = get_object_or_404(Post, pk=pk, status=Post.Status.PUBLISHED)
        if request.method == "GET":
            qs = post.comments.filter(status=Comment.Status.VISIBLE).select_related("author", "author__profile",
                                                                                     "post__animal")
            return Response(CommentSerializer(qs[:200], many=True, context={"request": request}).data)
        serializer = CommentSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        comment = serializer.save(post=post, author=request.user)
        if post.author_id != request.user.pk:
            notify(post.author, "COMMENT", f"{request.user.display_name} comentó en {post.animal.name}",
                   comment.body[:120], f"/animales/{post.animal.slug}")
        return Response(CommentSerializer(comment, context={"request": request}).data, status=status.HTTP_201_CREATED)


class CommentViewSet(mixins.DestroyModelMixin, viewsets.GenericViewSet):
    serializer_class = CommentSerializer
    permission_classes = [IsAuthenticated]
    queryset = Comment.objects.select_related("post__animal")

    def perform_destroy(self, instance):
        user = self.request.user
        if not (instance.author_id == user.pk or user.is_platform_admin or instance.post.animal.can_manage(user)):
            raise PermissionDenied("No puedes borrar este comentario.")
        audit("comment.deleted", actor=user, obj=instance, request=self.request)
        instance.delete()
