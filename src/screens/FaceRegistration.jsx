import { useState, useRef } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import "./FaceRegistration.css";

import Button from "../components/shared/Button.jsx";
import { registerFace } from "../api/api";

const CAPS = ["FRONT", "LEFT", "RIGHT", "UP", "DOWN"];

const INSTRUCTIONS = [
  "Position your face inside the oval guide",
  "Follow each pose — Front, Left, Right, Up, Down",
  "Hold still when the countdown reaches 0",
  "Ensure good lighting, no glasses if possible",
];

export default function FaceRegistration() {

  const navigate = useNavigate();
  const location = useLocation();
  const userData = location.state?.userData || {};

  const videoRef = useRef(null);
  const canvasRef = useRef(null);

  const [captured, setCaptured] = useState([]);
  const [cur, setCur] = useState(0);
  const [scanning, setScanning] = useState(false);
  const [done, setDone] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [countdown, setCountdown] = useState(null);

  const stepIndex = done ? 2 : scanning || saving ? 1 : 0;

  const startCamera = async () => {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" } });
    videoRef.current.srcObject = stream;
    await new Promise((resolve) => {
      videoRef.current.onloadedmetadata = resolve;
    });
  };

  const stopCamera = () => {
    const stream = videoRef.current?.srcObject;
    if (stream) stream.getTracks().forEach((t) => t.stop());
  };

  const captureImage = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext("2d").drawImage(video, 0, 0);
    return canvas.toDataURL("image/jpeg");
  };

  const runCountdown = () =>
    new Promise((resolve) => {
      let count = 3;
      setCountdown(count);
      const iv = setInterval(() => {
        count -= 1;
        if (count <= 0) {
          clearInterval(iv);
          setCountdown(null);
          resolve();
        } else {
          setCountdown(count);
        }
      }, 1000);
    });

  const startScan = async () => {
    setScanning(true);
    setError("");

    try {
      await startCamera();
    } catch {
      setError("Camera access denied — please allow camera permissions");
      setScanning(false);
      return;
    }

    for (let i = 0; i < CAPS.length; i++) {
      setCur(i);
      await runCountdown();
      const imageBase64 = captureImage();

      try {
        setSaving(true);
        const res = await registerFace({
          name: userData.name,
          enrollment: userData.enrollment,
          email: userData.email,
          password: userData.password,
          courses: userData.courses || [],
          image: imageBase64,
        });

        if (res.data?.error) {
          setError(res.data.error);
          stopCamera();
          setScanning(false);
          setSaving(false);
          return;
        }
      } catch (err) {
        console.error(err);
        setError("Upload failed — check your connection");
        stopCamera();
        setScanning(false);
        setSaving(false);
        return;
      }

      setSaving(false);
      setCaptured((prev) => [...prev, i]);
      await new Promise((r) => setTimeout(r, 500));
    }

    stopCamera();
    setScanning(false);
    setSaving(false);
    setDone(true);
  };

  const camClass = `fr-cam${scanning ? " scanning" : ""}${done ? " success" : ""}`;
  const pct = Math.round((captured.length / CAPS.length) * 100);

  return (
    <div className="face-reg">

      {/* LEFT PANEL */}
      <div className="fr-left">

        <div className="fr-wordmark">ATTEND ALRA · BIOMETRIC</div>

        <h1 className="fr-title">
          FACE<br /><span>SCAN</span><br />SETUP
        </h1>
        <div className="fr-title-sub">Multi-pose facial encoding — 5 captures</div>

        <div className="fr-steps">
          {["Auth", "Scan", "Done"].map((label, i) => (
            <div key={`step-wrap-${i}`} style={{ display: "flex", alignItems: "center" }}>
              {i > 0 && (
                <div className={`fr-step-line${stepIndex > i - 1 ? " done" : ""}`} />
              )}
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
                <div className={`fr-step${stepIndex === i ? " active" : ""}${stepIndex > i ? " done" : ""}`}>
                  {stepIndex > i ? "✓" : i + 1}
                </div>
                <div className="fr-step-label">{label}</div>
              </div>
            </div>
          ))}
        </div>

        <div className="fr-info-box">
          <div className="fr-info-row">
            <span>Name</span>
            <span>{userData.name || "—"}</span>
          </div>
          <div className="fr-info-row">
            <span>Enrollment</span>
            <span>{userData.enrollment || "—"}</span>
          </div>
          <div className="fr-info-row">
            <span>Poses</span>
            <span>{captured.length} / {CAPS.length}</span>
          </div>
          <div className="fr-info-row">
            <span>Status</span>
            <span className={done ? "status-done" : saving ? "status-saving" : "status-pending"}>
              {done ? "REGISTERED" : saving ? "SAVING..." : "PENDING"}
            </span>
          </div>
        </div>

        <div className="fr-instrs">
          <div className="fr-instrs-label">Instructions</div>
          {INSTRUCTIONS.map((txt, i) => (
            <div className="fr-instr" key={i}>
              <div className="fr-instr-num">{i + 1}</div>
              {txt}
            </div>
          ))}
        </div>

        {!userData.enrollment && (
          <div className="fr-error" style={{ marginTop: "auto" }}>
            ⚠ No user data found. Please register first.
          </div>
        )}

        <button className="fr-back-link" onClick={() => navigate("/login-student")}>
          ← Back to Login
        </button>

      </div>

      {/* RIGHT PANEL */}
      <div className="fr-right">

        <div className={camClass}>
          <video ref={videoRef} autoPlay playsInline className="fr-video" />
          <canvas ref={canvasRef} style={{ display: "none" }} />

          <div className="fr-corner tl" />
          <div className="fr-corner tr" />
          <div className="fr-corner bl" />
          <div className="fr-corner br" />

          <div className="fr-scan-line" />

          {!scanning && !done && (
            <div className="fr-face-guide">
              <div className="fr-face-oval" />
            </div>
          )}

          {countdown !== null && (
            <div className="fr-countdown">
              <div className="fr-countdown-num" key={countdown}>{countdown}</div>
            </div>
          )}

          {saving && (
            <div className="fr-saving-overlay">
              <div className="fr-saving-ring" />
            </div>
          )}

          <div className="fr-cam-status">
            {countdown !== null
              ? `↻ PREPARE: ${CAPS[cur]} POSE — ${countdown}`
              : saving
              ? "◌ ENCODING..."
              : scanning
              ? `◉ HOLD STILL — ${CAPS[cur]}`
              : done
              ? "✓ REGISTRATION COMPLETE"
              : "○ READY — PRESS START"}
          </div>
        </div>

        <div className="fr-dots">
          {CAPS.map((lbl, i) => (
            <div className="fr-dot-item" key={i}>
              <div className={`fr-dot${captured.includes(i) ? " done" : i === cur && scanning ? " active" : ""}`}>
                {captured.includes(i) ? "✓" : lbl}
              </div>
              <div className="fr-dot-lbl">{lbl}</div>
            </div>
          ))}
        </div>

        <div className="fr-progress-wrap">
          <div className="fr-progress-header">
            <span className="fr-progress-label">Capture Progress</span>
            <span className="fr-progress-value">{captured.length}/{CAPS.length} — {pct}%</span>
          </div>
          <div className="fr-progress-track">
            <div className="fr-progress-fill" style={{ width: `${pct}%` }} />
          </div>
        </div>

        {done && (
          <div className="fr-success-banner">
            <div className="fr-success-icon">🔒</div>
            <div className="fr-success-title">Face Enrolled</div>
            <div className="fr-success-sub">{CAPS.length} poses · {CAPS.length * 128} vectors stored</div>
          </div>
        )}

        {error && <div className="fr-error">⚠ {error}</div>}

        {!scanning && !done && !saving && (
          <Button variant="teal" size="lg" full onClick={startScan} disabled={!userData.enrollment} style={{ maxWidth: 320 }}>
            Start Face Scan →
          </Button>
        )}

        {done && (
          <Button variant="accent" size="lg" full
            onClick={() => navigate("/student-dashboard", {
              state: { studentId: userData.enrollment, studentName: userData.name, role: "student" }
            })}
            style={{ maxWidth: 320 }}
          >
            Go to Dashboard →
          </Button>
        )}

      </div>
    </div>
  );
}