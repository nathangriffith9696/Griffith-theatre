const paths = {
  brand: <><path d="M3 5h18v12H3zM8 21h8m-4-4v4"/><path d="m9.5 8 5 3-5 3z"/></>,
  remote: <><rect x="7" y="2" width="10" height="20" rx="3"/><circle cx="12" cy="8" r="2"/><path d="M10 14h4m-4 4h4"/></>,
  cinema: <><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M7 3v18M17 3v18M3 8h4m-4 8h4m10-8h4m-4 8h4"/></>,
  sports: <><path d="M21 3c1 5-1 11-5 15s-9 5-13 3c-2-4-1-9 3-13s10-6 15-5Z"/><path d="m8 16 8-8m-6 4 2 2m0-4 2 2m0-4 2 2M4 15l5 5m6-16 5 5"/></>,
  game: <><path d="M6 7h12a3 3 0 0 1 3 2l1 7a2 2 0 0 1-3 2l-4-3H9l-4 3a2 2 0 0 1-3-2l1-7a3 3 0 0 1 3-2Z"/><path d="M7 9v5m-2.5-2.5h5M17 10v.1m2 2v.1"/></>,
  music: <><path d="M9 18V5l12-2v13M9 9l12-2"/><ellipse cx="6" cy="18" rx="3" ry="2"/><ellipse cx="18" cy="16" rx="3" ry="2"/></>,
  ambient: <><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8" cy="8" r="1.5"/><path d="m3 18 6-6 4 4 3-3 5 5"/></>,
  events: <><path d="M12 2v6m0 8v6M2 12h6m8 0h6M5 5l3 3m8 8 3 3M5 19l3-3m8-8 3-3"/></>,
  news: <><path d="M5 4h14v16H5a2 2 0 0 1-2-2v-6h2M8 8h8m-8 4h8m-8 4h6"/></>,
  off: <><path d="M12 2v10m5-7a8 8 0 1 1-10 0"/></>,
  settings: <><path d="M4 6h16M4 12h16M4 18h16M8 3v6m8 0v6m-6 0v6"/></>,
  portrait: <><rect x="7" y="3" width="10" height="18" rx="2"/><path d="M10 17h4"/></>,
  table: <><rect x="3" y="6" width="18" height="12" rx="2"/><path d="M9 14h6"/></>,
  grid: <><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></>,
  arrow: <path d="M7 17 17 7M7 7h10v10"/>,
}
export type RemoteIconName = keyof typeof paths

export function RemoteIcon({ name, size = 18 }: { name: RemoteIconName; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>
}
