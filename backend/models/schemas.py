from pydantic import BaseModel
from typing import List, Optional


# -----------------------------
# AUTH MODELS
# -----------------------------
class RegisterRequest(BaseModel):
    name: str
    enrollment: str
    email: str
    password: str
    role: str = "student"


class LoginRequest(BaseModel):
    enrollment: str
    password: str


# -----------------------------
# FACE REGISTRATION
# -----------------------------
class FaceRegisterRequest(BaseModel):
    name: str
    enrollment: str
    email: str
    password: str
    courses: List[str]
    image: str


# -----------------------------
# FACE VERIFICATION
# -----------------------------
class FaceVerifyRequest(BaseModel):
    image: str


# -----------------------------
# ATTENDANCE
# -----------------------------
class AttendanceRequest(BaseModel):
    session_id: str
    course_id:  str
    image:      str             # BUG-06 FIX: base64 image for face verification
    # QR fields — optional so existing callers are not broken
    enrollment: Optional[str] = ""
    name:       Optional[str] = ""
    faculty_id: Optional[str] = ""


# -----------------------------
# USER RESPONSE
# -----------------------------
class UserResponse(BaseModel):
    name: str
    email: str
    enrollment: str
    role: str


# -----------------------------
# FACE VERIFY RESPONSE
# -----------------------------
class FaceVerifyResponse(BaseModel):
    verified: bool
    student_id: Optional[str] = None
    name:       Optional[str] = None
    courses:    Optional[List[str]] = None


# ─────────────────────────────
# TIMETABLE — LECTURE
# ─────────────────────────────
class LectureCreateRequest(BaseModel):
    teacher_id:  str
    subject:     str
    course_code: str
    day:         str
    time:        str
    room:        str
    type:        str = "offline"
    duration:    int = 60
    topic:       Optional[str] = ""


class LectureUpdateRequest(BaseModel):
    subject:     Optional[str] = None
    course_code: Optional[str] = None
    day:         Optional[str] = None
    time:        Optional[str] = None
    room:        Optional[str] = None
    type:        Optional[str] = None
    duration:    Optional[int] = None
    topic:       Optional[str] = None


class LectureResponse(BaseModel):
    lecture_id:  str
    teacher_id:  str
    subject:     str
    course_code: str
    day:         str
    time:        str
    room:        str
    type:        str
    duration:    int
    topic:       Optional[str] = ""


# ─────────────────────────────
# QR SESSION
# ─────────────────────────────

class QRGenerateRequest(BaseModel):
    """
    Frontend sends these — backend generates session_id + datetime.
    """
    faculty_id: str
    course_id:  str
    subject:    Optional[str] = ""    # display name, falls back to course_id
    room:       Optional[str] = ""
    duration:   Optional[int] = 300   # seconds, default 5 min


class QRGenerateResponse(BaseModel):
    session_id: str
    qr_image:   str                   # data:image/png;base64,...
    expires_at: str
    duration:   int


class QRSessionResponse(BaseModel):
    session_id: str
    faculty_id: str
    course_id:  str
    subject:    str
    room:       str
    duration:   int
    active:     bool
    created_at: str
    expires_at: str
    scan_count: int


# ─────────────────────────────
# ATTENDANCE RECORDS
# ─────────────────────────────

class AttendanceRecord(BaseModel):
    """Returned by GET /attendance/session/{id} and GET /attendance/student/{enrollment}"""
    attendance_id: str
    session_id:    str
    faculty_id:    str
    course_id:     str
    subject:       str
    enrollment:    str
    name:          str
    time:          str