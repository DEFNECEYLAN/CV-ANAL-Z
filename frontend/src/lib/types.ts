export type Role = "recruiter" | "candidate";

export type Session = {
  token: string;
  role: Role;
  name: string;
  email: string;
};

export type JobStatus = "draft" | "published" | "closed";
export type JobInput = {title: string; department: string; level: string; location: string; description: string; skills: string[]; request_id: string};
export type JobUpdate = JobInput & {status: JobStatus; expected_version: number; reason: string};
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
  status: JobStatus; version: number; updated_at: string;
};

export type JobBasis = {id?: number; version: number | null; title: string; description: string; skills: string[]; level: string; source: "submission" | "analysis" | "legacy" | "unavailable"; captured_at?: string};
export type JobHistoryPage = {items: {id: number; version: number; author_name: string; action: string; reason: string; created_at: string; before: Partial<Job>; after: Partial<Job>}[]; next_cursor: number | null};

export type Application = {
  id: number;
  job_id: number;
  job_title: string;
  job_basis?: JobBasis;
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
  explanation?: AnalysisExplanation;
  exam_id: number | null;
  exam_status: string | null;
  exam_score: number | null;
  composite_score: number | null;
  stage: string;
  created_at: string;
};

export type CVDocument = {id:number;title:string;filename:string;byte_size:number;created_at:string};
export type CVLibrary = {items:CVDocument[];used_bytes:number;max_bytes:number;max_files:number};
export type CVPreview = CVDocument & {extracted_text:string;sections:Record<string,string>};
export type PrivateCVAnalysis = Pick<Application,"score"|"skill_score"|"semantic_score"|"summary"|"matched_skills"|"missing_skills"|"extra_skills"> & {cv_id:number;cv_title:string;cv_filename:string;job_id:number;job_basis:JobBasis;explanation:AnalysisExplanation};

export type CandidateApplicationSummary = {id: number;job_id: number;job_title: string;stage: string;created_at: string;score: number;job_status: JobStatus;exam_id: number|null;exam_status: string|null;exam_score: number|null};
export type CandidateApplicationPage = {items: CandidateApplicationSummary[];next_cursor: number|null};
export type CandidateApplicationDetail = CandidateApplicationSummary & Pick<Application,"job_basis"|"cv_filename"|"skill_score"|"semantic_score"|"summary"|"matched_skills"|"missing_skills"|"extra_skills"|"explanation">;

export type StageChangeInput = {stage: string; expected_stage: string; reason: string; request_id: string};
export type ProcessEvent = {event_id: number; kind: "stage" | "review" | "application"; created_at: string; author_name: string; from_stage: string; to_stage: string; reason: string; decision: string; note: string; strengths: string; verification: string; rationale: string};
export type TimelinePage = {items: ProcessEvent[]; next_cursor: string | null};

export type ReviewDecision = "undecided" | "advance" | "hold" | "reject";
export type ReviewInput = {request_id: string; note: string; strengths: string; verification: string; decision: ReviewDecision; rationale: string};
export type RecruiterReview = Omit<ReviewInput, "request_id"> & {id: number; application_id: number; author_name: string; created_at: string};
export type ReviewPage = {items: RecruiterReview[]; next_cursor: number | null};

export type ComparisonCandidate = Pick<Application, "id" | "full_name" | "stage" | "score" | "skill_score" | "semantic_score" | "exam_score" | "exam_status" | "composite_score"> & {
  explanation: AnalysisExplanation;
  job_basis: JobBasis;
  interview_topics: {skill: string; reason: string; question: string}[];
};
export type CandidateComparison = {job: Job; candidates: ComparisonCandidate[]; skills: string[]};

export type SkillEvidence = {
  line: number; before: string; match: string; after: string; source_skill: string;
};
export type AnalysisExplanation = {
  method: string; required_count: number; direct_count: number; inferred_count: number; missing_count: number;
  skills: {skill: string; status: "direct" | "inferred" | "missing"; evidence: SkillEvidence | null; inference_path: string[]}[];
  scoring: {skill_weight: number; text_weight: number; skill_value: number; text_value: number; skill_contribution: number; text_contribution: number; current_score: number; saved_score: number; matches_saved_score: boolean};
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
