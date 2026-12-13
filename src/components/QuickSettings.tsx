import { createPortal } from 'react-dom'
import { useCallback, useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { Link } from 'react-router-dom'
import { setScale, setTheme, getScale, getTheme, type Theme } from '../lib/theme'
import { useI18n } from '../lib/useI18n'
import { readSetting, writeSetting } from '../lib/settings'

interface SelectOption { value: string; label: string }

function SettingSelect({ label, value, options, onChange }: {
  label: string
  value: string
  options: SelectOption[]
  onChange: (value: string) => void
}) {
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(Math.max(0, options.findIndex(option => option.value === value)))
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const current = options.find(option => option.value === value)?.label ?? value
  const closeOptions = () => {
    setOpen(false)
    triggerRef.current?.focus({ preventScroll: true })
  }

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [open])

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape' && open) {
      event.preventDefault()
      event.stopPropagation()
      closeOptions()
      return
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (!open) {
        setActiveIndex(Math.max(0, options.findIndex(option => option.value === value)))
        setOpen(true)
      } else {
        setActiveIndex(index => (index + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length)
      }
    }
    if (event.key === 'Enter' && open) {
      event.preventDefault()
      const option = options[activeIndex]
      if (option) {
        onChange(option.value)
        closeOptions()
      }
    }
  }

  return <div className={'setting-select' + (open ? ' is-open' : '')} ref={rootRef} onKeyDown={onKeyDown}>
    <button ref={triggerRef} type="button" className="setting-select-trigger" aria-label={label + ': ' + current} aria-haspopup="listbox" aria-expanded={open} onClick={() => {
      setActiveIndex(Math.max(0, options.findIndex(option => option.value === value)))
      setOpen(state => !state)
    }}>
      <span>{current}</span><svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 7.5 5 5 5-5"/></svg>
    </button>
    <div className="setting-options-panel" aria-hidden={!open}>
      <div className="setting-options-inner"><div className="setting-options" role="listbox" aria-label={label}>
        {options.map((option, index) => <button type="button" role="option" aria-selected={option.value === value} tabIndex={open ? 0 : -1} className={'setting-option' + (index === activeIndex ? ' is-active' : '')} key={option.value} onMouseEnter={() => setActiveIndex(index)} onClick={() => { onChange(option.value); closeOptions() }}>
          <span>{option.label}</span>{option.value === value && <span className="setting-option-check" aria-hidden="true">✓</span>}
        </button>)}
      </div></div>
    </div>
  </div>
}

export default function QuickSettings() {
  const [open,setOpen]=useState(false)
  const [closing,setClosing]=useState(false)
  const [scale,setScaleState]=useState(getScale())
  const [theme,setThemeState]=useState<Theme>(getTheme())
  const [shuffleQuizzes,setShuffleQuizzes]=useState(()=>readSetting<boolean>('shuffle-quizzes',true))
  const {lang,set,t}=useI18n()
  const close=useCallback(()=>{if(closing)return;setClosing(true);window.setTimeout(()=>{setOpen(false);setClosing(false)},window.matchMedia('(prefers-reduced-motion: reduce)').matches?0:260)},[closing])
  useEffect(()=>{if(!open)return;const key=(event:KeyboardEvent)=>{if(event.key==='Escape')close()};document.addEventListener('keydown',key);return()=>document.removeEventListener('keydown',key)},[open,close])
  return <><button className="btn icon-button" aria-label={t('quickSettings')} onClick={()=>{setClosing(false);setOpen(true)}}>⚙️</button>{open&&createPortal(<div className={'settings-panel' + (closing?' quick-settings-closing':'')} onClick={close}><section className="quick-settings-dialog" role="dialog" aria-modal="true" aria-labelledby="quick-settings-title" onClick={event=>event.stopPropagation()}><h2 id="quick-settings-title">{t('quickSettings')}</h2><div className="field quick-setting-item"><span>{t('scale')}</span><SettingSelect label={t('scale')} value={String(scale)} options={[90,100,110,125,150,175].map(value=>({value:String(value),label:value+'%'}))} onChange={raw=>{const value=Number(raw);setScaleState(value);setScale(value)}}/></div><div className="field quick-setting-item"><span>{t('language')}</span><SettingSelect label={t('language')} value={lang} options={[{value:'ru',label:'Русский'},{value:'ro',label:'Română'},{value:'en',label:'English'}]} onChange={value=>{if(value==='ru'||value==='ro'||value==='en')set(value)}}/></div><div className="field quick-setting-item"><span>{t('theme')}</span><SettingSelect label={t('theme')} value={theme} options={[{value:'system',label:t('system')},{value:'light',label:t('light')},{value:'dark',label:t('dark')}]} onChange={raw=>{if(raw==='system'||raw==='light'||raw==='dark'){setThemeState(raw);setTheme(raw)}}}/></div><label className="shuffle-setting quick-setting-item"><span><strong>{t('shuffleQuizzes')}</strong><small>{t('shuffleQuizzesHint')}</small></span><input type="checkbox" checked={shuffleQuizzes} onChange={event=>{setShuffleQuizzes(event.target.checked);writeSetting('shuffle-quizzes',event.target.checked)}}/></label><div className="row settings-actions quick-setting-item"><Link className="btn" to="/settings" onClick={close}>{t('extraSettings')}</Link><button className="btn primary" onClick={close}>{t('done')}</button></div></section></div>,document.body)}</>
}
