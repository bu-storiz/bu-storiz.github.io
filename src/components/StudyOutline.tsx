import { useDeferredValue, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { useI18n } from '../lib/useI18n'
import BookmarkIcon from './BookmarkIcon'

interface Props {
  cards: readonly { id: string; text: string; searchText: string; isDifficult: boolean }[]
  index: number
  total: number
  loading: boolean
  onSelect: (index: number) => void
  onClose: () => void
}

const rowRem = 2.9
const overscan = 5

export default function StudyOutline({ cards, index, total, loading, onSelect, onClose }: Props) {
  const { t } = useI18n()
  const [search, setSearch] = useState('')
  const query = useDeferredValue(search).trim().toLocaleLowerCase()
  const matches = useMemo(() => {
    if (!query) return null
    const result: number[] = []
    cards.forEach((card, i) => { if (card.searchText.includes(query)) result.push(i) })
    return result
  }, [cards, query])
  const count = matches?.length ?? cards.length
  const selected = matches ? matches.indexOf(index) : index
  const list = useRef<HTMLDivElement>(null)
  const track = useRef<HTMLDivElement>(null)
  const [first, setFirst] = useState(0)
  const [{ row, height }, setSize] = useState({ row: 0, height: 0 })

  // The app scale changes rem units independently of the viewport size.
  useLayoutEffect(() => {
    const viewport = list.current!
    const measure = () => {
      const row = parseFloat(getComputedStyle(document.documentElement).fontSize) * rowRem
      const height = viewport.clientHeight
      setSize(old => old.row === row && old.height === height ? old : { row, height })
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(viewport)
    observer.observe(track.current!)
    return () => observer.disconnect()
  }, [])

  // Scroll only the outline. Appending a new page must not pull the list
  // back to the selected card while the user is browsing other rows.
  useLayoutEffect(() => {
    const viewport = list.current!
    if (!height || !row) return
    const top = Math.max(0, selected) * row
    if (top < viewport.scrollTop) viewport.scrollTop = top
    else if (top + row > viewport.scrollTop + height) viewport.scrollTop = top + row - height
    setFirst(Math.floor(viewport.scrollTop / row))
  }, [selected, query, height, row])

  const visible = height && row ? Math.ceil(height / row) : 0
  const start = visible ? Math.max(0, Math.min(first, count - visible) - overscan) : 0
  const end = visible ? Math.min(count, first + visible + overscan) : 0
  const choose = (position: number) => {
    onSelect(matches?.[position] ?? position)
    onClose()
  }
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!count) return
    let next = selected
    switch (event.key) {
      case 'ArrowDown': next++; break
      case 'ArrowUp': next--; break
      case 'PageDown': next += visible; break
      case 'PageUp': next -= visible; break
      case 'Home': next = 0; break
      case 'End': next = count - 1; break
      case 'Enter':
      case ' ':
        event.preventDefault()
        choose(Math.max(0, selected))
        return
      case 'Escape': onClose(); return
      default: return
    }
    event.preventDefault()
    const position = Math.max(0, Math.min(count - 1, next))
    onSelect(matches?.[position] ?? position)
  }

  return <aside className="study-outline card" aria-label={t('studyCards')}>
    <div className="study-outline-heading">
      <div><strong>{t('studyCards')}</strong><span className="muted">{count} / {total}</span></div>
      <button type="button" className="study-outline-close" aria-label={t('studyHideCards')} onClick={onClose}>×</button>
    </div>
    <label className="study-search">
      <span aria-hidden="true">⌕</span>
      <input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder={t('studySearchPlaceholder')} aria-label={t('studySearch')} />
    </label>
    {loading && <small className="muted" role="status">{t('loadingQuestions')}</small>}
    {!loading && !count && <p className="muted study-empty-search">{t('studyNoSearchResults')}</p>}
    <div ref={list} className="study-question-list" role="listbox" aria-label={t('studyCards')}
      tabIndex={count ? 0 : -1} onKeyDown={onKeyDown}
      aria-activedescendant={selected >= start && selected < end ? `study-row-${index}` : undefined}
      onScroll={event => { if (row) setFirst(Math.floor(event.currentTarget.scrollTop / row)) }}>
      <div ref={track} className="study-list-track" style={{ height: `${count * rowRem}rem` }}>
        {Array.from({ length: end - start }, (_, offset) => {
          const position = start + offset
          const questionIndex = matches?.[position] ?? position
          const item = cards[questionIndex]!
          const active = index === questionIndex
          return <div key={item.id} role="option" aria-selected={active} aria-posinset={position + 1} aria-setsize={count}
            id={`study-row-${questionIndex}`} className={`study-list-item ${active ? 'active' : ''}`}
            style={{ top: `${position * rowRem}rem` }} onClick={() => choose(position)}>
            <span className="study-list-index">{questionIndex + 1}</span>
            <span className="study-list-title">{item.text}</span>
            {item.isDifficult && <span className="study-list-bookmark" aria-label={t('difficultCount', { n: 1 })}><BookmarkIcon active/></span>}
          </div>
        })}
      </div>
    </div>
  </aside>
}
