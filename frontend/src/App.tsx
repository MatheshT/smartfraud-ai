import React, { Suspense, lazy } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider, useAuth } from "./lib/auth";
import { ThemeProvider } from "./lib/theme";
import { ToastProvider } from "./components/ui/Toast";
import { Layout } from "./components/Layout";
import { LoadingState } from "./components/StateViews";

function lazyPage<T extends Record<string, unknown>, K extends keyof T>(
  loader: () => Promise<T>,
  exportName: K
) {
  return lazy(async () => {
    const mod = await loader();
    return { default: mod[exportName] as React.ComponentType };
  });
}

const LandingPage = lazyPage(() => import("./pages/LandingPage"), "LandingPage");
const LoginPage = lazyPage(() => import("./pages/LoginPage"), "LoginPage");
const OverviewPage = lazyPage(() => import("./pages/OverviewPage"), "OverviewPage");
const TransactionsPage = lazyPage(() => import("./pages/TransactionsPage"), "TransactionsPage");
const TransactionDetailPage = lazyPage(
  () => import("./pages/TransactionDetailPage"),
  "TransactionDetailPage"
);
const AlertsPage = lazyPage(() => import("./pages/AlertsPage"), "AlertsPage");
const CasesPage = lazyPage(() => import("./pages/CasesPage"), "CasesPage");
const DemoSimulatorPage = lazyPage(() => import("./pages/DemoSimulatorPage"), "DemoSimulatorPage");
const MerchantsPage = lazyPage(() => import("./pages/MerchantsPage"), "MerchantsPage");
const AiAssistantPage = lazyPage(() => import("./pages/AiAssistantPage"), "AiAssistantPage");
const ModelsPage = lazyPage(() => import("./pages/ModelsPage"), "ModelsPage");
const AuditLogsPage = lazyPage(() => import("./pages/AuditLogsPage"), "AuditLogsPage");
const SettingsPage = lazyPage(() => import("./pages/SettingsPage"), "SettingsPage");

const FullScreenFallback: React.FC<{ label?: string }> = ({
  label = "Restoring secure session...",
}) => (
  <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC]">
    <LoadingState label={label} />
  </div>
);

const RootRoute: React.FC = () => {
  const { user, loading } = useAuth();
  if (loading) {
    return <FullScreenFallback />;
  }
  if (!user) return <LandingPage />;
  return <Navigate to="/dashboard" replace />;
};

const ProtectedRoutes: React.FC = () => {
  const { user, loading } = useAuth();
  if (loading) {
    return <FullScreenFallback />;
  }
  if (!user) return <Navigate to="/login" replace />;

  return (
    <Suspense fallback={<FullScreenFallback label="Loading workspace view..." />}>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/dashboard" element={<OverviewPage />} />
          <Route path="/transactions" element={<TransactionsPage />} />
          <Route path="/transactions/:id" element={<TransactionDetailPage />} />
          <Route path="/alerts" element={<AlertsPage />} />
          <Route path="/cases" element={<CasesPage />} />
          <Route path="/assistant" element={<AiAssistantPage />} />
          <Route path="/demo" element={<DemoSimulatorPage />} />
          <Route path="/merchants" element={<MerchantsPage />} />
          <Route path="/models" element={<ModelsPage />} />
          <Route path="/audit" element={<AuditLogsPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Route>
      </Routes>
    </Suspense>
  );
};

export const App: React.FC = () => (
  <ThemeProvider>
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <Suspense fallback={<FullScreenFallback label="Loading SmartFraud AI..." />}>
            <Routes>
              <Route path="/" element={<RootRoute />} />
              <Route path="/landing" element={<LandingPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/*" element={<ProtectedRoutes />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  </ThemeProvider>
);

export default App;
