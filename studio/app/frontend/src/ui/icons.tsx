import type { SVGProps } from 'react'

// The interface's own line icons, drawn on a 24 grid.
const paths = {
  work: 'M4 5h16v11H9l-5 4z',
  journey: 'M5 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM19 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM7 17h8a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h8',
  files: 'M6 3h8l4 4v14H6zM14 3v4h4',
  history: 'M6 3v12M6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM18 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM18 9a9 9 0 0 1-9 9',
  map: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM12 3c5 0 9 4 9 9s-4 9-9 9-9-4-9-9 4-9 9-9Z',
  settings:
    'M4 7h10M18 7h2M4 17h4M12 17h8M16 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM10 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z',
  about: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 11v6M12 7.5v.01',
  home: 'M3 11l9-8 9 8M5 10v10h14V10',
  plus: 'M12 5v14M5 12h14',
  stop: 'M7 7h10v10H7z',
  folder: 'M3 6h6l2 2h10v11H3z',
  team: 'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM3 20a6 6 0 0 1 12 0M16 11a3 3 0 1 0 0-6M17 14a5 5 0 0 1 4 6',
  note: 'M5 4h14v16H5zM9 9h6M9 13h6M9 17h3',
  panel: 'M4 5h16v14H4zM15 5v14',
  sidebar: 'M4 5h16v14H4zM9 5v14',
  refresh: 'M20 12a8 8 0 1 1-2.3-5.6M20 4v5h-5',
  check: 'M5 13l4 4L19 7',
  lock: 'M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3',
  arrow: 'M5 12h14M13 6l6 6-6 6',
  back: 'M19 12H5M11 6l-6 6 6 6',
  // In a chat.
  clip: 'M20 11l-8.2 8.2a4.6 4.6 0 0 1-6.5-6.5L13.6 4.4a3 3 0 0 1 4.3 4.3l-8.2 8.1a1.4 1.4 0 0 1-2-2L15 7.5',
  mic: 'M12 15a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3ZM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M9 21h6',
  play: 'M8 5l11 7-11 7z',
  pause: 'M8 5v14M16 5v14',
  close: 'M6 6l12 12M18 6L6 18',
  terminal: 'M4 5h16v14H4zM7 9l3 3-3 3M13 15h4',
  read: 'M2.5 12S6 6 12 6s9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6ZM12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z',
  edit: 'M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM16 16l4.5 4.5',
  globe: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM3 12h18M12 3c2.5 2.5 3.5 5.5 3.5 9s-1 6.5-3.5 9c-2.5-2.5-3.5-5.5-3.5-9s1-6.5 3.5-9Z',
  dots: 'M6 12h.01M12 12h.01M18 12h.01',
  swap: 'M4 8h13l-3.5-3.5M20 16H7l3.5 3.5',
  alert: 'M12 4l9 16H3zM12 10v4.5M12 17.5v.01',
} as const

export type IconName = keyof typeof paths

export function Icon({ name, size = 18, ...rest }: { name: IconName; size?: number } & SVGProps<SVGSVGElement>) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...rest}
    >
      <path d={paths[name]} />
    </svg>
  )
}

/** An arrow that points the way the language reads. */
export function ForwardArrow({ size = 16 }: { size?: number }) {
  return <Icon name="arrow" size={size} className="forward" />
}

/** The lotus marks something finished. */
export function Lotus({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={(size * 20) / 24} viewBox="0 0 24 20" fill="currentColor" aria-hidden="true">
      <path d="M12 1c2.4 3.6 2.4 9 0 13-2.4-4-2.4-9.4 0-13Z" />
      <path d="M12 15C7.5 14 4.5 10.5 4.5 5.5 9 7 11.5 10.5 12 15ZM12 15c4.5-1 7.5-4.5 7.5-9.5C15 7 12.5 10.5 12 15Z" />
      <path d="M12 15.5C8 18 3.5 16.5 1 12.5c4.5-1.5 8.5-.5 11 3ZM12 15.5c4 2.5 8.5 1 11-3-4.5-1.5-8.5-.5-11 3Z" />
      <path d="M7 18h10v2H7z" />
    </svg>
  )
}

/** The pyramids beside "Made in Egypt". */
export function Pyramids({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={(size * 18) / 30} viewBox="0 0 30 18" aria-hidden="true">
      <path fill="currentColor" d="M11 1L21 17H1Z" />
      <path fill="currentColor" opacity=".55" d="M11 1L21 17H13Z" />
      <path fill="currentColor" d="M22 8L29 17H16Z" />
    </svg>
  )
}
