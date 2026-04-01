"""
qr_routes.py  —  MongoDB Atlas version
────────────────────────────────────────────────────────────
Collections: "qr_sessions", "timetable"

Routes
──────
POST   /qr/generate                → teacher generates QR
GET    /qr/session                 → get active session
GET    /qr/session/{session_id}    → get specific session
DELETE /qr/session/{session_id}    → end session early
"""

import uuid, qrcode, base64, json, io
from datetime import datetime, timezone, timedelta

from fastapi import APIRouter, HTTPException
from backend.config.mongodb_config import db
from backend.models.schemas import (
    QRGenerateRequest,
    QRGenerateResponse,
    QRSessionResponse,
)

router = APIRouter(prefix="/qr", tags=["QR"])

qr_col        = db["qr_sessions"]
timetable_col = db["timetable"]


# ─────────────────────────────────────────────
# Helper: build base64 QR image
# ─────────────────────────────────────────────
def _make_qr_image(payload: dict) -> str:
    qr = qrcode.QRCode(
        version=1,
        error_correction=qrcode.constants.ERROR_CORRECT_H,
        box_size=8, border=3,
    )
    qr.add_data(json.dumps(payload))
    qr.make(fit=True)
    img    = qr.make_image(fill_color="black", back_color="white")
    buffer = io.BytesIO()
    img.save(buffer, format="PNG")
    buffer.seek(0)
    return f"data:image/png;base64,{base64.b64encode(buffer.read()).decode()}"


# ─────────────────────────────────────────────
# Helper: MongoDB doc → response dict
# ─────────────────────────────────────────────
def _doc_to_session(doc: dict) -> dict:
    return {
        "session_id": doc.get("_id",        ""),
        "faculty_id": doc.get("faculty_id", ""),
        "course_id":  doc.get("course_id",  ""),
        "subject":    doc.get("subject",    ""),
        "room":       doc.get("room",       ""),
        "duration":   doc.get("duration",   300),
        "active":     doc.get("active",     False),
        "created_at": doc.get("created_at", ""),
        "expires_at": doc.get("expires_at", ""),
        "scan_count": doc.get("scan_count", 0),
    }


# ─────────────────────────────────────────────
# Helper: fetch lecture info from timetable
# ─────────────────────────────────────────────
def _get_lecture_info(faculty_id: str, course_id: str) -> dict:
    try:
        doc = timetable_col.find_one({
            "teacher_id":  faculty_id,
            "course_code": course_id
        })
        if doc:
            return {
                "subject":     doc.get("subject",     course_id),
                "room":        doc.get("room",        ""),
                "course_code": doc.get("course_code", course_id),
                "topic":       doc.get("topic",       ""),
                "type":        doc.get("type",        "offline"),
                "lecture_id":  str(doc.get("_id",     "")),
            }
    except Exception as e:
        print(f"[qr_routes] timetable lookup failed: {e}")

    return {
        "subject": course_id, "room": "", "course_code": course_id,
        "topic": "", "type": "offline", "lecture_id": "",
    }


# ─────────────────────────────────────────────
# POST /qr/generate
# ─────────────────────────────────────────────
@router.post("/generate", response_model=QRGenerateResponse, status_code=201)
async def generate_qr(body: QRGenerateRequest):
    try:
        lecture = _get_lecture_info(body.faculty_id, body.course_id)
        subject = lecture["subject"] or body.subject or body.course_id
        room    = lecture["room"]    or body.room    or ""

        # Deactivate existing active sessions for this faculty
        qr_col.update_many(
            {"faculty_id": body.faculty_id, "active": True},
            {"$set": {"active": False}}
        )

        session_id   = str(uuid.uuid4())[:8]
        now          = datetime.now(timezone.utc)
        expires_at   = now + timedelta(seconds=body.duration)
        ist_offset   = timedelta(hours=5, minutes=30)
        datetime_ist = (now + ist_offset).strftime("%Y-%m-%dT%H:%M:%S+05:30")

        qr_payload = {
            "session_id": session_id,
            "faculty_id": body.faculty_id,
            "course_id":  body.course_id,
            "datetime":   datetime_ist,
        }

        session_data = {
            "_id":         session_id,   # use session_id as _id for easy lookup
            "session_id":  session_id,
            "faculty_id":  body.faculty_id,
            "course_id":   body.course_id,
            "subject":     subject,
            "room":        room,
            "course_code": lecture["course_code"],
            "topic":       lecture["topic"],
            "type":        lecture["type"],
            "lecture_id":  lecture["lecture_id"],
            "duration":    body.duration,
            "active":      True,
            "created_at":  now.isoformat(),
            "expires_at":  expires_at.isoformat(),
            "scan_count":  0,
            "qr_payload":  qr_payload,
        }

        qr_col.insert_one(session_data)
        qr_image = _make_qr_image(qr_payload)

        return {
            "session_id": session_id,
            "qr_image":   qr_image,
            "expires_at": expires_at.isoformat(),
            "duration":   body.duration,
        }

    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ─────────────────────────────────────────────
# GET /qr/session
# ─────────────────────────────────────────────
@router.get("/session", response_model=QRSessionResponse)
async def get_active_session(faculty_id: str = None):
    try:
        query = {"active": True}
        if faculty_id:
            query["faculty_id"] = faculty_id

        doc = qr_col.find_one(query, sort=[("created_at", -1)])

        if not doc:
            return {
                "active": False, "session_id": "", "faculty_id": "",
                "course_id": "", "subject": "", "room": "",
                "duration": 0, "created_at": "", "expires_at": "", "scan_count": 0,
            }

        session = _doc_to_session(doc)

        # Auto-expire check
        if session["active"]:
            expires_at = datetime.fromisoformat(session["expires_at"])
            if datetime.now(timezone.utc) > expires_at:
                qr_col.update_one({"_id": doc["_id"]}, {"$set": {"active": False}})
                session["active"] = False

        return session

    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ─────────────────────────────────────────────
# GET /qr/session/{session_id}
# ─────────────────────────────────────────────
@router.get("/session/{session_id}", response_model=QRSessionResponse)
async def get_session_by_id(session_id: str):
    try:
        doc = qr_col.find_one({"_id": session_id})
        if not doc:
            raise HTTPException(status_code=404, detail="Session not found")

        session = _doc_to_session(doc)

        if session["active"]:
            expires_at = datetime.fromisoformat(session["expires_at"])
            if datetime.now(timezone.utc) > expires_at:
                qr_col.update_one({"_id": session_id}, {"$set": {"active": False}})
                session["active"] = False

        return session

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ─────────────────────────────────────────────
# DELETE /qr/session/{session_id}
# ─────────────────────────────────────────────
@router.delete("/session/{session_id}")
async def end_session(session_id: str):
    try:
        result = qr_col.update_one(
            {"_id": session_id},
            {"$set": {"active": False}}
        )
        if result.matched_count == 0:
            raise HTTPException(status_code=404, detail="Session not found")
        return {"message": "Session ended", "session_id": session_id}

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))