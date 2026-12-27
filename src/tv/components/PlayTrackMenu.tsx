import type { ReactNode } from 'react';

export function PlayTrackMenu({
  title,
  hint,
  children,
  ariaLabel,
}: {
  title: string;
  hint?: string;
  children: ReactNode;
  ariaLabel?: string;
}) {
  return (
    <div
      className="play-screen__track-menu"
      role="dialog"
      aria-label={ariaLabel ?? title}
    >
      <h2 className="play-screen__track-menu-title">{title}</h2>
      <div className="play-screen__track-menu-box">{children}</div>
      {hint ? <p className="play-screen__track-menu-hint">{hint}</p> : null}
    </div>
  );
}

export function PlayTrackRow({
  label,
  selected,
  onSelect,
}: {
  label: string;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button type="button" className="play-screen__track-row" onClick={onSelect}>
      <span className="play-screen__track-row-label">{label}</span>
      <span className="play-screen__track-row-status">
        {selected ? (
          <svg
            className="play-screen__track-check"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2.5}
            aria-hidden
          >
            <path d="M5 13l4 4L19 7" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        ) : (
          <span className="play-screen__track-available">Disponível</span>
        )}
      </span>
    </button>
  );
}