import cv2
import os
import bcrypt
import face_recognition
from firebase_config import db

IMAGE_FOLDER = "student_images"
os.makedirs(IMAGE_FOLDER, exist_ok=True)


def register_student():

    name = input("Enter Student Name: ").strip()
    enroll = input("Enter Enrollment Number: ").strip()
    email = input("Enter Email: ").strip()

    password = input("Enter Password: ").strip()
    password_hash = bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()

    courses_input = input("Enter Courses (comma separated e.g CS101,CS102): ")
    courses = [c.strip() for c in courses_input.split(",")]

    cap = cv2.VideoCapture(0)

    print("\nPress 's' to capture photo")

    while True:

        ret, frame = cap.read()

        if not ret:
            print("Camera error")
            break

        cv2.imshow("Registration", frame)

        key = cv2.waitKey(1) & 0xFF

        if key == ord('s'):

            image_path = f"{IMAGE_FOLDER}/{enroll}.jpg"
            cv2.imwrite(image_path, frame)

            # Convert image for face recognition
            rgb_frame = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)

            face_locations = face_recognition.face_locations(rgb_frame)

            if len(face_locations) == 0:
                print("No face detected. Try again.")
                continue

            # Generate encoding
            face_encoding = face_recognition.face_encodings(rgb_frame, face_locations)[0]

            # Convert numpy array to list for Firebase
            encoding_list = face_encoding.tolist()

            # Save to Firebase
            db.collection("students").document(enroll).set({
                "name": name,
                "email": email,
                "password_hash": password_hash,
                "courses": courses,
                "face_encoding": encoding_list,
                "image_path": image_path
            })

            print("Student registered successfully!")

            break

        if key == ord('q'):
            break

    cap.release()
    cv2.destroyAllWindows()


if __name__ == "__main__":
    register_student()