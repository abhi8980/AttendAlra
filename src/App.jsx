import { Routes, Route } from "react-router-dom";

import "./styles/global.css";
import "./styles/components.css";
import "./styles/animations.css";

import LandingScreen from "./screens/LandingScreen.jsx";
import StudentLogin from "./screens/StudentLogin.jsx";
import TeacherLogin from "./screens/TeacherLogin.jsx";
import FaceRegistration from "./screens/FaceRegistration.jsx";
import StudentDashboard from "./screens/StudentDashboard.jsx";
import TeacherDashboard from "./screens/TeacherDashboard.jsx";

function App() {
  return (
    <Routes>
      <Route path="/" element={<LandingScreen />} />
      <Route path="/login-student" element={<StudentLogin />} />
      <Route path="/login-teacher" element={<TeacherLogin />} />
      <Route path="/face-registration" element={<FaceRegistration />} />
      <Route path="/student-dashboard" element={<StudentDashboard />} />
      <Route path="/teacher-dashboard" element={<TeacherDashboard />} />
    </Routes>
  );
}

export default App;