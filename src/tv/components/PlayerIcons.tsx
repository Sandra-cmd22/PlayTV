const S = 22;

export function IconBack({ size = 24 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden width={size} height={size}>
      <path d="M15 6 9 12l6 6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function IconPlay({ size = S }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden width={size} height={size}>
      <path d="M8 5.5v13l11-6.5-11-6.5Z" />
    </svg>
  );
}

export function IconPause({ size = S }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden width={size} height={size}>
      <path d="M7 5h3.5v14H7V5Zm6.5 0H17v14h-3.5V5Z" />
    </svg>
  );
}

export function IconRewind({ size = S }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden width={size} height={size}>
      <path d="M11.5 7.5 6 12l5.5 4.5V7.5ZM18 7.5 12.5 12 18 16.5V7.5Z" />
    </svg>
  );
}

export function IconForward({ size = S }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden width={size} height={size}>
      <path d="M12.5 7.5V16.5L18 12l-5.5-4.5ZM6 7.5V16.5L11.5 12 6 7.5Z" />
    </svg>
  );
}

export function IconEpisodes({ size = S }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden width={size} height={size}>
      <path d="M4 6h16v2H4V6Zm0 5h16v2H4v-2Zm0 5h10v2H4v-2Z" />
    </svg>
  );
}

export function IconAudio({ size = S }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden width={size} height={size}>
      <path d="M3 10v4h4l5 5V5L7 10H3Zm13.5 2a4.5 4.5 0 0 0-2.5-4.03v8.05a4.5 4.5 0 0 0 2.5-4.02ZM14 3.23v2.06a7 7 0 0 1 0 13.54v2.06a9 9 0 0 0 0-17.66Z" />
    </svg>
  );
}

export function IconSubtitles({ size = S }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden width={size} height={size}>
      <path d="M20 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2ZM8 14H6v-2h2v2Zm6.5 0H9v-2h5.5v2Zm4 0H15v-2h3.5v2ZM8 10H6V8h2v2Zm9 0H9V8h8v2Z" />
    </svg>
  );
}

export function IconSettings({ size = S }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden width={size} height={size}>
      <circle cx="12" cy="12" r="3" />
      <path
        d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function IconQuality({ size = S }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden width={size} height={size}>
      <path d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2ZM9 17H7v-7h2v7Zm4 0h-2V7h2v10Zm4 0h-2v-4h2v4Z" />
    </svg>
  );
}

export function IconFullscreen({ size = S }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden width={size} height={size}>
      <path d="M7 14H5v5h5v-2H7v-3Zm12 0h-2v3h-3v2h5v-5ZM7 3h3V5H7v3H5V3h2Zm12 0v5h-2V5h-3V3h5Z" />
    </svg>
  );
}