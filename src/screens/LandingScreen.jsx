import './LandingScreen.css';
import { useNavigate } from "react-router-dom";

import Button from '../components/shared/Button.jsx';
import { Tag } from '../components/shared/index.jsx';
import Icon from '../components/Icon.jsx';

export default function LandingScreen() {

  const navigate = useNavigate();

  return (
    <div className="landing">
      {/* NAV */}
      <nav className="landing-nav au-down">
        <div className="landing-logo">
          <span className="landing-logo-dot" />
          ATTEND<span style={{ color: 'var(--teal-deep)' }}>ALRA</span>
        </div>

        <div className="landing-nav-right">
          <Button
            variant="accent"
            size="sm"
            onClick={() => navigate("/login-student")}
          >
            Get Started <Icon name="arrow_right" size={14} />
          </Button>
        </div>
      </nav>

      {/* HERO */}
      <div className="landing-hero">

        {/* LEFT */}
        <div className="landing-left">

          <div className="landing-eyebrow au-up">
            <span className="eyebrow-dot" />
            Secure And Smart Attendance Tracking System
          </div>

          <h1 className="landing-title au-up d-1">
            <span className="title-solid">NEVER</span>
            <span className="title-fill">MISS</span>
            <span className="title-outline">A CLASS</span>
          </h1>

          <p className="landing-desc au-up d-2">
            Scan. Verify. Mark Present — Smart attendance with zero proxy
          </p>

          <div className="landing-cta au-up d-3">

            <Button
              variant="primary"
              size="lg"
              onClick={() => navigate("/login-student")}
            >
              <Icon name="students" size={16} /> Student Login
            </Button>

            <Button
              variant="accent"
              size="lg"
              onClick={() => navigate("/login-teacher")}
            >
              <Icon name="timetable" size={16} /> Teacher Portal
            </Button>

          </div>

          <div className="landing-chips au-up d-4">
            {['QR Scan', 'Face ID', 'Wifi Geofencing', 'Live Analytics', 'Proxy Proof'].map(f => (
              <Tag key={f}>{f}</Tag>
            ))}
          </div>

        </div>

        {/* RIGHT */}
        <div className="landing-right au-left d-2">

          <div className="landing-rings">
            <div className="l-ring l-ring-1" />
            <div className="l-ring l-ring-2" />
            <div className="l-ring l-ring-3" />
          </div>

          <div className="landing-badge">Anti-Proxy™</div>

          <div
            className="portal-card portal-student"
            onClick={() => navigate("/login-student")}
          >
            <span className="portal-icon">🎒</span>
            <div className="portal-title">Student Portal</div>
            <div className="portal-desc">
              Scan QR, verify face, mark present. Check attendance & trends in real-time.
            </div>
            <span className="portal-arrow">↗</span>
          </div>

          <div
            className="portal-card portal-teacher"
            onClick={() => navigate("/login-teacher")}
          >
            <span className="portal-icon">📋</span>
            <div className="portal-title">Teacher Portal</div>
            <div className="portal-desc">
              Generate QR, manage timetable, view class analytics and student engagement.
            </div>
            <span className="portal-arrow">↗</span>
          </div>

          <div className="landing-hs">
            <span className="landing-hs-icon">🔒</span>
            <div>
              <div className="landing-hs-title"> WIFI GEOFENCING </div>
              <div className="landing-hs-sub">
                Only teacher's network = valid attendance
              </div>
            </div>
          </div>

        </div>
      </div>

      {/* TICKER */}
      <div className="ticker-wrap">
        <div className="ticker-inner">
          {[0, 1].map(i => (
            <span key={i} style={{ display: 'inline-flex', gap: 0 }}>
              <span>📍 ATTEND ALRA — SMART ATTENDANCE</span>
              <span>⚡ QR + FACE + WIFI GEOFENCING </span>
              <span>🔒 ANTI-PROXY</span>
              <span>📊 REAL-TIME ANALYTICS DASHBOARD</span>
              <span>✅ AUTOMATED MARKING SYSTEM</span>
            </span>
          ))}
        </div>
      </div>

    </div>
  );
}