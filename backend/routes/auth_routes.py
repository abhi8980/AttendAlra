from fastapi import APIRouter
from pydantic import BaseModel
from typing import Optional

from backend.services.auth_service import register_user, login_user

router = APIRouter(prefix="/auth", tags=["Authentication"])


class RegisterRequest(BaseModel):
    name: str
    enrollment: str
    email: str
    password: str
    role: str = "student"


class LoginRequest(BaseModel):
    enrollment: str
    password: str
    role: Optional[str] = None


@router.post("/register")
def register(data: RegisterRequest):
    return register_user(data.name, data.enrollment, data.email, data.password, data.role)


@router.post("/login")
def login(data: LoginRequest):
    return login_user(data.enrollment, data.password, expected_role=data.role)