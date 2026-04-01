import { useRef } from 'react';

// 6 variants: primary, accent, coral, teal, lime, ghost
export default function Button({
  children,
  variant = 'primary',
  size = '',
  full = false,
  onClick,
  disabled = false,
  type = 'button',
  className = '',
}) {
  const btnRef = useRef(null);

  const handleClick = (e) => {
    if (disabled) return;

    // Ripple
    const btn = btnRef.current;
    if (btn) {
      const rect = btn.getBoundingClientRect();
      const ripple = document.createElement('span');
      ripple.className = 'ripple';
      ripple.style.left = `${e.clientX - rect.left}px`;
      ripple.style.top  = `${e.clientY - rect.top}px`;
      btn.appendChild(ripple);
      setTimeout(() => ripple.remove(), 500);
    }

    if (onClick) onClick(e);
  };

  const classes = [
    'btn',
    `btn-${variant}`,
    size ? `btn-${size}` : '',
    full ? 'btn-full' : '',
    className,
  ].filter(Boolean).join(' ');

  return (
    <button
      ref={btnRef}
      type={type}
      disabled={disabled}
      onClick={handleClick}
      className={classes}
    >
      {children}
    </button>
  );
}
