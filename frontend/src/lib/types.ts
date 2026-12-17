export type Role = "recruiter" | "candidate";

export type Session = {
  token: string;
  role: Role;
  name: string;
  email: string;
};

export type JobStatus = "draft" | "published" | "closed";
export type JobDetails={work_mode?:"unspecified"|"onsite"|"hybrid"|"remote";employment_type?:"unspecified"|"full_time"|"part_time"|"contract"|"internship";application_deadline?:string|null;preferred_skills?:string[]};
export type JobInput = JobDetails & {title: string; department: string; level: string; location: string; description: string; skills: string[]; request_id: string};
export type JobUpdate = JobInput & {status: JobStatus; expected_version: number; reason: string};
export type Job = JobDetails & {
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

export type JobBasis = JobDetails & {id?: number; version: number | null; title: string; description: string; skills: string[]; level: string; source: "submission" | "analysis" | "legacy" | "unavailable"; captured_at?: string};
export type JobHistoryPage = {items: {id: number; version: number; author_name: string; action: string; reason: string; created_at: string; before: Partial<Job>; after: Partial<Job>}[]; next_cursor: number | null};

export type Application = {
  id: number;
  job_id: number;
  job_title: string;
  job_basis?: JobBasis;
  full_name: string;
  email: string;
  cover_letter?:string;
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
export type CVLibrary = {items:CVDocument[];used_bytes:number;max_bytes:number;max_files:number;max_file_bytes?:number};
export type CVPreview = CVDocument & {extracted_text:string;sections:Record<string,string>};
export type PrivateCVAnalysis = Pick<Application,"score"|"skill_score"|"semantic_score"|"summary"|"matched_skills"|"missing_skills"|"extra_skills"> & {cv_id:number;cv_title:string;cv_filename:string;job_id:number;job_basis:JobBasis;explanation:AnalysisExplanation};

export type CandidateApplicationSummary = {id: number;job_id: number;job_title: string;stage: string;created_at: string;score: number;job_status: JobStatus;exam_id: number|null;exam_status: string|null;exam_score: number|null};
export type CandidateApplicationPage = {items: CandidateApplicationSummary[];next_cursor: number|null};
export type CandidateApplicationDetail = CandidateApplicationSummary & Pick<Application,"job_basis"|"cv_filename"|"skill_score"|"semantic_score"|"summary"|"matched_skills"|"missing_skills"|"extra_skills"|"explanation"|"cover_letter">;

export type StageChangeInput = {stage: string; expected_stage: string; reason: string; request_id: string};
export type ProcessEvent = {event_id: number; kind: "stage" | "review" | "application"; created_at: string; author_name: string; from_stage: string; to_stage: string; reason: string; decision: string; note: string; strengths: string; verification: string; rationale: string};
export type TimelinePage = {items: ProcessEvent[]; next_cursor: string | null};

export type ReviewRatings=Partial<Record<"technical"|"communication"|"problem_solving",{score:number;evidence:string}>>;
export type ReviewDecision = "undecided" | "advance" | "hold" | "reject";
export type ReviewInput = {ratings?:ReviewRatings;request_id: string; note: string; strengths: string; verification: string; decision: ReviewDecision; rationale: string};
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
  skills: {skill: string; status: "direct" | "inferred" | "missing"; evidence: SkillEvidence | null; inference_path: string[]; support_kind?: "usage" | "mention" | "missing"; credit?: number}[];
  scoring: {mention_credit?: number; usage_count?: number; mention_count?: number; skill_weight: number; text_weight: number; skill_value: number; text_value: number; skill_contribution: number; text_contribution: number; current_score: number; saved_score: number; matches_saved_score: boolean};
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
  { id: "geri_cekildi", label: "Geri çekildi" },
] as const;

export function stageLabel(id: string) {
  return STAGES.find((stage) => stage.id === id)?.label ?? id;
}

export type CVComparison = {
  job_basis: JobBasis;
  results: [PrivateCVAnalysis, PrivateCVAnalysis];
  differences: {score_delta:number;skill_contribution_delta:number;text_contribution_delta:number};
  skills: {skill:string;left:AnalysisExplanation["skills"][number];right:AnalysisExplanation["skills"][number];change:"new_match"|"removed_match"|"became_direct"|"became_inferred"|"evidence_changed"|"unchanged"}[];
};

export type InterviewState = {title:string;starts_at:string;ends_at:string;kind:"online"|"onsite"|"phone";purpose?:"technical"|"hr"|"project";location:string;meeting_url:string;instructions:string;status:"scheduled"|"cancelled";version:number};
export type Interview = InterviewState & {id:number;application_id:number;job_title:string;candidate_name:string;organizer_name:string;updated_at:string;attendance_open?:boolean;attendance?:InterviewAttendance|null};
export type InterviewInput = {request_id:string;title:string;starts_at:string;duration_minutes:number;kind:InterviewState["kind"];purpose?:InterviewState["purpose"];location:string;meeting_url:string;instructions:string};
export type InterviewChange = InterviewInput & {expected_version:number;reason:string};
export type InterviewPage = {items:Interview[];next_cursor:number|null};
export type InterviewAgenda = {items:Interview[];next_offset:number|null};
export type InterviewHistory = {items:{id:number;action:"scheduled"|"updated"|"cancelled";author_name:string;reason:string;created_at:string;before:Partial<InterviewState>;after:InterviewState}[];next_cursor:number|null};

export type ConversationMessage = {id:number;body:string;sender_name:string;sender_role:Role;is_own:boolean;read_by_me:boolean;read_by_recipient:boolean;created_at:string};
export type MessagePage = {items:ConversationMessage[];can_send:boolean;older_cursor:number|null;newer_cursor:number|null;receipts:Pick<ConversationMessage,"id"|"read_by_me"|"read_by_recipient">[]};

export type ProfileProject={id:string;title:string;role:string;description:string;technologies:string[];repository_url:string;live_url:string};
export type ProfileCertificate={id:string;title:string;issuer:string;issued_on:string|null;credential_url:string};
export type LanguageLevel="A1"|"A2"|"B1"|"B2"|"C1"|"C2"|"native";
export type ProfileLanguage={id:string;name:string;level:LanguageLevel};
export type ProfileData={headline:string;location:string;summary:string;github_url:string;portfolio_url:string;share_with_recruiters:boolean;projects:ProfileProject[];certificates:ProfileCertificate[];languages:ProfileLanguage[]};
export type CandidateProfile=ProfileData&{candidate_name:string;version:number;updated_at:string|null};
export type ApplicationProfile={profile:CandidateProfile|null;reason:"unlinked"|"not_shared"|null};

export type SavedPosition={id:number;job_id:number;saved_at:string;saved_version:number;job:Pick<Job,"id"|"title"|"department"|"level"|"location"|"description"|"skills"|"version">;availability:"published"|"closed"|"unavailable";updated_since_saved:boolean;application:{id:number;stage:string;created_at:string}|null};
export type SavedPositionPage={items:SavedPosition[];next_cursor:number|null;total_count:number;max_items:number};
export type SavedPositionView="all"|"not_applied"|"applied"|"unavailable";

export type ApplicationWithdrawal={application_id:number;from_stage:string;stage:"geri_cekildi";reason:string;created_at:string;cancelled_interviews:number;cancelled_exams:number};

export type NotificationKind="message"|"stage"|"interview"|"withdrawal"|"assessment";
export type InboxNotification={id:number;kind:NotificationKind;title:string;body:string;created_at:string;read_at:string|null;href:string};
export type NotificationSummary={unread_count:number;latest_id:number};
export type NotificationPage=NotificationSummary&{items:InboxNotification[];next_cursor:number|null};

export type ApplicationDraft={id:number;job_id:number;job_title:string;job_version:number;current_job_version:number|null;cv_id:number|null;cv_title:string|null;full_name:string;cover_letter:string;version:number;available:boolean;updated_at:string};
export type DraftInput={request_id:string;expected_version:number;job_version:number;cv_id:number|null;full_name:string;cover_letter:string};
export type AccountInfo={name:string;email:string;email_verified:boolean;email_service_ready:boolean};
export type RecruiterReport={generated_at:string;total_applications:number;start:string|null;end:string|null;stages:{stage:string;count:number;average_current_wait_days:number|null;measured_wait_count:number;average_completed_days:number|null;completed_transitions:number}[];jobs:{job_id:number;title:string;applications:number;active?:number;interviews?:number;average_cv_score:number;offers:number;rejected:number;withdrawn:number}[];outcomes:{offers:number;rejected:number;withdrawn:number}};

export type InterviewAttendance={id:number;answer:"confirmed"|"reschedule_requested";reason:string;preferred_slot:string;schedule_version:number;created_at:string};
export type AttendanceInput={request_id:string;expected_version:number;expected_reply_id:number|null;answer:InterviewAttendance["answer"];reason:string;preferred_slot:string};
export type InterviewQuestion={id:string;prompt:string;note:string};
export type InterviewWorksheet={version:number;questions:InterviewQuestion[];notes:string;author_name:string|null;updated_at:string|null};
export type InterviewWorkspace={interview:Interview;candidate:{name:string;job_title:string;summary:string;matched_skills:string[];missing_skills:string[];cv_sections:Record<string,string>};worksheet:InterviewWorksheet;suggestions:string[]};
export type WorksheetInput={request_id:string;expected_version:number;questions:InterviewQuestion[];notes:string};
export type WorksheetHistory={items:(InterviewWorksheet&{id:number})[];next_cursor:number|null};
