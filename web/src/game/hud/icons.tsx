// Original line glyphs, 24 x 24, drawn for this game. Every status has its own shape: colour is never the only sign.
import React from 'react';
import type { RoleId } from '../core/contracts';

const P: Record<string, React.ReactNode> = {
  ok: <path d="M4 12.5 9.5 18 20 6.5" />,
  warn: <><path d="M12 3.5 21.5 20h-19Z" /><path d="M12 9.5v5M12 17.2v.3" /></>,
  fail: <><path d="M8 3h8l5 5v8l-5 5H8l-5-5V8Z" /><path d="m8.5 8.5 7 7M15.5 8.5l-7 7" /></>,
  menu: <path d="M4 7h16M4 12h16M4 17h10" />,
  pause: <path d="M8 5v14M16 5v14" />,
  play: <path d="M7 4.5 19 12 7 19.5Z" />,
  close: <path d="m6 6 12 12M18 6 6 18" />,
  sound: <><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5Z" /><path d="M15.5 9a4.5 4.5 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11" /></>,
  mute: <><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5Z" /><path d="m16 9.5 5 5M21 9.5l-5 5" /></>,
  arrow: <path d="M4 12h15M13.5 6.5 19 12l-5.5 5.5" />,
  open: <path d="m8 10 4 4 4-4" />,
  picture: <><path d="M3.5 6.5h4l1.5-2h6l1.5 2h4v13h-17Z" /><circle cx="12" cy="12.7" r="3.6" /></>,
  send: <><path d="M12 20v-7" /><path d="m8.5 16 3.5-3.5 3.5 3.5" /><path d="M7 10a7 7 0 0 1 10 0M4 7a11.3 11.3 0 0 1 16 0" /></>,
  hold: <><path d="M5 9h14v11H5Z" /><path d="M5 9l2-4h10l2 4M9.5 13h5" /></>,
  storm: <><path d="M3 15c3-7 6-7 9 0s6 7 9 0" /><path d="M3 9c3-7 6-7 9 0s6 7 9 0" opacity=".5" /></>,
  shield: <><path d="M12 3.5 19.5 6v6c0 4.5-3 7.3-7.5 8.7C7.5 19.3 4.5 16.5 4.5 12V6Z" /><path d="M9 12h6" /></>,
  rain: <><path d="M6.5 14a4 4 0 0 1 .5-8 5.5 5.5 0 0 1 10.5 1.5A3.3 3.3 0 0 1 17 14Z" /><path d="M8 17l-1 3M12.5 17l-1 3M17 17l-1 3" /></>,
  clock: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7v5l3.5 2" /></>,
  rocket: <><path d="M12 2.5c3 2.5 4 5.5 4 9V17H8v-5.5c0-3.5 1-6.5 4-9Z" /><path d="M8 13l-3 4v3l3-2M16 13l3 4v3l-3-2M10.5 20h3" /></>,
  pin: <><circle cx="12" cy="8" r="4" /><path d="M12 12v9" /></>,
  book: <path d="M4 5h6.5L12 6.5 13.5 5H20v14h-6.5L12 20.5 10.5 19H4ZM12 6.5v14" />,
};
export function Icon({ name, size = 20 }: { name: string; size?: number }): React.JSX.Element {
  return (
    <svg className={`sp-icon sp-icon--${name}`} viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="square" strokeLinejoin="miter">
      {P[name] ?? null}
    </svg>
  );
}

/** Each station: its own plate outline and its own mark. */
const PLATE: Record<RoleId, string> = {
  'systems-lead': 'M16 1.5 29.5 7v10.5c0 7-5.5 11-13.5 13.5C8 28.5 2.5 24.5 2.5 17.5V7Z',
  science: 'M16 1.5a14.5 14.5 0 1 1 0 29 14.5 14.5 0 0 1 0-29Z',
  'power-spacecraft': 'M3 3h26v26H3Z',
  'orbit-comms': 'M9 2.5h14L30.5 16 23 29.5H9L1.5 16Z',
};
const MARK: Record<RoleId, React.ReactNode> = {
  'systems-lead': <path d="M16 7v17M9 12.5 16 8l7 4.5M11 24h10" />,
  science: <><circle cx="16" cy="16" r="8" /><path d="M16 8l4 7M24 16h-8M20 23l-4-7M12 23l-1-7.5M8 16l7-3.5M12 9l5 5" /></>,
  'power-spacecraft': <><path d="M8 11h14v10H8ZM22 14h2.5v4H22" /><path d="m16 11-3 5.5h4L14 21" /></>,
  'orbit-comms': <><circle cx="16" cy="16" r="3.5" /><ellipse cx="16" cy="16" rx="10" ry="4.5" transform="rotate(-28 16 16)" /><circle cx="24" cy="10.5" r="1.4" fill="currentColor" /></>,
};
export function StationGlyph({ role, size = 28 }: { role: RoleId; size?: number }): React.JSX.Element {
  return (
    <svg className="sp-glyph" data-role={role} viewBox="0 0 32 32" width={size} height={size} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round">
      <path className="sp-glyph__plate" d={PLATE[role]} />
      {MARK[role]}
    </svg>
  );
}
