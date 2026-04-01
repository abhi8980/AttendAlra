import cv2
import face_recognition
import numpy as np
from firebase_config import db
from imutils import face_utils
import dlib
from scipy.spatial import distance as dist


# Eye aspect ratio calculation
def eye_aspect_ratio(eye):
    A = dist.euclidean(eye[1], eye[5])
    B = dist.euclidean(eye[2], eye[4])
    C = dist.euclidean(eye[0], eye[3])
    ear = (A + B) / (2.0 * C)
    return ear


def validate_student():

    cap = cv2.VideoCapture(0)

    detector = dlib.get_frontal_face_detector()
    predictor = dlib.shape_predictor(
        "backend/shape_predictor_68_face_landmarks/shape_predictor_68_face_landmarks.dat"
    )

    EYE_AR_THRESH = 0.25
    EYE_AR_CONSEC_FRAMES = 2

    blink_counter = 0
    live_confirmed = False

    print("Blink your eyes to verify liveliness...")

    while True:

        ret, frame = cap.read()

        if not ret:
            print("Camera error")
            cap.release()
            return False, None, None

        gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)

        rects = detector(gray, 0)

        for rect in rects:

            shape = predictor(gray, rect)
            shape = face_utils.shape_to_np(shape)

            leftEye = shape[36:42]
            rightEye = shape[42:48]

            leftEAR = eye_aspect_ratio(leftEye)
            rightEAR = eye_aspect_ratio(rightEye)

            ear = (leftEAR + rightEAR) / 2.0

            if ear < EYE_AR_THRESH:
                blink_counter += 1
            else:
                if blink_counter >= EYE_AR_CONSEC_FRAMES:
                    live_confirmed = True
                    break
                blink_counter = 0

        cv2.imshow("Liveness Check", frame)

        if live_confirmed:
            break

        if cv2.waitKey(1) & 0xFF == ord("q"):
            cap.release()
            cv2.destroyAllWindows()
            return False, None, None

    print("Liveness verified")

    # Face recognition
    rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)

    faces = face_recognition.face_locations(rgb)

    if len(faces) == 0:
        print("No face detected")
        cap.release()
        cv2.destroyAllWindows()
        return False, None, None

    encoding = face_recognition.face_encodings(rgb, faces)[0]

    students = db.collection("students").stream()

    best_match = None
    best_distance = 1
    best_id = None

    for student in students:

        data = student.to_dict()

        # Skip students without encoding
        if "face_encoding" not in data or len(data["face_encoding"]) == 0:
            continue

        stored_enc = np.array(data["face_encoding"])

        distance = face_recognition.face_distance([stored_enc], encoding)[0]

        if distance < best_distance:
            best_distance = distance
            best_match = data
            best_id = student.id

    THRESHOLD = 0.3

    cap.release()
    cv2.destroyAllWindows()

    if best_distance < THRESHOLD:

        print(f"Recognized: {best_match['name']}")

        return True, {
            "student_id": best_id,
            "name": best_match["name"],
            "courses": best_match.get("courses", [])
        }

    print("Face not recognized")

    return False, None


if __name__ == "__main__":
    validate_student()