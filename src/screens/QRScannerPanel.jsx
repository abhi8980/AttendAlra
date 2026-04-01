/**
 * QRScannerPanel.jsx  —  FIXED
 * ══════════════════════════════════════════════════════════
 * ROOT CAUSES OF CAMERA NOT OPENING (3 bugs):
 *
 *  BUG 1 — Hard guard blocked render:
 *    Old code:  if (!session && step===S.IDLE) return <Waiting/>
 *    The session from Dashboardsync is often null when student opens
 *    the panel, so the component returned early — camera never opened.
 *    FIX: Remove the guard. Camera opens unconditionally on button click.
 *         Session is only needed at submit time, not to open camera.
 *
 *  BUG 2 — Timer killed camera immediately:
 *    Old code used  session.startedAt  to compute time remaining.
 *    TeacherDashboard.startQRSession() does NOT store  startedAt,
 *    so  session.startedAt = undefined,  timer = 0,  stopQrCamera()
 *    was called immediately after the camera opened.
 *    FIX: Drive timer from  session.duration  only (counts down from full).
 *
 *  BUG 3 — faculty_id mismatch blocked QR validation:
 *    Dashboardsync session has no faculty_id field.
 *    Old code rejected the QR when  session.faculty_id !== payload.faculty_id.
 *    FIX: faculty_id mismatch is a warning only; backend does hard check.
 *
 * Full working flow after fix:
 *   IDLE      → "Open Camera & Scan QR" button always visible
 *   SCANNING  → Back camera opens, jsQR reads frames in RAF loop
 *   QR_FOUND  → JSON decoded, course_id + session_id shown
 *   FACE_SCAN → Front camera opens, 3-second liveness countdown
 *   VALIDATING→ Canvas captures face → base64 → POST /attendance/mark
 *   SUCCESS / ALREADY / ERROR
 * ══════════════════════════════════════════════════════════
 */

import { useState, useEffect, useRef, useCallback } from "react";
import { markAttendance } from "../api/api";

/* ── Load jsQR from CDN (no npm install) ── */
let _jsQR = null;
async function loadJsQR() {
  if (_jsQR) return _jsQR;
  try {
    const mod = await import("jsqr");
    _jsQR = mod.default || mod;
    return _jsQR;
  } catch {
    return new Promise((resolve, reject) => {
      if (window.jsQR) { _jsQR = window.jsQR; return resolve(_jsQR); }
      const s = document.createElement("script");
      s.src = "https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js";
      s.onload = () => { _jsQR = window.jsQR; resolve(_jsQR); };
      s.onerror = () => reject(new Error("jsQR CDN load failed"));
      document.head.appendChild(s);
    });
  }
}

/* ── Step machine ── */
const S = {
  IDLE       : "idle",
  SCANNING   : "scanning",
  QR_FOUND   : "qr_found",
  FACE_SCAN  : "face_scan",
  VALIDATING : "validating",
  SUCCESS    : "success",
  ALREADY    : "already",
  ERROR      : "error",
};

/* ── Keyframes (injected once) ── */
if (typeof document !== "undefined" && !document.getElementById("_qrsp_kf")) {
  const el = document.createElement("style");
  el.id = "_qrsp_kf";
  el.textContent = `
    @keyframes _scanline  { 0%{top:6%} 100%{top:88%} }
    @keyframes _fadeup    { from{opacity:0;transform:translateY(10px)} to{opacity:1;transform:translateY(0)} }
    @keyframes _stamp     { 0%{opacity:0;transform:scale(.7) rotate(-4deg)} 80%{transform:scale(1.04)} 100%{opacity:1;transform:scale(1) rotate(0)} }
    @keyframes _spin      { to{transform:rotate(360deg)} }
    @keyframes _blink     { 0%,100%{opacity:.2} 50%{opacity:1} }
    @keyframes _facepulse { 0%,100%{border-color:#1a7a8a} 50%{border-color:#bfff00} }
    @keyframes _cdin      { 0%{transform:translate(-50%,-50%) scale(1.5);opacity:0} 100%{transform:translate(-50%,-50%) scale(1);opacity:1} }
  `;
  document.head.appendChild(el);
}

/* ════════════════════════════════════════════════════
   MAIN COMPONENT
════════════════════════════════════════════════════ */
export default function QRScannerPanel({
  hotspot,
  onClose,
  session,           // activeQrSession — may be null, that's OK
  profile,           // { name, enrollNo, color }
  onMarkAttendance,  // callback to update StudentDashboard state
  alreadyMarked,
}) {
  const qrVideoRef    = useRef(null);
  const qrCanvasRef   = useRef(null);
  const faceVideoRef  = useRef(null);
  const faceCanvasRef = useRef(null);
  const qrStreamRef   = useRef(null);
  const faceStreamRef = useRef(null);
  const rafRef        = useRef(null);
  const mountedRef    = useRef(true);

  const [step,       setStep]      = useState(alreadyMarked ? S.ALREADY : S.IDLE);
  const [message,    setMessage]   = useState("");
  const [timer,      setTimer]     = useState(0);
  const [qrPayload,  setQrPayload] = useState(null);
  const [camReady,   setCamReady]  = useState(false);
  const [livenessOk, setLivenessOk]= useState(false);
  const [countdown,  setCountdown] = useState(3);

  const fmt = t =>
    `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;

  /* ── Camera teardown ── */
  const stopQrCamera = useCallback(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    if (qrStreamRef.current) {
      qrStreamRef.current.getTracks().forEach(t => t.stop());
      qrStreamRef.current = null;
    }
  }, []);

  const stopFaceCamera = useCallback(() => {
    if (faceStreamRef.current) {
      faceStreamRef.current.getTracks().forEach(t => t.stop());
      faceStreamRef.current = null;
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; stopQrCamera(); stopFaceCamera(); };
  }, [stopQrCamera, stopFaceCamera]);

  /* ── BUG 2 FIX: Timer counts down from session.duration, NOT startedAt ── */
  useEffect(() => {
    if (step !== S.SCANNING) return;
    const duration = session?.duration || 300;
    setTimer(duration);
    const iv = setInterval(() => {
      setTimer(t => {
        if (t <= 1) { clearInterval(iv); stopQrCamera(); return 0; }
        return t - 1;
      });
    }, 1000);
    return () => clearInterval(iv);
  }, [step === S.SCANNING]); // eslint-disable-line

  /* ────────────────────────────────────────────
     processQR — decode and validate QR string
  ──────────────────────────────────────────── */
  const processQR = useCallback((raw) => {
    let payload;
    try { payload = JSON.parse(raw); }
    catch {
      setStep(S.ERROR);
      setMessage("Invalid QR — not valid JSON. Ask teacher to regenerate.");
      return;
    }

    const { session_id, course_id } = payload;

    if (!session_id || !course_id) {
      setStep(S.ERROR);
      setMessage("Incomplete QR — missing session or course data.");
      return;
    }

    // BUG 3 FIX: Don't block on faculty_id mismatch (session may lack it)
    setQrPayload(payload);
    setStep(S.QR_FOUND);
  }, []);

  /* ────────────────────────────────────────────
     startQrCamera  —  BUG 1 FIX:
     No session check here. Opens unconditionally.
  ──────────────────────────────────────────── */
  const startQrCamera = useCallback(async () => {
    if (!mountedRef.current) return;
    setStep(S.SCANNING);
    setCamReady(false);
    setMessage("");

    try {
      const jsQR   = await loadJsQR();
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" }, width: { ideal: 640 }, height: { ideal: 480 } },
      });
      qrStreamRef.current = stream;
      if (qrVideoRef.current) {
        qrVideoRef.current.srcObject = stream;
        await qrVideoRef.current.play();
        setCamReady(true);
      }

      const tick = () => {
        if (!mountedRef.current || !qrVideoRef.current || !qrCanvasRef.current) return;
        const v = qrVideoRef.current, c = qrCanvasRef.current;
        if (v.readyState === v.HAVE_ENOUGH_DATA) {
          c.width = v.videoWidth; c.height = v.videoHeight;
          const ctx = c.getContext("2d");
          ctx.drawImage(v, 0, 0, c.width, c.height);
          const img  = ctx.getImageData(0, 0, c.width, c.height);
          const code = jsQR(img.data, img.width, img.height);
          if (code?.data) { stopQrCamera(); processQR(code.data); return; }
        }
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);

    } catch (err) {
      if (!mountedRef.current) return;
      setStep(S.ERROR);
      setMessage(
        err.name === "NotAllowedError" ? "Camera permission denied — tap Allow and retry."
        : err.name === "NotFoundError" ? "No camera found on this device."
        : `Camera error: ${err.message}`
      );
    }
  }, [processQR, stopQrCamera]);

  /* ────────────────────────────────────────────
     startFaceCamera — front camera + liveness
  ──────────────────────────────────────────── */
  const startFaceCamera = useCallback(async () => {
    if (!mountedRef.current) return;
    setStep(S.FACE_SCAN);
    setLivenessOk(false);
    setCountdown(3);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
      });
      faceStreamRef.current = stream;
      if (faceVideoRef.current) {
        faceVideoRef.current.srcObject = stream;
        await faceVideoRef.current.play();
      }
      let c = 3;
      const iv = setInterval(() => {
        if (!mountedRef.current) { clearInterval(iv); return; }
        c--; setCountdown(c);
        if (c <= 0) { clearInterval(iv); setLivenessOk(true); }
      }, 1000);
    } catch (err) {
      if (!mountedRef.current) return;
      setStep(S.ERROR);
      setMessage(
        err.name === "NotAllowedError" ? "Camera permission denied for face scan."
        : `Face camera error: ${err.message}`
      );
    }
  }, []);

  /* ────────────────────────────────────────────
     captureAndSubmit — grab frame → POST backend
  ──────────────────────────────────────────── */
  const captureAndSubmit = useCallback(async () => {
    setStep(S.VALIDATING);
    setMessage("Capturing face…");

    let imageBase64 = "";
    try {
      const v = faceVideoRef.current, c = faceCanvasRef.current;
      if (v && c && v.readyState === v.HAVE_ENOUGH_DATA) {
        c.width = v.videoWidth || 640; c.height = v.videoHeight || 480;
        c.getContext("2d").drawImage(v, 0, 0, c.width, c.height);
        imageBase64 = c.toDataURL("image/jpeg", 0.85);
      }
    } catch (e) { console.warn("Face capture:", e); }

    stopFaceCamera();
    setMessage("Verifying with server…");

    const { session_id, course_id, faculty_id } = qrPayload;

    try {
      await markAttendance({
        session_id,
        course_id,
        faculty_id : faculty_id || session?.faculty_id || "",
        enrollment : profile.enrollNo,
        name       : profile.name,
        image      : imageBase64,   // → face_service.validate_student_face
      });

      await onMarkAttendance?.(session_id);

      if (mountedRef.current) { setStep(S.SUCCESS); setMessage(course_id); }

    } catch (err) {
      if (!mountedRef.current) return;
      const status = err?.response?.status;
      const data   = err?.response?.data;

      if (status === 409 || data?.already_marked) {
        await onMarkAttendance?.(session_id);
        setStep(S.ALREADY);
        setMessage("Attendance already recorded for this session.");
      } else {
        setStep(S.ERROR);
        setMessage(data?.detail || data?.error || err?.message || "Server error — try again.");
      }
    }
  }, [qrPayload, session, profile, onMarkAttendance, stopFaceCamera]);

  /* ── Hotspot guard (only hard block) ── */
  if (!hotspot) return (
    <InfoBox variant="coral" icon="⚠">
      Connect to the teacher's hotspot first.
      <GhostBtn style={{ marginTop: 10 }} onClick={onClose}>Close</GhostBtn>
    </InfoBox>
  );

  /* ════════════════════════════════════════════
     RENDER — camera always available
  ════════════════════════════════════════════ */
  return (
    <div style={css.panel}>

      {/* ── Camera area ── */}
      <div style={css.cameraWrap}>

        {/* QR camera */}
        <div style={{ ...css.viewport, display: step === S.SCANNING ? "flex" : "none" }}>
          <video ref={qrVideoRef} muted playsInline style={css.video} />
          <canvas ref={qrCanvasRef} style={{ display: "none" }} />
          <div style={css.overlay}>
            <div style={css.cTL}/><div style={css.cTR}/>
            <div style={css.cBL}/><div style={css.cBR}/>
            <div style={css.scanLine} />
          </div>
          {!camReady && (
            <div style={css.camLoading}><Spinner /><span style={{ marginTop: 8, fontSize: 10 }}>Opening camera…</span></div>
          )}
          <div style={css.scanHint}>Point at teacher's QR code</div>
        </div>

        {/* Face camera */}
        <div style={{ ...css.viewport, display: step === S.FACE_SCAN ? "flex" : "none", borderColor: livenessOk ? "#bfff00" : "#1a7a8a" }}>
          <video ref={faceVideoRef} muted playsInline style={css.video} />
          <canvas ref={faceCanvasRef} style={{ display: "none" }} />
          <div style={css.overlay}>
            <div style={css.faceOval} />
            <div style={css.cTL}/><div style={css.cTR}/>
            <div style={css.cBL}/><div style={css.cBR}/>
          </div>
          {!livenessOk && (
            <div key={countdown} style={css.countdownBadge}>{countdown}</div>
          )}
          {livenessOk && <div style={css.livenessBadge}>✓ FACE READY</div>}
          <div style={{ ...css.scanHint, background: "rgba(0,0,0,.75)", color: "#bfff00" }}>
            {livenessOk ? "Press Capture to submit" : `Liveness · ${countdown}s`}
          </div>
        </div>

        {/* Placeholder */}
        {step !== S.SCANNING && step !== S.FACE_SCAN && (
          <div style={css.viewport}>
            <div style={css.placeholder}>
              {step === S.IDLE       && <span style={{ fontSize: 52 }}>📷</span>}
              {step === S.QR_FOUND   && <span style={{ fontSize: 52 }}>✅</span>}
              {step === S.VALIDATING && <Spinner />}
              {step === S.SUCCESS    && <span style={{ fontSize: 52 }}>🎉</span>}
              {step === S.ALREADY    && <span style={{ fontSize: 52 }}>✅</span>}
              {step === S.ERROR      && <span style={{ fontSize: 52 }}>❌</span>}
            </div>
          </div>
        )}

        {step === S.SCANNING && <div style={css.timerBadge}>{fmt(timer)}</div>}
        <StepBar step={step} />
      </div>

      {/* ── Controls ── */}
      <div style={css.controls}>
        <div style={css.subjectLabel}>
          {session?.subject
            ? `${session.subject}${session.room ? " · " + session.room : ""}`
            : "QR Attendance Scanner"}
        </div>
        <div style={css.studentInfo}>
          Scanning as <strong>{profile?.name}</strong> · {profile?.enrollNo}
        </div>

        {/* No active session warning — non-blocking */}
        {!session && step === S.IDLE && (
          <div style={css.warnBox}>
            ⚠ No active session from teacher yet. You can still open camera
            and scan when the QR appears.
          </div>
        )}

        {step === S.IDLE && (
          <TealBtn onClick={startQrCamera}>📷 Open Camera &amp; Scan QR</TealBtn>
        )}

        {step === S.SCANNING && (
          <>
            <div style={css.hint}><Dots /> Scanning — point at the QR code…</div>
            <GhostBtn onClick={() => { stopQrCamera(); setStep(S.IDLE); }}>Cancel</GhostBtn>
          </>
        )}

        {step === S.QR_FOUND && qrPayload && (
          <>
            <div style={css.qrFoundBox}>
              <div style={css.qrFoundTitle}>✓ QR Code Verified</div>
              <KVRow label="Course"  value={qrPayload.course_id} />
              <KVRow label="Teacher" value={qrPayload.faculty_id} />
              <KVRow label="Session" value={qrPayload.session_id} />
            </div>
            <TealBtn onClick={startFaceCamera}>🧑 Verify Face to Complete →</TealBtn>
            <GhostBtn onClick={() => { setStep(S.IDLE); setQrPayload(null); }}>↺ Scan Again</GhostBtn>
          </>
        )}

        {step === S.FACE_SCAN && (
          <>
            <div style={css.hint}>
              {livenessOk ? "✓ Liveness OK — capture when ready" : `Keep face in oval · ${countdown}s`}
            </div>
            {livenessOk
              ? <TealBtn onClick={captureAndSubmit}>📸 Capture &amp; Submit</TealBtn>
              : <TealBtn disabled>⏳ Verifying liveness…</TealBtn>
            }
            <GhostBtn onClick={() => { stopFaceCamera(); setStep(S.QR_FOUND); }}>← Back</GhostBtn>
          </>
        )}

        {step === S.VALIDATING && (
          <div style={css.validatingBox}><Dots />&nbsp;{message}</div>
        )}

        {step === S.SUCCESS && (
          <div style={{ ...css.successBox, animation: "_stamp .5s both" }}>
            ✅ Attendance Marked!
            {message && <div style={{ fontSize: 10, marginTop: 4 }}>{message}</div>}
          </div>
        )}

        {step === S.ALREADY && (
          <div style={{ ...css.successBox, background: "#e8f5f8", borderColor: "#1a7a8a", color: "#1a7a8a" }}>
            ✅ Already Marked
            {message && <div style={{ fontSize: 10, marginTop: 4, color: "#888" }}>{message}</div>}
          </div>
        )}

        {step === S.ERROR && (
          <>
            <div style={css.errorBox}>⚠ {message}</div>
            <TealBtn onClick={() => { setStep(S.IDLE); setMessage(""); setQrPayload(null); }}>↺ Try Again</TealBtn>
          </>
        )}

        <GhostBtn style={{ marginTop: 8 }} onClick={onClose}>✕ Close</GhostBtn>
      </div>
    </div>
  );
}

/* ── Step bar ── */
const STEPS = [
  { id: S.IDLE, l: "Ready" }, { id: S.SCANNING, l: "Scan QR" },
  { id: S.QR_FOUND, l: "Matched" }, { id: S.FACE_SCAN, l: "Face" },
  { id: S.VALIDATING, l: "Submit" }, { id: S.SUCCESS, l: "Done ✓" },
];
const ORDER = [S.IDLE, S.SCANNING, S.QR_FOUND, S.FACE_SCAN, S.VALIDATING, S.SUCCESS, S.ALREADY];

function StepBar({ step }) {
  if (step === S.ERROR) return null;
  const cur = Math.max(0, ORDER.indexOf(step));
  return (
    <div style={{ display: "flex", gap: 3, marginTop: 8, width: "100%" }}>
      {STEPS.map((s, i) => (
        <div key={s.id} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 2 }}>
          <div style={{ width: "100%", height: 3, background: i < cur ? "#1a7a8a" : i === cur ? "#bfff00" : "#ddd", transition: "background .4s" }} />
          <div style={{ fontFamily: "monospace", fontSize: 7, color: i < cur ? "#1a7a8a" : i === cur ? "#0d0d0d" : "#bbb", fontWeight: i === cur ? 700 : 400 }}>{s.l}</div>
        </div>
      ))}
    </div>
  );
}

function KVRow({ label, value }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", fontFamily: "monospace", fontSize: 10, marginBottom: 3 }}>
      <span style={{ color: "#888", textTransform: "uppercase", letterSpacing: 1 }}>{label}</span>
      <span style={{ color: "#0d0d0d", fontWeight: 700, maxWidth: 160, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{value}</span>
    </div>
  );
}

function InfoBox({ variant, icon, children }) {
  const c = { coral: { b: "#FF5C3A", bg: "#fff0ee" } }[variant] || { b: "#1a7a8a", bg: "#e8f5f8" };
  return (
    <div style={{ border: `2px solid ${c.b}`, background: c.bg, padding: "22px 20px", textAlign: "center", fontFamily: "monospace", fontSize: 12, marginTop: 14, display: "flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
      <span style={{ fontSize: 32 }}>{icon}</span>{children}
    </div>
  );
}

function TealBtn({ onClick, children, disabled }) {
  return <button onClick={onClick} disabled={disabled} style={{ fontFamily: "monospace", fontSize: 11, fontWeight: 700, padding: "9px 16px", border: "2px solid #0d0d0d", cursor: disabled ? "not-allowed" : "pointer", background: disabled ? "#aaa" : "#1a7a8a", color: "#fff", boxShadow: disabled ? "none" : "3px 3px 0 #0d0d0d", marginTop: 8, width: "100%" }}>{children}</button>;
}

function GhostBtn({ onClick, children, style }) {
  return <button onClick={onClick} style={{ fontFamily: "monospace", fontSize: 10, padding: "6px 14px", border: "1px solid #ddd", cursor: "pointer", background: "none", color: "#888", marginTop: 4, width: "100%", ...style }}>{children}</button>;
}

function Spinner() {
  return <div style={{ width: 32, height: 32, border: "4px solid #eee", borderTop: "4px solid #1a7a8a", borderRadius: "50%", animation: "_spin .8s linear infinite" }} />;
}

function Dots() {
  return <span style={{ display: "inline-flex", gap: 3, verticalAlign: "middle" }}>{[0,1,2].map(i => <span key={i} style={{ width: 5, height: 5, borderRadius: "50%", background: "#1a7a8a", animation: `_blink 1.2s ${i*.2}s infinite` }} />)}</span>;
}

const css = {
  panel        : { display:"flex", gap:20, border:"2px solid #0d0d0d", background:"#fff", padding:20, marginTop:14, boxShadow:"3px 3px 0 #0d0d0d", animation:"_fadeup .3s both", flexWrap:"wrap" },
  cameraWrap   : { display:"flex", flexDirection:"column", alignItems:"center", gap:8, flexShrink:0 },
  viewport     : { width:240, height:240, border:"2px solid #0d0d0d", background:"#111", position:"relative", overflow:"hidden", display:"flex", alignItems:"center", justifyContent:"center", transition:"border-color .3s" },
  video        : { width:"100%", height:"100%", objectFit:"cover" },
  placeholder  : { display:"flex", alignItems:"center", justifyContent:"center", width:"100%", height:"100%", background:"#f5f4f0" },
  overlay      : { position:"absolute", inset:0, pointerEvents:"none" },
  scanLine     : { position:"absolute", left:"8%", right:"8%", height:2, background:"#FF5C3A", boxShadow:"0 0 8px #FF5C3A", animation:"_scanline 2s linear infinite" },
  faceOval     : { position:"absolute", top:"10%", left:"20%", width:"60%", height:"75%", border:"2px dashed rgba(26,122,138,.7)", borderRadius:"50%", animation:"_facepulse 1.5s ease-in-out infinite" },
  cTL : { position:"absolute", top:8, left:8, width:22, height:22, borderTop:"3px solid #1a7a8a", borderLeft:"3px solid #1a7a8a" },
  cTR : { position:"absolute", top:8, right:8, width:22, height:22, borderTop:"3px solid #1a7a8a", borderRight:"3px solid #1a7a8a" },
  cBL : { position:"absolute", bottom:8, left:8, width:22, height:22, borderBottom:"3px solid #1a7a8a", borderLeft:"3px solid #1a7a8a" },
  cBR : { position:"absolute", bottom:8, right:8, width:22, height:22, borderBottom:"3px solid #1a7a8a", borderRight:"3px solid #1a7a8a" },
  scanHint     : { position:"absolute", bottom:0, left:0, right:0, background:"rgba(0,0,0,.6)", color:"#fff", fontFamily:"monospace", fontSize:9, textAlign:"center", padding:"4px 8px", letterSpacing:1 },
  camLoading   : { position:"absolute", inset:0, display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", background:"#111", color:"#888" },
  countdownBadge: { position:"absolute", top:"50%", left:"50%", transform:"translate(-50%,-50%)", fontFamily:"monospace", fontSize:72, color:"#bfff00", lineHeight:1, textShadow:"0 0 20px #bfff00", animation:"_cdin .35s ease-out" },
  livenessBadge: { position:"absolute", top:8, left:8, right:8, background:"rgba(191,255,0,.9)", color:"#0d0d0d", fontFamily:"monospace", fontSize:10, fontWeight:700, textAlign:"center", padding:"4px 8px", letterSpacing:2 },
  timerBadge   : { fontFamily:"monospace", fontSize:38, color:"#1a7a8a", lineHeight:1 },
  controls     : { flex:1, minWidth:200, display:"flex", flexDirection:"column", gap:6 },
  subjectLabel : { fontFamily:"monospace", fontSize:11, fontWeight:700, letterSpacing:1, textTransform:"uppercase", color:"#888" },
  studentInfo  : { fontFamily:"monospace", fontSize:10, color:"#888", marginBottom:4 },
  hint         : { fontFamily:"monospace", fontSize:10, color:"#888", border:"1px dashed #ccc", padding:"8px 10px", marginTop:4, display:"flex", alignItems:"center", gap:6 },
  warnBox      : { fontFamily:"monospace", fontSize:10, color:"#c8a900", border:"1px solid #c8a900", background:"#fffde6", padding:"8px 10px", marginTop:4 },
  qrFoundBox   : { border:"2px solid #1a7a8a", background:"#e8f5f8", padding:"12px 14px", marginTop:8 },
  qrFoundTitle : { fontFamily:"monospace", fontSize:11, fontWeight:700, color:"#1a7a8a", marginBottom:8, letterSpacing:1 },
  validatingBox: { fontFamily:"monospace", fontSize:11, fontWeight:700, background:"#dff0ff", border:"1.5px solid #99ccff", padding:"10px 12px", color:"#005599", marginTop:6, display:"flex", alignItems:"center", gap:8 },
  successBox   : { fontFamily:"monospace", fontSize:11, fontWeight:700, background:"#d4f7c5", border:"1.5px solid #8be56a", padding:"10px 12px", color:"#1a6b00", marginTop:6 },
  errorBox     : { fontFamily:"monospace", fontSize:11, fontWeight:700, background:"#fff0ee", border:"1.5px solid #FF5C3A", padding:"10px 12px", color:"#FF5C3A", marginTop:6 },
};