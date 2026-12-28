import { lazy, StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Toaster } from "sonner";
import { AuthProvider, RequireRole } from "./auth";
import Layout from "./components/Layout";
import Login from "./pages/Login";
import "./index.css";

// Pages load on demand, so charts (Recharts) aren't in the first download.
const Dashboard = lazy(() => import("./pages/Dashboard"));
const StudentDetail = lazy(() => import("./pages/StudentDetail"));
const Upload = lazy(() => import("./pages/Upload"));
const ModelInfo = lazy(() => import("./pages/ModelInfo"));
const MyProgress = lazy(() => import("./pages/MyProgress"));
const AdminOverview = lazy(() => import("./pages/admin/Overview"));
const AdminClasses = lazy(() => import("./pages/admin/Classes"));
const AdminPeople = lazy(() => import("./pages/admin/People"));

const staff = ["admin", "teacher"] as const;

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route element={<RequireRole roles={["admin", "teacher", "student"]}><Layout /></RequireRole>}>
            <Route path="/dashboard" element={<RequireRole roles={[...staff]}><Dashboard /></RequireRole>} />
            <Route path="/students/:id" element={<RequireRole roles={[...staff]}><StudentDetail /></RequireRole>} />
            <Route path="/upload" element={<RequireRole roles={[...staff]}><Upload /></RequireRole>} />
            <Route path="/model" element={<RequireRole roles={[...staff]}><ModelInfo /></RequireRole>} />
            <Route path="/admin" element={<RequireRole roles={["admin"]}><AdminOverview /></RequireRole>} />
            <Route path="/admin/classes" element={<RequireRole roles={["admin"]}><AdminClasses /></RequireRole>} />
            <Route path="/admin/people" element={<RequireRole roles={["admin"]}><AdminPeople /></RequireRole>} />
            <Route path="/me" element={<RequireRole roles={["student"]}><MyProgress /></RequireRole>} />
          </Route>
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </BrowserRouter>
      <Toaster
        position="bottom-right"
        toastOptions={{
          classNames: {
            toast: "!rounded-[10px] !border-line !shadow-overlay !font-sans",
            description: "!text-ink-2",
          },
        }}
      />
    </AuthProvider>
  </StrictMode>,
);
