import type {AttendanceInput,InterviewWorkspace,WorksheetInput,InterviewWorksheet,WorksheetHistory} from "./types";
import type {ApplicationDraft,DraftInput,AccountInfo,RecruiterReport} from "./types";
import type { NotificationSummary, NotificationPage, NotificationKind, ApplicationWithdrawal, SavedPosition, SavedPositionPage, SavedPositionView, CandidateProfile, ProfileData, ApplicationProfile, ConversationMessage, MessagePage, Interview, InterviewInput, InterviewChange, InterviewPage, InterviewAgenda, InterviewHistory, CVComparison, CVDocument, CVLibrary, CVPreview, PrivateCVAnalysis, CandidateApplicationPage, CandidateApplicationDetail, JobInput, JobUpdate, JobHistoryPage, StageChangeInput, TimelinePage, ReviewPage, RecruiterReview, ReviewInput, CandidateComparison, Application, ExamLink, ExamPaper, Job, Session, Stats } from "./types";

export const API = "/api";

const SESSION_KEY = "irmap_session";
const pendingReads=new Map<string,Promise<unknown>>();

export function readSession(): Session | null {
  if (typeof window === "undefined") return null;
  const raw = sessionStorage.getItem(SESSION_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as Session;
  } catch {
    return null;
  }
}

export function writeSession(session: Session | null) {
  const previous=readSession();
  if(!session||previous?.email!==session.email||previous?.role!==session.role)pendingReads.clear();
  if (!session) {sessionStorage.removeItem(SESSION_KEY);sessionStorage.removeItem("cvdojo:ik-list");sessionStorage.removeItem("cvdojo:ik-list-scroll");}
  else sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export class ApiError extends Error {
  constructor(message:string,public status:number){super(message);this.name="ApiError";}
}

async function performRequest<T>(path: string, init?: RequestInit, token?: string): Promise<T> {
  const headers = new Headers(init?.headers);
  void token;
  headers.set("X-CVDoJo-Request", "1");
  if (init?.body && !(init.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  let response: Response;
  try {
    response = await fetch(`${API}${path}`, { ...init, headers, credentials: "same-origin", cache: "no-store" });
  } catch {
    throw new Error("İşlem şu anda tamamlanamıyor. Lütfen daha sonra tekrar deneyin.");
  }
  if (!response.ok) {
    let detail = "İstek tamamlanamadı";
    try {
      const data = await response.json();
      if (typeof data.detail === "string") detail = data.detail;
      else if(response.status===422)detail="Gönderilen bilgileri kontrol edin. Zorunlu alanları ve belirtilen uzunluk sınırlarını gözden geçirin.";
    } catch {
      detail = response.statusText || detail;
    }
    throw new ApiError(detail,response.status);
  }
  return response.json() as Promise<T>;
}

// Reuse only a browser request that is still in flight. Results are never cached.
function request<T>(path:string,init?:RequestInit,token?:string):Promise<T>{
  if(init&&!["GET","HEAD"].includes((init.method||"GET").toUpperCase()))pendingReads.clear();
  if(typeof window==="undefined"||init)return performRequest<T>(path,init,token);
  const existing=pendingReads.get(path);
  if(existing)return existing as Promise<T>;
  const promise=performRequest<T>(path,init,token).finally(()=>{if(pendingReads.get(path)===promise)pendingReads.delete(path);});
  pendingReads.set(path,promise);
  return promise;
}

export const api = {
  account:()=>request<AccountInfo>("/account"),
  changePassword:(body:{current_password:string;new_password:string})=>request<{ok:boolean}>("/account/password",{method:"POST",body:JSON.stringify(body)}),
  emailService:()=>request<{available:boolean}>("/auth/email-service"),
  requestPasswordReset:(email:string)=>request<{message:string}>("/auth/password/forgot",{method:"POST",body:JSON.stringify({email})}),
  requestVerification:()=>request<{message:string}>("/account/email/verify-request",{method:"POST",body:"{}"}),
  verifyEmail:(token:string)=>request<{ok:boolean}>("/auth/email/verify",{method:"POST",body:JSON.stringify({token})}),
  resetPassword:(token:string,new_password:string)=>request<{ok:boolean}>("/auth/password/reset",{method:"POST",body:JSON.stringify({token,new_password})}),
  drafts:()=>request<{items:ApplicationDraft[]}>("/candidate/drafts"),
  draft:(id:number)=>request<ApplicationDraft>(`/candidate/drafts/${id}`),
  saveDraft:(jobId:number,body:DraftInput)=>request<ApplicationDraft>(`/candidate/jobs/${jobId}/draft`,{method:"PUT",body:JSON.stringify(body)}),
  deleteDraft:(id:number,version:number)=>request<{ok:boolean}>(`/candidate/drafts/${id}?expected_version=${version}`,{method:"DELETE"}),
  submitDraft:(id:number,body:{expected_version:number;job_version:number;request_id:string})=>request<Application>(`/candidate/drafts/${id}/submit`,{method:"POST",body:JSON.stringify(body)}),
  recruiterReport:(params:{start:string;end:string;job_id:string})=>{const query=new URLSearchParams();for(const [key,value] of Object.entries(params))if(value)query.set(key,value);return request<RecruiterReport>(`/recruiter/reports?${query}`);},
  notifications: (view:"all"|"unread"="all",kind:NotificationKind|"all"="all",before?:number) => request<NotificationPage>(`/notifications?view=${view}&kind=${kind}${before?`&before_id=${before}`:""}`),
  notificationSummary: () => request<NotificationSummary>("/notifications/unread-count"),
  readNotification: (id:number) => request<NotificationSummary&{id:number;read_at:string}>(`/notifications/${id}/read`,{method:"PUT"}),
  readAllNotifications: (through_id:number) => request<NotificationSummary&{through_id:number;read_at:string}>("/notifications/read",{method:"POST",body:JSON.stringify({through_id})}),
  withdrawal: (id:number) => request<{withdrawal:ApplicationWithdrawal|null}>(`/applications/${id}/withdrawal`),
  withdrawApplication: (id:number,body:{request_id:string;expected_stage:string;reason:string}) => request<ApplicationWithdrawal>(`/candidate/applications/${id}/withdraw`,{method:"POST",body:JSON.stringify(body)}),
  savedJobIds: () => request<{job_ids:number[];total_count:number;max_items:number}>("/candidate/saved-jobs/ids"),
  savedJobs: (view:SavedPositionView="all",before?:number) => request<SavedPositionPage>(`/candidate/saved-jobs?view=${view}${before?`&before_id=${before}`:""}`),
  saveJob: (id:number) => request<SavedPosition>(`/candidate/saved-jobs/${id}`,{method:"PUT"}),
  unsaveJob: (id:number) => request<{ok:boolean}>(`/candidate/saved-jobs/${id}`,{method:"DELETE"}),
  myProfile: () => request<CandidateProfile>("/candidate/profile"),
  saveProfile: (body:ProfileData&{expected_version:number;request_id:string}) => request<CandidateProfile>("/candidate/profile",{method:"PUT",body:JSON.stringify(body)}),
  applicationProfile: (id:number) => request<ApplicationProfile>(`/applications/${id}/profile`),
  messages: (id:number,options:{before?:number;after?:number;tracked?:number[]}={}) => {const params=new URLSearchParams();if(options.before)params.set("before_id",String(options.before));if(options.after!==undefined)params.set("after_id",String(options.after));for(const value of options.tracked||[])params.append("tracked_ids",String(value));return request<MessagePage>(`/applications/${id}/messages?${params}`);},
  sendMessage: (id:number,body:{request_id:string;body:string}) => request<ConversationMessage>(`/applications/${id}/messages`,{method:"POST",body:JSON.stringify(body)}),
  readMessages: (id:number,message_ids:number[]) => request<{read_ids:number[]}>(`/applications/${id}/messages/read`,{method:"POST",body:JSON.stringify({message_ids})}),
  interviewAttendance: (id:number,iid:number,body:AttendanceInput) => request<Interview>(`/applications/${id}/interviews/${iid}/attendance`,{method:"POST",body:JSON.stringify(body)}),
  interviewWorkspace: (id:number,iid:number) => request<InterviewWorkspace>(`/applications/${id}/interviews/${iid}/worksheet`),
  saveInterviewWorksheet: (id:number,iid:number,body:WorksheetInput) => request<InterviewWorksheet>(`/applications/${id}/interviews/${iid}/worksheet`,{method:"PUT",body:JSON.stringify(body)}),
  interviewWorksheetHistory: (id:number,iid:number,before?:number) => request<WorksheetHistory>(`/applications/${id}/interviews/${iid}/worksheet/history${before?`?before_id=${before}`:""}`),
  interviews: (id:number,before?:number) => request<InterviewPage>(`/applications/${id}/interviews${before?`?before_id=${before}`:""}`),
  scheduleInterview: (id:number,body:InterviewInput) => request<Interview>(`/applications/${id}/interviews`,{method:"POST",body:JSON.stringify(body)}),
  updateInterview: (id:number,interviewId:number,body:InterviewChange) => request<Interview>(`/applications/${id}/interviews/${interviewId}`,{method:"PATCH",body:JSON.stringify(body)}),
  cancelInterview: (id:number,interviewId:number,body:{request_id:string;expected_version:number;reason:string}) => request<Interview>(`/applications/${id}/interviews/${interviewId}/cancel`,{method:"POST",body:JSON.stringify(body)}),
  interviewHistory: (id:number,interviewId:number,before?:number) => request<InterviewHistory>(`/applications/${id}/interviews/${interviewId}/history${before?`?before_id=${before}`:""}`),
  interviewAgenda: (view:"upcoming"|"past"|"cancelled",offset=0) => request<InterviewAgenda>(`/candidate/interviews?view=${view}&offset=${offset}`),
  me: () => request<Session>("/auth/me"),
  logout: () => request<{ok: boolean}>("/auth/logout", {method: "POST"}),
  register: (name: string, email: string, password: string) => request<Session>("/auth/register", {method: "POST", body: JSON.stringify({name, email, password})}),
  login: (email: string, password: string) =>
    request<Session>("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) }),
  jobs: () => request<Job[]>("/jobs"),
  recruiterJobs: () => request<Job[]>("/recruiter/jobs"),
  jobHistory: (id: number, before?: number) => request<JobHistoryPage>(`/jobs/${id}/history${before ? `?before_id=${before}` : ""}`),
  updateJob: (id: number, body: JobUpdate) => request<Job>(`/jobs/${id}`,{method:"PATCH",body:JSON.stringify(body)}),
  createJob: (token: string, body: JobInput) =>
    request<Job>("/jobs", { method: "POST", body: JSON.stringify(body) }, token),
  myCVs: () => request<CVLibrary>("/candidate/cvs"),
  uploadCV: (body:FormData) => request<{document:CVDocument;already_exists:boolean}>("/candidate/cvs",{method:"POST",body}),
  previewCV: (id:number) => request<CVPreview>(`/candidate/cvs/${id}`),
  renameCV: (id:number,title:string) => request<CVDocument>(`/candidate/cvs/${id}`,{method:"PATCH",body:JSON.stringify({title})}),
  deleteCV: (id:number) => request<{ok:boolean}>(`/candidate/cvs/${id}`,{method:"DELETE"}),
  analyzeCV: (id:number,job_id:number,job_version:number) => request<PrivateCVAnalysis>(`/candidate/cvs/${id}/analyze`,{method:"POST",body:JSON.stringify({job_id,job_version})}),
  compareCVs: (cv_ids:[number,number],job_id:number,job_version:number) => request<CVComparison>("/candidate/cvs/compare",{method:"POST",body:JSON.stringify({cv_ids,job_id,job_version})}),
  myApplications: (stage?: string,before?: number) => {const params=new URLSearchParams();if(stage)params.set("stage",stage);if(before)params.set("before_id",String(before));return request<CandidateApplicationPage>(`/candidate/applications?${params}`);},
  myApplication: (id:number) => request<CandidateApplicationDetail>(`/candidate/applications/${id}`),
  applications: (token: string) => request<Application[]>("/applications", undefined, token),
  reviews: (id: number, before?: number) => request<ReviewPage>(`/applications/${id}/reviews${before ? `?before_id=${before}` : ""}`),
  addReview: (id: number, body: ReviewInput) => request<RecruiterReview>(`/applications/${id}/reviews`, {method: "POST", body: JSON.stringify(body)}),
  compareApplications: (application_ids: number[]) => request<CandidateComparison>("/applications/compare", {method: "POST", body: JSON.stringify({application_ids})}),
  application: (token: string, id: number) => request<Application>(`/applications/${id}`, undefined, token),
  timeline: (id: number, cursor?: string) => request<TimelinePage>(`/applications/${id}/timeline${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`),
  setStage: (token: string, id: number, body: StageChangeInput) =>
    request<Application>(`/applications/${id}/stage`, { method: "PATCH", body: JSON.stringify(body) }, token),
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
