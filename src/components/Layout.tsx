import { useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Link, useLocation } from 'react-router-dom'
import { useI18n } from '../lib/useI18n'
import QuickSettings from './QuickSettings'
import AdSlot from './AdSlot'
import TransitionAd from './TransitionAd'
import MonetagAds from './MonetagAds'
import { useProfile } from '../lib/cloud'

const getCollapsed = (): boolean => {
  try { return localStorage.getItem('med-quiz:sidebar-collapsed') === 'true' } catch { return false }
}

export default function Layout({ children }: { children: ReactNode }) {
  const { t } = useI18n()
  const loc = useLocation()
  const profile = useProfile()
  const [collapsed, setCollapsed] = useState(getCollapsed)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [focusMode, setFocusMode] = useState(false)
  const [focusHost, setFocusHost] = useState<HTMLElement | null>(null)
  const focusAvailable = loc.pathname.startsWith('/quiz/') || loc.pathname.startsWith('/study/') || loc.pathname.startsWith('/resume/')
  const toggleFocusMode = async (): Promise<void> => {
    if (focusMode) {
      setFocusMode(false)
      if (document.fullscreenElement) await document.exitFullscreen().catch(() => undefined)
      return
    }
    setFocusMode(true)
    const target = document.querySelector<HTMLElement>('.site-layout')
    if (target?.requestFullscreen) {
      try { await target.requestFullscreen() }
      catch { setFocusMode(false) }
    }
  }
  const toggleSidebar = () => setCollapsed(value => {
    const next = !value
    try { localStorage.setItem('med-quiz:sidebar-collapsed', String(next)) } catch { /* Storage can be disabled. */ }
    return next
  })
  const links = [
    { path: '/', label: t('home'), icon: '⌂' },
    { path: '/import', label: t('import'), icon: '＋' },
    { path: '/stats', label: t('stats'), icon: '▥' },
    { path: '/profile', label: t('profile'), icon: 'user' },
    { path: '/settings', label: t('settings'), icon: '⚙' },
    ...(profile?.role === 'admin' ? [{ path: '/admin', label: t('admin'), icon: 'admin' }] : [])
  ]

  const closeMobileMenu = () => {
    const panel = document.getElementById('mobile-page-menu')
    if (panel?.contains(document.activeElement)) {
      document.querySelector<HTMLButtonElement>('.mobile-menu-toggle')?.focus({ preventScroll: true })
    }
    setMobileMenuOpen(false)
  }

  useEffect(() => { closeMobileMenu() }, [loc.pathname])
  useEffect(() => {
    setFocusMode(false)
    setFocusHost(null)
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined)
  }, [loc.pathname])
  useEffect(() => {
    if (!focusAvailable) { setFocusHost(null); return }
    const content = document.querySelector<HTMLElement>('.page-content')
    if (!content) return
    const updateHost = () => setFocusHost(content.querySelector<HTMLElement>('.question-card, .study-card'))
    updateHost()
    const observer = new MutationObserver(updateHost)
    observer.observe(content, { childList: true, subtree: true })
    return () => observer.disconnect()
  }, [focusAvailable, loc.pathname])
  useEffect(() => {
    const syncFullscreen = (): void => { if (!document.fullscreenElement) setFocusMode(false) }
    document.addEventListener('fullscreenchange', syncFullscreen)
    return () => document.removeEventListener('fullscreenchange', syncFullscreen)
  }, [])
  useEffect(() => {
    if (!focusMode) return
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') setFocusMode(false) }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [focusMode])
  useEffect(() => {
    if (!mobileMenuOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeMobileMenu()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [mobileMenuOpen])

  return <div className={'site-layout ' + (collapsed ? 'sidebar-collapsed ' : '') + (focusMode ? 'focus-mode' : '')}>
    <aside className="sidebar">
      <div className="sidebar-brand-row">
        <Link className="brand" to="/">✚<span> San Quiz</span></Link>
        <button type="button" className="sidebar-toggle" onClick={toggleSidebar} aria-label={collapsed ? 'Развернуть боковую панель' : 'Свернуть боковую панель'} title={collapsed ? 'Развернуть боковую панель' : 'Свернуть боковую панель'}><span aria-hidden="true">{collapsed ? '◧' : '◨'}</span></button>
      </div>
      <nav className="nav" aria-label={t('home')}>{links.map(({ path, label, icon }) =>
        <Link key={path} title={collapsed ? label : undefined} aria-label={label} to={path} className={loc.pathname === path ? 'active' : ''}>
          <span className="nav-icon" aria-hidden="true">{icon === 'user' ? <svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="3.5"/><path d="M5 20c.5-3.5 3-5.5 7-5.5s6.5 2 7 5.5"/></svg> : icon === 'admin' ? <svg viewBox="0 0 24 24"><path d="M12 3 20 6v5c0 5.2-3.3 8.5-8 10-4.7-1.5-8-4.8-8-10V6l8-3Z"/><path d="m9 12 2 2 4-4"/></svg> : icon}</span><span className="nav-label">{label}</span>
        </Link>)}
      </nav>
      <div className="sidebar-spacer"/><small className="muted sidebar-caption">San Tech. 2027</small>
    </aside>
    <main className="app-shell">
      <header className="topbar">
        <Link className="brand mobile-brand" to="/">✚ San Quiz</Link>
        <div className="topbar-actions">
          <button type="button" className="mobile-menu-toggle" aria-label={mobileMenuOpen ? t('closeMobileMenu') : t('mobileMenu')} aria-expanded={mobileMenuOpen} aria-controls="mobile-page-menu" onClick={() => mobileMenuOpen ? closeMobileMenu() : setMobileMenuOpen(true)}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d={mobileMenuOpen ? 'm6 6 12 12M18 6 6 18' : 'M4 7h16M4 12h16M4 17h16'}/></svg>
            <span>{mobileMenuOpen ? t('closeMobileMenu') : t('mobileMenu')}</span>
          </button>
          <QuickSettings/>
        </div>
      </header>
      <div id="mobile-page-menu" className={'mobile-menu-panel ' + (mobileMenuOpen ? 'is-open' : '')} aria-hidden={!mobileMenuOpen}>
        <div className="mobile-menu-inner"><nav className="mobile-menu-links" aria-label={t('mobileMenu')}>
          {links.map(({ path, label, icon }) => <Link key={path} to={path} tabIndex={mobileMenuOpen ? 0 : -1} aria-current={loc.pathname === path ? 'page' : undefined} className={loc.pathname === path ? 'active' : ''} onClick={closeMobileMenu}>
            <span className="nav-icon" aria-hidden="true">{icon === 'user' ? <svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="3.5"/><path d="M5 20c.5-3.5 3-5.5 7-5.5s6.5 2 7 5.5"/></svg> : icon === 'admin' ? <svg viewBox="0 0 24 24"><path d="M12 3 20 6v5c0 5.2-3.3 8.5-8 10-4.7-1.5-8-4.8-8-10V6l8-3Z"/><path d="m9 12 2 2 4-4"/></svg> : icon}</span><span>{label}</span>{loc.pathname === path && <span className="mobile-menu-check" aria-hidden="true">✓</span>}
          </Link>)}
        </nav></div>
      </div>
      <section className="page-content" key={loc.pathname}>{children}</section>
      {focusAvailable && focusHost && createPortal(<button type="button" className={`focus-mode-toggle ${focusMode ? 'is-active' : ''}`} onClick={() => void toggleFocusMode()} aria-label={focusMode ? t('focusExit') : t('focusEnter')} title={focusMode ? t('focusExit') : t('focusEnter')} aria-pressed={focusMode}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 3H5a2 2 0 0 0-2 2v3m13-5h3a2 2 0 0 1 2 2v3M3 16v3a2 2 0 0 0 2 2h3m13-5v3a2 2 0 0 1-2 2h-3"/></svg>
      </button>, focusHost)}
      <MonetagAds/><AdSlot position="bottom"/><footer className="footer"/>
    </main>
    <TransitionAd/>
  </div>
}
