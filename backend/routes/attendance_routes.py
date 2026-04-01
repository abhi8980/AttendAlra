"""
attendance_routes.py  —  MongoDB Atlas version
"""

from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter
from pydantic import BaseModel

from backend.services.attendance_service import start_attendance
from backend.config.mongodb_config import attendance_col, db

router = APIRouter(prefix="/attendance", tags=["Attendance"])

QR_COLLECTION = "qr_sessions"


# ─────────────────────────────────────────────
# Request model
# ─────────────────────────────────────────────
class AttendanceRequest(BaseModel):
    session_id: str
    course_id:  str
    image:      str             # base64-encoded JPEG/PNG from React webcam
    enrollment: Optional[str] = ""
    name:       Optional[str] = ""
    faculty_id: Optional[str] = ""


# ─────────────────────────────────────────────
# POST /attendance/mark
# ─────────────────────────────────────────────
@router.post("/mark")
def mark_attendance_api(data: AttendanceRequest):

    # ── Face verification ──
    result = start_attendance(data.session_id, data.course_id, data.image)

    if not result.get("success", False):
        return result

    # ── Duplicate check ──
    if data.enrollment:
        already = attendance_col.find_one({
            "session_id": data.session_id,
            "enrollment": data.enrollment
        })
        if already:
            return {"success": False, "message": "Attendance already marked for this session"}

    # ── Fetch session doc + increment scan_count ──
    qr_col  = db["qr_sessions"]
    session = qr_col.find_one({"_id": data.session_id})
    subject = ""
    if session:
        subject = session.get("subject", "")
        qr_col.update_one(
            {"_id": data.session_id},
            {"$inc": {"scan_count": 1}}
        )

    # ── Write attendance record ──
    attendance_col.insert_one({
        "session_id": data.session_id,
        "course_id":  data.course_id,
        "faculty_id": data.faculty_id or "",
        "subject":    subject,
        "enrollment": data.enrollment or "",
        "name":       data.name       or "",
        "time":       datetime.now(timezone.utc).isoformat(),
    })

    return result


# ─────────────────────────────────────────────
# GET /attendance/session/{session_id}
# ─────────────────────────────────────────────
@router.get("/session/{session_id}")
def get_attendance_by_session(session_id: str):
    docs = attendance_col.find({"session_id": session_id})
    return [
        {
            "attendance_id": str(d.get("_id", "")),
            "session_id":    d.get("session_id",  ""),
            "course_id":     d.get("course_id",   ""),
            "faculty_id":    d.get("faculty_id",  ""),
            "subject":       d.get("subject",     ""),
            "enrollment":    d.get("enrollment",  ""),
            "name":          d.get("name",        ""),
            "time":          d.get("time",        ""),
        }
        for d in docs
    ]


# ─────────────────────────────────────────────
# GET /attendance/student/{enrollment}
# ─────────────────────────────────────────────
@router.get("/student/{enrollment}")
def get_attendance_by_student(enrollment: str):
    docs = attendance_col.find({"enrollment": enrollment})
    return [
        {
            "attendance_id": str(d.get("_id", "")),
            "session_id":    d.get("session_id",  ""),
            "course_id":     d.get("course_id",   ""),
            "faculty_id":    d.get("faculty_id",  ""),
            "subject":       d.get("subject",     ""),
            "enrollment":    d.get("enrollment",  ""),
            "name":          d.get("name",        ""),
            "time":          d.get("time",        ""),
        }
        for d in docs
    ]