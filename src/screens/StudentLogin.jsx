import { useState } from "react";
import { useNavigate } from "react-router-dom";

import "./StudentTeacherLoginScreen.css";
import Button from "../components/shared/Button.jsx";
import { Input } from "../components/shared/index.jsx";
import Icon from "../components/Icon.jsx";

import { loginStudent, registerStudent } from "../api/api";

export default function StudentLogin() {

  const navigate = useNavigate();

  const [tab, setTab] = useState("login");
  const [loading, setLoading] = useState(false);

  // BUG-16 FIX: replaced alert() with inline error state
  const [error, setError] = useState("");

  const [form, setForm] = useState({
    name: "",
    enrollment: "",
    email: "",
    password: ""
  });

  const ch = (e) => {
    setError("");
    setForm((f) => ({
      ...f,
      [e.target.name]: e.target.value
    }));
  };

  const submit = async () => {

    setError("");

    try {
      setLoading(true);

      // ===== LOGIN =====
      if (tab === "login") {

        if (!form.enrollment || !form.password) {
          setError("Please enter Enrollment and Password");
          return;
        }

        const res = await loginStudent({
          enrollment: form.enrollment,
          password: form.password,
          role: "student"         // BUG-05 FIX: enforce role on login
        });

        if (res.data?.error) {
          setError(res.data.error);
          return;
        }

        // BUG-04 FIX: enrollment is at top level AND inside .user
        const studentId =
          res.data?.enrollment ||
          res.data?.student_id ||
          res.data?.user?.enrollment;

        if (studentId) {
          localStorage.setItem("studentId", studentId);
          localStorage.setItem("studentName", res.data?.user?.name || "");

          navigate("/student-dashboard", {
            state: {
              studentId,
              studentName: res.data?.user?.name || "",
              role: "student"
            }
          });
        } else {
          setError(res.data?.message || "Invalid credentials");
        }
      }

      // ===== REGISTER =====
      else {

        if (!form.name || !form.enrollment || !form.email || !form.password) {
          setError("Please fill all fields");
          return;
        }

        const res = await registerStudent({
          name: form.name,
          enrollment: form.enrollment,
          email: form.email,
          password: form.password,
          role: "student"
        });

        if (res.data?.error) {
          setError(res.data.error);
          return;
        }

        if (res.data?.success || res.data?.enrollment) {
          // BUG-02 FIX: pass ALL user data nested under userData key
          // so FaceRegistration.jsx can read location.state.userData correctly.
          // Also pass email + password so face_service can look up the document.
          navigate("/face-registration", {
            state: {
              userData: {
                name: form.name,
                enrollment: form.enrollment,
                email: form.email,
                password: form.password,
                courses: []
              }
            }
          });
        } else {
          setError(res.data?.message || "Registration failed");
        }
      }

    } catch (err) {
      console.error("AUTH ERROR:", err);
      setError("Server error — please try again");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">

      {/* LEFT PANEL */}
      <div className="login-left student-bg au-right" data-role="STUDENT">

        <div className="login-hex" />

        <div className="login-left-content">

          <button className="login-back" onClick={() => navigate("/")}>
            ← Back
          </button>

          <span className="login-left-icon">🎒</span>

          <h1 className="login-left-title">
            Student{"\n"}Portal
          </h1>

          <p className="login-left-desc">
            Scan QR codes, verify your identity, and track attendance.
            Zero proxies. Zero excuses.
          </p>

          <div className="login-features">
            {[
              "Face ID Verification",
              "QR Scan Attendance",
              "Wifi Geofencing",
              "Live Attendance %",
              "Trend Analytics"
            ].map((f) => (
              <div className="login-feature" key={f}>
                <span className="login-feature-dot" />
                {f}
              </div>
            ))}
          </div>

        </div>
      </div>

      {/* RIGHT PANEL */}
      <div className="login-right">

        <div className="login-form au-up">

          <div className="login-form-head">
            <div className="form-title">
              {tab === "login" ? "Sign In" : "Join Class"}
            </div>
            <div className="form-sub">
              {tab === "login"
                ? "Enter your credentials"
                : "Register under your teacher class"}
            </div>
          </div>

          <div className="divider" />

          {/* Tabs */}
          <div className="login-tabs">
            <button
              className={`login-tab ${tab === "login" ? "active" : ""}`}
              onClick={() => { setTab("login"); setError(""); }}
            >
              Login
            </button>
            <button
              className={`login-tab ${tab === "register" ? "active" : ""}`}
              onClick={() => { setTab("register"); setError(""); }}
            >
              Register
            </button>
          </div>

          {tab === "register" && (
            <Input
              label="Full Name"
              name="name"
              placeholder="e.g. Abhi Suthar"
              value={form.name}
              onChange={ch}
            />
          )}

          <Input
            label="Enrollment Number"
            name="enrollment"
            placeholder="e.g. ET23BTCO001"
            value={form.enrollment}
            onChange={ch}
          />

          {tab === "register" && (
            <Input
              label="Email Id"
              name="email"
              placeholder="e.g. abhi@scet.ac.in"
              value={form.email}
              onChange={ch}
            />
          )}

          <Input
            label="Password"
            name="password"
            type="password"
            placeholder="••••••••"
            value={form.password}
            onChange={ch}
          />

          {/* BUG-16 FIX: Inline error instead of alert() */}
          {error && (
            <div style={{
              padding: "10px 14px",
              background: "#fff0ee",
              border: "1.5px solid #FF5C3A",
              color: "#C0392B",
              fontFamily: "var(--font-mono)",
              fontSize: "12px",
              fontWeight: 700,
              borderRadius: 2
            }}>
              ⚠ {error}
            </div>
          )}

          <Button
            variant="primary"
            size="lg"
            full
            onClick={submit}
            disabled={loading}
          >
            {loading
              ? "Please wait..."
              : tab === "login"
              ? "Sign In"
              : "Register + Scan Face"}
            {!loading && <Icon name="arrow_right" size={14} />}
          </Button>

          <div className="login-switch">
            {tab === "login" ? (
              <>
                Don't have an account?{" "}
                <a onClick={() => { setTab("register"); setError(""); }}>
                  Register here
                </a>
              </>
            ) : (
              <>
                Already registered?{" "}
                <a onClick={() => { setTab("login"); setError(""); }}>
                  Sign in
                </a>
              </>
            )}
          </div>

          <button
            className="login-role-switch"
            onClick={() => navigate("/login-teacher")}
          >
            Switch to Teacher Login
          </button>

        </div>

      </div>

    </div>
  );
}