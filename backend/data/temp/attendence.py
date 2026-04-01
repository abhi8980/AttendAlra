import os
import csv
from datetime import datetime
from backend.temp.validate import validate_student

ATTENDANCE_FILE = "attendance/attendance.csv"


def mark_attendance(enroll, name):

    if not os.path.exists("attendance"):
        os.makedirs("attendance")

    file_exists = os.path.exists(ATTENDANCE_FILE)

    with open(ATTENDANCE_FILE, "a", newline="") as file:

        writer = csv.writer(file)

        if not file_exists:
            writer.writerow(["Enrollment", "Name", "Date", "Time"])

        now = datetime.now()

        writer.writerow([
            enroll,
            name,
            now.strftime("%Y-%m-%d"),
            now.strftime("%H:%M:%S")
        ])

    print("Attendance marked successfully!")


def start_attendance():

    success, enroll, name = validate_student()

    if success:
        mark_attendance(enroll, name)
    else:
        print("Attendance not recorded")


if __name__ == "__main__":
    start_attendance()