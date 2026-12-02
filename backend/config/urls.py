from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView, SpectacularRedocView, SpectacularSwaggerView
from rest_framework.routers import DefaultRouter

from apps.accounts import views as accounts
from apps.animals.views import AnimalViewSet
from apps.audit.views import AuditLogViewSet
from apps.core import views as core
from apps.donations import views as donations
from apps.food_logs.views import ExpenseViewSet, FoodLogViewSet
from apps.moderation.views import AdminReportViewSet, ReportViewSet
from apps.notifications.views import NotificationViewSet
from apps.payments import views as payments
from apps.social.views import CommentViewSet, PostViewSet
from apps.transparency import views as transparency

router = DefaultRouter()
router.register("animals", AnimalViewSet, basename="animal")
router.register("posts", PostViewSet, basename="post")
router.register("comments", CommentViewSet, basename="comment")
router.register("donations", donations.DonationViewSet, basename="donation")
router.register("subscriptions", donations.SubscriptionViewSet, basename="subscription")
router.register("food-logs", FoodLogViewSet, basename="foodlog")
router.register("expenses", ExpenseViewSet, basename="expense")
router.register("transparency/movements", transparency.MovementViewSet, basename="movement")
router.register("transparency/evidence", transparency.EvidenceViewSet, basename="evidence")
router.register("notifications", NotificationViewSet, basename="notification")
router.register("reports", ReportViewSet, basename="report")
router.register("admin/verifications", accounts.AdminVerificationViewSet, basename="admin-verification")
router.register("admin/users", accounts.AdminUserViewSet, basename="admin-user")
router.register("admin/reports", AdminReportViewSet, basename="admin-report")
router.register("admin/allocations", transparency.AllocationViewSet, basename="admin-allocation")
router.register("admin/disbursements", transparency.DisbursementViewSet, basename="admin-disbursement")
router.register("admin/audit-logs", AuditLogViewSet, basename="admin-audit")

api_v1 = [
    path("health/", core.HealthView.as_view()),
    path("stats/", core.PublicStatsView.as_view()),
    path("auth/register/", accounts.RegisterView.as_view()),
    path("auth/login/", accounts.LoginView.as_view()),
    path("auth/refresh/", accounts.RefreshView.as_view()),
    path("auth/logout/", accounts.LogoutView.as_view()),
    path("users/me/", accounts.MeView.as_view()),
    path("users/me/profile/", accounts.MyProfileView.as_view()),
    path("users/me/password/", accounts.PasswordChangeView.as_view()),
    path("users/me/feeder-application/", accounts.FeederApplicationView.as_view()),
    path("feed/", PostViewSet.as_view({"get": "list"}), name="feed"),
    path("donations/config/", donations.DonationConfigView.as_view()),
    path("donations/recent/", donations.RecentDonationsView.as_view()),
    path("payments/<int:pk>/", payments.PaymentDetailView.as_view()),
    path("payments/sandbox/<int:pk>/complete/", payments.SandboxCompleteView.as_view()),
    path("payments/webhooks/<str:provider>/", payments.WebhookView.as_view()),
    path("transparency/", transparency.TransparencyView.as_view()),
    path("transparency/animals/<slug:slug>/", transparency.AnimalTransparencyView.as_view()),
    path("admin/ledger-audit/", transparency.LedgerAuditView.as_view()),
    path("dashboard/sponsor/", core.SponsorDashboardView.as_view()),
    path("dashboard/feeder/", core.FeederDashboardView.as_view()),
    path("dashboard/admin/", core.AdminDashboardView.as_view()),
    path("", include(router.urls)),
]

urlpatterns = [
    path("api/v1/", include(api_v1)),
    path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
    path("api/docs/", SpectacularSwaggerView.as_view(url_name="schema"), name="docs"),
    path("api/redoc/", SpectacularRedocView.as_view(url_name="schema")),
    path("django-admin/", admin.site.urls),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
