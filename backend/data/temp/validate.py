import cv2
from deepface import DeepFace
import os
import time

DB_PATH = "db/faces"

def validate_student():

    name = input("Enter Student Name: ").strip().replace(" ", "_")
    enroll = input("Enter Enrollment Number: ").strip()

    file_name = f"{enroll}_{name}.jpg"
    target_img = os.path.join(DB_PATH, file_name)

    if not os.path.exists(target_img):
        print("Student not registered!")
        return False, None, None

    cap = cv2.VideoCapture(0)

    print("\nLook at the camera...")

    time.sleep(1)

    frames = []

    for i in range(5):
        ret, frame = cap.read()
        if ret:
            frames.append(frame)
        time.sleep(0.1)

    cap.release()
    cv2.destroyAllWindows()

    if not frames:
        print("Camera error")
        return False, None, None

    for frame in frames:
        try:
            result = DeepFace.verify(
                img1_path=frame,
                img2_path=target_img,
                model_name="VGG-Face",
                detector_backend="opencv",
                distance_metric="cosine",
                enforce_detection=True
            )

            distance = result["distance"]

            if result["verified"] and distance < 0.30:
                print(f"Match Found (distance={distance:.2f})")
                return True, enroll, name

        except:
            continue

    print("Face not verified")
    return False, None, None


if __name__ == "__main__":
    validate_student()