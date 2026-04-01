// ── Card ──────────────────────────────────
export function Card({ children, variant = '', shadow = false, hover = false, bracket = false, className = '', onClick, style }) {
  const cls = [
    'card',
    variant ? `card-${variant}` : '',
    shadow ? 'card-shadow' : '',
    hover ? 'card-hover' : '',
    bracket ? 'card-bracket' : '',
    className,
  ].filter(Boolean).join(' ');
  return <div className={cls} onClick={onClick} style={style}>{children}</div>;
}

// ── Tag ───────────────────────────────────
export function Tag({ children, variant = '', dot = false }) {
  return (
    <span className={`tag${variant ? ` tag-${variant}` : ''}`}>
      {dot && <span className={`status-dot ${variant}`} />}
      {children}
    </span>
  );
}

// ── Input ─────────────────────────────────
export function Input({ label, error, className = '', ...props }) {
  return (
    <div className="input-group">
      {label && <label className="input-lbl">{label}</label>}
      <input
        className={`input${error ? ' input-error' : ''}${className ? ` ${className}` : ''}`}
        {...props}
      />
      {error && <span className="input-err-msg">{error}</span>}
    </div>
  );
}

// ── ProgressBar ───────────────────────────
export function ProgressBar({ label, value, max = 100, showValue = true, size = '', delay = 0 }) {
  const pct = Math.min(100, Math.max(0, Math.round((value / max) * 100)));
  const colorClass = pct >= 75 ? 'prog-high' : pct >= 50 ? 'prog-med' : 'prog-low';
  return (
    <div className={`prog${size ? ` prog-${size}` : ''}`}>
      {(label || showValue) && (
        <div className="prog-header">
          {label && <span>{label}</span>}
          {showValue && <span>{pct}%</span>}
        </div>
      )}
      <div className="prog-track">
        <div
          className={`prog-fill ${colorClass}`}
          style={{ width: `${pct}%`, animationDelay: `${delay}s` }}
        />
      </div>
    </div>
  );
}

// ── StatBlock ─────────────────────────────
export function StatBlock({ value, label, delta, deltaDir = 'up', accent = 'teal', className = '' }) {
  return (
    <div className={`stat-block ${accent}${className ? ` ${className}` : ''}`}>
      <div className="stat-value">{value}</div>
      <div className="stat-label">{label}</div>
      {delta && <div className={`stat-delta ${deltaDir}`}>{deltaDir === 'up' ? '↑' : '↓'} {delta}</div>}
    </div>
  );
}
