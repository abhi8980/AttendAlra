import bcrypt
from backend.config.mongodb_config import students_col


# -----------------------------
# REGISTER USER
# BUG-03 FIX: Password is hashed ONLY here.
# face_service.register_student_face() no longer touches passwords.
# -----------------------------
def register_user(name, enrollment, email, password, role="student"):

    # Check if student already exists
    existing = students_col.find_one({"_id": enrollment})
    if existing:
        return {"error": "User already exists"}

    password_hash = bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()

    students_col.insert_one({
        "_id": enrollment,          # enrollment number as document ID
        "name": name,
        "email": email,
        "password_hash": password_hash,
        "role": role,
        "face_encodings_flat": [],  # flat list of N*128 floats
        "face_encodings_count": 0,
        "face_registered": False,
        "courses": []
    })

    return {
        "success": True,
        "message": "User registered successfully",
        "enrollment": enrollment
    }


# -----------------------------
# LOGIN USER
# BUG-04 FIX: Response now includes enrollment at top level
# AND nested under user so both old and new frontend code works.
# BUG-05 / BUG-11 FIX: Added role parameter so teacher login
# can be validated against the correct role.
# -----------------------------
def login_user(enrollment, password, expected_role=None):

    data = students_col.find_one({"_id": enrollment})

    if not data:
        return {"error": "User not found"}

    if not bcrypt.checkpw(password.encode(), data["password_hash"].encode()):
        return {"error": "Invalid password"}

    user_role = data.get("role", "student")

    # BUG-05 FIX: Reject if role doesn't match the login portal used
    if expected_role and user_role != expected_role:
        return {"error": f"This account is not a {expected_role} account"}

    return {
        "success": True,
        "message": "Login successful",
        # BUG-04 FIX: enrollment at top level for frontend compatibility
        "enrollment": enrollment,
        "student_id": enrollment,
        "user": {
            "name": data["name"],
            "email": data["email"],
            "enrollment": enrollment,
            "role": user_role,
            "face_registered": data.get("face_registered", False)
        }
    }