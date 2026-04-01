import cv2
import base64
import numpy as np
import face_recognition

from backend.config.mongodb_config import students_col


# -----------------------------
# FACE REGISTRATION (React image)
# -----------------------------
def register_student_face(name, enroll, email, password, courses, image_base64):
    try:
        # Decode base64 image from React
        image_bytes = base64.b64decode(image_base64.split(",")[1])
        nparr = np.frombuffer(image_bytes, np.uint8)
        frame = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
        rgb_frame = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)

        face_locations = face_recognition.face_locations(rgb_frame)

        if len(face_locations) == 0:
            return {"error": "No face detected"}

        face_encoding = face_recognition.face_encodings(rgb_frame, face_locations)[0]

        # Verify the student document exists before updating
        doc = students_col.find_one({"_id": enroll})

        if not doc:
            return {"error": "Student not registered. Please complete auth registration first."}

        # ─────────────────────────────────────────────────────────────
        # Store all pose encodings as a single FLAT 1D list by
        # concatenating each 128-float encoding.
        # At match time, we slice it back into 128-float chunks.
        # ─────────────────────────────────────────────────────────────
        existing_flat = doc.get("face_encodings_flat", [])

        # Plain list concatenation
        new_flat = existing_flat + face_encoding.tolist()

        students_col.update_one(
            {"_id": enroll},
            {"$set": {
                "courses": courses,
                "face_encodings_flat": new_flat,          # flat 1D list of N*128 floats
                "face_encodings_count": len(new_flat) // 128,
                "face_registered": True
            }}
        )

        return {
            "message": "Face registered successfully",
            "poses_saved": len(new_flat) // 128
        }

    except Exception as e:
        return {"error": str(e)}


# -----------------------------
# LOAD ALL STUDENTS
# -----------------------------
def load_student_encodings():
    students = students_col.find({})

    encodings = []
    ids = []
    names = []
    courses_list = []

    for data in students:
        flat = data.get("face_encodings_flat")

        # Backwards compat: old single face_encoding field (128-float list)
        if not flat:
            old = data.get("face_encoding")
            if old and len(old) == 128:
                flat = old
            else:
                continue

        # Slice flat list into 128-float chunks — one per registered pose
        n = len(flat) // 128
        for i in range(n):
            chunk = flat[i * 128: (i + 1) * 128]
            encodings.append(np.array(chunk))
            ids.append(data["_id"])
            names.append(data["name"])
            courses_list.append(data.get("courses", []))

    return encodings, ids, names, courses_list


# -----------------------------
# FACE VALIDATION
# -----------------------------
def validate_student_face(image_base64: str):
    try:
        image_bytes = base64.b64decode(image_base64.split(",")[1])
        nparr = np.frombuffer(image_bytes, np.uint8)
        frame = cv2.imdecode(nparr, cv2.IMREAD_COLOR)

        if frame is None:
            return {"verified": False, "error": "Invalid image data"}

        rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
        face_locations = face_recognition.face_locations(rgb)

        if len(face_locations) == 0:
            return {"verified": False, "error": "No face detected in image"}

        encoding = face_recognition.face_encodings(rgb, face_locations)[0]

        known_encodings, ids, names, courses = load_student_encodings()

        if len(known_encodings) == 0:
            return {"verified": False, "error": "No students registered"}

        distances = face_recognition.face_distance(known_encodings, encoding)
        best_match_index = int(np.argmin(distances))
        best_distance = distances[best_match_index]

        THRESHOLD = 0.35

        if best_distance < THRESHOLD:
            return {
                "verified": True,
                "student_id": ids[best_match_index],
                "name": names[best_match_index],
                "courses": courses[best_match_index],
                "confidence": round(float(1 - best_distance), 3)
            }

        return {"verified": False, "error": "Face not recognised"}

    except Exception as e:
        return {"verified": False, "error": str(e)}