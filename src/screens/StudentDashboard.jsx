import { useState, useEffect, useCallback } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import "./StudentDashboard.css";
import Button from '../components/shared/Button.jsx';
import { Tag as SharedTag, ProgressBar } from '../components/shared/index.jsx';
import Icon from '../components/Icon.jsx';
import {
  getLectures, getQRSession,
  markAttendance as syncMarkAttendance, getFaculty, onSync, KEYS
} from "./Dashboardsync.js";
import { markAttendance } from "../api/api";   // ← unified function (no more markQRAttendance)
import QRScannerPanel from './QRScannerPanel';

/* ─────────────────────────────────────────────
   CONSTANTS & HELPERS
───────────────────────────────────────────── */
const PALETTE = ['#8DBCC7', '#F5FF47', '#FF5C3A', '#BFFF00', '#C4E1E6', '#A4CCD9', '#FFD166', '#06D6A0', '#EF476F', '#118AB2', '#9381FF', '#FFB347'];
const DAYS_LABEL = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const DAYS_SHORT = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

function strColor(s = '') { let h = 0; for (let i = 0; i < s.length; i++)h = s.charCodeAt(i) + ((h << 5) - h); return PALETTE[Math.abs(h) % PALETTE.length]; }
function initials(name = '') { return name.trim().split(' ').filter(Boolean).map(w => w[0]).join('').toUpperCase().slice(0, 2) || '?'; }

const LS = {
  get: (k, fb = null) => { try { const v = localStorage.getItem(k); return v !== null ? JSON.parse(v) : fb; } catch { /* ignore */ return fb; } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ } },
  del: (k) => { try { localStorage.removeItem(k); } catch { /* ignore */ } },
};

const NAV_ITEMS = [
  { id: 'dashboard', icon: 'dashboard', label: 'Dashboard', section: 'main' },
  { id: 'scan', icon: 'scan', label: 'Scan QR', section: 'main' },
  { id: 'subjects', icon: 'chart', label: 'My Subjects', section: 'main' },
  { id: 'history', icon: 'calendar', label: 'Attendance Log', section: 'main' },
  { id: 'trends', icon: 'trend_up', label: 'Trends', section: 'analytics' },
  { id: 'risk', icon: 'warning', label: 'Risk Alerts', section: 'analytics' },
  { id: 'profile', icon: 'dashboard', label: 'My Profile', section: 'account' },
];

/* ── GLOBAL STYLES injected once ── */
const STYLES = `
@import url('https://fonts.googleapis.com/css2?family=Bebas+Neue&family=Space+Mono:wght@400;700&family=DM+Sans:ital,wght@0,300;0,400;0,500;0,600;1,400&display=swap');
:root{--ink:#0d0d0d;--off:#f5f4f0;--white:#ffffff;--teal:#1a7a8a;--teal-l:#8DBCC7;--teal-ll:#C4E1E6;--lime:#b8f000;--acid:#F5FF47;--coral:#FF5C3A;--gray:#888;--gray-l:#e8e8e5;--border:1.5px solid #0d0d0d;--border2:2px solid #0d0d0d;--shadow:3px 3px 0 #0d0d0d;--fd:'Bebas Neue',sans-serif;--fm:'Space Mono',monospace;--fb:'DM Sans',sans-serif;--ease:cubic-bezier(.22,1,.36,1)}
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
body{font-family:var(--fb);background:var(--off);color:var(--ink);min-height:100vh;overflow-x:hidden}
::-webkit-scrollbar{width:5px;height:5px}::-webkit-scrollbar-thumb{background:var(--teal)}::-webkit-scrollbar-track{background:var(--gray-l)}
@keyframes fadeUp{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:translateY(0)}}
@keyframes pulse{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.5;transform:scale(1.35)}}
@keyframes scanLine{0%{top:8px}100%{top:calc(100% - 8px)}}
@keyframes stampIn{0%{opacity:0;transform:scale(.6) rotate(-6deg)}80%{transform:scale(1.05) rotate(1deg)}100%{opacity:1;transform:scale(1) rotate(0)}}
.au{animation:fadeUp .38s var(--ease) both}.au1{animation-delay:.07s}.au2{animation-delay:.14s}.stamp{animation:stampIn .5s var(--ease) both}
.nav{position:sticky;top:0;z-index:100;display:flex;align-items:center;justify-content:space-between;padding:0 22px;height:54px;background:var(--ink);color:var(--off);border-bottom:3px solid var(--teal)}
.nav-logo{font-family:var(--fd);font-size:26px;letter-spacing:1px;line-height:1}.nav-logo em{color:var(--teal-l);font-style:normal}
.nav-center{font-family:var(--fm);font-size:10px;color:#555;letter-spacing:3px;text-transform:uppercase}
.nav-user{display:flex;align-items:center;gap:12px}
.nav-name{font-family:var(--fm);font-size:12px;font-weight:700;color:var(--off)}
.nav-enroll{font-family:var(--fm);font-size:9px;color:var(--teal-l);letter-spacing:1px}
.nav-av{width:32px;height:32px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-family:var(--fd);font-size:13px;border:2px solid var(--teal-l);cursor:pointer;font-style:normal}
.alert{display:flex;align-items:center;padding:7px 22px;font-family:var(--fm);font-size:11px;font-weight:700;transition:all .3s;gap:8px}
.alert.safe{background:#d4f7c5;color:#1a6b00;border-bottom:2px solid #8be56a}
.alert.danger{background:#ffe4de;color:var(--coral);border-bottom:2px solid var(--coral)}
.alert-dot{display:inline-block;width:8px;height:8px;border-radius:50%;animation:pulse 1.5s infinite;flex-shrink:0}
.alert.safe .alert-dot{background:#4cbb17}.alert.danger .alert-dot{background:var(--coral)}
.alert-demo{margin-left:auto;background:none;border:1px solid currentColor;color:inherit;font-family:var(--fm);font-size:9px;padding:3px 8px;cursor:pointer;letter-spacing:.05em}
.live-banner{background:var(--ink);color:var(--lime);padding:8px 22px;display:flex;align-items:center;justify-content:space-between;font-family:var(--fm);font-size:11px;font-weight:700;letter-spacing:.06em}
.live-dot{display:inline-block;width:8px;height:8px;border-radius:50%;background:var(--lime);animation:pulse 1.2s infinite;margin-right:7px;vertical-align:middle}
.layout{display:grid;grid-template-columns:214px 1fr 256px;min-height:calc(100vh - 54px)}
.sidebar{background:var(--ink);color:var(--off);padding:18px 0;border-right:3px solid var(--teal);display:flex;flex-direction:column;position:sticky;top:54px;height:calc(100vh - 54px);overflow-y:auto}
.sb-sect{font-family:var(--fm);font-size:9px;letter-spacing:3px;color:#444;padding:14px 18px 6px;text-transform:uppercase}
.sb-item{display:flex;align-items:center;gap:10px;padding:10px 18px;font-family:var(--fm);font-size:11px;cursor:pointer;transition:all .15s;border-left:3px solid transparent;color:#999;user-select:none}
.sb-item:hover{background:rgba(255,255,255,.05);color:var(--off)}.sb-item.active{background:rgba(26,122,138,.15);border-left-color:var(--teal);color:var(--teal-l)}
.sb-icon{font-size:13px;width:18px;text-align:center;display:flex;align-items:center;justify-content:center}
.sb-badge{background:var(--coral);color:#fff;font-size:9px;padding:1px 5px;border-radius:999px;margin-left:auto;font-family:var(--fm)}
.sb-badge.live{background:var(--teal)}
.sb-att{margin:auto 14px 14px;border:1.5px solid #292929;padding:13px;background:rgba(255,255,255,.02)}
.sb-att-lbl{font-family:var(--fm);font-size:9px;letter-spacing:2px;color:#444;text-transform:uppercase;margin-bottom:3px}
.sb-att-pct{font-family:var(--fd);font-size:44px;line-height:1}
.sb-pill{margin-top:8px;background:var(--coral);color:#fff;font-family:var(--fm);font-size:9px;padding:3px 8px;display:inline-block}
.main{padding:22px;overflow-y:auto}
.sec-title{font-family:var(--fd);font-size:30px;letter-spacing:.5px}
.ch{display:flex;align-items:center;justify-content:space-between;margin-bottom:18px;gap:12px}
.hud-lbl{font-family:var(--fm);font-size:10px;color:var(--gray);letter-spacing:1px;text-transform:uppercase}
.pb-wrap{width:100%}.pb-lbl{font-family:var(--fm);font-size:10px;display:flex;justify-content:space-between;margin-bottom:3px}
.pb-track{background:#e0e0e0;border:1px solid #ccc;overflow:hidden}.pb-track.thin{height:6px}.pb-track.fat{height:12px}
.pb-fill{height:100%;transition:width 1s var(--ease)}
.tag{display:inline-block;font-family:var(--fm);font-size:9px;font-weight:700;padding:2px 8px;letter-spacing:.5px;text-transform:uppercase;border:1.5px solid}
.tag-present{background:#d4f7c5;color:#1a6b00;border-color:#8be56a}.tag-absent{background:#ffe4de;color:var(--coral);border-color:var(--coral)}
.tag-late{background:#fff9d6;color:#7a6b00;border-color:var(--acid)}.tag-ok{background:#d4f7c5;color:#1a6b00;border-color:#8be56a}
.tag-risk{background:#ffe4de;color:var(--coral);border-color:var(--coral)}.tag-online{background:#dff0ff;color:#005599;border-color:#99ccff}.tag-offline{background:#f0f0f0;color:#444;border-color:#ccc}
.subj-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(258px,1fr));gap:13px}
.subj-card{border:var(--border);background:#fff;padding:13px;position:relative;overflow:hidden;transition:transform .14s,box-shadow .14s;animation:fadeUp .38s both}
.subj-card:hover{transform:translate(-2px,-2px);box-shadow:var(--shadow)}
.subj-cbar{position:absolute;top:0;left:0;right:0;height:4px}
.subj-name{font-family:var(--fm);font-size:11px;font-weight:700;margin-top:6px}.subj-teacher{font-size:11px;color:var(--gray);margin:3px 0 8px}
.subj-pct{font-family:var(--fd);font-size:40px;line-height:1;margin-bottom:6px}
.subj-meta{display:flex;justify-content:space-between;align-items:center;margin-top:8px;font-size:10px;color:var(--gray);font-family:var(--fm)}
.qr-panel{border:var(--border2);background:#fff;padding:20px;display:flex;gap:20px;align-items:flex-start;margin-top:14px;box-shadow:var(--shadow);animation:fadeUp .3s both}
.qr-mock{display:flex;flex-direction:column;align-items:center;gap:8px;border:var(--border2);padding:16px 18px;background:#f9f9f9;min-width:116px;position:relative;overflow:hidden}
.qr-line{position:absolute;left:0;right:0;height:2px;background:var(--coral);animation:scanLine 2s linear infinite}
.qr-timer{font-family:var(--fd);font-size:52px;line-height:1;color:var(--teal)}.qr-lbl{font-family:var(--fm);font-size:10px;color:var(--gray);letter-spacing:1px;text-transform:uppercase}
.qr-done{font-family:var(--fm);font-size:11px;font-weight:700;border:1.5px solid var(--teal);padding:8px 12px;background:#e8f5f8;color:var(--teal);display:flex;flex-direction:column;gap:8px}
.qr-marked{font-family:var(--fm);font-size:11px;font-weight:700;background:#d4f7c5;border:1.5px solid #8be56a;padding:8px 12px;color:#1a6b00}
.qr-error{font-family:var(--fm);font-size:11px;font-weight:700;background:#fff0ee;border:1.5px solid var(--coral);padding:8px 12px;color:var(--coral)}
.cal-grid{display:grid;grid-template-columns:repeat(7,1fr);gap:3px}
.cal-hdr{display:flex;align-items:center;justify-content:center;height:22px;background:var(--ink);color:var(--off);font-family:var(--fm);font-size:8px}
.cal-cell{display:flex;align-items:center;justify-content:center;height:23px;font-family:var(--fm);font-size:9px;border:1px solid #e0e0e0}
.cal-cell.present{background:#d4f7c5;color:#1a6b00}.cal-cell.absent{background:#ffe4de;color:var(--coral)}.cal-cell.late{background:#fff9d6;color:#7a6b00}
.cal-cell-lg{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;height:40px;border:1.5px solid #e0e0e0;font-family:var(--fm)}
.cal-cell-lg.present{background:#d4f7c5;border-color:#8be56a;color:#1a6b00}.cal-cell-lg.absent{background:#ffe4de;border-color:var(--coral);color:var(--coral)}.cal-cell-lg.late{background:#fff9d6;border-color:var(--acid);color:#7a6b00}
.cal-day-n{font-size:11px;font-weight:700}.cal-day-s{font-size:10px}
.rp{background:#fff;border-left:3px solid var(--ink);padding:18px 15px;display:flex;flex-direction:column;gap:22px;overflow-y:auto;position:sticky;top:54px;height:calc(100vh - 54px)}
.rp-title{font-family:var(--fm);font-size:10px;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:var(--gray);margin-bottom:9px}
.streak-box{border:var(--border2);background:var(--ink);color:var(--lime);padding:11px 15px;text-align:center;box-shadow:var(--shadow)}
.streak-n{font-family:var(--fd);font-size:54px;line-height:1}.streak-l{font-family:var(--fm);font-size:9px;letter-spacing:2px;text-transform:uppercase;color:#555}
.hs-box{display:flex;align-items:center;gap:10px;border:var(--border);padding:10px 12px}
.hs-dot{width:10px;height:10px;border-radius:50%;flex-shrink:0}.hs-dot.on{background:var(--lime);box-shadow:0 0 8px var(--lime);animation:pulse 1.5s infinite}.hs-dot.off{background:var(--coral)}
.hs-name{font-family:var(--fm);font-size:11px;font-weight:700}.hs-sub{font-size:10px;color:var(--gray)}
.sched-item{display:flex;align-items:center;gap:10px;padding:7px 0;border-bottom:1px solid #f0f0f0}
.sched-t{font-family:var(--fd);font-size:22px;min-width:54px;color:var(--teal)}.sched-n{font-family:var(--fm);font-size:11px;font-weight:700}.sched-r{font-size:10px;color:var(--gray)}
.trend-row{display:flex;align-items:center;gap:12px;border:var(--border);padding:10px 12px;background:#fff;animation:fadeUp .38s both}
.trend-bars{display:flex;gap:4px;align-items:flex-end;height:48px;flex:1}
.trend-bwrap{display:flex;flex-direction:column;align-items:center;gap:2px;flex:1;height:100%}
.trend-bar{width:100%;border-radius:1px;transition:height .8s var(--ease)}.trend-blbl{font-family:var(--fm);font-size:7px;color:var(--gray)}
.heatmap{border:var(--border2);background:#fff;padding:15px;box-shadow:var(--shadow);margin-top:14px}
.hm-hdr{font-family:var(--fm);font-size:8px;color:var(--gray);text-align:center;padding:3px 0}
.hm-day{font-family:var(--fm);font-size:9px;font-weight:700;display:flex;align-items:center}
.hm-cell{font-family:var(--fm);font-size:8px;text-align:center;padding:6px 2px;border:1px solid rgba(0,0,0,.05);cursor:default;transition:transform .12s}
.hm-cell:hover{transform:scale(1.15);z-index:2;position:relative;box-shadow:var(--shadow)}
.hm-leg{display:flex;gap:10px;margin-top:10px;align-items:center;font-family:var(--fm);font-size:9px;flex-wrap:wrap}
.hm-sw{display:inline-block;width:10px;height:10px;border:1px solid #ccc;vertical-align:middle;margin-right:4px}
.risk-card{border:2px solid;padding:13px;position:relative;overflow:hidden;background:#fff}
.risk-card.danger{border-color:var(--coral);background:#fff6f4}.risk-card.warn{border-color:var(--acid);background:#fffde6}
.risk-hdr{font-family:var(--fm);font-size:10px;font-weight:700;letter-spacing:1px;text-transform:uppercase;padding:8px 12px;border:var(--border);margin-bottom:12px}
.risk-note{font-family:var(--fm);font-size:10px;border-top:1.5px solid;padding-top:8px;margin-top:8px}
.log-row{display:flex;align-items:center;gap:12px;padding:10px 0;border-bottom:1px solid #f0f0f0}
.log-dot{width:10px;height:10px;border-radius:50%;flex-shrink:0}
.info-box{border:var(--border);padding:26px 20px;text-align:center;background:#f9f9f9;display:flex;flex-direction:column;align-items:center;gap:8px;margin-top:14px}
.section{margin-bottom:28px}
.empty-state{text-align:center;padding:36px 20px;border:2px dashed #ddd;color:var(--gray);font-family:var(--fm);font-size:12px;display:flex;flex-direction:column;align-items:center;gap:6px}
.profile-card{display:flex;align-items:center;gap:18px;border:var(--border2);padding:22px;background:#fff;box-shadow:var(--shadow);margin-bottom:22px}
.profile-av{width:68px;height:68px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-family:var(--fd);font-size:28px;border:3px solid var(--ink);flex-shrink:0}
.profile-name{font-family:var(--fd);font-size:30px;letter-spacing:.3px;line-height:1}
.profile-enroll{font-family:var(--fm);font-size:11px;color:var(--teal);letter-spacing:1px;margin-top:3px}
.profile-meta{font-size:11px;color:var(--gray);margin-top:5px}
.profile-details{border:var(--border);background:#fff;overflow:hidden;margin-bottom:24px}
.profile-row{display:flex;align-items:center;padding:10px 16px;border-bottom:1px solid #f0f0f0}
.profile-row:last-child{border-bottom:none}
.profile-key{font-family:var(--fm);font-size:10px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:var(--gray);min-width:110px;flex-shrink:0}
.profile-val{font-family:var(--fm);font-size:11px;color:var(--ink)}
.modal-overlay{position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:400;display:flex;align-items:center;justify-content:center;padding:20px}
.modal-panel{background:#fff;border:var(--border2);padding:28px 32px;max-width:560px;width:100%;box-shadow:6px 6px 0 #0d0d0d;max-height:90vh;overflow-y:auto}
.form-row{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-bottom:14px}
.form-row.full{grid-template-columns:1fr}
.field-wrap{display:flex;flex-direction:column;gap:5px}
.field-lbl{font-family:var(--fm);font-size:10px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:var(--gray)}
.field-inp{border:var(--border);background:var(--off);font-family:var(--fm);font-size:12px;padding:9px 12px;outline:none;transition:border-color .15s,box-shadow .15s;color:var(--ink);width:100%}
.field-inp:focus{border-color:var(--teal);box-shadow:0 0 0 3px rgba(26,122,138,.1)}.field-inp.error{border-color:var(--coral);box-shadow:0 0 0 3px rgba(255,92,58,.1)}
.color-row{display:flex;gap:8px;flex-wrap:wrap;margin-top:3px}
.color-swatch{width:26px;height:26px;border:2px solid transparent;cursor:pointer;transition:transform .14s,border-color .14s}
.color-swatch:hover{transform:scale(1.15)}.color-swatch.sel{border-color:var(--ink);transform:scale(1.15)}
`;

/* ─────────────────────────────────────────────
   REUSABLE SMALL COMPONENTS
───────────────────────────────────────────── */
function PBar({ value, size = 'thin', label }) {
  const col = value >= 75 ? 'var(--teal)' : value >= 50 ? '#c8a900' : 'var(--coral)';
  return (
    <div className="pb-wrap">
      {label && <div className="pb-lbl"><span>{label}</span><span>{value}%</span></div>}
      <div className={`pb-track ${size}`}>
        <div className="pb-fill" style={{ width: `${Math.min(value, 100)}%`, background: col }} />
      </div>
    </div>
  );
}

function Tag({ v, children }) { return <span className={`tag tag-${v}`}>{children}</span>; }

function EngRing({ value, size = 100 }) {
  const r = 38, circ = 2 * Math.PI * r, fill = circ * (1 - Math.min(value, 100) / 100);
  const col = value >= 75 ? 'var(--lime)' : value >= 50 ? 'var(--acid)' : 'var(--coral)';
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" style={{ flexShrink: 0 }}>
      <circle cx="50" cy="50" r={r} fill="none" stroke="#ddd" strokeWidth="8" />
      <circle cx="50" cy="50" r={r} fill="none" stroke={col} strokeWidth="8" strokeLinecap="square"
        strokeDasharray={circ} strokeDashoffset={fill} transform="rotate(-90 50 50)"
        style={{ transition: 'stroke-dashoffset 1s cubic-bezier(.22,1,.36,1)' }} />
      <text x="50" y="44" textAnchor="middle" fontFamily="Bebas Neue" fontSize="20" fill="#0d0d0d">{value}%</text>
      <text x="50" y="58" textAnchor="middle" fontFamily="Space Mono" fontSize="7" fill="#888">OVERALL</text>
    </svg>
  );
}

/* ─────────────────────────────────────────────
   EDIT PROFILE MODAL
───────────────────────────────────────────── */
function EditProfileModal({ profile, onSave, onClose }) {
  const [form, setForm] = useState({ ...profile });
  const upd = (k, v) => setForm(f => ({ ...f, [k]: v }));
  const save = () => {
    onSave({ ...form, name: form.name.trim(), enrollNo: form.enrollNo.trim().toUpperCase(), avatar: initials(form.name) });
    onClose();
  };
  return (
    <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal-panel au">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 22 }}>
          <div style={{ fontFamily: 'var(--fd)', fontSize: 26 }}>Edit Profile</div>
          <button style={{ background: 'none', border: 'none', fontSize: 20, cursor: 'pointer', color: 'var(--gray)' }} onClick={onClose}>✕</button>
        </div>
        <div className="form-row">
          <div className="field-wrap"><label className="field-lbl">Full Name</label><input className="field-inp" value={form.name} onChange={e => upd('name', e.target.value)} /></div>
          <div className="field-wrap"><label className="field-lbl">Enrollment No.</label><input className="field-inp" value={form.enrollNo} onChange={e => upd('enrollNo', e.target.value.toUpperCase())} /></div>
        </div>
        <div className="form-row">
          <div className="field-wrap"><label className="field-lbl">Email</label><input className="field-inp" type="email" value={form.email || ''} onChange={e => upd('email', e.target.value)} /></div>
          <div className="field-wrap"><label className="field-lbl">Phone</label><input className="field-inp" value={form.phone || ''} onChange={e => upd('phone', e.target.value)} /></div>
        </div>
        <div className="form-row">
          <div className="field-wrap"><label className="field-lbl">Branch</label><input className="field-inp" value={form.branch || ''} onChange={e => upd('branch', e.target.value)} /></div>
          <div className="field-wrap">
            <label className="field-lbl">Semester</label>
            <select className="field-inp" value={form.semester || ''} onChange={e => upd('semester', e.target.value)}>
              {[1, 2, 3, 4, 5, 6, 7, 8].map(s => <option key={s} value={s}>Semester {s}</option>)}
            </select>
          </div>
        </div>
        <div className="field-wrap" style={{ marginBottom: 20 }}>
          <label className="field-lbl">Profile Colour</label>
          <div className="color-row">
            {PALETTE.map(c => (
              <div key={c} className={`color-swatch${form.color === c ? ' sel' : ''}`} style={{ background: c }} onClick={() => upd('color', c)} />
            ))}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button style={{ fontFamily: 'var(--fm)', fontSize: 11, fontWeight: 700, padding: '8px 16px', border: 'var(--border)', cursor: 'pointer', background: 'var(--teal)', color: '#fff', boxShadow: 'var(--shadow)' }} onClick={save}>✔ Save Changes</button>
          <button style={{ fontFamily: 'var(--fm)', fontSize: 11, padding: '8px 16px', border: '1px solid #ddd', cursor: 'pointer', background: 'none', color: 'var(--gray)' }} onClick={onClose}>Cancel</button>
        </div>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────
   QR PANEL
   Calls real backend via markAttendance() from api.js.
   loading + error states added.
   step 1 → backend call → step 2 (face prompt) → step 3 (done)
───────────────────────────────────────────── */
function QRPanel({ hotspot, onClose, session, profile, onMarkAttendance, alreadyMarked }) {
  const duration = session?.duration || 300;
  const [timer, setTimer] = useState(() => {
    if (session?.startedAt) return Math.max(0, duration - Math.floor((Date.now() - session.startedAt) / 1000));
    return duration;
  });
  const [step, setStep] = useState(alreadyMarked ? 3 : 1);
  const [loading, setLoading] = useState(false);
  const [errMsg, setErrMsg] = useState('');

  useEffect(() => {
    if (step === 3) return;
    const iv = setInterval(() => {
      setTimer(t => { if (t <= 1) { clearInterval(iv); onClose(); return 0; } return t - 1; });
    }, 1000);
    return () => clearInterval(iv);
  }, [step, onClose]);

  const fmt = t => `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;

  const handleScan = async () => {
    setLoading(true);
    setErrMsg('');
    const ok = await onMarkAttendance(session.sessionId);
    setLoading(false);
    if (ok) setStep(2);
    else setErrMsg('Could not mark attendance. Please try again.');
  };

  if (!hotspot) return (
    <div className="info-box" style={{ background: '#fff0ee', borderColor: 'var(--coral)', color: 'var(--coral)', marginTop: 14 }}>
      ⚠ Connect to teacher's hotspot first!
    </div>
  );
  if (!session) return (
    <div className="info-box" style={{ background: '#fffde6', borderColor: 'var(--acid)', marginTop: 14 }}>
      <div style={{ fontSize: 28 }}>⏳</div>
      <div style={{ fontFamily: 'var(--fm)', fontSize: 12, fontWeight: 700 }}>Waiting for Teacher</div>
      <div style={{ fontSize: 11, color: 'var(--gray)' }}>No active QR session — ask your teacher to start one.</div>
      <button style={{ marginTop: 6, fontFamily: 'var(--fm)', fontSize: 10, padding: '5px 12px', border: '1px solid #ddd', cursor: 'pointer', background: 'none', color: 'var(--gray)' }} onClick={onClose}>Close</button>
    </div>
  );

  return (
    <div className="qr-panel">
      <div className="qr-mock">
        <div className="qr-line" />
        <div style={{ fontSize: 52, lineHeight: 1 }}>⬛</div>
        <div className="qr-lbl">{session.subject}{session.room ? ' · ' + session.room : ''}</div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, flex: 1 }}>
        <div className="qr-lbl">Session expires in</div>
        <div className="qr-timer">{fmt(timer)}</div>
        <div style={{ fontFamily: 'var(--fm)', fontSize: 10, color: 'var(--gray)' }}>
          Scanning as <strong>{profile?.name}</strong> · {profile?.enrollNo}
        </div>

        {step === 1 && !alreadyMarked && (
          <>
            <Button variant="teal" size="sm" disabled={loading} onClick={handleScan}>
              <Icon name="scan" size={12} /> {loading ? 'Marking…' : 'Simulate QR Scan ✓'}
            </Button>
            {errMsg && <div className="qr-error">⚠ {errMsg}</div>}
          </>
        )}

        {step === 2 && (
          <div className="qr-done">
            <span>✓ QR Verified — Face scan next</span>
            <Button variant="teal" size="sm" onClick={() => setStep(3)}>Verify Face →</Button>
          </div>
        )}

        {(step === 3 || alreadyMarked) && (
          <div className="qr-marked stamp">✅ Attendance Marked — {session.subject}</div>
        )}

        <button style={{ marginTop: 4, fontFamily: 'var(--fm)', fontSize: 10, padding: '5px 12px', border: '1px solid #ddd', cursor: 'pointer', background: 'none', color: 'var(--gray)' }} onClick={onClose}>✕ Close</button>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────
   HEATMAP
───────────────────────────────────────────── */
function AttendanceHeatmap({ attendanceLog, subjects }) {
  const NUM_DAYS = 28;
  const today = new Date();
  const days = Array.from({ length: NUM_DAYS }, (_, i) => {
    const d = new Date(today);
    d.setDate(today.getDate() - NUM_DAYS + 1 + i);
    return d.toISOString().split('T')[0];
  });
  const lookup = {};
  (attendanceLog || []).forEach(entry => {
    if (!lookup[entry.date]) lookup[entry.date] = {};
    lookup[entry.date][entry.subject] = entry.status;
  });
  const cellColor = s => s === 'present' ? 'var(--lime)' : s === 'absent' ? 'var(--coral)' : '#f0f0f0';
  const cellText = s => s === 'present' ? '✓' : s === 'absent' ? '✗' : '';

  if (subjects.length === 0) return (
    <div className="empty-state" style={{ marginTop: 14 }}>
      <div style={{ fontSize: 28 }}>📊</div>
      <div>No subjects yet — heatmap appears once teacher adds lectures.</div>
    </div>
  );
  return (
    <div className="heatmap au au2">
      <div style={{ display: 'grid', gridTemplateColumns: `80px repeat(${NUM_DAYS},1fr)`, gap: 3, marginBottom: 3 }}>
        <div />
        {days.map((d, i) => {
          const dt = new Date(d); const isW = i % 7 === 0;
          return <div key={d} className="hm-hdr" style={{ fontSize: 7, fontWeight: isW ? 700 : 400, color: isW ? 'var(--ink)' : 'var(--gray)' }}>{isW ? `${dt.getDate()}/${dt.getMonth() + 1}` : ''}</div>;
        })}
      </div>
      {subjects.map(s => (
        <div key={s.code} style={{ display: 'grid', gridTemplateColumns: `80px repeat(${NUM_DAYS},1fr)`, gap: 3, marginBottom: 3 }}>
          <div className="hm-day" style={{ fontSize: 9, overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }} title={s.name || s.code}>
            {s.code.length > 8 ? s.code.slice(0, 7) + '…' : s.code}
          </div>
          {days.map(d => {
            const status = lookup[d]?.[s.code];
            return <div key={d} className="hm-cell" title={`${s.code} · ${d} · ${status || 'no record'}`} style={{ background: cellColor(status), color: status === 'absent' ? '#fff' : status === 'present' ? 'var(--ink)' : '#ccc', padding: '3px 1px' }}>{cellText(status)}</div>;
          })}
        </div>
      ))}
      <div className="hm-leg">
        <span style={{ color: 'var(--gray)' }}>Legend:</span>
        {[['var(--lime)', 'Present'], ['var(--coral)', 'Absent'], ['#f0f0f0', 'No record']].map(([c, l]) => (
          <span key={l} style={{ display: 'flex', alignItems: 'center' }}>
            <span className="hm-sw" style={{ background: c, border: c === '#f0f0f0' ? '1px solid #ccc' : '1px solid rgba(0,0,0,.1)' }} />{l}
          </span>
        ))}
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════
   MAIN COMPONENT
═══════════════════════════════════════════════ */
export default function StudentDashboard({ user = {} }) {

  useEffect(() => {
    if (document.getElementById('sd-gs')) return;
    const el = document.createElement('style'); el.id = 'sd-gs'; el.textContent = STYLES;
    document.head.appendChild(el);
  }, []);

  const navigate = useNavigate();
  const location = useLocation();

  const routeStudentId = location.state?.studentId || localStorage.getItem("studentId");
  const routeStudentName = location.state?.studentName || localStorage.getItem("studentName");

  const [profile, setProfile] = useState(() => {
    const saved = LS.get('attendalra_student_profile');
    if (saved) return saved;
    if (routeStudentId || routeStudentName) {
      const s = {
        name: routeStudentName || 'Student',
        enrollNo: routeStudentId || '',
        email: user?.email || '',
        phone: user?.phone || '',
        semester: user?.semester || '',
        branch: user?.branch || '',
        section: user?.section || '',
        color: user?.color || PALETTE[0],
        role: 'student',
        avatar: initials(routeStudentName || 'S'),
        createdAt: Date.now(),
      };
      LS.set('attendalra_student_profile', s); return s;
    }
    if (user && (user.name || user.enrollment)) {
      const s = {
        name: user.name || user.enrollment || 'Student',
        enrollNo: user.enrollment || user.enrollNo || '',
        email: user.email || '',
        phone: user.phone || '',
        semester: user.semester || '',
        branch: user.branch || '',
        section: user.section || '',
        color: user.color || PALETTE[0],
        role: 'student',
        avatar: initials(user.name || user.enrollment || 'S'),
        createdAt: Date.now(),
      };
      LS.set('attendalra_student_profile', s); return s;
    }
    return null;
  });

  const [showEditModal, setShowEditModal] = useState(false);
  const [nav, setNav] = useState('dashboard');
  const [hotspot, setHotspot] = useState(true);
  const [qrOpen, setQrOpen] = useState(false);
  const [lectures, setLectures] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [activeQrSession, setActiveQrSession] = useState(null);
  const [faculty, setFaculty] = useState(null);
  const [attendanceLog, setAttendanceLog] = useState(() => LS.get('attendalra_att_log', []));
  const [markedSessions, setMarkedSessions] = useState(() => LS.get('attendalra_marked', {}));

  useEffect(() => { LS.set('attendalra_att_log', attendanceLog); }, [attendanceLog]);
  useEffect(() => { LS.set('attendalra_marked', markedSessions); }, [markedSessions]);

  const subjectsWithPct = subjects.map(s => {
    const logs = attendanceLog.filter(l => l.subject === s.code);
    const total = logs.length; const present = logs.filter(l => l.status === 'present').length;
    return { ...s, pct: total > 0 ? Math.round((present / total) * 100) : 0, total, present };
  });

  const overall = subjectsWithPct.length ? Math.round(subjectsWithPct.reduce((a, s) => a + s.pct, 0) / subjectsWithPct.length) : 0;
  const atRisk = subjectsWithPct.filter(s => s.pct < 75);
  const minSubj = subjectsWithPct.length ? subjectsWithPct.reduce((a, b) => a.pct < b.pct ? a : b) : null;

  const streak = (() => {
    const byDate = {};
    attendanceLog.forEach(l => { if (l.status === 'present') byDate[l.date] = (byDate[l.date] || 0) + 1; });
    let c = 0;
    for (const d of Object.keys(byDate).sort().reverse()) { if (byDate[d] > 0) c++; else break; }
    return c;
  })();

  const todayDay = DAYS_SHORT[new Date().getDay()];
  const todaySchedule = lectures.filter(l => (l.day || '').toUpperCase() === todayDay).sort((a, b) => (a.time || '').localeCompare(b.time || ''));

  const calData = (() => {
    const now = new Date(); const y = now.getFullYear(), m = now.getMonth();
    const dim = new Date(y, m + 1, 0).getDate();
    const firstDow = (new Date(y, m, 1).getDay() + 6) % 7;
    const byDay = {};
    attendanceLog.forEach(l => {
      const d = new Date(l.date);
      if (d.getFullYear() === y && d.getMonth() === m) { const k = d.getDate(); byDay[k] = byDay[k] || { p: 0, a: 0 }; if (l.status === 'present') byDay[k].p++; else byDay[k].a++; }
    });
    const cells = DAYS_LABEL.map(d => ({ label: d, type: 'hdr' }));
    for (let i = 0; i < firstDow; i++) cells.push({ label: '', type: 'empty' });
    for (let d = 1; d <= dim; d++) { const r = byDay[d]; cells.push({ label: d, type: !r ? '' : r.p > 0 ? 'present' : 'absent' }); }
    return cells;
  })();

  const monthLabel = new Date().toLocaleString('default', { month: 'long', year: 'numeric' });

  const loadFromSync = useCallback(() => {
    const lecs = getLectures(); setLectures(lecs);
    const f = getFaculty(); if (f) setFaculty(f);
    const seen = new Set(); const derived = [];
    lecs.forEach(l => {
      if (l.subject && !seen.has(l.subject)) {
        seen.add(l.subject);
        derived.push({
          id: l.subject, code: l.subject, name: l.topic || l.subject,
          teacher: f ? `${f.firstName || ''} ${f.lastName || ''}`.trim() || 'Faculty' : 'Faculty',
          room: l.room || '', day: l.day || '', time: l.time || '', color: l.color || strColor(l.subject)
        });
      }
    });
    setSubjects(derived);
    const qr = getQRSession(); setActiveQrSession(qr?.active ? qr : null);
  }, []);

  useEffect(() => {
    loadFromSync();
    const unsub = onSync(key => { if ([KEYS.LECTURES, KEYS.QR_SESSION, KEYS.FACULTY].includes(key)) loadFromSync(); });
    return unsub;
  }, []);

  useEffect(() => { if (!hotspot) setQrOpen(false); }, [hotspot]);

  /* ─────────────────────────────────────────────
     handleMarkAttendance  (async — calls backend)
     Returns true on success, false on hard failure.
     409 duplicate → treated as success (already marked).
  ───────────────────────────────────────────── */
  const handleMarkAttendance = async (sessionId) => {
    if (!profile || markedSessions[sessionId]) return false;

    const session = activeQrSession;

    try {
      await markAttendance({
        session_id: session?.session_id || sessionId,
        course_id: session?.subject || '',
        image: '',                        // face verify is server-side via start_attendance
        enrollment: profile.enrollNo,
        name: profile.name,
        faculty_id: session?.faculty_id || '',
      });
    } catch (err) {
      const status = err?.response?.status;
      if (status === 409) {
        // Already marked on server — still update local UI so student sees ✅
      } else if (status === 400) {
        console.error('Invalid/expired session:', err);
        return false;                           // hard fail — show error in QRPanel
      } else {
        console.error('Attendance mark failed:', err);
        // Network error etc. — fall through and update local state anyway
      }
    }

    // ── Update Dashboardsync localStorage (teacher sees scan count) ──
    syncMarkAttendance(sessionId, {
      enroll: profile.enrollNo,
      name: profile.name,
      color: profile.color,
      time: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
      method: 'QR+FACE',
    });

    setMarkedSessions(prev => ({ ...prev, [sessionId]: true }));

    if (session?.subject) {
      const today = new Date().toISOString().split('T')[0];
      setAttendanceLog(prev => {
        if (prev.find(l => l.sessionId === sessionId)) return prev;
        return [...prev, { date: today, subject: session.subject, status: 'present', sessionId }];
      });
    }

    return true;
  };

  const saveProfile = (p) => {
    setProfile(p); LS.set('attendalra_student_profile', p);
    localStorage.setItem('studentName', p.name);
    localStorage.setItem('studentId', p.enrollNo);
  };

  const handleLogout = () => {
    if (window.confirm('Log out? Your attendance data stays saved on this device.')) {
      LS.del('attendalra_student_profile');
      localStorage.removeItem('studentId');
      localStorage.removeItem('studentName');
      navigate('/');
    }
  };

  const handleNav = (id) => {
    if (id === 'scan') { setNav('scan'); setQrOpen(true); }
    else { setNav(id); setQrOpen(false); }
  };

  if (!profile) return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', fontFamily: 'var(--fm)', fontSize: 13, color: 'var(--gray)' }}>
      Loading profile…
    </div>
  );

  /* ── Shared SubjectGrid ── */
  const SubjectGrid = () => (
    <div className="subj-grid">
      {subjectsWithPct.length === 0 ? (
        <div className="empty-state" style={{ gridColumn: '1/-1' }}>
          <div style={{ fontSize: 32 }}>📚</div>
          <strong>No subjects yet</strong>
          <div style={{ color: 'var(--gray)', fontSize: 11 }}>Subjects appear automatically when your teacher adds lectures to the timetable.</div>
        </div>
      ) : subjectsWithPct.map((s, i) => (
        <div key={s.id} className="subj-card" style={{ animationDelay: `${i * 0.06}s` }}>
          <div className="subj-cbar" style={{ background: s.color }} />
          <div className="subj-name">{s.code}{s.name !== s.code ? ` — ${s.name}` : ''}</div>
          <div className="subj-teacher">{s.teacher}</div>
          <div className="subj-pct" style={{ color: s.pct < 75 ? 'var(--coral)' : s.pct >= 90 ? '#1a8a00' : 'var(--ink)' }}>{s.pct}%</div>
          <PBar value={s.pct} size="thin" />
          <div className="subj-meta">
            <span>{s.present}/{s.total} classes</span>
            <Tag v={s.pct >= 75 ? 'ok' : 'risk'}>{s.pct >= 75 ? 'OK' : 'AT RISK'}</Tag>
          </div>
          {s.room && <div style={{ fontFamily: 'var(--fm)', fontSize: 9, color: 'var(--gray)', marginTop: 5 }}>{s.room}{s.day ? ` · ${s.day}` : ''}{s.time ? ` ${s.time}` : ''}</div>}
        </div>
      ))}
    </div>
  );

  /* ── View renderer ── */
  const renderContent = () => {
    switch (nav) {

      case 'dashboard': return (
        <>
          <section className="section">
            <div className="ch au">
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <span className="sec-title">Mark Attendance</span>
                <Button variant="teal" size="sm" disabled={!hotspot} onClick={() => setQrOpen(true)}>
                  <Icon name="scan" size={12} />{activeQrSession ? '🟢 Live Session' : '◉ QR Scan'}
                </Button>
                {activeQrSession && !qrOpen && (
                  <span style={{ fontFamily: 'var(--fm)', fontSize: 10, color: 'var(--teal)', border: '1.5px solid var(--teal)', padding: '3px 8px', background: '#e8f5f8' }}>
                    {activeQrSession.subject} · Active
                  </span>
                )}
              </div>
              <EngRing value={overall} size={80} />
            </div>
            {qrOpen && <QRScannerPanel
              hotspot={hotspot}
              onClose={() => setQrOpen(false)}
              session={activeQrSession}
              profile={profile}
              onMarkAttendance={handleMarkAttendance}
              alreadyMarked={activeQrSession && !!markedSessions[activeQrSession.sessionId]}
            />}
          </section>
          <section className="section au au1">
            <div className="ch"><span className="sec-title">Subjects Overview</span><span className="hud-lbl">{subjectsWithPct.length} enrolled</span></div>
            <SubjectGrid />
          </section>
        </>
      );

      case 'scan': return (
        <section>
          <div className="ch au">
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <span className="sec-title">Scan QR Code</span>
              <Button variant="teal" size="sm" disabled={!hotspot} onClick={() => setQrOpen(true)}>
                <Icon name="scan" size={12} />{activeQrSession ? '🟢 Scan Live QR' : '◉ Open Scanner'}
              </Button>
            </div>
            <EngRing value={overall} size={80} />
          </div>
          {qrOpen
            ? <QRScannerPanel
              hotspot={hotspot}
              onClose={() => setQrOpen(false)}
              session={activeQrSession}
              profile={profile}
              onMarkAttendance={handleMarkAttendance}
              alreadyMarked={activeQrSession && !!markedSessions[activeQrSession.sessionId]}
            />
            : <div className="info-box" style={activeQrSession ? { background: '#e8fff0', borderColor: 'var(--teal)' } : {}}>
              <div style={{ fontSize: 40 }}>{activeQrSession ? '🟢' : '📷'}</div>
              <div style={{ fontFamily: 'var(--fm)', fontSize: 13, fontWeight: 700, marginTop: 8 }}>{activeQrSession ? `Live: ${activeQrSession.subject}` : 'Ready to Scan'}</div>
              <div style={{ fontSize: 11, color: 'var(--gray)' }}>{activeQrSession ? `${activeQrSession.subject}${activeQrSession.room ? ' · ' + activeQrSession.room : ''} — click Scan Live QR above` : 'Press "Open Scanner" to begin QR attendance'}</div>
            </div>
          }
        </section>
      );

      case 'subjects': return (
        <section>
          <div className="ch au"><span className="sec-title">My Subjects</span><span className="hud-lbl">{subjectsWithPct.length} enrolled</span></div>
          <SubjectGrid />
        </section>
      );

      case 'history': return (
        <section>
          <div className="ch au"><span className="sec-title">Attendance Log</span><span className="hud-lbl">{monthLabel}</span></div>
          <div style={{ border: 'var(--border2)', background: '#fff', padding: 16, marginBottom: 20 }} className="au au1">
            <div className="cal-grid">
              {calData.map((d, i) =>
                d.type === 'hdr' ? <div key={i} className="cal-hdr">{d.label}</div>
                  : d.type === 'empty' ? <div key={i} style={{ height: 40, border: '1px solid transparent' }} />
                    : <div key={i} className={`cal-cell-lg${d.type ? ' ' + d.type : ''}`}>
                      <span className="cal-day-n">{d.label}</span>
                      <span className="cal-day-s">{d.type === 'present' ? '✓' : d.type === 'absent' ? '✗' : ''}</span>
                    </div>
              )}
            </div>
            {(() => {
              const p = attendanceLog.filter(l => l.status === 'present').length;
              const a = attendanceLog.filter(l => l.status === 'absent').length;
              return <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}><Tag v="present">✓ Present ({p})</Tag><Tag v="absent">✗ Absent ({a})</Tag></div>;
            })()}
          </div>
          <div className="ch" style={{ marginBottom: 12 }}><span className="sec-title" style={{ fontSize: 20 }}>Subject-wise Breakdown</span></div>
          {subjectsWithPct.length === 0
            ? <div className="empty-state">No subjects yet. Subjects appear once the teacher adds lectures.</div>
            : <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {subjectsWithPct.map(s => (
                <div key={s.id} className="log-row">
                  <div className="log-dot" style={{ background: s.color }} />
                  <div style={{ flex: 1 }}>
                    <div style={{ fontFamily: 'var(--fm)', fontSize: 11, fontWeight: 700 }}>{s.code}{s.name !== s.code ? ` — ${s.name}` : ''}</div>
                    <div style={{ fontSize: 10, color: 'var(--gray)', marginTop: 2 }}>{s.present} present / {s.total - s.present} absent of {s.total}</div>
                  </div>
                  <div style={{ width: 120 }}><PBar value={s.pct} size="thin" /></div>
                  <div style={{ fontFamily: 'var(--fd)', fontSize: 28, minWidth: 52, textAlign: 'right', color: s.pct < 75 ? 'var(--coral)' : 'var(--ink)' }}>{s.pct}%</div>
                </div>
              ))}
            </div>
          }
        </section>
      );

      case 'trends': return (
        <section>
          <div className="ch au"><span className="sec-title">Attendance Trends</span><span className="hud-lbl">Per-Subject</span></div>
          {subjectsWithPct.length === 0
            ? <div className="empty-state">No data yet. Start marking attendance to see trends.</div>
            : <>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 28 }}>
                {subjectsWithPct.map((s, i) => {
                  const bars = [6, 5, 4, 3, 2, 1, 0].map(w => {
                    const logs = attendanceLog.filter(l => { if (l.subject !== s.code) return false; const diff = Math.floor((Date.now() - new Date(l.date)) / (7 * 24 * 3600 * 1000)); return diff === w; });
                    if (!logs.length) return s.pct > 0 ? Math.max(20, s.pct - w * 6) : 0;
                    return Math.round(logs.filter(l => l.status === 'present').length / logs.length * 100);
                  });
                  return (
                    <div key={s.id} className="trend-row" style={{ animationDelay: `${i * 0.07}s` }}>
                      <div style={{ fontFamily: 'var(--fm)', fontSize: 10, fontWeight: 700, minWidth: 64 }}>{s.code}</div>
                      <div className="trend-bars">
                        {bars.map((v, j) => (
                          <div key={j} className="trend-bwrap">
                            <div className="trend-bar" style={{ height: `${v}%`, background: v > 85 ? 'var(--lime)' : v > 65 ? 'var(--teal)' : 'var(--coral)' }} />
                            <span className="trend-blbl">W{j + 1}</span>
                          </div>
                        ))}
                      </div>
                      <div style={{ fontFamily: 'var(--fd)', fontSize: 28, minWidth: 52, textAlign: 'right', color: s.pct < 75 ? 'var(--coral)' : 'var(--ink)' }}>{s.pct}%</div>
                    </div>
                  );
                })}
              </div>
              <div className="ch" style={{ marginBottom: 12 }}><span className="sec-title" style={{ fontSize: 20 }}>Attendance Heatmap</span></div>
              <AttendanceHeatmap attendanceLog={attendanceLog} subjects={subjectsWithPct} />
            </>
          }
        </section>
      );

      case 'risk': {
        const borderline = subjectsWithPct.filter(s => s.pct >= 75 && s.pct < 80);
        return (
          <section>
            <div className="ch au"><span className="sec-title">Risk Alerts</span><span className="hud-lbl">{atRisk.length} at risk</span></div>
            {subjectsWithPct.length === 0
              ? <div className="info-box">No subjects yet.</div>
              : atRisk.length === 0
                ? <div className="info-box" style={{ background: '#f0fff4', borderColor: 'var(--lime)' }}>✅ All subjects above 75% — No risk detected!</div>
                : <>
                  <div className="risk-hdr" style={{ background: '#fff0ee' }}>{atRisk.length} subject{atRisk.length > 1 ? 's' : ''} below 75% — Attendance Required</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 24 }}>
                    {atRisk.map(s => {
                      const needed = s.total > 0 ? Math.max(0, Math.ceil((0.75 * s.total - s.present) / 0.25)) : 0;
                      return (
                        <div key={s.id} className="risk-card danger au">
                          <div className="subj-cbar" style={{ background: s.color }} />
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                            <div>
                              <div style={{ fontFamily: 'var(--fm)', fontSize: 11, fontWeight: 700 }}>{s.code}{s.name !== s.code ? ` — ${s.name}` : ''}</div>
                              <div style={{ fontSize: 10, color: 'var(--gray)', marginTop: 2 }}>{s.teacher}</div>
                            </div>
                            <div style={{ fontFamily: 'var(--fd)', fontSize: 42, color: 'var(--coral)' }}>{s.pct}%</div>
                          </div>
                          <PBar value={s.pct} size="thin" />
                          <div className="risk-note" style={{ borderColor: 'var(--coral)', color: 'var(--coral)' }}>
                            {s.total === 0 ? 'No classes attended yet.' : <span>Must attend next <strong>{needed}</strong> consecutive class{needed !== 1 ? 'es' : ''} to reach 75%</span>}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
            }
            {borderline.length > 0 && <>
              <div className="risk-hdr" style={{ borderColor: 'var(--acid)', color: '#7a6b00', background: '#fffde6' }}>Borderline (75–80%) — Stay Consistent</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {borderline.map(s => (
                  <div key={s.id} className="risk-card warn au">
                    <div className="subj-cbar" style={{ background: s.color }} />
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                      <div>
                        <div style={{ fontFamily: 'var(--fm)', fontSize: 11, fontWeight: 700 }}>{s.code}{s.name !== s.code ? ` — ${s.name}` : ''}</div>
                        <div style={{ fontSize: 10, color: 'var(--gray)', marginTop: 2 }}>{s.teacher}</div>
                      </div>
                      <div style={{ fontFamily: 'var(--fd)', fontSize: 42, color: '#7a6b00' }}>{s.pct}%</div>
                    </div>
                    <PBar value={s.pct} size="thin" />
                    <div className="risk-note" style={{ borderColor: 'var(--acid)', color: '#7a6b00' }}>One absence could drop below 75% — maintain attendance.</div>
                  </div>
                ))}
              </div>
            </>}
          </section>
        );
      }

      case 'profile': return (
        <section>
          <div className="ch au">
            <span className="sec-title">My Profile</span>
            <Button variant="ghost" size="sm" onClick={() => setShowEditModal(true)}><Icon name="edit" size={12} /> Edit Profile</Button>
          </div>
          <div className="profile-card">
            <div className="profile-av" style={{ background: profile.color }}>{profile.avatar}</div>
            <div style={{ flex: 1 }}>
              <div className="profile-name">{profile.name}</div>
              <div className="profile-enroll">{profile.enrollNo}</div>
              <div className="profile-meta">{profile.branch}{profile.semester ? ` · Sem ${profile.semester}` : ''}{profile.section ? ` · Sec ${profile.section}` : ''}</div>
            </div>
            <Tag v="ok">STUDENT</Tag>
          </div>
          <div className="profile-details">
            {[['Email', profile.email || '—'], ['Phone', profile.phone || '—'], ['Branch', profile.branch || '—'],
            ['Semester', profile.semester ? `Semester ${profile.semester}` : '—'], ['Section', profile.section || '—'],
            ['Joined', profile.createdAt ? new Date(profile.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }) : '—'],
            ].map(([k, v]) => (
              <div key={k} className="profile-row"><div className="profile-key">{k}</div><div className="profile-val">{v}</div></div>
            ))}
          </div>
          <div className="ch" style={{ marginBottom: 12 }}><span className="sec-title" style={{ fontSize: 20 }}>My Subjects</span></div>
          <SubjectGrid />
          <div style={{ marginTop: 24, display: 'flex', gap: 10 }}>
            <Button variant="ghost" size="sm" onClick={() => setShowEditModal(true)}><Icon name="edit" size={12} /> Edit Profile</Button>
            <Button variant="coral" size="sm" onClick={() => { if (window.confirm('Reset all local data?')) { localStorage.clear(); window.location.reload(); } }}>⚠ Reset All Data</Button>
          </div>
        </section>
      );

      default: return null;
    }
  };

  return (
    <>
      {showEditModal && <EditProfileModal profile={profile} onSave={saveProfile} onClose={() => setShowEditModal(false)} />}

      <nav className="nav">
        <div className="nav-logo">ATTEND<em>ALRA</em></div>
        <div className="nav-center">STUDENT PORTAL</div>
        <div className="nav-user">
          <div>
            <div className="nav-name">{profile.name}</div>
            <div className="nav-enroll">{profile.enrollNo}</div>
          </div>
          <div className="nav-av" style={{ background: profile.color }} onClick={() => setShowEditModal(true)} title="Edit Profile">{profile.avatar}</div>
          <Button variant="ghost" size="sm" onClick={handleLogout} style={{ color: '#111', backgroundColor: '#ffffff', borderColor: '#ccc' }}>
            <Icon name="logout" size={12} /> Logout
          </Button>
        </div>
      </nav>

      <div className={`alert ${hotspot ? 'safe' : 'danger'}`}>
        <span className="alert-dot" />
        {hotspot ? '✓ Connected to Teacher Hotspot — Attendance Enabled' : '⚠ Not on Teacher Hotspot — Attendance Blocked'}
        <button className="alert-demo" onClick={() => setHotspot(h => !h)}>Demo Toggle</button>
      </div>

      {activeQrSession && !qrOpen && (
        <div className="live-banner">
          <span><span className="live-dot" />LIVE QR — {activeQrSession.subject}{activeQrSession.room ? ' · ' + activeQrSession.room : ''} — Teacher has started attendance</span>
          <Button variant="lime" size="sm" onClick={() => { setQrOpen(true); setNav('scan'); }}>Mark Attendance →</Button>
        </div>
      )}

      <div className="layout">
        <aside className="sidebar">
          <div className="sb-sect">Main</div>
          {NAV_ITEMS.filter(x => x.section === 'main').map(x => (
            <div key={x.id} className={`sb-item${(nav === x.id || (x.id === 'scan' && qrOpen && nav === 'dashboard')) ? ' active' : ''}`} onClick={() => handleNav(x.id)}>
              <span className="sb-icon"><Icon name={x.icon} size={14} /></span>{x.label}
              {x.id === 'scan' && activeQrSession && <span className="sb-badge live">LIVE</span>}
            </div>
          ))}
          <div className="sb-sect">Analytics</div>
          {NAV_ITEMS.filter(x => x.section === 'analytics').map(x => (
            <div key={x.id} className={`sb-item${nav === x.id ? ' active' : ''}`} onClick={() => handleNav(x.id)}>
              <span className="sb-icon"><Icon name={x.icon} size={14} /></span>{x.label}
              {x.id === 'risk' && atRisk.length > 0 && <span className="sb-badge">{atRisk.length}</span>}
            </div>
          ))}
          <div className="sb-sect">Account</div>
          {NAV_ITEMS.filter(x => x.section === 'account').map(x => (
            <div key={x.id} className={`sb-item${nav === x.id ? ' active' : ''}`} onClick={() => handleNav(x.id)}>
              <span className="sb-icon"><Icon name={x.icon} size={14} /></span>{x.label}
            </div>
          ))}
          <div className="sb-att">
            <div className="sb-att-lbl">Overall Attendance</div>
            <div className="sb-att-pct" style={{ color: overall >= 75 ? 'var(--off)' : 'var(--coral)' }}>{subjectsWithPct.length > 0 ? `${overall}%` : '—'}</div>
            {subjectsWithPct.length > 0 && <div style={{ marginTop: 6 }}><PBar value={overall} size="thin" /></div>}
            {minSubj && minSubj.pct < 75 && <div className="sb-pill">⚠ {minSubj.code} Below 75%</div>}
          </div>
        </aside>

        <main className="main" key={nav}>{renderContent()}</main>

        <aside className="rp">
          <div>
            <div className="rp-title">🔥 Current Streak</div>
            <div className="streak-box stamp"><div className="streak-n">{streak}</div><div className="streak-l">{streak === 1 ? 'Day' : 'Days'} Perfect</div></div>
          </div>
          <div>
            <div className="rp-title">Hotspot Status</div>
            <div className="hs-box">
              <div className={`hs-dot ${hotspot ? 'on' : 'off'}`} />
              <div><div className="hs-name">{hotspot ? 'TEACHER-NET' : 'Not Connected'}</div><div className="hs-sub">{hotspot ? 'Authorized network' : 'Unauthorized'}</div></div>
            </div>
          </div>
          <div>
            <div className="rp-title">{monthLabel}</div>
            <div className="cal-grid">
              {calData.map((d, i) =>
                d.type === 'hdr' ? <div key={i} className="cal-hdr">{d.label}</div>
                  : d.type === 'empty' ? <div key={i} style={{ height: 23 }} />
                    : <div key={i} className={`cal-cell${d.type ? ' ' + d.type : ''}`}>{d.label}</div>
              )}
            </div>
            <div style={{ display: 'flex', gap: 6, marginTop: 8, flexWrap: 'wrap' }}><Tag v="present">✓ P</Tag><Tag v="absent">✗ A</Tag></div>
          </div>
          <div>
            <div className="rp-title">Today's Schedule</div>
            {todaySchedule.length === 0
              ? <div style={{ fontFamily: 'var(--fm)', fontSize: 10, color: 'var(--gray)' }}>{lectures.length === 0 ? 'No lectures added yet' : 'No classes today'}</div>
              : todaySchedule.map((l, i) => (
                <div key={i} className="sched-item">
                  <div className="sched-t">{l.time || '—'}</div>
                  <div><div className="sched-n">{l.subject}</div><div className="sched-r">{l.room || '—'}</div></div>
                  {activeQrSession?.subject === l.subject
                    ? <span style={{ fontFamily: 'var(--fm)', fontSize: 9, background: '#e8fff0', color: 'var(--teal)', border: '1px solid var(--teal)', padding: '2px 5px' }}>LIVE</span>
                    : <Tag v="offline">offline</Tag>}
                </div>
              ))
            }
          </div>
          <div>
            <div className="rp-title">Risk Subjects</div>
            {subjectsWithPct.length === 0
              ? <div style={{ fontFamily: 'var(--fm)', fontSize: 10, color: 'var(--gray)' }}>No subjects yet</div>
              : subjectsWithPct.filter(s => s.pct < 80).length === 0
                ? <div style={{ fontFamily: 'var(--fm)', fontSize: 10, color: 'var(--gray)' }}>All clear ✓</div>
                : subjectsWithPct.filter(s => s.pct < 80).map(s => (
                  <div key={s.id} style={{ marginBottom: 10 }}><PBar value={s.pct} size="fat" label={s.code} /></div>
                ))
            }
          </div>
        </aside>
      </div>
    </>
  );
}