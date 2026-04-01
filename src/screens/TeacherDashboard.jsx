import { useState, useEffect, useRef } from 'react';
import './TeacherDashboard.css';
import Button from '../components/shared/Button.jsx';
import { Tag, ProgressBar } from '../components/shared/index.jsx';
import Icon from '../components/Icon.jsx';
import { saveLectures, getLectures, startQRSession, endQRSession, saveFaculty } from "./Dashboardsync.js";

/* ── QRCode.js loaded lazily ── */
let QRCodeLib = null;
async function loadQRCodeLib(){
  if(QRCodeLib) return QRCodeLib;
  return new Promise((res,rej)=>{
    if(window.QRCode){ QRCodeLib=window.QRCode; return res(QRCodeLib); }
    const sc=document.createElement('script');
    sc.src='https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js';
    sc.onload=()=>{ QRCodeLib=window.QRCode; res(QRCodeLib); };
    sc.onerror=rej;
    document.head.appendChild(sc);
  });
}
async function generateQRDataURL(text){
  await loadQRCodeLib();
  return new Promise(res=>{
    const div=document.createElement('div');
    div.style.cssText='position:fixed;left:-9999px;top:-9999px;width:200px;height:200px';
    document.body.appendChild(div);
    const qr=new window.QRCode(div,{
      text, width:200, height:200,
      colorDark:'#0d0d0d', colorLight:'#ffffff',
      correctLevel:window.QRCode.CorrectLevel.M
    });
    // QRCode.js renders synchronously into a canvas/img
    setTimeout(()=>{
      const img=div.querySelector('img')||div.querySelector('canvas');
      let url=null;
      if(img&&img.tagName==='IMG') url=img.src;
      else if(img&&img.tagName==='CANVAS') url=img.toDataURL();
      document.body.removeChild(div);
      res(url);
    },80);
  });
}

/* ─────────────────────────────────────────────
   API ENDPOINTS
───────────────────────────────────────────── */
const API_BASE = 'http://localhost:5000/api';

const API_ENDPOINTS = {
  FACULTY_PROFILE: (id) => `${API_BASE}/faculty/${id}`,
  FACULTY_UPDATE: (id) => `${API_BASE}/faculty/${id}`,
  GET_CLASSES: (facultyId) => `${API_BASE}/faculty/${facultyId}/classes`,
  GET_LECTURES: (classId) => `${API_BASE}/classes/${classId}/lectures`,
  ADD_LECTURE: (classId) => `${API_BASE}/classes/${classId}/lectures`,
  UPDATE_LECTURE: (lectureId) => `${API_BASE}/lectures/${lectureId}`,
  DELETE_LECTURE: (lectureId) => `${API_BASE}/lectures/${lectureId}`,
  GET_CLASS_STUDENTS: (classId) => `${API_BASE}/classes/${classId}/students`,
  GET_STUDENT_DETAILS: (studentId) => `${API_BASE}/students/${studentId}`,
  GENERATE_QR: `${API_BASE}/qr/generate`,
  VALIDATE_QR: `${API_BASE}/qr/validate`,
  GET_ATTENDANCE: (classId) => `${API_BASE}/classes/${classId}/attendance`,
  MARK_ATTENDANCE: `${API_BASE}/attendance/mark`,
  GET_ATTENDANCE_ANALYTICS: (classId) => `${API_BASE}/classes/${classId}/analytics`,
};

/* ─────────────────────────────────────────────
   IMPROVED API CALL HANDLER
───────────────────────────────────────────── */
async function fetchWithErrorHandling(url, options = {}) {
  try {
    const response = await fetch(url, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${localStorage.getItem('token')}`,
        ...options.headers,
      },
    });

    // Check if response is HTML (error from server)
    const contentType = response.headers.get('content-type');
    const text = await response.text();

    if (!contentType?.includes('application/json')) {
      console.error('Server returned non-JSON response:', text);
      throw new Error(`Invalid response from server (${response.status}). Backend may not be running.`);
    }

    if (!response.ok) {
      const error = JSON.parse(text);
      throw new Error(error.message || `HTTP ${response.status}: ${error.error}`);
    }

    return JSON.parse(text);
  } catch (error) {
    console.error('API Error:', error);
    throw error;
  }
}

/* ─────────────────────────────────────────────
   SHARED SUB-COMPONENT — AttendEntry
───────────────────────────────────────────── */
function AttendEntry({ entry }) {
  return (
    <div className="att-entry au-up">
      <div className="att-avatar" style={{ background: entry.color + '22', color: entry.color }}>
        {entry.name.split(' ').map(n => n[0]).join('')}
      </div>
      <div className="att-info">
        <div className="att-name">{entry.name}</div>
        <div className="att-enroll">{entry.enroll}</div>
      </div>
      <div className={`att-method ${entry.method === 'MANUAL' ? 'method-manual' : 'method-qr'}`}>
        {entry.method}
      </div>
      <div className="att-time">{entry.time}</div>
    </div>
  );
}

/* ─────────────────────────────────────────────
   MODAL — Add/Edit Lecture
───────────────────────────────────────────── */
function LectureModal({ isOpen, lecture, onClose, onSave, subjects, rooms }) {
  const [formData, setFormData] = useState(
    lecture || { subject: '', room: '', time: '', day: '', type: 'online', duration: 60 }
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (lecture) {
      setFormData(lecture);
    } else {
      setFormData({ subject: '', room: '', time: '', day: '', type: 'online', duration: 60 });
    }
    setError(null);
  }, [lecture, isOpen]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    if (!formData.subject || !formData.day || !formData.time || !formData.room) {
      setError('Please fill in all required fields');
      setLoading(false);
      return;
    }

    try {
      await onSave(formData);
      setLoading(false);
      onClose();
    } catch (err) {
      setError(err.message || 'Failed to save lecture');
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  const DAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
  const DURATIONS = [{ v: 60, l: '1 hr' }, { v: 90, l: '1.5 hr' }, { v: 120, l: '2 hr' }, { v: 180, l: '3 hr' }];

  return (
    <div className="lm-overlay">
      <div className="lm-panel">

        {/* ── Accent stripe ── */}
        <div className="lm-stripe" />

        {/* ── Header ── */}
        <div className="lm-head">
          <div>
            <div className="lm-eyebrow">{lecture ? '✏ EDIT' : '＋ NEW'}</div>
            <div className="lm-title">{lecture ? 'Edit Lecture' : 'Add Lecture'}</div>
          </div>
          <button className="lm-x" onClick={onClose} type="button" aria-label="Close">✕</button>
        </div>

        <form onSubmit={handleSubmit} className="lm-form">
          {error && <div className="lm-error">⚠ {error}</div>}

          {/* ── Subject Name (free-text) ── */}
          <div className="lm-field lm-field--full">
            <label className="lm-label">Subject Name <span className="lm-req">*</span></label>
            <input
              className="lm-input"
              type="text"
              placeholder="e.g. Data Structures"
              value={formData.subject}
              onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
              required disabled={loading}
            />
          </div>

          {/* ── Day chips ── */}
          <div className="lm-field lm-field--full">
            <label className="lm-label">Day <span className="lm-req">*</span></label>
            <div className="lm-chips">
              {DAYS.map(d => (
                <button
                  key={d} type="button"
                  className={`lm-chip${formData.day === d ? ' lm-chip--on' : ''}`}
                  onClick={() => !loading && setFormData({ ...formData, day: d })}>
                  {d}
                </button>
              ))}
            </div>
          </div>

          {/* ── Time + Room (free-text) ── */}
          <div className="lm-row">
            <div className="lm-field">
              <label className="lm-label">Time <span className="lm-req">*</span></label>
              <input
                className="lm-input"
                type="time"
                value={formData.time}
                onChange={(e) => setFormData({ ...formData, time: e.target.value })}
                required disabled={loading}
              />
            </div>
            <div className="lm-field">
              <label className="lm-label">Room / Lab <span className="lm-req">*</span></label>
              <input
                className="lm-input"
                type="text"
                placeholder="e.g. Lab-2 / Room 204"
                value={formData.room}
                onChange={(e) => setFormData({ ...formData, room: e.target.value })}
                required disabled={loading}
              />
            </div>
          </div>

          {/* ── Duration chips ── */}
          <div className="lm-field lm-field--full">
            <label className="lm-label">Duration <span className="lm-req">*</span></label>
            <div className="lm-chips">
              {DURATIONS.map(({ v, l }) => (
                <button
                  key={v} type="button"
                  className={`lm-chip lm-chip--wide${(formData.duration || 60) === v ? ' lm-chip--on' : ''}`}
                  onClick={() => !loading && setFormData({ ...formData, duration: v })}>
                  {l}
                </button>
              ))}
            </div>
          </div>

          {/* ── Topic (full width) ── */}
          <div className="lm-field lm-field--full">
            <label className="lm-label">Topic</label>
            <input
              className="lm-input"
              type="text"
              placeholder="e.g. Arrays & Sorting"
              value={formData.topic || ''}
              onChange={(e) => setFormData({ ...formData, topic: e.target.value })}
              disabled={loading}
            />
          </div>

          {/* ── Actions ── */}
          <div className="lm-actions">
            <button className="lm-btn-cancel" type="button" onClick={onClose} disabled={loading}>
              Cancel
            </button>
            <button className="lm-btn-save" type="submit" disabled={loading}>
              {loading ? '⏳ Saving…' : lecture ? '✔ Update Lecture' : '＋ Add Lecture'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────
   MODAL — Faculty Profile
───────────────────────────────────────────── */
function FacultyProfileModal({ isOpen, faculty, onClose, onUpdate }) {
  const [formData, setFormData] = useState(faculty || {});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (faculty) {
      setFormData(faculty);
    }
    setError(null);
  }, [faculty, isOpen]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    if (!formData.firstName || !formData.lastName || !formData.email) {
      setError('Please fill in all required fields');
      setLoading(false);
      return;
    }

    try {
      await onUpdate(formData);
      setLoading(false);
      onClose();
    } catch (err) {
      setError(err.message || 'Failed to update profile');
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  const initials = [formData.firstName, formData.lastName]
    .filter(Boolean).map(n => n[0].toUpperCase()).join('') || '👩‍🏫';

  return (
    <div className="lm-overlay">
      <div className="lm-panel fp-panel">

        {/* ── Accent stripe (teal variant) ── */}
        <div className="lm-stripe fp-stripe" />

        {/* ── Header ── */}
        <div className="lm-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <div className="fp-avatar">{initials}</div>
            <div>
              <div className="lm-eyebrow fp-eyebrow">👤 PROFILE</div>
              <div className="lm-title">Faculty Profile</div>
            </div>
          </div>
          <button className="lm-x" onClick={onClose} type="button" aria-label="Close">✕</button>
        </div>

        <form onSubmit={handleSubmit} className="lm-form">
          {error && <div className="lm-error">⚠ {error}</div>}

          {/* ── Name row ── */}
          <div className="lm-row">
            <div className="lm-field">
              <label className="lm-label">First Name <span className="lm-req">*</span></label>
              <input
                className="lm-input"
                type="text"
                placeholder="e.g. Priya"
                value={formData.firstName || ''}
                onChange={(e) => setFormData({ ...formData, firstName: e.target.value })}
                required disabled={loading}
              />
            </div>
            <div className="lm-field">
              <label className="lm-label">Last Name <span className="lm-req">*</span></label>
              <input
                className="lm-input"
                type="text"
                placeholder="e.g. Mehta"
                value={formData.lastName || ''}
                onChange={(e) => setFormData({ ...formData, lastName: e.target.value })}
                required disabled={loading}
              />
            </div>
          </div>

          {/* ── Contact row ── */}
          <div className="lm-row">
            <div className="lm-field">
              <label className="lm-label">Email <span className="lm-req">*</span></label>
              <input
                className="lm-input"
                type="email"
                placeholder="prof@university.ac.in"
                value={formData.email || ''}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                required disabled={loading}
              />
            </div>
            <div className="lm-field">
              <label className="lm-label">Phone</label>
              <input
                className="lm-input"
                type="tel"
                placeholder="+91 00000 00000"
                value={formData.phone || ''}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                disabled={loading}
              />
            </div>
          </div>

          {/* ── Academic row ── */}
          <div className="lm-row">
            <div className="lm-field">
              <label className="lm-label">Department</label>
              <input
                className="lm-input"
                type="text"
                placeholder="e.g. Computer Science"
                value={formData.department || ''}
                onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                disabled={loading}
              />
            </div>
            <div className="lm-field">
              <label className="lm-label">Office Location</label>
              <input
                className="lm-input"
                type="text"
                placeholder="e.g. Block A, Room 204"
                value={formData.officeLocation || ''}
                onChange={(e) => setFormData({ ...formData, officeLocation: e.target.value })}
                disabled={loading}
              />
            </div>
          </div>

          {/* ── Actions ── */}
          <div className="lm-actions">
            <button className="lm-btn-cancel" type="button" onClick={onClose} disabled={loading}>
              Cancel
            </button>
            <button className="lm-btn-save fp-save" type="submit" disabled={loading}>
              {loading ? '⏳ Saving…' : '✔ Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────
   VIEW — OVERVIEW
───────────────────────────────────────────── */
function ViewOverview({ avg, atRisk, scanCount, totalStudents, setActiveNav, allStudents, lectures }) {
  return (
    <div className="au-up">
      <span className="section-title">Overview</span>

      <div className="overview-stats">
        {[
          { value: `${avg}%`,     label: 'Class Average',  icon: '📊', bg: 'var(--td-teal-light)', nav: 'analytics' },
          { value: totalStudents, label: 'Total Students', icon: '👥', bg: 'var(--td-mint)',        nav: 'students'  },
          { value: atRisk,        label: 'At Risk',        icon: '⚠️', bg: '#fff0ee',            nav: 'students'  },
          { value: scanCount,     label: 'Present Today',  icon: '✅', bg: 'var(--td-acid)',        nav: 'qr'        },
        ].map(s => (
          <div key={s.label} className="overview-stat-card"
            style={{ background: s.bg, cursor: 'pointer' }}
            onClick={() => setActiveNav(s.nav)}>
            <div className="osc-icon">{s.icon}</div>
            <div className="osc-value">{s.value}</div>
            <div className="osc-label">{s.label}</div>
            <div className="osc-hint">Click to view →</div>
          </div>
        ))}
      </div>

      <div className="overview-section">
        <div className="overview-section-header">
          <div className="td-rp-title" style={{ margin: 0 }}>⚠ Students Needing Attention</div>
          <button className="overview-link" onClick={() => setActiveNav('students')}>
            View All Students →
          </button>
        </div>
        <div className="overview-risk-list">
          {allStudents.filter(s => s.risk).slice(0, 5).map(s => (
            <div key={s.enroll} className="overview-risk-card">
              <div className="att-avatar" style={{ background: s.color + '22', color: s.color }}>
                {s.name.split(' ').map(n => n[0]).join('')}
              </div>
              <div>
                <div className="stu-name">{s.name}</div>
                <div className="stu-enroll">{s.enroll}</div>
              </div>
              <div style={{ marginLeft: 'auto', display: 'flex', gap: 6, alignItems: 'center' }}>
                <span style={{
                  fontFamily : 'var(--td-font-mono)', fontSize: 13, fontWeight: 700,
                  color      : 'var(--td-coral)',
                }}>{s.pct}%</span>
                <Tag variant="absent">AT RISK</Tag>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="overview-section">
        <div className="overview-section-header">
          <div className="td-rp-title" style={{ margin: 0 }}>📅 Today's Schedule</div>
          <button className="overview-link" onClick={() => setActiveNav('timetable')}>
            Full Timetable →
          </button>
        </div>
        <div className="overview-schedule-list">
          {lectures.slice(0, 5).map(l => (
            <div key={l.id} className="overview-sched-row">
              <div className="overview-sched-time">{l.time}</div>
              <div className="overview-sched-name">
                {l.subject}
                {l.topic && <span className="overview-sched-topic"> · {l.topic}</span>}
              </div>
              <div className="overview-sched-room">{l.room}</div>
              <Tag variant={l.type === 'online' ? 'online' : 'offline'}>{l.type}</Tag>
              <button className="overview-qr-btn" onClick={() => setActiveNav('qr')}>
                Start QR
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────
   VIEW — QR SESSION
───────────────────────────────────────────── */
function ViewQR({
  qrOn, qrImage, qrT, dur, setDur,
  qrSubject, setQrSubject,
  qrPhase, phaseColor, phaseLabel, pct, fmt,
  totalStudents, scanCount, attendance,
  handleGenerateQR, handleStop, handleSimulateScan,
  setCls, subjects, lectures,
}) {
  return (
    <div className="au-up">
      <div className="qr-section-header">
        <div>
          <span className="section-title">QR Session</span>
          <div className="qr-phase-sub">Teacher generates · Student scans · Face verified</div>
        </div>
        <div className="qr-phase-badge">
          <span className="qr-phase-dot" style={{ background: phaseColor }} />
          <span className="qr-phase-label" style={{ color: phaseColor }}>{phaseLabel}</span>
        </div>
      </div>

      <div className={`qr-gen qr-gen--${qrPhase}`}>
        <div className="qr-gen-display">
          <div className="qr-svg-outer">
            {qrOn && (
              <>
                <div className="qr-ring qr-ring-1" style={{ borderColor: phaseColor }} />
                <div className="qr-ring qr-ring-2" style={{ borderColor: phaseColor + '55' }} />
              </>
            )}

            {qrOn ? (
              qrImage ? (
                <div className="qr-svg-wrap">
                  <img src={qrImage} alt="QR Code" width={120} height={120}
                    style={{ display: 'block', imageRendering: 'pixelated' }} />
                </div>
              ) : (
                <div className="qr-svg-wrap" style={{
                  display: 'flex', alignItems: 'center',
                  justifyContent: 'center', width: 120, height: 120,
                }}>
                  <span style={{ fontSize: 32, opacity: 0.5 }}>⏳</span>
                </div>
              )
            ) : (
              <div className="qr-idle-box">
                <span style={{ fontSize: 40, opacity: 0.12 }}>⬛</span>
                <div className="qr-gen-inactive">QR Inactive</div>
              </div>
            )}

            {qrPhase === 'expired' && (
              <div className="qr-expired-overlay">
                <span>🔒</span><span>EXPIRED</span>
              </div>
            )}
          </div>

          <div className="qr-timer-block">
            <div className="qr-cd" style={{ color: phaseColor }}>
              {qrOn ? fmt(qrT) : '--:--'}
            </div>
            <div className="qr-gen-label">{qrOn ? 'TIME LEFT' : 'QR INACTIVE'}</div>
          </div>

          <div className="qr-prog-track">
            <div className="qr-prog-fill" style={{
              width      : `${pct}%`,
              background : phaseColor,
              transition : 'width 1s linear',
            }} />
          </div>
        </div>

        <div className="qr-gen-ctrl">
          <div className="qr-gen-title">Generate Attendance QR</div>

          <div className="qr-selectors">
            <div className="qr-sel-group">
              <label className="qr-sel-lbl" htmlFor="qr-subject">Subject</label>
              <select 
                id="qr-subject"
                className="qr-sel" 
                value={qrSubject} 
                disabled={qrOn}
                onChange={e => { setQrSubject(e.target.value); setCls(e.target.value); }}>
                <option value="">Select Subject</option>
                {subjects.map(s => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="qr-meta-grid">
            {(() => {
              const matchedLecture = lectures.find(l => l.subject === qrSubject);
              const roomVal = matchedLecture?.room || 'N/A';
              return [
                ['Room',     roomVal],
                ['Students', `${totalStudents} enrolled`],
                ['Geofence', '30m radius'],
                ['Duration', `${dur / 60} min`],
              ].map(([l, v]) => (
                <div className="qr-meta-item" key={l}>
                  <div className="qr-meta-lbl">{l}</div>
                  <div className="qr-meta-val">{v}</div>
                </div>
              ));
            })()}
          </div>

          <div className="qr-dur-row">
            {[[60, '1m'], [120, '2m'], [180, '3m'], [300, '5m']].map(([s, l]) => (
              <button key={s}
                className={`qr-dur-btn${dur === s ? ' active' : ''}`}
                disabled={qrOn}
                onClick={() => setDur(s)}>
                {l}
              </button>
            ))}
          </div>

          <div className="qr-gen-cta">
            {!qrOn ? (
              <Button variant="accent" size="lg" onClick={handleGenerateQR}>
                ⬛ Start QR Session
              </Button>
            ) : (
              <Button variant="coral" size="sm" onClick={handleStop}>
                🔒 Stop Session
              </Button>
            )}
            {qrOn && (
              <div className="qr-live-count">🟢 {scanCount}/{totalStudents} Scanned</div>
            )}
          </div>
        </div>
      </div>

      {qrOn && (
        <div className="att-stream-wrap au-up d-1">
          <div className="att-stream-header">
            <span className="att-stream-title">📋 Live Attendance Stream</span>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <Button variant="ghost" size="xs" onClick={handleSimulateScan}>
                📱 Simulate Scan
              </Button>
              <span className="att-stream-count">
                {attendance.length}/{totalStudents} present
              </span>
            </div>
          </div>

          <div style={{ marginBottom: 12 }}>
            <ProgressBar value={attendance.length} max={totalStudents} showValue={false} size="fat" />
          </div>

          <div className="att-stream-list">
            {attendance.length === 0 ? (
              <div className="att-empty">
                <span>👥</span>
                <span>Waiting for students to scan QR…</span>
              </div>
            ) : (
              attendance.map((entry, i) => <AttendEntry key={i} entry={entry} />)
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/* ─────────────────────────────────────────────
   VIEW — TIMETABLE
───────────────────────────────────────────── */
function ViewTimetable({ setQrSubject, setActiveNav, lectures, onAddLecture, onEditLecture, onDeleteLecture }) {
  const DAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
  const DEFAULT_HOURS = ['09:00', '10:00', '11:00', '12:00', '14:00', '15:00', '16:00'];

  // Derive hours dynamically: merge default slots with any custom times from lectures
  const lectureTimes = lectures.map(l => l.time).filter(Boolean);
  const HOURS = Array.from(new Set([...DEFAULT_HOURS, ...lectureTimes])).sort();

  const lectureMap = {};
  lectures.forEach(l => {
    if (!lectureMap[l.time]) lectureMap[l.time] = {};
    const dayIndex = DAYS.indexOf(l.day);
    if (dayIndex !== -1) {
      lectureMap[l.time][dayIndex] = l;
    }
  });

  return (
    <div className="au-up">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
        <span className="section-title">Weekly Timetable</span>
        <Button variant="accent" size="sm" onClick={onAddLecture}>
          <Icon name="manual" size={12} /> Add Lecture
        </Button>
      </div>

      <div className="tt">
        <div className="tt-head">
          <div className="tt-hcell">TIME</div>
          {DAYS.map(d => <div className="tt-hcell" key={d}>{d}</div>)}
        </div>
        {HOURS.map(h => (
          <div className="tt-row" key={h}>
            <div className="tt-time">{h}</div>
            {DAYS.map((_, di) => {
              const lecture = lectureMap[h]?.[di];
              return (
                <div key={di}
                  className={`tt-slot${lecture ? ` ${lecture.type}` : ''}`}
                  onClick={() => {
                    if (lecture) { setQrSubject(lecture.subject); setActiveNav('qr'); }
                  }}>
                  {lecture ? (
                    <>
                      <div className="tt-slot-name">{lecture.subject}</div>
                      <div className="tt-slot-room">{lecture.room}</div>
                      {lecture.topic && (
                        <div className="tt-slot-topic">{lecture.topic}</div>
                      )}
                      {lecture.duration && (
                        <div className="tt-slot-dur">{lecture.duration >= 60 ? `${lecture.duration / 60}h` : `${lecture.duration}m`}</div>
                      )}
                      <Tag variant={lecture.type === 'online' ? 'online' : 'offline'}>{lecture.type}</Tag>
                      <div style={{ marginTop: 4, display: 'flex', gap: 4 }}>
                        <button 
                          className="tt-edit-btn" 
                          onClick={(e) => {
                            e.stopPropagation();
                            onEditLecture(lecture);
                          }}
                          title="Edit lecture"
                          type="button"
                          aria-label="Edit">
                          ✏️
                        </button>
                        <button 
                          className="tt-del-btn" 
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteLecture(lecture.id);
                          }}
                          title="Delete lecture"
                          type="button"
                          aria-label="Delete">
                          🗑️
                        </button>
                      </div>
                    </>
                  ) : (
                    <div className="tt-add" onClick={onAddLecture}>+</div>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────
   VIEW — STUDENTS
───────────────────────────────────────────── */
function ViewStudents({ cls, atRisk, attendance, setManEnroll, allStudents }) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');

  const filtered = allStudents.filter(s => {
    const matchSearch = s.name.toLowerCase().includes(search.toLowerCase()) ||
                        s.enroll.toLowerCase().includes(search.toLowerCase());
    const matchFilter = filter === 'all'       ? true
                      : filter === 'risk'      ? s.risk
                      : filter === 'excellent' ? s.pct >= 90
                      : true;
    return matchSearch && matchFilter;
  });

  return (
    <div className="au-up">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
        <span className="section-title">Students — {cls}</span>
        <div style={{ display: 'flex', gap: 8 }}>
          <Tag variant="absent">⚠ {atRisk} at risk</Tag>
          <Button variant="ghost" size="sm">
            <Icon name="download" size={12} /> Export
          </Button>
        </div>
      </div>

      <div className="stu-toolbar">
        <input
          className="input stu-search"
          placeholder="Search by name or enrollment…"
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
        <div className="stu-filter-btns">
          {[
            { key: 'all',       label: 'All'         },
            { key: 'risk',      label: '⚠ At Risk'   },
            { key: 'excellent', label: '★ Excellent' },
          ].map(f => (
            <button key={f.key}
              className={`stu-filter-btn${filter === f.key ? ' active' : ''}`}
              onClick={() => setFilter(f.key)}>
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <div className="stu-table">
        <div className="stu-head">
          <div>#</div><div>Student</div><div>Attend.</div><div>Trend</div>
          <div>Today</div><div>Status</div><div>Act</div>
        </div>

        {filtered.length === 0 && (
          <div className="att-empty" style={{ border: 'none', padding: 32 }}>
            <span>🔍</span>
            <span>No students match your search.</span>
          </div>
        )}

        {filtered.map((s, i) => {
          const markedToday = attendance.find(a => a.enroll === s.enroll);
          return (
            <div key={s.enroll} className={`stu-row${s.risk ? ' risk' : ''}`}>
              <div className="stu-rank">{i + 1}</div>
              <div>
                <div className="stu-name">{s.name}</div>
                <div className="stu-enroll">{s.enroll}</div>
              </div>
              <div className="stu-pct"
                style={{ color: s.pct < 75 ? 'var(--td-coral)' : 'var(--td-ink)' }}>
                {s.pct}%
              </div>
              <div style={{
                fontFamily : 'var(--td-font-mono)', fontSize: 11, fontWeight: 700,
                color      : s.trend.startsWith('+') ? '#1a8a00'
                           : s.trend === '0'         ? '#aaa'
                           :                           'var(--td-coral)',
              }}>
                {s.trend}%
              </div>
              <div>
                {markedToday ? (
                  <Tag variant="present">✓ {markedToday.method === 'MANUAL' ? 'Manual' : 'QR'}</Tag>
                ) : (
                  <Tag variant="dim">—</Tag>
                )}
              </div>
              <Tag variant={s.risk ? 'absent' : s.pct >= 90 ? 'present' : 'dim'}>
                {s.risk ? 'AT RISK' : s.pct >= 90 ? 'EXCELLENT' : 'OK'}
              </Tag>
              <Button variant="ghost" size="xs" onClick={() => setManEnroll(s.enroll)}>+1</Button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────
   VIEW — ANALYTICS
───────────────────────────────────────────── */
function ViewAnalytics({ avg, atRisk, scanCount, totalStudents, allStudents }) {
  const WTREND     = [88, 82, 79, 91, 86, 0, 0];
  const WTREND_LBL = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

  return (
    <div className="au-up">
      <span className="section-title">Analytics</span>
      <div className="analytics-grid">
        <div className="analytics-card">
          <div className="analytics-card-title">Class Average</div>
          <div className="analytics-big-val"
            style={{ color: avg < 75 ? 'var(--td-coral)' : 'var(--td-teal)' }}>
            {avg}%
          </div>
          <ProgressBar value={avg} max={100} size="fat" />
          <div className="analytics-note">Target: 75% minimum</div>
        </div>

        <div className="analytics-card">
          <div className="analytics-card-title">At-Risk Students</div>
          <div className="analytics-big-val" style={{ color: 'var(--td-coral)' }}>{atRisk}</div>
          <ProgressBar value={atRisk} max={totalStudents} size="fat" />
          <div className="analytics-note">{atRisk} of {totalStudents} below 75%</div>
        </div>

        <div className="analytics-card">
          <div className="analytics-card-title">Today's Presence</div>
          <div className="analytics-big-val" style={{ color: 'var(--td-teal)' }}>
            {scanCount}/{totalStudents}
          </div>
          <ProgressBar value={scanCount} max={totalStudents} size="fat" />
          <div className="analytics-note">{totalStudents - scanCount} not yet marked</div>
        </div>
      </div>

      <div className="analytics-section">
        <div className="analytics-card-title" style={{ marginBottom: 12 }}>
          AI Dropout Risk Prediction
        </div>
        <div style={{ border: 'var(--td-border-2)', background: '#fff', padding: 16 }}>
          {allStudents.map(s => {
            const risk = 100 - s.pct;
            return (
              <div key={s.enroll} className="dropout-row" style={{ marginBottom: 10 }}>
                <div style={{ width: 110, flexShrink: 0 }}>
                  <div className="stu-name" style={{ fontSize: 11 }}>{s.name}</div>
                  <div className="stu-enroll">{s.enroll}</div>
                </div>
                <div className="dropout-bar-track" style={{ flex: 1 }}>
                  <div className="dropout-bar-fill" style={{
                    width      : `${risk}%`,
                    background : risk > 30 ? 'var(--td-coral)' : 'var(--td-lime)',
                  }} />
                </div>
                <div className="dropout-pct"
                  style={{ color: risk > 30 ? 'var(--td-coral)' : 'var(--td-teal)', width: 36 }}>
                  {risk}%
                </div>
                <Tag variant={risk > 30 ? 'absent' : 'present'}>{risk > 30 ? 'HIGH' : 'LOW'}</Tag>
              </div>
            );
          })}
        </div>
      </div>

      <div className="analytics-section">
        <div className="analytics-card-title" style={{ marginBottom: 12 }}>
          Weekly Attendance Trend
        </div>
        <div style={{ border: 'var(--td-border-2)', background: '#fff', padding: 20 }}>
          <div className="trend-chart" style={{ height: 100 }}>
            {WTREND.map((v, i) => (
              <div key={i}
                className={[
                  'trend-bar',
                  v === 0          ? 'future' : '',
                  v > 0 && v < 75  ? 'danger' : '',
                ].filter(Boolean).join(' ')}
                style={{ height: `${v || 20}%`, position: 'relative' }}>
                {v > 0 && <div className="trend-val">{v}%</div>}
              </div>
            ))}
          </div>
          <div className="trend-labels">
            {WTREND_LBL.map((d, i) => <span key={i}>{d}</span>)}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────
   VIEW — SUBJECT DETAIL
───────────────────────────────────────────── */
function ViewSubjectDetail({ subject, lectures, allStudents, setActiveNav, setQrSubject }) {
  const subjectLectures = lectures.filter(l => l.subject === subject);
  const subjectStudents = allStudents.filter(s => s.subject === subject || true); // all students for now
  const atRisk = allStudents.filter(s => s.risk).length;
  const avg = allStudents.length > 0
    ? Math.round(allStudents.reduce((sum, s) => sum + s.pct, 0) / allStudents.length) : 0;

  const DAY_ORDER = ['MON','TUE','WED','THU','FRI','SAT'];
  const sortedLectures = [...subjectLectures].sort((a, b) =>
    DAY_ORDER.indexOf(a.day) - DAY_ORDER.indexOf(b.day)
  );

  const ACCENT_COLORS = {
    MON:'#bfff00', TUE:'#4dc4c4', WED:'#f5ff47', THU:'#ff5c3a', FRI:'#d4f5f0', SAT:'#e0ddd8'
  };

  return (
    <div className="au-up">
      {/* ── Header ── */}
      <div className="sd-header">
        <div>
          <div className="sd-eyebrow">SUBJECT DETAILS</div>
          <div className="sd-title">{subject}</div>
        </div>
        <div style={{ display:'flex', gap:8 }}>
          <button className="sd-qr-btn" onClick={() => { setQrSubject(subject); setActiveNav('qr'); }}>
            ⬛ Start QR
          </button>
          <button className="sd-back-btn" onClick={() => setActiveNav('dashboard')}>
            ← Back
          </button>
        </div>
      </div>

      {/* ── Stats row ── */}
      <div className="sd-stats">
        {[
          { icon:'📚', val: subjectLectures.length, label:'Lectures Scheduled' },
          { icon:'👥', val: allStudents.length,      label:'Enrolled Students'  },
          { icon:'📊', val: `${avg}%`,               label:'Class Average'      },
          { icon:'⚠️', val: atRisk,                  label:'At Risk'            },
        ].map(s => (
          <div key={s.label} className="sd-stat-card">
            <div className="sd-stat-icon">{s.icon}</div>
            <div className="sd-stat-val">{s.val}</div>
            <div className="sd-stat-lbl">{s.label}</div>
          </div>
        ))}
      </div>

      {/* ── Schedule for this subject ── */}
      <div className="sd-section">
        <div className="sd-section-title">📅 Schedule</div>
        {sortedLectures.length === 0 ? (
          <div className="att-empty">
            <span>📭</span>
            <span>No lectures scheduled for {subject} yet</span>
          </div>
        ) : (
          <div className="sd-schedule-list">
            {sortedLectures.map(l => (
              <div key={l.id} className="sd-sched-card">
                <div className="sd-day-badge" style={{ background: ACCENT_COLORS[l.day] || '#eee', color:'#0d0d0d' }}>
                  {l.day}
                </div>
                <div className="sd-sched-info">
                  <div className="sd-sched-time">{l.time}</div>
                  <div className="sd-sched-room">{l.room}</div>
                  {l.topic && <div className="sd-sched-topic">{l.topic}</div>}
                </div>
                <div className="sd-sched-dur">
                  {l.duration ? `${l.duration >= 60 ? l.duration/60+'h' : l.duration+'m'}` : '1h'}
                </div>
                <button
                  className="sd-qr-small"
                  onClick={() => { setQrSubject(subject); setActiveNav('qr'); }}>
                  Start QR →
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ── Student attendance snapshot ── */}
      <div className="sd-section">
        <div className="sd-section-title">👥 Student Snapshot</div>
        <div className="sd-student-list">
          {allStudents.slice(0, 8).map(s => (
            <div key={s.enroll} className="sd-student-row">
              <div className="att-avatar" style={{ background: s.color+'22', color: s.color, width:28, height:28, fontSize:10 }}>
                {s.name.split(' ').map(n=>n[0]).join('')}
              </div>
              <div style={{ flex:1 }}>
                <div className="stu-name" style={{ fontSize:11 }}>{s.name}</div>
                <div className="stu-enroll">{s.enroll}</div>
              </div>
              <div className="sd-pct" style={{ color: s.pct < 75 ? 'var(--td-coral)' : 'var(--td-teal)' }}>
                {s.pct}%
              </div>
              <div className={`sd-risk-tag${s.risk ? ' sd-risk-tag--on' : ''}`}>
                {s.risk ? 'AT RISK' : 'OK'}
              </div>
            </div>
          ))}
          {allStudents.length > 8 && (
            <button className="sd-more-btn" onClick={() => setActiveNav('students')}>
              View all {allStudents.length} students →
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════
   MAIN COMPONENT
═══════════════════════════════════════════════ */
export default function TeacherDashboard({ user = {}, onNavigate }) {

  const [activeNav,  setActiveNav]  = useState('dashboard');
  const [cls,        setCls]        = useState('CS301');
  const [faculty, setFaculty] = useState(null);
  const [lectures, setLectures] = useState([]);
  const [allStudents, setAllStudents] = useState([]);
  const [showFacultyModal, setShowFacultyModal] = useState(false);
  const [showLectureModal, setShowLectureModal] = useState(false);
  const [editingLecture, setEditingLecture] = useState(null);

  /* ── QR state ── */
  const [qrOn,      setQrOn]      = useState(false);
  const [qrImage,   setQrImage]   = useState(null);
  const [qrT,       setQrT]       = useState(0);
  const [dur,       setDur]       = useState(300);
  const [qrSubject, setQrSubject] = useState('CS301');
  const [qrRoom,    setQrRoom]    = useState('Room 204');
  const [manEnroll, setManEnroll] = useState('');

  /* ── attendance stream ── */
  const [attendance, setAttendance] = useState([]);
  const [scanCount,  setScanCount]  = useState(0);
  const [teacherIp,  setTeacherIp]  = useState(()=>localStorage.getItem('attendalra_teacher_ip')||null);

  const timerRef      = useRef(null);
  const totalStudents = allStudents.length;
  const atRisk        = allStudents.filter(s => s.risk).length;
  const avg           = allStudents.length > 0
    ? Math.round(allStudents.reduce((sum, s) => sum + s.pct, 0) / allStudents.length)
    : 0;

  const fmt = s =>
    `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

  const qrPhase = !qrOn
    ? (qrImage === null ? 'idle' : 'expired')
    : qrT > 60 ? 'active' : qrT > 0 ? 'expiring' : 'expired';

  const phaseColor = {
    idle     : 'var(--td-mid-gray)',
    active   : 'var(--td-lime)',
    expiring : 'var(--td-acid)',
    expired  : 'var(--td-coral)',
  }[qrPhase];

  const phaseLabel = {
    idle     : 'INACTIVE',
    active   : 'LIVE · SCANNING',
    expiring : 'EXPIRING',
    expired  : 'EXPIRED',
  }[qrPhase];

  const pct = qrOn ? (qrT / dur) * 100 : 0;

  /* ── Load faculty data on mount + restore from localStorage ── */
  useEffect(() => {
    // Restore lectures from localStorage first (instant, offline-safe)
    const cached = getLectures();
    if (cached.length > 0) setLectures(cached);

    const loadFacultyData = async () => {
      try {
        const facultyId = localStorage.getItem('facultyId') || '1';
        
        const facultyData = await fetchWithErrorHandling(API_ENDPOINTS.FACULTY_PROFILE(facultyId));
        setFaculty(facultyData);
        saveFaculty(facultyData); // sync to student dashboard

        const classesData = await fetchWithErrorHandling(API_ENDPOINTS.GET_CLASSES(facultyId));
        if (classesData.classes && classesData.classes.length > 0) {
          setCls(classesData.classes[0].code);
          
          const lecturesData = await fetchWithErrorHandling(API_ENDPOINTS.GET_LECTURES(classesData.classes[0].id));
          const fetchedLectures = lecturesData.lectures || [];
          setLectures(fetchedLectures);
          saveLectures(fetchedLectures); // sync to student dashboard

          const studentsData = await fetchWithErrorHandling(API_ENDPOINTS.GET_CLASS_STUDENTS(classesData.classes[0].id));
          setAllStudents(studentsData.students || []);
        }
      } catch (error) {
        console.error('Failed to load faculty data:', error);
        // lectures already restored from localStorage above
      }
    };

    loadFacultyData();
  }, []);

  /* ── Sync lectures to localStorage whenever they change ── */
  useEffect(() => {
    saveLectures(lectures);
  }, [lectures]);

  /* ── Fetch & store teacher IP on mount, refresh every 60s ── */
  useEffect(() => {
    const fetch_ip = async () => {
      try {
        const r = await fetch('https://api.ipify.org?format=json', { cache: 'no-store' });
        const d = await r.json();
        localStorage.setItem('attendalra_teacher_ip', d.ip);
        setTeacherIp(d.ip);
      } catch { /* network unavailable */ }
    };
    fetch_ip();
    const iv = setInterval(fetch_ip, 60000);
    return () => clearInterval(iv);
  }, []);

  /* ── countdown effect ── */
  useEffect(() => {
    if (!qrOn) return;
    setQrT(dur);
    clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      setQrT(prev => {
        if (prev <= 1) {
          clearInterval(timerRef.current);
          setQrOn(false);
          setQrImage(null);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timerRef.current);
  }, [qrOn, dur]);

  useEffect(() => () => clearInterval(timerRef.current), []);

  /* ── handlers ── */
  const handleGenerateQR = async () => {
    clearInterval(timerRef.current);
    setAttendance([]);
    setScanCount(0);
    const matchedLecture = lectures.find(l => l.subject === qrSubject);
    const room = matchedLecture?.room || '';

    // 1. Capture teacher IP fresh at session start
    let snapIp = null;
    try {
      const ir = await fetch('https://api.ipify.org?format=json', { cache: 'no-store' });
      const id = await ir.json();
      snapIp = id.ip;
      localStorage.setItem('attendalra_teacher_ip', snapIp);
      setTeacherIp(snapIp);
    } catch { /* use last cached */ snapIp = localStorage.getItem('attendalra_teacher_ip'); }

    // 2. Capture teacher GPS at session start
    let snapLat = null, snapLng = null;
    try {
      const pos = await new Promise((res, rej) =>
        navigator.geolocation.getCurrentPosition(res, rej, { timeout: 6000, maximumAge: 0 })
      );
      snapLat = pos.coords.latitude;
      snapLng = pos.coords.longitude;
    } catch { /* GPS unavailable — geo-fence will be skipped on student side */ }

    // Store fencing data so student can read it
    localStorage.setItem('attendalra_fence', JSON.stringify({
      ip: snapIp, lat: snapLat, lng: snapLng, ts: Date.now()
    }));

    // Broadcast QR session with fence data embedded
    const sessionId = `qr-${Date.now()}`;
    startQRSession({
      subject   : qrSubject,
      room,
      duration  : dur,
      sessionId,
      fenceIp   : snapIp,
      fenceLat  : snapLat,
      fenceLng  : snapLng,
    });
    setQrOn(true);

    // Generate QR code locally — encode "attendalra:<sessionId>"
    try {
      const qrData = `attendalra:${sessionId}`;
      const dataUrl = await generateQRDataURL(qrData);
      if(dataUrl) setQrImage(dataUrl);
    } catch(err) {
      console.warn('QR generation failed:', err);
      // QR session still active, teacher can show sessionId manually
    }
  };

  const handleStop = () => {
    clearInterval(timerRef.current);
    setQrOn(false);
    setQrImage(null);
    endQRSession(); // notify student dashboard
  };

  const handleSimulateScan = () => {
    if (!qrOn || allStudents.length === 0) return;
    const marked = attendance.map(a => a.enroll);
    const avail  = allStudents.filter(s => !marked.includes(s.enroll));
    if (!avail.length) return;
    const student = avail[Math.floor(Math.random() * avail.length)];
    setAttendance(a => [{
      ...student,
      method : 'QR+FACE',
      time   : new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
    }, ...a]);
    setScanCount(c => c + 1);
  };

  const handleManualMark = () => {
    if (!manEnroll.trim()) return;
    const student = allStudents.find(
      s => s.enroll.toLowerCase() === manEnroll.trim().toLowerCase()
    );
    const marked = attendance.map(a => a.enroll);
    if (!student || marked.includes(student.enroll)) { setManEnroll(''); return; }
    setAttendance(a => [{
      ...student,
      method : 'MANUAL',
      time   : new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
    }, ...a]);
    setManEnroll('');
  };

  const handleAddLecture = async (lectureData) => {
    try {
      const res = await fetchWithErrorHandling(API_ENDPOINTS.ADD_LECTURE(cls), {
        method: 'POST',
        body: JSON.stringify(lectureData),
      });
      setLectures(prev => [...prev, res.lecture]);
    } catch (error) {
      // Fallback: add locally with a generated id so timetable updates immediately
      const localLecture = {
        ...lectureData,
        id: `local-${Date.now()}`,
      };
      setLectures(prev => [...prev, localLecture]);
    }
  };

  const handleEditLecture = async (lectureData) => {
    try {
      const res = await fetchWithErrorHandling(API_ENDPOINTS.UPDATE_LECTURE(editingLecture.id), {
        method: 'PUT',
        body: JSON.stringify(lectureData),
      });
      setLectures(prev => prev.map(l => l.id === editingLecture.id ? res.lecture : l));
      setEditingLecture(null);
    } catch (error) {
      // Fallback: update locally
      setLectures(prev => prev.map(l =>
        l.id === editingLecture.id ? { ...lectureData, id: editingLecture.id } : l
      ));
      setEditingLecture(null);
    }
  };

  const handleDeleteLecture = async (lectureId) => {
    if (!window.confirm('Are you sure you want to delete this lecture?')) return;
    try {
      await fetchWithErrorHandling(API_ENDPOINTS.DELETE_LECTURE(lectureId), { method: 'DELETE' });
    } catch (error) {
      // Fallback: delete locally (continue below)
    }
    setLectures(prev => prev.filter(l => l.id !== lectureId));
  };

  const handleUpdateFaculty = async (facultyData) => {
    try {
      const facultyId = localStorage.getItem('facultyId') || '1';
      const res = await fetchWithErrorHandling(API_ENDPOINTS.FACULTY_UPDATE(facultyId), {
        method: 'PUT',
        body: JSON.stringify(facultyData),
      });
      setFaculty(res.faculty);
      saveFaculty(res.faculty); // sync to student dashboard
    } catch (error) {
      // Fallback: save locally anyway
      setFaculty(prev => ({ ...prev, ...facultyData }));
      saveFaculty({ ...facultyData });
    }
  };

  const NAV = [
    { id: 'dashboard', icon: 'dashboard', label: 'Overview'    },
    { id: 'qr',        icon: 'qr',        label: 'Generate QR' },
    { id: 'timetable', icon: 'timetable', label: 'Timetable'   },
    { id: 'students',  icon: 'students',  label: 'Students'    },
    { id: 'analytics', icon: 'chart',     label: 'Analytics'   },
  ];

  const DEFAULT_SUBJECTS = ['CS301', 'CS302', 'CS303', 'CS304', 'CS305', 'CS306'];
  const DEFAULT_ROOMS    = ['Room 204', 'Room 106', 'Room 301', 'Lab-1', 'Lab-2', 'Seminar Hall'];

  // For modal dropdowns: keep defaults. For sidebar: only show subjects that have lectures
  const subjects         = Array.from(new Set(lectures.map(l => l.subject).filter(Boolean)));
  const subjectsForModal = Array.from(new Set([...DEFAULT_SUBJECTS, ...lectures.map(l => l.subject)]));
  const rooms            = Array.from(new Set([...DEFAULT_ROOMS, ...lectures.map(l => l.room)]));

  const renderView = () => {
    switch (activeNav) {
      case 'dashboard':
        return (
          <ViewOverview
            avg={avg} atRisk={atRisk}
            scanCount={scanCount} totalStudents={totalStudents}
            setActiveNav={setActiveNav}
            allStudents={allStudents}
            lectures={lectures}
          />
        );
      case 'qr':
        return (
          <ViewQR
            qrOn={qrOn} qrImage={qrImage} qrT={qrT}
            dur={dur} setDur={setDur}
            qrSubject={qrSubject} setQrSubject={setQrSubject}
            qrPhase={qrPhase} phaseColor={phaseColor} phaseLabel={phaseLabel}
            pct={pct} fmt={fmt}
            totalStudents={totalStudents} scanCount={scanCount}
            attendance={attendance}
            handleGenerateQR={handleGenerateQR}
            handleStop={handleStop}
            handleSimulateScan={handleSimulateScan}
            setCls={setCls}
            subjects={subjects}
            lectures={lectures}
          />
        );
      case 'timetable':
        return (
          <ViewTimetable
            setQrSubject={setQrSubject}
            setActiveNav={setActiveNav}
            lectures={lectures}
            onAddLecture={() => setShowLectureModal(true)}
            onEditLecture={(l) => { setEditingLecture(l); setShowLectureModal(true); }}
            onDeleteLecture={handleDeleteLecture}
          />
        );
      case 'students':
        return (
          <ViewStudents
            cls={cls} atRisk={atRisk}
            attendance={attendance}
            setManEnroll={setManEnroll}
            allStudents={allStudents}
          />
        );
      case 'subject':
        return (
          <ViewSubjectDetail
            subject={cls}
            lectures={lectures}
            allStudents={allStudents}
            setActiveNav={setActiveNav}
            setQrSubject={setQrSubject}
          />
        );
      case 'analytics':
        return (
          <ViewAnalytics
            avg={avg} atRisk={atRisk}
            scanCount={scanCount} totalStudents={totalStudents}
            allStudents={allStudents}
          />
        );
      default:
        return null;
    }
  };

  return (
    <div className="td">
      <nav className="td-nav">
        <div className="td-logo">
          ATTEND<span style={{ color: 'var(--td-teal-light)' }}>ALRA</span>
        </div>
        <div className="td-nav-center">
          Faculty Portal 
        </div>
        <div className="td-nav-right">
          {qrOn && (
            <span className="td-nav-live">🔴 Live Session — {fmt(qrT)}</span>
          )}
          <button 
            className="faculty-profile-btn" 
            onClick={() => setShowFacultyModal(true)}
            title="Edit profile"
            type="button"
            aria-label="Faculty profile">
            <div className="td-avatar">{faculty?.firstName?.[0] || '👩‍🏫'}</div>
          </button>
          <Button variant="ghost" size="sm" onClick={() => onNavigate('landing')}
            style={{ color: '#111', backgroundColor: '#ffffff', borderColor: '#ccc' }}>
            <Icon name="logout" size={12} /> Logout
          </Button>
        </div>
      </nav>

      <div className="td-layout">
        <aside className="td-sidebar">
          <div className="sidebar-section">Portal</div>
          {NAV.map(x => (
            <div key={x.id}
              className={`sidebar-item${activeNav === x.id ? ' active' : ''}`}
              onClick={() => setActiveNav(x.id)}>
              <span className="sidebar-icon"><Icon name={x.icon} size={14} /></span>
              {x.label}
              {x.id === 'qr' && qrOn && (
                <span className="sidebar-live-dot" />
              )}
            </div>
          ))}

          <div className="sidebar-section">My Classes</div>
          {subjects.length === 0 ? (
            <div style={{ padding:'8px 16px', fontFamily:'var(--td-font-mono)', fontSize:10, color:'#444', fontStyle:'italic' }}>
              Add lectures to see classes
            </div>
          ) : subjects.map(c => (
            <div key={c}
              className={`td-class-chip${cls === c && activeNav === 'subject' ? ' active' : ''}`}
              onClick={() => { setCls(c); setQrSubject(c); setActiveNav('subject'); }}>
              {c}
            </div>
          ))}

          <div className="td-today-box">
            <div className="td-today-num">{lectures.length}</div>
            <div className="td-today-lbl">Lectures</div>
          </div>
        </aside>

        <main className="td-content">
          {renderView()}
        </main>

        <aside className="td-right">
          {qrOn && (
            <div>
              <div className="td-rp-title">Live Session</div>
              <div className="live-card au-scale">
                <div className="live-badge"><div className="live-dot" />LIVE</div>
                <div className="live-cls">{qrSubject} — In Progress</div>
                <div className="live-count">
                  {scanCount}
                  <span style={{ fontSize: 18, color: '#555' }}>/{totalStudents}</span>
                </div>
                <div style={{ marginTop: 10 }}>
                  <ProgressBar value={scanCount} max={totalStudents} showValue={false} size="fat" />
                </div>
              </div>
            </div>
          )}

          <div>
            <div className="td-rp-title">Class Metrics</div>
            <div className="td-stats">
              {[
                { value: `${avg}%`,      label: 'Class Avg',   bg: 'var(--td-teal-light)' },
                { value: totalStudents,  label: 'Students',    bg: 'var(--td-mint)'       },
                { value: String(atRisk), label: 'At Risk',     bg: '#fff0ee'              },
                { value: `${scanCount}`, label: 'Present Now', bg: 'var(--td-acid)'       },
              ].map(s => (
                <div key={s.label} style={{ padding: 12, border: 'var(--td-border-2)', background: s.bg }}>
                  <div style={{ fontFamily: 'var(--td-font-display)', fontSize: 34, lineHeight: 1 }}>
                    {s.value}
                  </div>
                  <div style={{ fontFamily: 'var(--td-font-mono)', fontSize: 9, fontWeight: 700,
                    letterSpacing: '.1em', textTransform: 'uppercase', color: '#666', marginTop: 2 }}>
                    {s.label}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div>
            <div className="td-rp-title">Quick Actions</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {[
                { label: '⬛ Start QR', nav: 'qr'        },
                { label: '📅 Timetable',  nav: 'timetable' },
                { label: '👥 Students',   nav: 'students'  },
                { label: '📊 Analytics',       nav: 'analytics' },
              ].map(a => (
                <button key={a.nav}
                  className={`quick-action-btn${activeNav === a.nav ? ' active' : ''}`}
                  onClick={() => setActiveNav(a.nav)}>
                  {a.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="td-rp-title">Network</div>
            <div style={{ padding: '10px 12px', border: 'var(--td-border-2)', background: 'var(--td-off-white)', display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ width: 9, height: 9, borderRadius: '50%', background: teacherIp ? '#00c853' : '#ff4444', border: '2px solid var(--td-ink)', flexShrink: 0, animation: teacherIp ? 'td-pulse 1.4s ease-out infinite' : 'none' }} />
              <div>
                <div style={{ fontFamily: 'var(--td-font-mono)', fontSize: 9, color: 'var(--td-mid-gray)', textTransform: 'uppercase', letterSpacing: '.1em', marginBottom: 2 }}>Teacher WiFi IP</div>
                <div style={{ fontFamily: 'var(--td-font-mono)', fontSize: 12, fontWeight: 700 }}>{teacherIp || 'Detecting…'}</div>
              </div>
            </div>
          </div>

          <div>
            <div className="td-rp-title">Manual Attendance</div>
            <div className="manual-box">
              <div className="input-group" style={{ marginBottom: 8 }}>
                <input
                  className="input"
                  placeholder="Enrollment no."
                  value={manEnroll}
                  onChange={e => setManEnroll(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && handleManualMark()}
                />
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <Button variant="teal"  size="sm" full onClick={handleManualMark}>Mark</Button>
                <Button variant="ghost" size="sm" full onClick={() => setManEnroll('')}>Clear</Button>
              </div>
            </div>
          </div>
        </aside>
      </div>

      <FacultyProfileModal
        isOpen={showFacultyModal}
        faculty={faculty}
        onClose={() => setShowFacultyModal(false)}
        onUpdate={handleUpdateFaculty}
      />

      <LectureModal
        isOpen={showLectureModal}
        lecture={editingLecture}
        onClose={() => { setShowLectureModal(false); setEditingLecture(null); }}
        onSave={editingLecture ? handleEditLecture : handleAddLecture}
        subjects={subjectsForModal}
        rooms={['Room 204', 'Room 106', 'Room 301', 'Lab-1', 'Lab-2', 'Seminar Hall']}
      />
    </div>
  );
}