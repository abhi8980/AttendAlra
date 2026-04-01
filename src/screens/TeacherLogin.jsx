import { useState } from "react";
import { useNavigate } from "react-router-dom";

import "./StudentTeacherLoginScreen.css";
import Button from "../components/shared/Button.jsx";
import { Input } from "../components/shared/index.jsx";
import Icon from "../components/Icon.jsx";

import { loginTeacher, registerTeacher } from "../api/api";

export default function TeacherLogin() {

  const navigate = useNavigate();

  const [tab, setTab] = useState("login");
  const [loading, setLoading] = useState(false);

  // BUG-16 FIX: inline error instead of alert()
  const [error, setError] = useState("");

  const [form, setForm] = useState({
    name: "",
    email: "",
    password: ""
  });

  const ch = (e) => {
    setError("");
    setForm((f) => ({ ...f, [e.target.name]: e.target.value }));
  };

  // BUG-05 FIX: Real authentication — calls backend API,
  // verifies role === "teacher" before allowing dashboard access.
  const submit = async () => {

    setError("");

    try {
      setLoading(true);

      // ===== LOGIN =====
      if (tab === "login") {

        if (!form.email || !form.password) {
          setError("Please enter Email and Password");
          return;
        }

        // Teachers use email as their enrollment/identifier
        const res = await loginTeacher({
          enrollment: form.email,   // teacher identifier is email
          password: form.password,
          role: "teacher"           // BUG-05 FIX: enforces teacher role
        });

        if (res.data?.error) {
          setError(res.data.error);
          return;
        }

        const teacherId =
          res.data?.enrollment ||
          res.data?.user?.enrollment;

        if (teacherId) {
          localStorage.setItem("teacherId", teacherId);
          localStorage.setItem("teacherName", res.data?.user?.name || "");
          localStorage.setItem("teacherEmail", form.email);

          navigate("/teacher-dashboard", {
            state: {
              teacherId,
              email: form.email,
              name: res.data?.user?.name || "",
              role: "teacher"
            }
          });
        } else {
          setError(res.data?.message || "Invalid credentials");
        }
      }

      // ===== REGISTER =====
      else {

        if (!form.name || !form.email || !form.password) {
          setError("Please fill all fields");
          return;
        }

        const res = await registerTeacher({
          name: form.name,
          enrollment: form.email,   // use email as unique ID for teachers
          email: form.email,
          password: form.password,
          role: "teacher"
        });

        if (res.data?.error) {
          setError(res.data.error);
          return;
        }

        if (res.data?.success || res.data?.enrollment) {
          localStorage.setItem("teacherId", form.email);
          localStorage.setItem("teacherName", form.name);
          localStorage.setItem("teacherEmail", form.email);

          navigate("/teacher-dashboard", {
            state: {
              teacherId: form.email,
              email: form.email,
              name: form.name,
              role: "teacher"
            }
          });
        } else {
          setError(res.data?.message || "Registration failed");
        }
      }

    } catch (err) {
      console.error("TEACHER AUTH ERROR:", err);
      setError("Server error — please try again");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">

      {/* LEFT PANEL */}
      <div className="login-left teacher-bg au-right" data-role="TEACHER">

        <div className="login-hex" />

        <div className="login-left-content">

          <button className="login-back" onClick={() => navigate("/")}>
            ← Back
          </button>

          <span className="login-left-icon">📋</span>

          <h1 className="login-left-title">
            Teacher{"\n"}Portal
          </h1>

          <p className="login-left-desc">
            Generate QR sessions, manage timetables, monitor analytics,
            track every student.
          </p>

          <div className="login-features">
            {[
              "QR Code Generator",
              "Weekly Timetable",
              "Student Management",
              "Dashboard Analytics",
              "Manual Override"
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
              {tab === "login" ? "Sign In" : "Register"}
            </div>
            <div className="form-sub">
              {tab === "login"
                ? "Access your teacher dashboard"
                : "Create your faculty account"}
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
              placeholder="Professor Name"
              value={form.name}
              onChange={ch}
            />
          )}

          <Input
            label="Faculty Email"
            name="email"
            type="email"
            placeholder="prof@university.ac.in"
            value={form.email}
            onChange={ch}
          />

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
              ? "Verifying..."
              : tab === "login"
              ? "Sign In"
              : "Create Account"}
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
            onClick={() => navigate("/login-student")}
          >
            Switch to Student Login
          </button>

        </div>

      </div>

    </div>
  );
}