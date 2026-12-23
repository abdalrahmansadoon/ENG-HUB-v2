import { useState } from 'react';

/** Subject illustrations remain visible if a custom image cannot be displayed. */
export default function SubjectCover({ index, icon, src }: { index: number; icon: string; src?: string }) {
  const [failed, setFailed] = useState('');
  const design = icon === 'sigma' ? 0 : icon === 'scale' ? 1 : icon === 'atom' ? 2 : (index - 1 + 3) % 3;
  if (src && failed !== src) return <span className="c-cover subject-cover custom-cover"><img src={src} alt="" onError={() => setFailed(src)} /></span>;
  return (
    <span className={`c-cover subject-cover subject-cover-${design}`} aria-hidden="true">
      <svg viewBox="0 0 160 90" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        {design === 0 ? <>
          <path d="M18 72H145M36 82V10M39 62C64 60 72 15 96 24S119 60 143 15" />
          <circle cx="96" cy="24" r="3" fill="currentColor" />
        </> : design === 1 ? <>
          <path d="M16 71L80 16L144 71H16ZM80 16V71M16 71L80 51L144 71M47 44L80 51L112 44" />
          <circle cx="80" cy="16" r="3" fill="currentColor" />
        </> : <>
          <ellipse cx="80" cy="45" rx="51" ry="18" />
          <ellipse cx="80" cy="45" rx="51" ry="18" transform="rotate(60 80 45)" />
          <ellipse cx="80" cy="45" rx="51" ry="18" transform="rotate(-60 80 45)" />
          <circle cx="80" cy="45" r="4" fill="currentColor" />
        </>}
      </svg>
    </span>
  );
}
