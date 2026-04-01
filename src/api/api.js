import axios from "axios";

const API = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://127.0.0.1:8000",
});

// ─── STUDENT AUTH ───────────────────────────────
export const loginStudent = (data) =>
  API.post("/auth/login", data);

export const registerStudent = (data) =>
  API.post("/auth/register", data);

// ─── TEACHER AUTH ───────────────────────────────
export const loginTeacher = (data) =>
  API.post("/auth/login", data);

export const registerTeacher = (data) =>
  API.post("/auth/register", data);

// ─── FACE ───────────────────────────────────────
export const registerFace = (data) =>
  API.post("/face/register", data);

export const verifyFace = (data) =>
  API.post("/face/verify", data);

// ─── ATTENDANCE ─────────────────────────────────
// Single function for marking attendance (QR + face verify).
// Body: { session_id, course_id, image, enrollment, name, faculty_id }
export const markAttendance = (data) =>
  API.post("/attendance/mark", data);

// Teacher: live attendance list for a session
export const getSessionAttendance = (session_id) =>
  API.get(`/attendance/session/${session_id}`);

// Student: own attendance history
export const getStudentAttendance = (enrollment) =>
  API.get(`/attendance/student/${enrollment}`);

// ─── TIMETABLE ──────────────────────────────────
export const getTimetable = (teacher_id) =>
  API.get(`/timetable?teacher_id=${teacher_id}`);

export const addLecture = (data) =>
  API.post("/timetable", data);

export const updateLecture = (lecture_id, data) =>
  API.put(`/timetable/${lecture_id}`, data);

export const deleteLecture = (lecture_id) =>
  API.delete(`/timetable/${lecture_id}`);

// ─── QR SESSION ─────────────────────────────────
// Teacher: generate QR — backend owns session_id, datetime, QR image
// Body: { faculty_id, course_id, subject, room, duration }
export const generateQRSession = (data) =>
  API.post("/qr/generate", data);

// Teacher/Student: get currently active session
// Optional query param: faculty_id
export const getActiveQRSession = (faculty_id = null) =>
  API.get("/qr/session", { params: faculty_id ? { faculty_id } : {} });

// Teacher: poll specific session for live scan_count
export const getQRSessionById = (session_id) =>
  API.get(`/qr/session/${session_id}`);

// Teacher: end session early (Stop button)
export const endQRSession = (session_id) =>
  API.delete(`/qr/session/${session_id}`);