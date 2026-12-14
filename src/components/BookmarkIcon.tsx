export default function BookmarkIcon({ active = false, className = '' }: { active?: boolean; className?: string }) {
  return <svg className={`bookmark-icon${active ? ' is-active' : ''}${className ? ` ${className}` : ''}`} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path d="M6.5 4.75A1.75 1.75 0 0 1 8.25 3h7.5a1.75 1.75 0 0 1 1.75 1.75V21l-5.5-3.7L6.5 21V4.75Z"/>
  </svg>
}
