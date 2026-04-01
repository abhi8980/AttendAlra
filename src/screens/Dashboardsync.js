/* ═══════════════════════════════════════════════════════
   dashboardSync.js
   Shared localStorage bridge between Teacher & Student
   dashboards. Both sides read/write the same keys and
   listen for the custom "attendalra-sync" storage event.
═══════════════════════════════════════════════════════ */

const KEYS = {
  LECTURES   : 'attendalra_lectures',   // all timetable lectures
  QR_SESSION : 'attendalra_qr_session', // active QR session info
  ATTENDANCE : 'attendalra_attendance', // attendance records per session
  SUBJECTS   : 'attendalra_subjects',   // derived subject list
  FACULTY    : 'attendalra_faculty',    // faculty profile
};

/* ── Helpers ── */
const read  = (key) => { try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : null; } catch { /* ignore */ return null; } };
const write = (key, val) => { try { localStorage.setItem(key, JSON.stringify(val)); dispatchSync(key); } catch { /* ignore */ } };
const remove = (key) => { try { localStorage.removeItem(key); dispatchSync(key); } catch { /* ignore */ } };

function dispatchSync(key) {
  window.dispatchEvent(new CustomEvent('attendalra-sync', { detail: { key } }));
}

/* ── Lectures (Teacher writes, Student reads) ── */
export function getLectures()             { return read(KEYS.LECTURES) || []; }
export function saveLectures(lectures)    { write(KEYS.LECTURES, lectures); }

/* ── Derive subjects list from lectures ── */
export function getSubjectsFromLectures() {
  const lectures = getLectures();
  const seen = new Set();
  return lectures
    .filter(l => l.subject)
    .reduce((acc, l) => {
      if (!seen.has(l.subject)) {
        seen.add(l.subject);
        acc.push({
          id      : l.subject,
          code    : l.subject,
          name    : l.topic || l.subject,
          teacher : l.teacherName || 'Faculty',
          room    : l.room || '',
          time    : l.time || '',
          day     : l.day || '',
          color   : l.color || stringToColor(l.subject),
        });
      }
      return acc;
    }, []);
}

/* ── QR Session (Teacher writes, Student reads) ── */
export function getQRSession()           { return read(KEYS.QR_SESSION); }
export function startQRSession(session)  { write(KEYS.QR_SESSION, { ...session, startedAt: Date.now(), active: true }); }
export function endQRSession()           { remove(KEYS.QR_SESSION); }

/* ── Attendance (both read/write) ── */
export function getAttendance(sessionId) {
  const all = read(KEYS.ATTENDANCE) || {};
  return all[sessionId] || [];
}
export function markAttendance(sessionId, entry) {
  const all = read(KEYS.ATTENDANCE) || {};
  const existing = all[sessionId] || [];
  if (existing.find(e => e.enroll === entry.enroll)) return false; // already marked
  all[sessionId] = [entry, ...existing];
  write(KEYS.ATTENDANCE, all);
  return true;
}

/* ── Faculty (Teacher writes, Student reads for display) ── */
export function getFaculty()           { return read(KEYS.FACULTY); }
export function saveFaculty(faculty)   { write(KEYS.FACULTY, faculty); }

/* ── Sync listener hook ── */
export function onSync(callback) {
  const handler = (e) => callback(e.detail?.key);
  window.addEventListener('attendalra-sync', handler);
  window.addEventListener('storage', (e) => {
    if (Object.values(KEYS).includes(e.key)) callback(e.key);
  });
  return () => {
    window.removeEventListener('attendalra-sync', handler);
  };
}

/* ── Utility ── */
function stringToColor(str) {
  const COLORS = ['#8DBCC7','#F5FF47','#BFFF00','#C4E1E6','#A4CCD9','#FFD166','#06D6A0','#EF476F','#118AB2','#9381FF'];
  let hash = 0;
  for (let i = 0; i < str.length; i++) hash = str.charCodeAt(i) + ((hash << 5) - hash);
  return COLORS[Math.abs(hash) % COLORS.length];
}

export { KEYS };