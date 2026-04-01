"""
timetable_routes.py  —  MongoDB Atlas version
────────────────────────────────────────────────────────────
Collection: "timetable"

Routes
──────
GET    /timetable?teacher_id=T001   → all lectures for a teacher
POST   /timetable                   → add a new lecture
PUT    /timetable/{lecture_id}      → edit an existing lecture
DELETE /timetable/{lecture_id}      → remove a lecture
"""

from bson import ObjectId
from fastapi import APIRouter, HTTPException
from backend.config.mongodb_config import timetable_col
from backend.models.schemas import (
    LectureCreateRequest,
    LectureUpdateRequest,
    LectureResponse,
)

router = APIRouter(prefix="/timetable", tags=["Timetable"])


# ─────────────────────────────────────────────
# Helper: MongoDB doc → LectureResponse dict
# ─────────────────────────────────────────────
def _doc_to_lecture(doc: dict) -> dict:
    return {
        "lecture_id":  str(doc.get("_id", "")),
        "teacher_id":  doc.get("teacher_id",  ""),
        "subject":     doc.get("subject",     ""),
        "course_code": doc.get("course_code", ""),
        "day":         doc.get("day",         ""),
        "time":        doc.get("time",        ""),
        "room":        doc.get("room",        ""),
        "type":        doc.get("type",        "offline"),
        "duration":    doc.get("duration",    60),
        "topic":       doc.get("topic",       ""),
    }


# ─────────────────────────────────────────────
# GET  /timetable?teacher_id=T001
# ─────────────────────────────────────────────
@router.get("", response_model=list[LectureResponse])
def get_timetable(teacher_id: str):
    """Return all lecture slots for a given teacher."""
    try:
        docs = timetable_col.find({"teacher_id": teacher_id})
        return [_doc_to_lecture(d) for d in docs]
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ─────────────────────────────────────────────
# POST  /timetable
# ─────────────────────────────────────────────
@router.post("", response_model=LectureResponse, status_code=201)
def add_lecture(body: LectureCreateRequest):
    try:
        data = body.dict()
        result = timetable_col.insert_one(data)
        data["_id"] = result.inserted_id
        return _doc_to_lecture(data)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ─────────────────────────────────────────────
# PUT  /timetable/{lecture_id}
# ─────────────────────────────────────────────
@router.put("/{lecture_id}", response_model=LectureResponse)
def update_lecture(lecture_id: str, body: LectureUpdateRequest):
    try:
        updates = {k: v for k, v in body.dict().items() if v is not None}
        result = timetable_col.find_one_and_update(
            {"_id": ObjectId(lecture_id)},
            {"$set": updates},
            return_document=True   # returns updated doc
        )
        if not result:
            raise HTTPException(status_code=404, detail="Lecture not found")
        return _doc_to_lecture(result)
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ─────────────────────────────────────────────
# DELETE  /timetable/{lecture_id}
# ─────────────────────────────────────────────
@router.delete("/{lecture_id}")
def delete_lecture(lecture_id: str):
    try:
        result = timetable_col.delete_one({"_id": ObjectId(lecture_id)})
        if result.deleted_count == 0:
            raise HTTPException(status_code=404, detail="Lecture not found")
        return {"message": "Lecture deleted", "lecture_id": lecture_id}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))