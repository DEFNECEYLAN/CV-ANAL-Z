export type Role = "recruiter" | "candidate";

export type Session = {
  token: string;
  role: Role;
  name: string;
  email: string;
};

export type Job = {
  id: number;
  title: string;
  department: string;
  level: string;
  location: string;
  description: string;
  skills: string[];
  created_at: string;
  application_count?: number;
};

export type Application = {
  id: number;
  job_id: number;
  job_title: string;
  full_name: string;
  email: string;
  cv_filename: string;
  cv_text: string;
  sections: Record<string, string>;
  score: number;
  skill_score: number;
  semantic_score: number;
  matched_skills: string[];
  missing_skills: string[];
  extra_skills: string[];
  summary: string;
  gap: GapReport;
  exam_id: number | null;
  exam_status: string | null;
  exam_score: number | null;
  composite_score: number | null;
  stage: string;
  created_at: string;
};

export type GapItem = { skill: string; tip: string };

export type GapReport = {
  technical_matched: string[];
  technical_missing: GapItem[];
  social_matched: string[];
  social_missing: GapItem[];
  narrative: string;
};

export type ExamQuestion = {
  id: number;
  kind: "mcq" | "scenario" | "open" | "code";
  skill: string;
  prompt: string;
  points: number;
  options: string[];
  starter: string;
  language: string;
  body?: string;
  awarded?: number;
  feedback?: string;
  similarity?: number;
  flagged?: boolean;
};

export type ExamPaper = {
  id: number;
  application_id: number;
  candidate: string;
  job_title: string;
  level: string;
  status: string;
  duration_seconds: number;
  started_at: string | null;
  deadline: string | null;
  tab_switches: number;
  overtime: boolean;
  score: number | null;
  questions: ExamQuestion[];
};

export type ExamLink = {
  id: number;
  status: string;
  job_title: string;
  score: number | null;
};

export type Stats = {
  jobs: number;
  applications: number;
  average_score: number;
  advanced: number;
  by_stage: Record<string, number>;
};

export const STAGES = [
  { id: "basvuru", label: "Başvuru" },
  { id: "on_eleme", label: "Ön eleme" },
  { id: "sinav", label: "Sınav" },
  { id: "mulakat", label: "Mülakat" },
  { id: "teklif", label: "Teklif" },
  { id: "elendi", label: "Elendi" },
] as const;

export function stageLabel(id: string) {
  return STAGES.find((stage) => stage.id === id)?.label ?? id;
}
