"""
attendance_service.py  —  Fixed version
  - mark_attendance returns  success: True  so attendance_routes.py
    gate  `if not result.get("success")`  works correctly.
  - start_attendance accepts empty image_base64 (QR-only fallback).
  - Face verify result merged into final response.
"""
from datetime import datetime
from backend.config.mongodb_config import attendance_col
from backend.services.face_service import validate_student_face


# -----------------------------
# MARK ATTENDANCE
# -----------------------------
def mark_attendance(student_id, name, session_id, course_id):

    # Check if already marked
    existing = attendance_col.find_one({
        "session_id": session_id,
        "student_id": student_id
    })

    if existing:
        return {"success": True, "message": "Attendance already marked", "already_marked": True}

    attendance_col.insert_one({
        "student_id": student_id,
        "name":       name,
        "course_id":  course_id,
        "session_id": session_id,
        "status":     "present",
        "timestamp":  datetime.now()
    })

    return {
        "success":    True,          # attendance_routes checks result.get("success")
        "message":    "Attendance marked successfully",
        "student_id": student_id,
        "name":       name,
    }


# ------------------------------------------------------------------
# START ATTENDANCE
# image_base64: face image captured in QRScannerPanel (step 4).
# If image is empty string, skips face verify (QR-only fallback).
# ------------------------------------------------------------------
def start_attendance(session_id, course_id, image_base64: str):

    # ── QR-only fallback: no image provided ──
    if not image_base64:
        return {
            "success":  True,
            "verified": False,
            "message":  "No face image — attendance accepted via QR",
            "student_id": None,
            "name":       None,
        }

    # ── Face verification ──
    result = validate_student_face(image_base64)

    if not result.get("verified"):
        return {
            "success":  False,
            "error":    result.get("error", "Face verification failed"),
            "verified": False,
        }

    student_id      = result["student_id"]
    name            = result["name"]
    student_courses = result.get("courses", [])

    # ── Enrollment check (only if student has courses registered) ──
    if course_id and student_courses and course_id not in student_courses:
        return {
            "success":  False,
            "error":    f"Student {name} is not enrolled in course {course_id}",
            "verified": True,
            "enrolled": False,
        }

    att_result = mark_attendance(student_id, name, session_id, course_id)
    att_result["verified"]   = True
    att_result["confidence"] = result.get("confidence", 0)
    return att_result