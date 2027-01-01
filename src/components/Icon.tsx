const paths = {
  home: 'M3 10 12 2.8l9 7.2v9.2a1.8 1.8 0 0 1-1.8 1.8H15v-7H9v7H4.8A1.8 1.8 0 0 1 3 19.2Z',
  upload: 'M12 15V3m-5 5 5-5 5 5M3 14v4a3 3 0 0 0 3 3h12a3 3 0 0 0 3-3v-4',
  stats: 'M4 20V10h3v10zm6.5 0V4h3v16zm6.5 0v-7h3v7z',
  user: 'M16 7.5a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21c0-4.3 3-7 8-7s8 2.7 8 7Z',
  settings: 'M10.2 2.4h3.6l.7 2.3 2 .9 2.2-1.1 2.4 3-1.5 2 .3 2.2 2 1.5-1.1 3.5-2.6.1-1.4 1.6.1 2.5-3.5 1.1-1.5-2-2.1-.5-2.1 1.4-2.9-2.3.9-2.4-.9-2-2.4-.6V10l2.4-.7.9-1.9-1-2.3 2.9-2.3 2.1 1.5ZM15.4 12a3.4 3.4 0 1 1-6.8 0 3.4 3.4 0 1 1 6.8 0Z',
  admin: 'M12 3 20 6v5c0 5.2-3.3 8.5-8 10-4.7-1.5-8-4.8-8-10V6l8-3Zm-3 9 2 2 4-4',
  sidebar: 'M5 4h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V6q0-2 2-2Zm4 0v16',
  sliders: 'M3 7h3m6 0h9M3 17h9m6 0h3M12 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm6 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  theme: 'M12 2.5a9.5 9.5 0 1 0 0 19 9.5 9.5 0 0 0 0-19Zm0 0v19m3-17V20m3-14v12',
  globe: 'M12 2.5a9.5 9.5 0 1 0 0 19 9.5 9.5 0 0 0 0-19Zm0 0c-6 4-6 15 0 19 6-4 6-15 0-19ZM3 9h18M3 15h18',
  heart: 'M12 21C4 15 2 12 2 8.5 2 3 9 1.5 12 6c3-4.5 10-3 10 2.5C22 12 20 15 12 21Z',
  mail: 'M5 4h14q3 0 3 3v10q0 3-3 3H5q-3 0-3-3V7q0-3 3-3Zm-2 2 9 7 9-7',
  reset: 'M3 4v6h6M3 10a9 9 0 1 1 2 8',
  cards: 'M3 9h18v10q0 2-2 2H5q-2 0-2-2Zm2-3h14M8 3h8',
  book: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  bookmark: 'M6 3h12v18l-6-4-6 4z',
  clock: 'M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 0 1 19 0ZM12 6v6l4 2',
  check: 'm5 12 4.5 4.5L19 7',
  search: 'M17.5 10.5a7 7 0 1 1-14 0 7 7 0 0 1 14 0ZM16 16l5 5',
  display: 'M4 4h16q2 0 2 2v10H2V6q0-2 2-2ZM12 16v4m-4 0h8',
  share: 'M12 14V3M8 7l4-4 4 4M7 10H5q-2 0-2 2v7q0 2 2 2h14q2 0 2-2v-7q0-2-2-2h-2',
  lock: 'M7 10V7a5 5 0 0 1 10 0v3M5 10h14v11H5zm7 4v3',
  down: 'm6 9 6 6 6-6',
  close: 'M6 6l12 12M6 18 18 6',
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  plus: 'M5 12h14M12 5v14',
  folder: 'M2.5 6q0-2 2-2H9l3 3h7.5q2 0 2 2v9q0 2-2 2h-15q-2 0-2-2zm0 4h19',
  pulse: 'M2 12h5l3-9 4 18 3-9h5',
  info: 'M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 0 1 19 0ZM12 11v5m0-9v.1'
}

export type IconName = keyof typeof paths

export function Icon({ name }: { name: IconName }) {
  return <svg aria-hidden="true" className="sq-icon" viewBox="0 0 24 24" width="20" height="20" fill="none"
    stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d={paths[name]} />
  </svg>
}

export function BrandMark() {
  return <svg className="sq-mark" width="36" height="36" viewBox="0 0 36 36" aria-hidden="true">
    <path d="M15 7h6a1 1 0 0 1 1 1v6h6a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-6v6a1 1 0 0 1-1 1h-6a1 1 0 0 1-1-1v-6H8a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1h6V8a1 1 0 0 1 1-1Z" fill="white"/>
    <path d="m13 17 4 4 6-7" fill="none" stroke="#2964e6" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>
}
