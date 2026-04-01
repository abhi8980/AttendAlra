from datetime import datetime
from validate_facerec_fireb import validate_student
from firebase_config import db


def mark_attendance(student_id, name, session_id, course_id):

    # Check if student already marked present
    existing = db.collection("attendance_records")\
        .where("session_id", "==", session_id)\
        .where("student_id", "==", student_id)\
        .stream()

    for doc in existing:
        print("Attendance already marked for this session.")
        return

    # Store attendance
    db.collection("attendance_records").add({
        "student_id": student_id,
        "name": name,
        "course_id": course_id,
        "session_id": session_id,
        "status": "present",
        "timestamp": datetime.now()
    })

    print("Attendance marked successfully!")


def start_attendance():

    session_id = input("Enter Session ID: ")
    course_id = input("Enter Course ID: ")

    success, student = validate_student()

    if success:

        student_id = student["student_id"]
        name = student["name"]

        mark_attendance(student_id, name, session_id, course_id)

    else:
        print("Attendance not recorded")


if __name__ == "__main__":
    start_attendance()