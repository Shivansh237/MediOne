import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "./context/ThemeContext";
import { AuthProvider } from "./context/AuthContext";
import RequireAuth from "./features/auth/RequireAuth";
import RequireRole from "./features/auth/RequireRole";
import LoginPage from "./features/auth/LoginPage";

import AppLayout from "./components/layout/AppLayout";
import Dashboard from "./pages/Dashboard";
import Schedule from "./pages/Schedule";
import Assistant from "./pages/Assistant";
import Profile from "./pages/Profile";

import "./App.scss";

const queryClient = new QueryClient();

function PlaceholderPage({ title, description }) {
  return (
    <section className="page-placeholder">
      <p className="eyebrow">COMING NEXT</p>
      <h1>{title}</h1>
      <p className="muted-text">{description}</p>
    </section>
  );
}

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

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/login" element={<LoginPage />} />

              {/* Elder routes */}
              <Route
                element={
                  <ElderGuard>
                    <AppLayout />
                  </ElderGuard>
                }
              >
                <Route path="/elder/today" element={<Dashboard />} />
                <Route path="/elder/medicines" element={<Schedule />} />
                <Route
                  path="/elder/medicines/new"
                  element={
                    <PlaceholderPage
                      title="Add Medicine"
                      description="Add a new medicine and build a schedule."
                    />
                  }
                />
                <Route path="/elder/assistant" element={<Assistant />} />
                <Route
                  path="/elder/history"
                  element={
                    <PlaceholderPage
                      title="Dose History"
                      description="Your adherence history will appear here."
                    />
                  }
                />
              </Route>

              {/* Caregiver routes */}
              <Route
                element={
                  <CaregiverGuard>
                    <AppLayout />
                  </CaregiverGuard>
                }
              >
                <Route
                  path="/caregiver/dashboard"
                  element={
                    <PlaceholderPage
                      title="Caregiver Dashboard"
                      description="Linked elder summary and management."
                    />
                  }
                />
              </Route>

              {/* Shared profile route — any authenticated user */}
              <Route
                element={
                  <RequireAuth>
                    <AppLayout />
                  </RequireAuth>
                }
              >
                <Route path="/profile" element={<Profile />} />
              </Route>

              {/* Root redirect */}
              <Route path="/" element={<Navigate to="/login" replace />} />

              {/* 404 */}
              <Route
                path="*"
                element={
                  <PlaceholderPage
                    title="Not Found"
                    description="This page does not exist."
                  />
                }
              />
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default App;
