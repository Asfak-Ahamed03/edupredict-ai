// Typed client for the FastAPI backend. Types mirror backend/app/schemas.py.

export type Role = "admin" | "teacher" | "student";
export type RiskLevel = "low" | "medium" | "high";

/** Risk cut-offs chosen at training time: "Watch" from review, "Needs attention" from high. */
export interface Thresholds { high: number; review: number }

export interface User { id: number; email: string; full_name: string; role: Role }

export interface Factor { feature: string; label: string; value: number; impact: number; text: string }

export interface Prediction {
  id: number;
  risk_probability: number;
  risk_level: RiskLevel;
  predicted_next_score: number;
  features: Record<string, number>;
  factors: Factor[];
  suggested_action: string;
  model_version: string;
  created_at: string;
}

export interface StudentSummary {
  id: number;
  student_code: string;
  full_name: string;
  program: string;
  year_of_study: number;
  class_name: string | null;
  attendance_rate: number | null;
  assessment_avg: number | null;
  risk_probability: number | null;
  risk_level: RiskLevel | null;
  open_interventions: number;
  top_factors: string[];
}

export interface Intervention {
  id: number;
  action_type: string;
  notes: string;
  status: "planned" | "completed" | "cancelled";
  scheduled_for: string | null;
  outcome: string | null;
  prediction_disputed: boolean;
  created_at: string;
  teacher_name: string;
}

export interface StudentDetail extends StudentSummary {
  previous_gpa: number | null;
  assessments: { title: string; score: number; date: string }[];
  attendance_sessions: number;
  latest_prediction: Prediction | null;
  risk_history: { date: string; risk_probability: number; risk_level: RiskLevel; model_version: string }[];
  thresholds: Thresholds;
  interventions: Intervention[];
}

export interface Overview {
  total_students: number;
  high_risk: number;
  medium_risk: number;
  low_risk: number;
  not_assessed: number;
  open_interventions: number;
  model_version: string | null;
  thresholds: Thresholds;
}

export interface AdminUser {
  id: number; email: string; full_name: string; role: Role; is_active: boolean;
  created_at: string; classes: string[]; student_code: string | null;
}

export interface AdminClass {
  id: number; name: string; academic_year: string; teacher_id: number | null; teacher_name: string | null;
  students: number; high: number; medium: number; low: number; not_assessed: number; high_with_support: number;
}

export interface Insights {
  students: number;
  high: number;
  high_with_support: number;
  unsupported: { id: number; student_code: string; full_name: string; class_name: string | null; teacher_name: string | null; risk_probability: number }[];
  interventions: { total: number; planned: number; completed: number; cancelled: number; disputed: number; by_type: Record<string, number> };
  unassigned_classes: number;
  unclassed_students: number;
}

export interface UploadReport { rows_received: number; rows_imported: number; students_created: number; errors: string[] }

const BASE = import.meta.env.VITE_API_URL ?? "";
const TOKEN_KEY = "edupredict_token";

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t: string) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = tokenStore.get();
  const headers = new Headers(init.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (init.body && !(init.body instanceof FormData) && !(init.body instanceof URLSearchParams))
    headers.set("Content-Type", "application/json");

  const res = await fetch(`${BASE}${path}`, { ...init, headers });
  if (res.status === 401 && token) {
    tokenStore.clear();
    window.location.href = "/login";
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    const detail = typeof body.detail === "string" ? body.detail : res.statusText;
    throw new ApiError(res.status, detail);
  }
  return res.json() as Promise<T>;
}

/** True when the API answers its health check. Used to wake a sleeping free-tier server early. */
export const apiIsUp = () => fetch(`${BASE}/api/health`).then((r) => r.ok, () => false);

export const api = {
  login: (email: string, password: string) =>
    request<{ access_token: string }>("/api/auth/login", {
      method: "POST",
      body: new URLSearchParams({ username: email, password }),
    }),
  me: () => request<User>("/api/auth/me"),
  overview: () => request<Overview>("/api/overview"),
  students: (params: { search?: string; risk?: string } = {}) => {
    const q = new URLSearchParams(Object.entries(params).filter(([, v]) => v) as [string, string][]);
    return request<StudentSummary[]>(`/api/students?${q}`);
  },
  student: (id: number) => request<StudentDetail>(`/api/students/${id}`),
  myRecord: () => request<StudentDetail>("/api/students/me"),
  runPredictions: () => request<{ scored: number; skipped_insufficient_data: number }>("/api/predictions/run", { method: "POST" }),
  addIntervention: (studentId: number, body: { action_type: string; notes: string; scheduled_for?: string; prediction_disputed: boolean }) =>
    request<Intervention>(`/api/students/${studentId}/interventions`, { method: "POST", body: JSON.stringify(body) }),
  updateIntervention: (id: number, body: Partial<Pick<Intervention, "status" | "outcome" | "notes">>) =>
    request<Intervention>(`/api/interventions/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
  upload: (kind: string, file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    return request<UploadReport>(`/api/uploads/${kind}`, { method: "POST", body: fd });
  },
  modelInfo: () => request<any>("/api/ml/model-info"),
  admin: {
    insights: () => request<Insights>("/api/admin/insights"),
    users: () => request<AdminUser[]>("/api/admin/users"),
    createUser: (body: { email: string; full_name: string; password: string; role: Role; student_code?: string }) =>
      request<AdminUser>("/api/admin/users", { method: "POST", body: JSON.stringify(body) }),
    updateUser: (id: number, body: { full_name?: string; is_active?: boolean }) =>
      request<AdminUser>(`/api/admin/users/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
    classes: () => request<AdminClass[]>("/api/admin/classes"),
    createClass: (body: { name: string; academic_year: string; teacher_id: number | null }) =>
      request<AdminClass>("/api/admin/classes", { method: "POST", body: JSON.stringify(body) }),
    updateClass: (id: number, body: { name?: string; academic_year?: string; teacher_id?: number; clear_teacher?: boolean }) =>
      request<AdminClass>(`/api/admin/classes/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
  },
};