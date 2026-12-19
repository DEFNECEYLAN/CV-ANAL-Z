from datetime import datetime,date

from sqlalchemy import Index, LargeBinary, UniqueConstraint, Date, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship, validates

from .database import Base
from .names import person_name


class User(Base):
    __tablename__ = "users"

    @validates("name", "first_name", "last_name")
    def normalize_person_name(self, key, value):
        return person_name(value) if value is not None else None

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    email: Mapped[str] = mapped_column(String(180), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(128))
    role: Mapped[str] = mapped_column(String(20))  # recruiter | candidate
    email_verified_at: Mapped[datetime | None] = mapped_column(DateTime,nullable=True)
    first_name: Mapped[str | None] = mapped_column(String(60),nullable=True)
    last_name: Mapped[str | None] = mapped_column(String(60),nullable=True)
    birth_date: Mapped[date | None] = mapped_column(Date,nullable=True)
    phone: Mapped[str | None] = mapped_column(String(32),nullable=True)


class Job(Base):
    __tablename__ = "jobs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    title: Mapped[str] = mapped_column(String(180))
    department: Mapped[str] = mapped_column(String(120))
    level: Mapped[str] = mapped_column(String(40))
    location: Mapped[str] = mapped_column(String(120), default="İstanbul / Hibrit")
    description: Mapped[str] = mapped_column(Text)
    skills_json: Mapped[str] = mapped_column(Text)
    preferred_skills_json: Mapped[str] = mapped_column(Text,default="[]",server_default="[]")
    work_mode: Mapped[str] = mapped_column(String(20),default="unspecified",server_default="unspecified")
    employment_type: Mapped[str] = mapped_column(String(20),default="unspecified",server_default="unspecified")
    application_deadline: Mapped[date | None] = mapped_column(Date,nullable=True)
    status: Mapped[str] = mapped_column(String(20), default="draft", server_default="draft")
    version: Mapped[int] = mapped_column(Integer, default=1, server_default="1")
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    applications: Mapped[list["Application"]] = relationship(back_populates="job")


class Application(Base):
    __tablename__ = "applications"

    @validates("full_name")
    def normalize_person_name(self, key, value):
        return person_name(value) if value is not None else None

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    job_id: Mapped[int] = mapped_column(ForeignKey("jobs.id"))
    full_name: Mapped[str] = mapped_column(String(160))
    email: Mapped[str] = mapped_column(String(180), index=True)
    candidate_user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True, index=True)
    job_snapshot_json: Mapped[str] = mapped_column(Text, default="", server_default="")
    cv_filename: Mapped[str] = mapped_column(String(260))
    cv_content: Mapped[bytes | None] = mapped_column(LargeBinary,nullable=True,deferred=True)
    cv_text: Mapped[str] = mapped_column(Text)
    cover_letter: Mapped[str] = mapped_column(Text,default="",server_default="")
    sections_json: Mapped[str] = mapped_column(Text, default="{}")
    score: Mapped[float] = mapped_column(Float, default=0)
    skill_score: Mapped[float] = mapped_column(Float, default=0)
    semantic_score: Mapped[float] = mapped_column(Float, default=0)
    matched_json: Mapped[str] = mapped_column(Text, default="[]")
    missing_json: Mapped[str] = mapped_column(Text, default="[]")
    extra_json: Mapped[str] = mapped_column(Text, default="[]")
    summary: Mapped[str] = mapped_column(Text, default="")
    stage: Mapped[str] = mapped_column(String(40), default="basvuru")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    job: Mapped[Job] = relationship(back_populates="applications")
    assessments: Mapped[list["Assessment"]] = relationship(back_populates="application", order_by="Assessment.id")


class Assessment(Base):
    __tablename__ = "assessments"

    @validates("candidate_name")
    def normalize_person_name(self, key, value):
        return person_name(value) if value is not None else None

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    application_id: Mapped[int | None] = mapped_column(ForeignKey("applications.id"), nullable=True)
    job_id: Mapped[int | None] = mapped_column(ForeignKey("jobs.id"), nullable=True)
    candidate_name: Mapped[str] = mapped_column(String(160), default="")
    candidate_email: Mapped[str] = mapped_column(String(180), default="")
    self_test: Mapped[int] = mapped_column(Integer, default=0)
    level: Mapped[str] = mapped_column(String(40))
    duration_seconds: Mapped[int] = mapped_column(Integer, default=480)
    status: Mapped[str] = mapped_column(String(20), default="ready")
    tab_switches: Mapped[int] = mapped_column(Integer, default=0)
    overtime: Mapped[int] = mapped_column(Integer, default=0)
    score: Mapped[float] = mapped_column(Float, default=0)
    started_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    submitted_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)

    application: Mapped[Application | None] = relationship(back_populates="assessments")
    job: Mapped[Job | None] = relationship()
    questions: Mapped[list["ExamQuestion"]] = relationship(back_populates="assessment")


class ExamQuestion(Base):
    __tablename__ = "exam_questions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    assessment_id: Mapped[int] = mapped_column(ForeignKey("assessments.id"))
    position: Mapped[int] = mapped_column(Integer, default=0)
    kind: Mapped[str] = mapped_column(String(20))
    skill: Mapped[str] = mapped_column(String(80))
    prompt: Mapped[str] = mapped_column(Text)
    options_json: Mapped[str] = mapped_column(Text, default="[]")
    answer_key: Mapped[str] = mapped_column(Text, default="")
    points: Mapped[int] = mapped_column(Integer, default=20)

    assessment: Mapped[Assessment] = relationship(back_populates="questions")
    answer: Mapped["ExamAnswer | None"] = relationship(back_populates="question", uselist=False)


class ExamAnswer(Base):
    __tablename__ = "exam_answers"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    question_id: Mapped[int] = mapped_column(ForeignKey("exam_questions.id"), unique=True)
    body: Mapped[str] = mapped_column(Text, default="")
    score: Mapped[float] = mapped_column(Float, default=0)
    feedback: Mapped[str] = mapped_column(Text, default="")
    similarity: Mapped[float] = mapped_column(Float, default=0)
    flagged: Mapped[int] = mapped_column(Integer, default=0)

    question: Mapped[ExamQuestion] = relationship(back_populates="answer")


class ApplicationDraft(Base):
    __tablename__ = "application_drafts"
    __table_args__ = (UniqueConstraint("candidate_user_id","job_id",name="uq_draft_candidate_job"),)
    id: Mapped[int] = mapped_column(Integer,primary_key=True)
    candidate_user_id: Mapped[int] = mapped_column(ForeignKey("users.id"),index=True)
    job_id: Mapped[int] = mapped_column(ForeignKey("jobs.id"),index=True)
    cv_id: Mapped[int | None] = mapped_column(ForeignKey("candidate_cvs.id"),nullable=True)
    full_name: Mapped[str] = mapped_column(String(160))
    cover_letter: Mapped[str] = mapped_column(Text,default="")
    job_version: Mapped[int] = mapped_column(Integer)
    version: Mapped[int] = mapped_column(Integer,default=1)
    job_snapshot_json: Mapped[str] = mapped_column(Text,default="{}")
    last_request_id: Mapped[str | None] = mapped_column(String(36),nullable=True,unique=True)
    last_payload_json: Mapped[str] = mapped_column(Text,default="")
    submission_request_id: Mapped[str | None] = mapped_column(String(36),nullable=True,unique=True)
    submitted_application_id: Mapped[int | None] = mapped_column(ForeignKey("applications.id"),nullable=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime,default=datetime.utcnow)

    @validates("full_name")
    def normalize_person_name(self, key, value):
        return person_name(value) if value is not None else None


class AccountAction(Base):
    __tablename__ = "account_actions"
    token_hash: Mapped[str] = mapped_column(String(64),primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"),index=True)
    purpose: Mapped[str] = mapped_column(String(20))
    password_fingerprint: Mapped[str] = mapped_column(String(64))
    created_at: Mapped[datetime] = mapped_column(DateTime,default=datetime.utcnow)
    expires_at: Mapped[datetime] = mapped_column(DateTime)
    consumed_at: Mapped[datetime | None] = mapped_column(DateTime,nullable=True)


class AuthSession(Base):
    __tablename__ = "auth_sessions"
    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    email: Mapped[str] = mapped_column(String(180), index=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime)


class RecruiterReview(Base):
    __tablename__ = "recruiter_reviews"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    application_id: Mapped[int] = mapped_column(ForeignKey("applications.id"), index=True)
    author_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    author_name: Mapped[str] = mapped_column(String(120))
    decision: Mapped[str] = mapped_column(String(20))
    note: Mapped[str] = mapped_column(Text)
    strengths: Mapped[str] = mapped_column(Text, default="")
    verification: Mapped[str] = mapped_column(Text, default="")
    rationale: Mapped[str] = mapped_column(Text, default="")
    ratings_json: Mapped[str] = mapped_column(Text,default="{}",server_default="{}")
    request_id: Mapped[str] = mapped_column(String(36), unique=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class StageTransition(Base):
    __tablename__ = "stage_transitions"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    application_id: Mapped[int] = mapped_column(ForeignKey("applications.id"), index=True)
    author_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    author_name: Mapped[str] = mapped_column(String(120))
    from_stage: Mapped[str] = mapped_column(String(40))
    to_stage: Mapped[str] = mapped_column(String(40))
    reason: Mapped[str] = mapped_column(Text)
    request_id: Mapped[str] = mapped_column(String(36), unique=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class JobRevision(Base):
    __tablename__ = "job_revisions"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    job_id: Mapped[int] = mapped_column(ForeignKey("jobs.id"), index=True)
    version: Mapped[int] = mapped_column(Integer)
    author_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    author_name: Mapped[str] = mapped_column(String(120))
    action: Mapped[str] = mapped_column(String(30))
    reason: Mapped[str] = mapped_column(Text)
    before_json: Mapped[str] = mapped_column(Text, default="{}")
    after_json: Mapped[str] = mapped_column(Text)
    request_id: Mapped[str] = mapped_column(String(64), unique=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class CandidateCV(Base):
    __tablename__ = "candidate_cvs"
    __table_args__ = (UniqueConstraint("candidate_user_id", "sha256", name="uq_candidate_cv_hash"),)
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    candidate_user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    title: Mapped[str] = mapped_column(String(120))
    filename: Mapped[str] = mapped_column(String(200))
    content: Mapped[bytes] = mapped_column(LargeBinary)
    byte_size: Mapped[int] = mapped_column(Integer)
    sha256: Mapped[str] = mapped_column(String(64))
    extracted_text: Mapped[str] = mapped_column(Text)
    sections_json: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class Interview(Base):
    __tablename__ = "interviews"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    application_id: Mapped[int] = mapped_column(ForeignKey("applications.id"), index=True)
    organizer_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    organizer_name: Mapped[str] = mapped_column(String(120))
    title: Mapped[str] = mapped_column(String(120))
    starts_at: Mapped[datetime] = mapped_column(DateTime, index=True)
    ends_at: Mapped[datetime] = mapped_column(DateTime, index=True)
    kind: Mapped[str] = mapped_column(String(20))
    purpose: Mapped[str] = mapped_column(String(20),default="technical",server_default="technical")
    location: Mapped[str] = mapped_column(String(500), default="")
    meeting_url: Mapped[str] = mapped_column(String(1500), default="")
    instructions: Mapped[str] = mapped_column(Text, default="")
    status: Mapped[str] = mapped_column(String(20), default="scheduled", index=True)
    version: Mapped[int] = mapped_column(Integer, default=1)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    application: Mapped[Application] = relationship()
    replies: Mapped[list["InterviewReply"]] = relationship(order_by="InterviewReply.id")


class InterviewReply(Base):
    __tablename__ = "interview_replies"
    id: Mapped[int] = mapped_column(Integer,primary_key=True)
    interview_id: Mapped[int] = mapped_column(ForeignKey("interviews.id"),index=True)
    schedule_version: Mapped[int] = mapped_column(Integer)
    candidate_user_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    answer: Mapped[str] = mapped_column(String(24))
    reason: Mapped[str] = mapped_column(Text,default="")
    preferred_slot: Mapped[str] = mapped_column(String(300),default="")
    request_id: Mapped[str] = mapped_column(String(36),unique=True)
    payload_json: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime,default=datetime.utcnow)


class InterviewWorksheetRevision(Base):
    __tablename__ = "interview_worksheet_revisions"
    __table_args__ = (UniqueConstraint("interview_id","version",name="uq_interview_worksheet_version"),)
    id: Mapped[int] = mapped_column(Integer,primary_key=True)
    interview_id: Mapped[int] = mapped_column(ForeignKey("interviews.id"),index=True)
    version: Mapped[int] = mapped_column(Integer)
    questions_json: Mapped[str] = mapped_column(Text,default="[]")
    notes: Mapped[str] = mapped_column(Text,default="")
    author_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    author_name: Mapped[str] = mapped_column(String(120))
    request_id: Mapped[str] = mapped_column(String(36),unique=True)
    payload_json: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime,default=datetime.utcnow)


class InterviewRevision(Base):
    __tablename__ = "interview_revisions"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    interview_id: Mapped[int] = mapped_column(ForeignKey("interviews.id"), index=True)
    author_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    author_name: Mapped[str] = mapped_column(String(120))
    action: Mapped[str] = mapped_column(String(20))
    reason: Mapped[str] = mapped_column(Text)
    before_json: Mapped[str] = mapped_column(Text)
    after_json: Mapped[str] = mapped_column(Text)
    request_id: Mapped[str] = mapped_column(String(36), unique=True)
    payload_json: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class ApplicationMessage(Base):
    __tablename__ = "application_messages"
    __table_args__ = (UniqueConstraint("sender_id", "request_id", name="uq_message_sender_request"),)
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    application_id: Mapped[int] = mapped_column(ForeignKey("applications.id"), index=True)
    sender_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    sender_name: Mapped[str] = mapped_column(String(120))
    sender_role: Mapped[str] = mapped_column(String(20))
    body: Mapped[str] = mapped_column(Text)
    request_id: Mapped[str] = mapped_column(String(36))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class MessageRead(Base):
    __tablename__ = "message_reads"
    __table_args__ = (UniqueConstraint("message_id", "reader_id", name="uq_message_reader"),)
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    message_id: Mapped[int] = mapped_column(ForeignKey("application_messages.id"), index=True)
    reader_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    read_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class CandidateProfile(Base):
    __tablename__ = "candidate_profiles"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    candidate_user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), unique=True)
    data_json: Mapped[str] = mapped_column(Text)
    version: Mapped[int] = mapped_column(Integer, default=1)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class ProfileRevision(Base):
    __tablename__ = "profile_revisions"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    profile_id: Mapped[int] = mapped_column(ForeignKey("candidate_profiles.id"), index=True)
    author_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    request_id: Mapped[str] = mapped_column(String(36), unique=True)
    payload_json: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class SavedJob(Base):
    __tablename__ = "saved_jobs"
    __table_args__ = (UniqueConstraint("candidate_user_id", "job_id", name="uq_saved_candidate_job"),)
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    candidate_user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    job_id: Mapped[int] = mapped_column(ForeignKey("jobs.id"))
    snapshot_json: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    job: Mapped[Job | None] = relationship()


class ApplicationWithdrawal(Base):
    __tablename__ = "application_withdrawals"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    application_id: Mapped[int] = mapped_column(ForeignKey("applications.id"), unique=True)
    author_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    from_stage: Mapped[str] = mapped_column(String(40))
    reason: Mapped[str] = mapped_column(Text)
    request_id: Mapped[str] = mapped_column(String(36), unique=True)
    cancelled_interviews: Mapped[int] = mapped_column(Integer, default=0)
    cancelled_exams: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class Notification(Base):
    __tablename__ = "notifications"
    __table_args__ = (UniqueConstraint("user_id", "event_key", name="uq_notification_recipient_event"),
                      Index("ix_notifications_owner_read", "user_id", "read_at", "id"))
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    recipient_role: Mapped[str] = mapped_column(String(20))
    application_id: Mapped[int] = mapped_column(ForeignKey("applications.id"), index=True)
    event_key: Mapped[str] = mapped_column(String(160))
    kind: Mapped[str] = mapped_column(String(20))
    title: Mapped[str] = mapped_column(String(160))
    body: Mapped[str] = mapped_column(String(500))
    read_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
