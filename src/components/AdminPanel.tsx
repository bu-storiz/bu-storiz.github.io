import { useEffect, useMemo, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useProfile, adminRpc } from '../lib/cloud'
import { supabase } from '../lib/supabase'
import { announcementFields, publishAnnouncement } from '../lib/appConfig'
import { useI18n } from '../lib/useI18n'

interface AdminUser {
  id: string
  email: string | null
  nickname: string
  role: string
  is_guest: boolean
  banned: boolean
  ban_reason: string | null
  ads_disabled: boolean
  max_topics: number | null
  created_at: string
  topic_count: number
}
interface Report { id: string; topic_name: string | null; question_text: string | null; message: string; reporter: string | null; resolved: boolean; created_at: string }
type RoleFilter = 'all' | 'admin' | 'vip' | 'user' | 'guest'
type StatusFilter = 'all' | 'active' | 'banned'

const errorText = (cause: unknown, fallback: string): string => cause instanceof Error ? cause.message : fallback

export default function AdminPanel() {
  const { user } = useAuth()
  const { t, lang } = useI18n()
  const profile = useProfile()
  const [users, setUsers] = useState<AdminUser[]>([])
  const [reports, setReports] = useState<Report[]>([])
  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [notice, setNotice] = useState('')
  const [noticeSuccess, setNoticeSuccess] = useState(false)
  const [busy, setBusy] = useState(false)
  const [announcement, setAnnouncement] = useState('')
  const [duration, setDuration] = useState('10')
  const [publication, setPublication] = useState<number | 'error' | null>(null)
  const minutes = Number(duration)
  const validDuration = Number.isInteger(minutes) && minutes >= 1 && minutes <= 2_147_483_647
  const [banReasons, setBanReasons] = useState<Record<string, string>>({})
  const [limits, setLimits] = useState<Record<string, string>>({})

  const reload = async (): Promise<void> => {
    const [rawUsers, rawReports] = await Promise.all([adminRpc('admin_list_users'), adminRpc('admin_list_reports')])
    setUsers(Array.isArray(rawUsers) ? rawUsers as AdminUser[] : [])
    setReports(Array.isArray(rawReports) ? rawReports as Report[] : [])
  }

  useEffect(() => {
    if (profile?.role !== 'admin') return
    let active = true
    void Promise.all([
      reload(),
      supabase?.from('announcements').select(announcementFields).eq('id', 1).maybeSingle().then(({ data, error }) => {
        if (error) throw error
        if (active && data) {
          setAnnouncement(typeof data.body === 'string' ? data.body : '')
          setDuration(String(data.duration_minutes))
        }
      })
    ]).catch(cause => { if (active) setNotice(errorText(cause, t('adminLoadFailed'))) })
    return () => { active = false }
  }, [profile?.role, t])

  const roleCounts = useMemo(() => ({
    all: users.length,
    admin: users.filter(item => item.role === 'admin').length,
    vip: users.filter(item => item.role === 'vip').length,
    user: users.filter(item => item.role === 'user' && !item.is_guest).length,
    guest: users.filter(item => item.is_guest).length
  }), [users])
  const filteredUsers = useMemo(() => {
    const query = search.trim().toLocaleLowerCase()
    return users.filter(item => {
      const matchesRole = roleFilter === 'all' || (roleFilter === 'guest' ? item.is_guest : item.role === roleFilter)
      const matchesStatus = statusFilter === 'all' || (statusFilter === 'banned' ? item.banned : !item.banned)
      const matchesSearch = !query || `${item.nickname} ${item.email ?? ''} ${item.id}`.toLocaleLowerCase().includes(query)
      return matchesRole && matchesStatus && matchesSearch
    })
  }, [users, search, roleFilter, statusFilter])
  const openReports = reports.filter(report => !report.resolved).length

  const runAction = async (task: () => Promise<unknown>, success = t('adminSaved')): Promise<void> => {
    setBusy(true)
    setNotice('')
    setNoticeSuccess(false)
    try {
      await task()
      await reload()
      setNotice(success)
      setNoticeSuccess(true)
    } catch (cause) {
      setNotice(errorText(cause, t('adminOperationFailed')))
    } finally { setBusy(false) }
  }

  const publish = async () => {
    if (busy || !announcement.trim() || !validDuration) return
    setBusy(true)
    setPublication(null)
    try {
      await publishAnnouncement(announcement, minutes)
      setPublication(minutes)
    } catch {
      setPublication('error')
    } finally {
      setBusy(false)
    }
  }

  if (profile?.role !== 'admin' || !user) return <section className="card"><h1>{t('accessDenied')}</h1></section>

  return <div className="admin-page">
    <header className="admin-heading"><div><span className="admin-eyebrow">SAN QUIZ</span><h1>{t('administration')}</h1><p className="muted">{t('adminIntro')}</p></div><button className="btn admin-refresh" type="button" disabled={busy} onClick={() => void runAction(reload, t('adminDataUpdated'))}>↻ {t('refresh')}</button></header>
    {notice && <p className={`alert ${noticeSuccess ? 'success' : 'error'}`} role="status">{notice}</p>}

    <section className="admin-overview-grid" aria-label={t('usersSummary')}>
      <article className="card admin-overview-card"><small>{t('accountTotal')}</small><strong>{roleCounts.all}</strong></article>
      <article className="card admin-overview-card"><small>{t('regularUsers')}</small><strong>{roleCounts.user}</strong></article>
      <article className="card admin-overview-card"><small>VIP</small><strong>{roleCounts.vip}</strong></article>
      <article className="card admin-overview-card"><small>{t('guests')}</small><strong>{roleCounts.guest}</strong></article>
      <article className="card admin-overview-card is-danger"><small>{t('bannedUsers')}</small><strong>{users.filter(item => item.banned).length}</strong></article>
      <article className="card admin-overview-card is-warning"><small>{t('newReports')}</small><strong>{openReports}</strong></article>
    </section>

    <article className="card admin-users-panel">
      <div className="admin-section-heading"><div><h2>{t('usersTitle')}</h2><p className="muted">{t('accountsOf', { shown: filteredUsers.length, total: users.length })}</p></div></div>
      <div className="admin-user-filters">
        <label className="admin-search-field"><span>{t('search')}</span><input className="admin-search" placeholder={`${t('username')}, email or ID`} value={search} onChange={event => setSearch(event.target.value)} /></label>
        <label><span>{t('accountType')}</span><select value={roleFilter} onChange={event => setRoleFilter(event.target.value as RoleFilter)}><option value="all">{t('allTypes')} ({roleCounts.all})</option><option value="user">{t('usersTitle')} ({roleCounts.user})</option><option value="vip">VIP ({roleCounts.vip})</option><option value="guest">{t('guests')} ({roleCounts.guest})</option><option value="admin">{t('administrators')} ({roleCounts.admin})</option></select></label>
        <label><span>{t('status')}</span><select value={statusFilter} onChange={event => setStatusFilter(event.target.value as StatusFilter)}><option value="all">{t('anyStatus')}</option><option value="active">{t('active')}</option><option value="banned">{t('blocked')}</option></select></label>
      </div>
      <div className="admin-user-list">{filteredUsers.map(item => {
        const isAdmin = item.role === 'admin'
        const roleLabel = item.is_guest ? t('guests') : isAdmin ? t('administrator') : item.role === 'vip' ? 'VIP' : t('user')
        const topicLimit = item.is_guest ? 1 : item.max_topics ?? (isAdmin || item.role === 'vip' ? '∞' : 10)
        const limitValue = limits[item.id] ?? String(item.max_topics ?? (item.role === 'vip' ? 100 : 10))
        return <article className={`card admin-user-card ${item.banned ? 'is-banned' : ''}`} key={item.id}>
          <div className="admin-user-main"><div className="admin-user-avatar" aria-hidden="true">{(item.nickname.trim()[0] || item.email?.[0] || '?').toUpperCase()}</div><div className="admin-user-identity"><strong>{item.nickname || t('unnamed')}</strong><span>{item.email || t('guestAccount')}</span><small>ID: {item.id}</small></div><div className="admin-user-badges"><span className={`admin-badge role-${item.is_guest ? 'guest' : item.role}`}>{roleLabel}</span><span className={`admin-badge ${item.banned ? 'status-banned' : 'status-active'}`}>{item.banned ? t('blocked') : t('active')}</span><span className={`admin-badge ${item.ads_disabled ? 'ads-off' : 'ads-on'}`}>{item.ads_disabled ? t('noAds') : t('withAds')}</span></div><span className="admin-user-topics">{t('topicsLabel')} <strong>{item.topic_count} / {topicLimit}</strong></span></div>
          <details className="admin-user-details"><summary>{t('manageAccount')} <span>{t('createdOn', { date: new Date(item.created_at).toLocaleDateString(lang) })}</span></summary>
            <div className="admin-user-controls">
              {!isAdmin && !item.is_guest && <div className="admin-limit-control"><label>{t('topicLimit')}<input type="number" min="0" max="10000" value={limitValue} onChange={event => setLimits(current => ({ ...current, [item.id]: event.target.value }))} /></label><button className="btn" disabled={busy || !/^\d+$/.test(limitValue)} onClick={() => void runAction(() => adminRpc('admin_set_limit', { p_uid: item.id, p_limit: Number(limitValue) }))}>{t('saveLimit')}</button></div>}
              {!isAdmin && !item.is_guest && <button className={`btn ${item.role === 'vip' ? '' : 'primary'}`} disabled={busy} onClick={() => void runAction(() => adminRpc('admin_set_vip', { p_uid: item.id, p_enabled: item.role !== 'vip', p_limit: 100 }))}>{item.role === 'vip' ? t('removeVip') : t('assignVip')}</button>}
              <button className="btn" disabled={busy || isAdmin} onClick={() => void runAction(() => adminRpc('admin_set_ads', { p_uid: item.id, p_disabled: !item.ads_disabled }))}>{item.ads_disabled ? t('enableAds') : t('disableAds')}</button>
              {!isAdmin && <div className="admin-ban-control"><label>{t('banReason')}<input maxLength={500} placeholder={t('optional')} value={banReasons[item.id] ?? item.ban_reason ?? ''} onChange={event => setBanReasons(current => ({ ...current, [item.id]: event.target.value }))} /></label><button className={`btn ${item.banned ? '' : 'danger'}`} disabled={busy} onClick={() => void runAction(() => adminRpc('admin_ban', { p_uid: item.id, p_banned: !item.banned, p_reason: banReasons[item.id] ?? item.ban_reason ?? '' }))}>{item.banned ? t('unblock') : t('block')}</button></div>}
            </div>
          </details>
        </article>
      })}{filteredUsers.length === 0 && <div className="admin-empty">{t('noFilteredUsers')}</div>}</div>
    </article>

    <form className="card admin-announcement" onSubmit={event => { event.preventDefault(); void publish() }}>
      <div className="admin-section-heading"><div>
        <h2>{t('announcement')}</h2>
        <p className="muted">{t('announcementDescription')}</p>
      </div></div>
      <textarea maxLength={500} value={announcement} disabled={busy} required
        onChange={event => { setAnnouncement(event.target.value); setPublication(null) }}
        aria-label={t('announcementText')} placeholder={t('announcementText')} />
      <div className="admin-announcement-actions">
        <label>
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
            <circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>
          </svg>
          {t('announcementDuration')}
          <input type="number" inputMode="numeric" required min={1} step={1} max={2147483647}
            value={duration} disabled={busy} aria-invalid={!validDuration}
            onChange={event => { setDuration(event.target.value); setPublication(null) }} />
        </label>
        <button type="submit" className="btn primary" disabled={busy || !announcement.trim() || !validDuration}>
          {t('announce')}
        </button>
      </div>
      {!validDuration && <p className="alert error" role="alert">{t('announcementDurationError')}</p>}
      {publication && <p role="status" className={publication === 'error' ? 'alert error' : 'alert success'}>
        {publication === 'error' ? t('adminOperationFailed') : t('announcementShown', { minutes: publication })}
      </p>}
    </form>

    <article className="card admin-reports"><div className="admin-section-heading"><div><h2>{t('reports')}</h2><p className="muted">{openReports} {t('requireAttention')}</p></div><button className="btn" disabled={busy} onClick={() => void runAction(() => adminRpc('admin_clear_resolved_reports'))}>{t('clearResolved')}</button></div>{reports.length === 0 ? <div className="admin-empty">{t('noReports')}</div> : <div className="admin-report-list">{reports.map(report => <article className={`admin-report ${report.resolved ? 'is-resolved' : ''}`} key={report.id}><div><strong>{report.topic_name ?? t('theme')} · {report.question_text ?? t('questionText')}</strong><p>{report.message}</p><small>{report.reporter ?? t('guests')} · {new Date(report.created_at).toLocaleString(lang)} · {report.id}</small></div><div className="admin-report-actions"><button className="btn" disabled={busy} onClick={() => void runAction(async () => { const { error } = await supabase?.from('reports').update({ resolved: !report.resolved }).eq('id', report.id) ?? { error: null }; if (error) throw error })}>{report.resolved ? t('returnToWork') : t('markResolved')}</button><button className="btn danger" disabled={busy} onClick={() => void runAction(() => adminRpc('admin_delete_report', { p_id: report.id }))}>{t('deleteTopic')}</button></div></article>)}</div>}</article>
  </div>
}
