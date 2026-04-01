import os
import ssl
from pymongo import MongoClient
from pymongo.server_api import ServerApi
from dotenv import load_dotenv

load_dotenv()

MONGO_URI = os.getenv(
    "MONGO_URI",
    "mongodb+srv://Jainim:Devil@cluster0.jsfxnlm.mongodb.net/?appName=Cluster0"
)

# Create a permissive SSL context for Python 3.13 compatibility
ssl_context = ssl.create_default_context()
ssl_context.check_hostname = False
ssl_context.verify_mode = ssl.CERT_NONE

client = MongoClient(
    MONGO_URI,
    server_api=ServerApi('1'),
    tls=True,
    tlsAllowInvalidCertificates=True  # workaround for TLS handshake issue on Py3.13/Windows
)

db = client["attendence"]

students_col   = db["students"]
attendance_col = db["attendance_records"]
timetable_col  = db["timetable"]
face_data_col  = db["face_data"]