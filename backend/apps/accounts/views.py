from django.conf import settings
from django.contrib.auth import authenticate
from django.db.models import Q
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema
from rest_framework import generics, mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import AuthenticationFailed, PermissionDenied
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken

from apps.audit.services import audit
from apps.core.permissions import IsAdmin, WriteScopedThrottleMixin

from . import services
from .models import User, UserProfile, Verification
from .serializers import (
    AdminUserSerializer,
    AdminVerificationSerializer,
    LoginSerializer,
    MeSerializer,
    PasswordChangeSerializer,
    ProfileSerializer,
    RegisterSerializer,
    VerificationSerializer,
)

CSRF_GUARD_HEADER = "HTTP_X_REQUESTED_WITH"


def _require_guard_header(request):
    """El refresh viaja en cookie SameSite=Strict; además exigimos una cabecera que un formulario
    de otro sitio no puede enviar sin pasar por CORS."""
    if request.META.get(CSRF_GUARD_HEADER) != "XMLHttpRequest":
        raise PermissionDenied("Falta la cabecera X-Requested-With.")


class PublicAuthView(APIView):
    """Vistas sin autenticación previa que aun así deben responder 401 (no 403) al fallar."""

    permission_classes = [AllowAny]
    authentication_classes = []

    def get_authenticate_header(self, request):
        return 'Bearer realm="api"'


def _token_response(user, *, status_code=status.HTTP_200_OK, request=None):
    refresh = RefreshToken.for_user(user)
    data = {"access": str(refresh.access_token), "user": MeSerializer(user, context={"request": request}).data}
    response = Response(data, status=status_code)
    _set_refresh_cookie(response, str(refresh))
    return response


def _set_refresh_cookie(response, token):
    response.set_cookie(
        settings.REFRESH_COOKIE_NAME,
        token,
        max_age=int(settings.SIMPLE_JWT["REFRESH_TOKEN_LIFETIME"].total_seconds()),
        httponly=True,
        secure=settings.REFRESH_COOKIE_SECURE,
        samesite=settings.REFRESH_COOKIE_SAMESITE,
        path=settings.REFRESH_COOKIE_PATH,
    )


class RegisterView(PublicAuthView):
    throttle_scope = "register"

    @extend_schema(request=RegisterSerializer, responses={201: MeSerializer})
    def post(self, request):
        _require_guard_header(request)
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        audit("user.registered", actor=user, obj=user, request=request)
        return _token_response(user, status_code=status.HTTP_201_CREATED, request=request)


class LoginView(PublicAuthView):
    throttle_scope = "auth"

    @extend_schema(request=LoginSerializer, responses={200: MeSerializer})
    def post(self, request):
        _require_guard_header(request)
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = authenticate(
            request, email=serializer.validated_data["email"].lower(), password=serializer.validated_data["password"]
        )
        if user is None:
            audit("auth.login_failed", request=request, email_domain=serializer.validated_data["email"].split("@")[-1])
            raise AuthenticationFailed("Correo o contraseña incorrectos.")
        UserProfile.objects.get_or_create(user=user)
        audit("auth.login", actor=user, obj=user, request=request)
        return _token_response(user, request=request)


class RefreshView(PublicAuthView):
    throttle_scope = "auth"

    @extend_schema(request=None, responses=OpenApiTypes.OBJECT)
    def post(self, request):
        _require_guard_header(request)
        raw = request.COOKIES.get(settings.REFRESH_COOKIE_NAME)
        if not raw:
            raise AuthenticationFailed("Sesión expirada.")
        try:
            old = RefreshToken(raw)
            user = User.objects.get(pk=old["user_id"], is_active=True)
            old.blacklist()  # rotación: el refresh anterior queda inutilizable
        except (TokenError, User.DoesNotExist):
            response = Response({"detail": "Sesión expirada."}, status=status.HTTP_401_UNAUTHORIZED)
            response.delete_cookie(settings.REFRESH_COOKIE_NAME, path=settings.REFRESH_COOKIE_PATH)
            return response
        return _token_response(user, request=request)


class LogoutView(PublicAuthView):

    @extend_schema(request=None, responses=OpenApiTypes.OBJECT)
    def post(self, request):
        _require_guard_header(request)
        raw = request.COOKIES.get(settings.REFRESH_COOKIE_NAME)
        if raw:
            try:
                RefreshToken(raw).blacklist()
            except TokenError:
                pass
        response = Response(status=status.HTTP_204_NO_CONTENT)
        response.delete_cookie(settings.REFRESH_COOKIE_NAME, path=settings.REFRESH_COOKIE_PATH)
        return response


class MeView(generics.RetrieveUpdateAPIView):
    serializer_class = MeSerializer
    permission_classes = [IsAuthenticated]

    def get_object(self):
        UserProfile.objects.get_or_create(user=self.request.user)
        return self.request.user


class MyProfileView(WriteScopedThrottleMixin, generics.RetrieveUpdateAPIView):
    serializer_class = ProfileSerializer
    permission_classes = [IsAuthenticated]
    parser_classes = [JSONParser, MultiPartParser, FormParser]
    throttle_scope = "uploads"

    def get_object(self):
        return UserProfile.objects.get_or_create(user=self.request.user)[0]


class PasswordChangeView(APIView):
    permission_classes = [IsAuthenticated]
    throttle_scope = "auth"

    @extend_schema(request=PasswordChangeSerializer, responses={204: None})
    def post(self, request):
        serializer = PasswordChangeSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        request.user.set_password(serializer.validated_data["new_password"])
        request.user.save(update_fields=["password"])
        # Invalida todas las sesiones abiertas.
        from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken

        for token in OutstandingToken.objects.filter(user=request.user):
            BlacklistedToken.objects.get_or_create(token=token)
        audit("auth.password_changed", request=request, obj=request.user)
        return Response(status=status.HTTP_204_NO_CONTENT)


class FeederApplicationView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(responses=VerificationSerializer)
    def get(self, request):
        v = request.user.verifications.order_by("-created_at").first()
        return Response(VerificationSerializer(v).data if v else None)

    @extend_schema(request=VerificationSerializer, responses={201: VerificationSerializer})
    def post(self, request):
        serializer = VerificationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        v = services.submit_feeder_application(request.user, serializer.validated_data)
        return Response(VerificationSerializer(v).data, status=status.HTTP_201_CREATED)


class AdminVerificationViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet):
    serializer_class = AdminVerificationSerializer
    permission_classes = [IsAdmin]
    filterset_fields = ["status"]

    def get_queryset(self):
        return Verification.objects.select_related("user", "user__profile")

    def _review(self, request, approve):
        v = services.review_feeder_application(
            self.get_object(), reviewer=request.user, approve=approve, notes=request.data.get("notes", ""),
            request=request,
        )
        return Response(self.get_serializer(v).data)

    @action(detail=True, methods=["post"])
    def approve(self, request, pk=None):
        return self._review(request, True)

    @action(detail=True, methods=["post"])
    def reject(self, request, pk=None):
        return self._review(request, False)


class AdminUserViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, mixins.UpdateModelMixin,
                       viewsets.GenericViewSet):
    serializer_class = AdminUserSerializer
    permission_classes = [IsAdmin]
    filterset_fields = ["role", "is_active", "feeder_verified"]
    http_method_names = ["get", "patch"]

    def get_queryset(self):
        qs = User.objects.order_by("-date_joined")
        q = self.request.query_params.get("q")
        if q:
            qs = qs.filter(Q(email__icontains=q) | Q(display_name__icontains=q))
        return qs

    def partial_update(self, request, *args, **kwargs):
        serializer = self.get_serializer(self.get_object(), data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        user = services.admin_update_user(
            serializer.instance, actor=request.user, data=serializer.validated_data, request=request
        )
        return Response(self.get_serializer(user).data)
