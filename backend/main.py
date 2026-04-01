from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

# Import routers
from backend.routes.auth_routes        import router as auth_router
from backend.routes.face_routes        import router as face_router
from backend.routes.attendance_routes  import router as attendance_router
from backend.routes.timetable_routes   import router as timetable_router
from backend.routes.qr_routes          import router as qr_router

app = FastAPI(
    title="Smart Attendance System",
    description="QR + Face Recognition + WiFi Fencing Attendance System",
    version="1.0"
)

# -----------------------------
# CORS (for React frontend)
# -----------------------------
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# -----------------------------
# REGISTER ROUTES
# -----------------------------
app.include_router(auth_router)
app.include_router(face_router)
app.include_router(attendance_router)
app.include_router(timetable_router)
app.include_router(qr_router)

# -----------------------------
# ROOT API
# -----------------------------
@app.get("/")
def root():
    return {"message": "Smart Attendance System API Running 🚀"}


# -----------------------------
# HEALTH CHECK
# -----------------------------
@app.get("/health")
def health():
    return {"status": "API working"}