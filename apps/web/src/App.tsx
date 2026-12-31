/**
 * App root — routes, providers, lazy loading
 *
 * §7.1: No full-page spinners — skeleton loading only.
 * §10: Skip-to-content link enabled.
 */
import { lazy, Suspense, useEffect } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "@/lib/queryClient";
import { useAuthStore } from "@/store/auth.store";
import { useSSE } from "@/hooks/useSSE";
import { useUiStore } from "@/store/ui.store";
import { useThemeSync } from "@/lib/theme";
import AppShell from "@/components/layout/AppShell";
import ProtectedRoute from "@/components/layout/ProtectedRoute";
import ErrorBoundary from "@/components/layout/ErrorBoundary";
import ToastContainer from "@/components/ui/Toast";
import { ServiceWorkerProvider } from "@/hooks/useServiceWorkerContext";
import { useAutoUpdate } from "@/hooks/useAutoUpdate";

const ReactQueryDevTools = lazy(() =>
  import("@tanstack/react-query-devtools").then((module) => ({
    default: module.ReactQueryDevtools,
  })),
);
// Each page loads when it is first opened.
const Login = lazy(() => import("./pages/Login").then((m) => ({ default: m.Login })));
const SetPassword = lazy(() => import("./pages/SetPassword").then((m) => ({ default: m.SetPassword })));
const DashboardPage = lazy(() => import("./pages/dashboard/DashboardPage").then((m) => ({ default: m.DashboardPage })));
const CalendarPage = lazy(() => import("./pages/calendar/CalendarPage").then((m) => ({ default: m.CalendarPage })));
const WalkInsPage = lazy(() => import("./pages/walk-ins/WalkInsPage").then((m) => ({ default: m.WalkInsPage })));
const BookingsPage = lazy(() => import("./pages/bookings/BookingsPage").then((m) => ({ default: m.BookingsPage })));
const BookingDetailPage = lazy(() => import("./pages/bookings/BookingDetailPage").then((m) => ({ default: m.BookingDetailPage })));
const CreateBookingPage = lazy(() => import("./pages/bookings/CreateBookingPage").then((m) => ({ default: m.CreateBookingPage })));
const RescheduleBookingPage = lazy(() => import("./pages/bookings/RescheduleBookingPage").then((m) => ({ default: m.RescheduleBookingPage })));
const CustomersPage = lazy(() => import("./pages/customers/CustomersPage").then((m) => ({ default: m.CustomersPage })));
const CustomerDetailPage = lazy(() => import("./pages/customers/CustomerDetailPage").then((m) => ({ default: m.CustomerDetailPage })));
const PaymentsPage = lazy(() => import("./pages/payments/PaymentsPage").then((m) => ({ default: m.PaymentsPage })));
const NotificationsPage = lazy(() => import("./pages/notifications/NotificationsPage").then((m) => ({ default: m.NotificationsPage })));
const MorePage = lazy(() => import("./pages/more/MorePage").then((m) => ({ default: m.MorePage })));
const SettingsPage = lazy(() => import("./pages/settings/SettingsPage").then((m) => ({ default: m.SettingsPage })));
const DevicePage = lazy(() => import("./pages/settings/DevicePage").then((m) => ({ default: m.DevicePage })));
const TechnicianPage = lazy(() => import("./pages/settings/TechnicianPage").then((m) => ({ default: m.TechnicianPage })));
const BookingRulesPage = lazy(() => import("./pages/settings/BookingRulesPage").then((m) => ({ default: m.BookingRulesPage })));
const DayChangePage = lazy(() => import("./pages/settings/DayChangePage").then((m) => ({ default: m.DayChangePage })));
const CoverPage = lazy(() => import("./pages/technicians/CoverPage").then((m) => ({ default: m.CoverPage })));
const AskTimeOffPage = lazy(() => import("./pages/technicians/AskTimeOffPage").then((m) => ({ default: m.AskTimeOffPage })));
const ServicePage = lazy(() => import("./pages/settings/ServicePage").then((m) => ({ default: m.ServicePage })));

// Public website
const HomePage = lazy(() => import("./pages/site/HomePage").then((m) => ({ default: m.HomePage })));
const BookPage = lazy(() => import("./pages/site/BookPage").then((m) => ({ default: m.BookPage })));
const FaqPage = lazy(() => import("./pages/site/FaqPage").then((m) => ({ default: m.FaqPage })));
const MyBookingPage = lazy(() => import("./pages/site/MyBookingPage").then((m) => ({ default: m.MyBookingPage })));
const NotFoundPage = lazy(() => import("./pages/site/NotFoundPage").then((m) => ({ default: m.NotFoundPage })));

import { SiteLayout } from "@/components/site/SiteLayout";
import PublicRoute from "@/components/layout/PublicRoute";
import { InstallPromptProvider } from "./hooks/useInstallPrompt";


/**
 * §7.1: Minimal loading indicator — NOT a full-page spinner.
 * Uses the .page class for safe area and a subtle centered pulse.
 */
function PageFallback() {
  return (
    <div
      className="page"
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        minHeight: "50vh",
      }}
    >
      <div
        aria-label="Loading"
        role="status"
        style={{
          width: 32,
          height: 32,
          borderRadius: "var(--radius-full)",
          border: "3px solid var(--color-border)",
          borderTopColor: "var(--color-plum)",
          animation: "spin 0.8s linear infinite",
        }}
      />
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}

/** Wrap a routed page in its error boundary + lazy-load fallback. */
function page(element: React.ReactNode, fallback: React.ReactNode = <PageFallback />) {
  return (
    <ErrorBoundary>
      <Suspense fallback={fallback}>{element}</Suspense>
    </ErrorBoundary>
  );
}

/**
 * Calls `GET /auth/me` once on mount to check whether the httpOnly session
 * cookie is still valid. Route guards wait on `status` until this resolves.
 */
function AuthInitializer() {
  const initialize = useAuthStore((s) => s.initialize);

  useEffect(() => {
    void initialize();
  }, [initialize]);

  return null;
}

function AppSSEProvider({ children }: { children: React.ReactNode }) {
  useSSE();
  return <>{children}</>;
}

function AppInner() {
  useAutoUpdate();

  return (
    <>
      <ToastContainer />
      <Routes>
        {/* Public customer website */}
        <Route element={<SiteLayout />}>
          <Route index element={page(<HomePage />)} />
          <Route path="services" element={<Navigate to="/#services" replace />} />
          <Route path="faq" element={page(<FaqPage />)} />
          <Route path="my-booking" element={page(<MyBookingPage />)} />
          <Route path="*" element={page(<NotFoundPage />)} />
        </Route>

        {/* The booking flow has its own header */}
        <Route path="/book" element={page(<BookPage />)} />

        {/* Staff app */}
        <Route
          path="/admin/login"
          element={
            <PublicRoute>
              {page(<Login />)}
            </PublicRoute>
          }
        />
        <Route path="/admin/set-password" element={page(<SetPassword />)} />
        <Route
          path="/admin"
          element={
            <ProtectedRoute>
              <AppSSEProvider>
                <InstallPromptProvider>
                  <AppShell />
                </InstallPromptProvider>
              </AppSSEProvider>
            </ProtectedRoute>
          }
        >
          {[
            { path: "dashboard", element: <DashboardPage /> },
            { path: "calendar", element: <CalendarPage /> },
            { path: "bookings", element: <BookingsPage /> },
            { path: "bookings/new", element: <CreateBookingPage /> },
            { path: "bookings/:id", element: <BookingDetailPage /> },
            { path: "bookings/:id/reschedule", element: <RescheduleBookingPage /> },
            { path: "walk-ins", element: <WalkInsPage /> },
            { path: "customers", element: <CustomersPage /> },
            { path: "customers/:id", element: <CustomerDetailPage /> },
            { path: "payments", element: <PaymentsPage /> },
            { path: "notifications", element: <NotificationsPage /> },
            { path: "more", element: <MorePage /> },
            { path: "settings", element: <SettingsPage /> },
            { path: "settings/device", element: <DevicePage /> },
            { path: "time-off", element: <AskTimeOffPage /> },
            { path: "technicians/:id/cover", element: <CoverPage /> },
            { path: "settings/rules", element: <BookingRulesPage /> },
            { path: "settings/technicians/:id/day", element: <DayChangePage /> },
            { path: "settings/technicians/new", element: <TechnicianPage /> },
            { path: "settings/technicians/:id", element: <TechnicianPage /> },
            { path: "settings/services/new", element: <ServicePage /> },
            { path: "settings/services/:id", element: <ServicePage /> },
          ].map(({ path, element }) => (
            <Route key={path} path={path} element={page(element)} />
          ))}
          <Route index element={<Navigate to="/admin/dashboard" replace />} />
          <Route path="*" element={<Navigate to="/admin/dashboard" replace />} />
        </Route>
      </Routes>
    </>
  );
}

export default function App() {
  useThemeSync(useUiStore((s) => s.theme));
  return (
    <QueryClientProvider client={queryClient}>
      <Suspense fallback={null}>
        {import.meta.env.DEV && <ReactQueryDevTools />}
      </Suspense>
      <AuthInitializer />
      <ServiceWorkerProvider>
        <BrowserRouter>
          {/* <AppSSEProvider> */}
          <AppInner />
          {/* </AppSSEProvider> */}
        </BrowserRouter>
      </ServiceWorkerProvider>
    </QueryClientProvider>
  );
}
