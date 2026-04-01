import cv2
import os
import pickle
import face_recognition

DB_FILE = "db/face_db.pkl"

def register_student():

    name = input("Enter Student Name: ").strip().replace(" ", "_")
    enroll = input("Enter Enrollment Number: ").strip()

    student_id = f"{enroll}_{name}"

    os.makedirs("db", exist_ok=True)

    cap = cv2.VideoCapture(0)

    print("\nPress 's' to capture photo")

    while True:

        ret, frame = cap.read()

        if not ret:
            print("Camera error")
            break

        cv2.imshow("Registration - Press S", frame)

        key = cv2.waitKey(1) & 0xFF

        if key == ord('s'):

            rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)

            faces = face_recognition.face_locations(rgb)

            if len(faces) == 0:
                print("No face detected!")
                continue

            encoding = face_recognition.face_encodings(rgb, faces)[0]

            # Load existing DB
            if os.path.exists(DB_FILE):
                with open(DB_FILE, "rb") as f:
                    db = pickle.load(f)
            else:
                db = {}

            db[student_id] = encoding

            with open(DB_FILE, "wb") as f:
                pickle.dump(db, f)

            print(f"Student {student_id} registered successfully!")

            break

        if key == ord('q'):
            print("Registration cancelled")
            break

    cap.release()
    cv2.destroyAllWindows()


if __name__ == "__main__":
    register_student()