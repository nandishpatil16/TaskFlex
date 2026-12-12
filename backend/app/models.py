"""Pydantic schemas for NexaCore Command API."""

import re
from typing import Annotated, Literal, Optional
from pydantic import AfterValidator, BaseModel, Field


def _validate_email(v: str) -> str:
    cleaned = v.strip().lower()
    if not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", cleaned):
        raise ValueError("Invalid email address format")
    return cleaned


EmailStr = Annotated[str, AfterValidator(_validate_email)]


UserRole = Literal["manager", "employee"]
AvailabilityStatus = Literal["available", "focus", "busy", "in_meeting"]
PriorityLevel = Literal["low", "medium", "high", "critical"]
TaskStatus = Literal["todo", "in_progress", "review", "blocked", "done"]
ReportStatus = Literal["pending_review", "reviewed", "needs_revision"]
ReportCategory = Literal["progress", "blocker", "qa_signoff", "release", "general"]


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=4)
    portal: UserRole


class RegisterEmployeeRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6)
    displayName: str = Field(min_length=2, max_length=80)
    inviteCode: str = Field(min_length=3, max_length=64)
    jobTitle: Optional[str] = None
    team: Optional[str] = None
    skills: Optional[list[str]] = None
    phone: Optional[str] = None
    location: Optional[str] = None


class OpenRegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6)
    displayName: str = Field(min_length=2, max_length=80)
    portal: UserRole = "employee"
    jobTitle: Optional[str] = None
    team: Optional[str] = None
    skills: list[str] = Field(default_factory=list)
    phone: Optional[str] = None
    location: Optional[str] = None


class AvailabilityUpdate(BaseModel):
    availabilityStatus: AvailabilityStatus


class ProfileUpdate(BaseModel):
    jobTitle: Optional[str] = None
    team: Optional[str] = None
    skills: Optional[list[str]] = None
    phone: Optional[str] = None
    location: Optional[str] = None
    timezone: Optional[str] = None
    bio: Optional[str] = None
    availabilityStatus: Optional[AvailabilityStatus] = None


class InviteCreateRequest(BaseModel):
    email: EmailStr
    displayName: str = Field(min_length=2, max_length=80)
    jobTitle: str = "Software Engineer"
    team: str = "Core Engineering"
    skills: list[str] = Field(default_factory=list)
    timezone: str = "UTC"


class WorkflowPreviewRequest(BaseModel):
    title: str = Field(min_length=3, max_length=140)
    description: str = Field(default="", max_length=2000)
    category: Optional[str] = None
    priority: PriorityLevel = "high"
    startDate: Optional[str] = None
    deadline: str
    requiredSkills: list[str] = Field(default_factory=list)


class SubtaskDraft(BaseModel):
    title: str = Field(min_length=2, max_length=160)
    description: str = ""
    stage: str = "Engineering"
    priority: PriorityLevel = "medium"
    assigneeId: str
    dueDate: str
    requiredSkills: list[str] = Field(default_factory=list)
    estimatedHours: int = Field(default=8, ge=1, le=200)


class ProjectCreateRequest(BaseModel):
    title: str = Field(min_length=3, max_length=140)
    description: str = Field(default="", max_length=2000)
    category: Optional[str] = None
    priority: PriorityLevel = "high"
    startDate: Optional[str] = None
    deadline: str
    requiredSkills: list[str] = Field(default_factory=list)
    autoDivide: bool = True
    tasks: Optional[list[SubtaskDraft]] = None


class TaskCreateRequest(BaseModel):
    projectId: str
    title: str = Field(min_length=2, max_length=160)
    description: str = ""
    stage: str = "Engineering"
    priority: PriorityLevel = "medium"
    assigneeId: str
    dueDate: str
    requiredSkills: list[str] = Field(default_factory=list)
    estimatedHours: int = Field(default=6, ge=1, le=200)


class TaskUpdateRequest(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    status: Optional[TaskStatus] = None
    progress: Optional[int] = Field(default=None, ge=0, le=100)
    priority: Optional[PriorityLevel] = None
    assigneeId: Optional[str] = None
    dueDate: Optional[str] = None
    comment: Optional[str] = None


class MeetingCreateRequest(BaseModel):
    title: str = Field(min_length=3, max_length=140)
    agenda: str = ""
    scheduledAt: str
    location: str = Field(min_length=2, max_length=160)
    attendeeIds: list[str] = Field(default_factory=list)
    notifyImmediately: bool = True


class UrgentHallMeetingRequest(BaseModel):
    hall: str = Field(default="Main Conference Hall A", min_length=2, max_length=120)
    topic: str = Field(default="Urgent Team Alignment & Project Sync", min_length=2, max_length=160)
    minutesUntilStart: int = Field(default=10, ge=1, le=60)
    attendeeIds: list[str] = Field(default_factory=list)


class MeetingAckRequest(BaseModel):
    status: Literal["on_my_way", "joined", "cannot_attend"] = "on_my_way"
    note: str = ""


class ReportCreateRequest(BaseModel):
    title: str = Field(min_length=3, max_length=160)
    category: ReportCategory = "progress"
    content: str = Field(min_length=5, max_length=5000)
    projectId: Optional[str] = None
    taskId: Optional[str] = None
    attachmentName: Optional[str] = None


class ReportReviewRequest(BaseModel):
    status: Literal["reviewed", "needs_revision"]
    feedback: str = Field(default="", max_length=2000)


class DirectMessageRequest(BaseModel):
    recipientId: str
    subject: str = Field(default="Direct Ping", max_length=120)
    message: str = Field(min_length=1, max_length=2000)
    urgent: bool = False
