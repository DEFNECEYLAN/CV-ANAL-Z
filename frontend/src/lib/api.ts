import type { Application, ExamLink, ExamPaper, Job, Session, Stats } from "./types";

export const API = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";

const SESSION_KEY = "irmap_session";

export function readSession(): Session | null {
  if (typeof window === "undefined") return null;
  const raw = localStorage.getItem(SESSION_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as Session;
  } catch {
    return null;
  }
}

export function writeSession(session: Session | null) {
  if (!session) localStorage.removeItem(SESSION_KEY);
  else localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

async function request<T>(path: string, init?: RequestInit, token?: string): Promise<T> {
  const headers = new Headers(init?.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (init?.body && !(init.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  let response: Response;
  try {
    response = await fetch(`${API}${path}`, { ...init, headers });
  } catch {
    throw new Error("API sunucusuna ulaşılamadı. Backend 8000 portunda çalışıyor olmalı.");
  }
  if (!response.ok) {
    let detail = "İstek tamamlanamadı";
    try {
      const data = await response.json();
      if (typeof data.detail === "string") detail = data.detail;
    } catch {
      detail = response.statusText || detail;
    }
    throw new Error(detail);
  }
  return response.json() as Promise<T>;
}

export const api = {
  login: (email: string, password: string) =>
    request<Session>("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) }),
  jobs: () => request<Job[]>("/jobs"),
  createJob: (token: string, body: Omit<Job, "id" | "created_at" | "application_count">) =>
    request<Job>("/jobs", { method: "POST", body: JSON.stringify(body) }, token),
  applications: (token: string) => request<Application[]>("/applications", undefined, token),
  application: (token: string, id: number) => request<Application>(`/applications/${id}`, undefined, token),
  setStage: (token: string, id: number, stage: string) =>
    request<Application>(`/applications/${id}/stage`, { method: "PATCH", body: JSON.stringify({ stage }) }, token),
  stats: (token: string) => request<Stats>("/stats", undefined, token),
  apply: (form: FormData) => request<Application>("/applications", { method: "POST", body: form }),
  createExam: (token: string, applicationId: number) =>
    request<ExamPaper>(`/applications/${applicationId}/exam`, { method: "POST" }, token),
  startSelfExam: (jobId: number, full_name: string, email: string) =>
    request<ExamPaper>(`/jobs/${jobId}/exam`, { method: "POST", body: JSON.stringify({ full_name, email }) }),
  examsFor: (email: string) => request<ExamLink[]>(`/exams?email=${encodeURIComponent(email)}`),
  exam: (id: number) => request<ExamPaper>(`/exams/${id}`),
  startExam: (id: number) => request<ExamPaper>(`/exams/${id}/start`, { method: "POST" }),
  tabExam: (id: number) => request<{ tab_switches: number }>(`/exams/${id}/tab`, { method: "POST" }),
  submitExam: (id: number, answers: { question_id: number; body: string }[]) =>
    request<ExamPaper>(`/exams/${id}/submit`, { method: "POST", body: JSON.stringify({ answers }) }),
  reviewExam: (token: string, id: number) => request<ExamPaper>(`/exams/${id}/review`, undefined, token),
};
