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

    # Load existing database
    if os.path.exists(DB_FILE):
        with open(DB_FILE, "rb") as f:
            db = pickle.load(f)
    else:
        db = {}

    if student_id not in db:
        db[student_id] = []

    cap = cv2.VideoCapture(0)

    print("\nPress 's' to capture face samples")
    print("Press 'q' to finish registration")

    sample_count = 0

    while True:

        ret, frame = cap.read()

        if not ret:
            print("Camera error")
            break

        cv2.imshow("Registration", frame)

        key = cv2.waitKey(1) & 0xFF

        # Capture face
        if key == ord('s'):

            rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)

            faces = face_recognition.face_locations(rgb)

            if len(faces) == 0:
                print("No face detected!")
                continue

            encoding = face_recognition.face_encodings(rgb, faces)[0]

            db[student_id].append(encoding)

            sample_count += 1

            print(f"Captured sample {sample_count}")

        # Finish registration
        elif key == ord('q'):
            break

    cap.release()
    cv2.destroyAllWindows()

    # Save database
    with open(DB_FILE, "wb") as f:
        pickle.dump(db, f)

    print(f"\nRegistration complete! {sample_count} samples saved.")


if __name__ == "__main__":
    register_student()