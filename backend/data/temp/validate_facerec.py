import cv2
import pickle
import face_recognition
import os
import numpy as np

DB_FILE = "db/face_db.pkl"

def validate_student():

    if not os.path.exists(DB_FILE):
        print("Database not found!")
        return False, None, None

    with open(DB_FILE, "rb") as f:
        db = pickle.load(f)

    known_encodings = []
    known_ids = []

    # Flatten database
    for student_id, enc in db.items():

        if isinstance(enc, list):  # multiple encodings
            for e in enc:
                known_encodings.append(e)
                known_ids.append(student_id)
        else:  # single encoding
            known_encodings.append(enc)
            known_ids.append(student_id)

    cap = cv2.VideoCapture(0)

    print("Look at the camera...")

    ret, frame = cap.read()

    cap.release()
    cv2.destroyAllWindows()

    if not ret:
        print("Camera error")
        return False, None, None

    rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)

    faces = face_recognition.face_locations(rgb)

    if len(faces) == 0:
        print("No face detected")
        return False, None, None

    encoding = face_recognition.face_encodings(rgb, faces)[0]

    face_distances = face_recognition.face_distance(known_encodings, encoding)

    best_match_index = np.argmin(face_distances)
    best_distance = face_distances[best_match_index]

    print(f"Best distance: {best_distance:.3f}")

    THRESHOLD = 0.3

    if best_distance < THRESHOLD:

        student_id = known_ids[best_match_index]

        enroll, name = student_id.split("_", 1)

        print(f"Recognized: {name} ({enroll})")

        return True, enroll, name

    print("Face not recognized")

    return False, None, None


if __name__ == "__main__":
    validate_student()