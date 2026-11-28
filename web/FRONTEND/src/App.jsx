import { lazy, Suspense, useEffect } from "react";
import { BrowserRouter, Routes, Route, Navigate, useNavigate } from "react-router-dom";
import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { ThemeProvider, useTheme } from "./context/ThemeContext";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { ToastProvider, useToast } from "./components/ui/Toast";
import RequireAuth from "./features/auth/RequireAuth";
import RequireRole from "./features/auth/RequireRole";
import LoginPage from "./features/auth/LoginPage";
import RegisterPage from "./features/auth/RegisterPage";
import LockScreen from "./features/auth/LockScreen";

import AppLayout from "./components/layout/AppLayout";
import Dashboard from "./pages/Dashboard";
import { Loading } from "./components/ui/PageState";

import { medicationService as svc } from "./services/medicationService";
import { newKey, queueAction } from "./services/offline";
import { onReminderAction, snoozeReminder } from "./services/native/notifications";

import "./App.scss";
import "./styles/pages.scss";

// Today loads first; the rest come in when they are opened.
const Schedule = lazy(() => import("./pages/Schedule"));
const MedicineForm = lazy(() => import("./pages/MedicineForm"));
const History = lazy(() => import("./pages/History"));
const Assistant = lazy(() => import("./pages/Assistant"));
const Profile = lazy(() => import("./pages/Profile"));
const CaregiverDashboard = lazy(() => import("./pages/CaregiverDashboard"));

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 15_000, refetchOnWindowFocus: true } },
});

function ElderGuard({ children }) {
  return (
    <RequireAuth>
      <RequireRole role="ELDER">{children}</RequireRole>
    </RequireAuth>
  );
}

function CaregiverGuard({ children }) {
  return (
    <RequireAuth>
      <RequireRole role="CAREGIVER">{children}</RequireRole>
    </RequireAuth>
  );
}

function Home() {
  const { user, isLoading } = useAuth();
  if (isLoading) return <Loading label="Opening MediOne…" />;
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={user.role === "ELDER" ? "/elder/today" : "/caregiver/dashboard"} replace />;
}

// Applies saved display settings and handles taps on reminder buttons.
function AppEffects() {
  const { user } = useAuth();
  const { setPreference, setTextSize } = useTheme();
  const client = useQueryClient();
  const toast = useToast();
  const navigate = useNavigate();

  useEffect(() => {
    if (user?.settings?.theme) setPreference(user.settings.theme);
    if (user?.settings?.textSize) setTextSize(user.settings.textSize);
  }, [user?.settings?.theme, user?.settings?.textSize, setPreference, setTextSize]);

  useEffect(() => {
    if (user?.role !== "ELDER") return undefined;
    return onReminderAction(async (actionId, extra) => {
      if (!extra.medicationId) return;
      if (actionId === "snooze") {
        await snoozeReminder({ ...extra, time: null }, 10);
        return;
      }
      if (actionId === "taken") {
        const body = { status: "TAKEN", source: "notification", idempotencyKey: newKey("notif"), loggedAt: new Date().toISOString() };
        try {
          await svc.syncDoses(user.id, [{ ...body, medicationId: extra.medicationId, scheduledForUtc: extra.scheduledForUtc }]);
        } catch {
          await queueAction({ ...body, medicationId: extra.medicationId, scheduledForUtc: extra.scheduledForUtc });
        }
        client.invalidateQueries();
        toast({ message: "Marked as taken from your reminder.", tone: "success" });
        return;
      }
      navigate("/elder/today");
    });
  }, [user, client, toast, navigate]);

  return null;
}

function AppRoutes() {
  const { locked } = useAuth();
  if (locked) return <LockScreen />;

  return (
    <>
      <AppEffects />
      <Suspense fallback={<Loading />}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />

          <Route
            element={
              <ElderGuard>
                <AppLayout />
              </ElderGuard>
            }
          >
            <Route path="/elder/today" element={<Dashboard />} />
            <Route path="/elder/medicines" element={<Schedule />} />
            <Route path="/elder/medicines/new" element={<MedicineForm />} />
            <Route path="/elder/medicines/:id/edit" element={<MedicineForm />} />
            <Route path="/elder/assistant" element={<Assistant />} />
            <Route path="/elder/history" element={<History />} />
          </Route>

          <Route
            element={
              <CaregiverGuard>
                <AppLayout />
              </CaregiverGuard>
            }
          >
            <Route path="/caregiver/dashboard" element={<CaregiverDashboard />} />
          </Route>

          <Route
            element={
              <RequireAuth>
                <AppLayout />
              </RequireAuth>
            }
          >
            <Route path="/profile" element={<Profile />} />
          </Route>

          <Route path="/" element={<Home />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <BrowserRouter>
              <AppRoutes />
            </BrowserRouter>
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default App;
