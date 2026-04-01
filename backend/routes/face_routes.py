from fastapi import APIRouter
from pydantic import BaseModel
from typing import List

from backend.services.face_service import register_student_face, validate_student_face

router = APIRouter(prefix="/face", tags=["Face Recognition"])


class FaceRegisterRequest(BaseModel):
    name: str
    enrollment: str
    email: str
    password: str
    courses: List[str] = []
    image: str


class FaceVerifyRequest(BaseModel):
    image: str


@router.post("/register")
def register_face(data: FaceRegisterRequest):
    return register_student_face(
        data.name, data.enrollment, data.email,
        data.password, data.courses, data.image
    )


@router.post("/verify")
def verify_face(data: FaceVerifyRequest):
    return validate_student_face(data.image)