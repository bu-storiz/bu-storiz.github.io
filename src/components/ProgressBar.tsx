import { useRef } from 'react'

export default function ProgressBar({ value, current, total, onSeek, label }: {
  value: number
  current: number
  total: number
  onSeek: (index: number) => void
  label: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  const percent = Math.max(0, Math.min(100, value))
  const seekAt = (clientX: number) => {
    const rect = ref.current?.getBoundingClientRect()
    if (!rect || total < 1) return
    const ratio = Math.max(0, Math.min(0.999999, (clientX - rect.left) / rect.width))
    onSeek(Math.floor(ratio * total))
  }
  return <div
    ref={ref}
    className="bar quiz-progress quiz-progress-track"
    role="slider"
    tabIndex={0}
    aria-label={label}
    aria-valuemin={1}
    aria-valuemax={total}
    aria-valuenow={current + 1}
    aria-valuetext={`${current + 1} / ${total}`}
    onClick={event => seekAt(event.clientX)}
    onKeyDown={event => {
      if (event.key === 'ArrowRight' || event.key === 'ArrowUp') { event.preventDefault(); onSeek(Math.min(total - 1, current + 1)) }
      if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') { event.preventDefault(); onSeek(Math.max(0, current - 1)) }
      if (event.key === 'Home') { event.preventDefault(); onSeek(0) }
      if (event.key === 'End') { event.preventDefault(); onSeek(total - 1) }
    }}
  ><i style={{ width: `${percent}%` }} /></div>
}
