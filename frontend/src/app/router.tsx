import { lazy } from "react";
import { createBrowserRouter } from "react-router-dom";
import { AppShell, PublicLayout } from "@/layouts";
import { GuestOnly, RequireAdmin, RequireAuth, RequireFeeder } from "./guards";

const LandingPage = lazy(() => import("@/pages/LandingPage"));
const LoginPage = lazy(() => import("@/pages/LoginPage"));
const RegisterPage = lazy(() => import("@/pages/RegisterPage"));
const ExplorePage = lazy(() => import("@/pages/ExplorePage"));
const AnimalPage = lazy(() => import("@/pages/AnimalPage"));
const FeedPage = lazy(() => import("@/pages/FeedPage"));
const HelpPage = lazy(() => import("@/pages/HelpPage"));
const SandboxCheckoutPage = lazy(() => import("@/pages/SandboxCheckoutPage"));
const PaymentResultPage = lazy(() => import("@/pages/PaymentResultPage"));
const PendingPaymentPage = lazy(() => import("@/pages/PendingPaymentPage"));
const SponsorDashboardPage = lazy(() => import("@/pages/SponsorDashboardPage"));
const FeederDashboardPage = lazy(() => import("@/pages/feeder/FeederDashboardPage"));
const AdminDashboardPage = lazy(() => import("@/pages/admin/AdminDashboardPage"));
const TransparencyPage = lazy(() => import("@/pages/TransparencyPage"));
const MapPage = lazy(() => import("@/pages/MapPage"));
const SettingsPage = lazy(() => import("@/pages/SettingsPage"));
const LegalPage = lazy(() => import("@/pages/LegalPage"));
const NotFoundPage = lazy(() => import("@/pages/NotFoundPage"));
const OfflinePage = lazy(() => import("@/pages/OfflinePage"));

export const router = createBrowserRouter([
  {
    element: <PublicLayout />,
    children: [
      { path: "/", element: <LandingPage /> },
      { path: "/entrar", element: <GuestOnly><LoginPage /></GuestOnly> },
      { path: "/registro", element: <GuestOnly><RegisterPage /></GuestOnly> },
      { path: "/legal/:doc", element: <LegalPage /> },
      { path: "/offline", element: <OfflinePage /> },
    ],
  },
  {
    element: <AppShell />,
    children: [
      { path: "/explorar", element: <ExplorePage /> },
      { path: "/animales/:slug", element: <AnimalPage /> },
      { path: "/feed", element: <FeedPage /> },
      { path: "/mapa", element: <MapPage /> },
      { path: "/transparencia", element: <TransparencyPage /> },
      { path: "/ayudar", element: <HelpPage /> },
      { path: "/ayudar/:slug", element: <HelpPage /> },
      { path: "/checkout/sandbox/:id", element: <RequireAuth><SandboxCheckoutPage /></RequireAuth> },
      { path: "/checkout/resultado/:id", element: <RequireAuth><PaymentResultPage /></RequireAuth> },
      { path: "/checkout/pago/:id", element: <RequireAuth><PendingPaymentPage /></RequireAuth> },
      { path: "/panel/patrocinador", element: <RequireAuth><SponsorDashboardPage /></RequireAuth> },
      { path: "/panel/alimentador", element: <RequireFeeder><FeederDashboardPage /></RequireFeeder> },
      { path: "/panel/admin", element: <RequireAdmin><AdminDashboardPage /></RequireAdmin> },
      { path: "/configuracion", element: <RequireAuth><SettingsPage /></RequireAuth> },
      { path: "*", element: <NotFoundPage /> },
    ],
  },
]);
