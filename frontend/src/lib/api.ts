import type {AttendanceInput,InterviewWorkspace,WorksheetInput,InterviewWorksheet,WorksheetHistory} from "./types";
import type {AccountInfo} from "./types";
import type { NotificationSummary, NotificationPage, NotificationKind, ApplicationWithdrawal, CandidateProfile, ProfileData, ApplicationProfile, ConversationMessage, MessagePage, Interview, InterviewInput, InterviewChange, InterviewPage, InterviewAgenda, InterviewHistory, CVDocument, CVLibrary, CVPreview, PrivateCVAnalysis, CandidateApplicationPage, CandidateApplicationDetail, JobInput, JobUpdate, JobHistoryPage, StageChangeInput, TimelinePage, ReviewPage, RecruiterReview, ReviewInput, CandidateComparison, Application, ExamPaper, Job, Session, Stats } from "./types";

import {displayNames} from "./person-name";
import {beginWrite,endWrite,cachedRead,confirmReadOwner,dropRead,forgetReadOwner,invalidateReads,readGeneration,readAuthGeneration,storeRead,watchReadCache} from "./read-cache";

export const API = "/api";

const SESSION_KEY = "irmap_session";
const pendingReads=new Map<string,{generation:number;promise:Promise<unknown>;fresh:boolean}>();
type ReadOptions={fresh?:boolean};
export function refreshReads(){pendingReads.clear();invalidateReads();}
export function apiSnapshot<T>(path:string):T|undefined{return cachedRead<T>(path,true);}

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
  if(!session||previous?.email!==session.email||previous?.role!==session.role){pendingReads.clear();forgetReadOwner();}
  if (!session) {sessionStorage.removeItem(SESSION_KEY);sessionStorage.removeItem("cvdojo:ik-list");sessionStorage.removeItem("cvdojo:ik-list-scroll");}
  else sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export class ApiError extends Error {
  constructor(message:string,public status:number){super(message);this.name="ApiError";}
}

async function performRequest<T>(path: string, init?: RequestInit, token?: string): Promise<T> {
  const started=readAuthGeneration();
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
    if(typeof window!=="undefined"&&started===readAuthGeneration()&&(response.status===401||response.status===403)){pendingReads.clear();forgetReadOwner();}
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
  const value=displayNames(await response.json());
  if(path==="/auth/me"&&typeof window!=="undefined"){
    if(started!==readAuthGeneration())throw new ApiError("Oturum değişti. Yeniden deneyin.",401);
    confirmReadOwner(value as Session);
  }
  return value as T;
}

// Only allowlisted lists use a short-lived, verified-session browser cache.
function request<T>(path:string,init?:RequestInit,token?:string,fresh=false):Promise<T>{
  if(typeof window==="undefined")return performRequest<T>(path,init,token);
  watchReadCache();
  if(init&&!["GET","HEAD"].includes((init.method||"GET").toUpperCase())){
    pendingReads.clear();beginWrite();
    const sessionChanged=["/auth/login","/auth/register","/auth/logout","/account/password","/auth/password/reset"].includes(path);
    if(sessionChanged)forgetReadOwner();
    return performRequest<T>(path,init,token).finally(()=>{pendingReads.clear();endWrite(sessionChanged);});
  }
  if(init)return performRequest<T>(path,init,token);
  if(fresh){dropRead(path);if(!pendingReads.get(path)?.fresh)pendingReads.delete(path);}
  const cached=cachedRead<T>(path);
  if(cached!==undefined)return Promise.resolve(cached);
  const existing=pendingReads.get(path);
  if(existing?.generation===readGeneration())return existing.promise as Promise<T>;
  const started=readGeneration();
  const promise=performRequest<T>(path,init,token).then(value=>{if(pendingReads.get(path)?.promise===promise)storeRead(path,value,started);return value;}).finally(()=>{if(pendingReads.get(path)?.promise===promise)pendingReads.delete(path);});
  pendingReads.set(path,{generation:started,promise,fresh});
  return promise;
}

export const api = {
  account:()=>request<AccountInfo>("/account"),
  saveAccount:(body:{first_name:string;last_name:string;birth_date:string|null;phone:string})=>request<AccountInfo>("/account",{method:"PATCH",body:JSON.stringify(body)}),
  changePassword:(body:{current_password:string;new_password:string})=>request<{ok:boolean}>("/account/password",{method:"POST",body:JSON.stringify(body)}),
  emailService:()=>request<{available:boolean}>("/auth/email-service"),
  requestPasswordReset:(email:string)=>request<{message:string}>("/auth/password/forgot",{method:"POST",body:JSON.stringify({email})}),
  requestVerification:()=>request<{message:string}>("/account/email/verify-request",{method:"POST",body:"{}"}),
  verifyEmail:(token:string)=>request<{ok:boolean}>("/auth/email/verify",{method:"POST",body:JSON.stringify({token})}),
  resetPassword:(token:string,new_password:string)=>request<{ok:boolean}>("/auth/password/reset",{method:"POST",body:JSON.stringify({token,new_password})}),
  notifications: (view:"all"|"unread"="all",kind:NotificationKind|"all"="all",before?:number,limit?:number) => request<NotificationPage>(`/notifications?view=${view}&kind=${kind}${before?`&before_id=${before}`:""}${limit?`&limit=${limit}`:""}`),
  notificationSummary: () => request<NotificationSummary>("/notifications/unread-count"),
  readNotification: (id:number) => request<NotificationSummary&{id:number;read_at:string}>(`/notifications/${id}/read`,{method:"PUT"}),
  readAllNotifications: (through_id:number) => request<NotificationSummary&{through_id:number;read_at:string}>("/notifications/read",{method:"POST",body:JSON.stringify({through_id})}),
  withdrawal: (id:number) => request<{withdrawal:ApplicationWithdrawal|null}>(`/applications/${id}/withdrawal`),
  withdrawApplication: (id:number,body:{request_id:string;expected_stage:string;reason:string}) => request<ApplicationWithdrawal>(`/candidate/applications/${id}/withdraw`,{method:"POST",body:JSON.stringify(body)}),
  myProfile: (options?:ReadOptions) => request<CandidateProfile>("/candidate/profile",undefined,undefined,options?.fresh),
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
  interviewAgenda: (view:"upcoming"|"past"|"cancelled",offset=0,options?:ReadOptions) => request<InterviewAgenda>(`/candidate/interviews?view=${view}&offset=${offset}`,undefined,undefined,options?.fresh),
  me: () => request<Session>("/auth/me"),
  logout: () => request<{ok: boolean}>("/auth/logout", {method: "POST"}),
  register: (name: string, email: string, password: string) => request<Session>("/auth/register", {method: "POST", body: JSON.stringify({name, email, password})}),
  login: (email: string, password: string) =>
    request<Session>("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) }),
  jobs: (options?:ReadOptions) => request<Job[]>("/jobs",undefined,undefined,options?.fresh),
  recruiterJobs: (options?:ReadOptions) => request<Job[]>("/recruiter/jobs",undefined,undefined,options?.fresh),
  jobHistory: (id: number, before?: number) => request<JobHistoryPage>(`/jobs/${id}/history${before ? `?before_id=${before}` : ""}`),
  updateJob: (id: number, body: JobUpdate) => request<Job>(`/jobs/${id}`,{method:"PATCH",body:JSON.stringify(body)}),
  createJob: (token: string, body: JobInput) =>
    request<Job>("/jobs", { method: "POST", body: JSON.stringify(body) }, token),
  myCVs: (options?:ReadOptions) => request<CVLibrary>("/candidate/cvs",undefined,undefined,options?.fresh),
  uploadCV: (body:FormData) => request<{document:CVDocument;already_exists:boolean}>("/candidate/cvs",{method:"POST",body}),
  previewCV: (id:number) => request<CVPreview>(`/candidate/cvs/${id}`),
  renameCV: (id:number,title:string) => request<CVDocument>(`/candidate/cvs/${id}`,{method:"PATCH",body:JSON.stringify({title})}),
  deleteCV: (id:number) => request<{ok:boolean}>(`/candidate/cvs/${id}`,{method:"DELETE"}),
  analyzeCV: (id:number,job_id:number,job_version:number) => request<PrivateCVAnalysis>(`/candidate/cvs/${id}/analyze`,{method:"POST",body:JSON.stringify({job_id,job_version})}),
  myApplications: (stage?: string,before?: number,options?:ReadOptions) => {const params=new URLSearchParams();if(stage)params.set("stage",stage);if(before)params.set("before_id",String(before));return request<CandidateApplicationPage>(`/candidate/applications?${params}`,undefined,undefined,options?.fresh);},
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
  exam: (id: number) => request<ExamPaper>(`/exams/${id}`),
  startExam: (id: number) => request<ExamPaper>(`/exams/${id}/start`, { method: "POST" }),
  tabExam: (id: number) => request<{ tab_switches: number }>(`/exams/${id}/tab`, { method: "POST" }),
  submitExam: (id: number, answers: { question_id: number; body: string }[]) =>
    request<ExamPaper>(`/exams/${id}/submit`, { method: "POST", body: JSON.stringify({ answers }) }),
  reviewExam: (token: string, id: number) => request<ExamPaper>(`/exams/${id}/review`, undefined, token),
};
