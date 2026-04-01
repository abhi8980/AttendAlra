from firebase_config import db

db.collection("test").add({
    "message": "Firebase connected successfully"
})

print("Data added to Firebase")