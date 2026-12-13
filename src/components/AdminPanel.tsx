import { useEffect, useMemo, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useProfile, adminRpc } from '../lib/cloud'
import { supabase } from '../lib/supabase'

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
  const profile = useProfile()
  const [users, setUsers] = useState<AdminUser[]>([])
  const [reports, setReports] = useState<Report[]>([])
  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [announcement, setAnnouncement] = useState('')
  const [announcementActive, setAnnouncementActive] = useState(false)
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
      supabase?.from('announcements').select('body,active').eq('id', 1).maybeSingle().then(({ data, error }) => {
        if (error) throw error
        if (active && data) {
          setAnnouncement(typeof data.body === 'string' ? data.body : '')
          setAnnouncementActive(data.active === true)
        }
      })
    ]).catch(cause => { if (active) setNotice(errorText(cause, 'Не удалось загрузить данные админки.')) })
    return () => { active = false }
  }, [profile?.role])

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

  const runAction = async (task: () => Promise<unknown>, success = 'Изменения сохранены.'): Promise<void> => {
    setBusy(true)
    setNotice('')
    try {
      await task()
      await reload()
      setNotice(success)
    } catch (cause) {
      setNotice(errorText(cause, 'Не удалось выполнить операцию.'))
    } finally { setBusy(false) }
  }

  if (profile?.role !== 'admin' || !user) return <section className="card"><h1>Доступ запрещён</h1></section>

  return <div className="admin-page">
    <header className="admin-heading"><div><span className="admin-eyebrow">SAN QUIZ</span><h1>Администрирование</h1><p className="muted">Пользователи, доступ, объявления и обращения.</p></div><button className="btn admin-refresh" type="button" disabled={busy} onClick={() => void runAction(reload, 'Данные обновлены.')}>↻ Обновить</button></header>
    {notice && <p className={`alert ${notice.includes('сохран') || notice.includes('обновлены') ? 'success' : 'error'}`} role="status">{notice}</p>}

    <section className="admin-overview-grid" aria-label="Сводка пользователей">
      <article className="card admin-overview-card"><small>Всего аккаунтов</small><strong>{roleCounts.all}</strong></article>
      <article className="card admin-overview-card"><small>Обычные</small><strong>{roleCounts.user}</strong></article>
      <article className="card admin-overview-card"><small>VIP</small><strong>{roleCounts.vip}</strong></article>
      <article className="card admin-overview-card"><small>Гости</small><strong>{roleCounts.guest}</strong></article>
      <article className="card admin-overview-card is-danger"><small>Заблокированы</small><strong>{users.filter(item => item.banned).length}</strong></article>
      <article className="card admin-overview-card is-warning"><small>Новые репорты</small><strong>{openReports}</strong></article>
    </section>

    <article className="card admin-users-panel">
      <div className="admin-section-heading"><div><h2>Пользователи</h2><p className="muted">{filteredUsers.length} из {users.length} аккаунтов</p></div></div>
      <div className="admin-user-filters">
        <label className="admin-search-field"><span>Поиск</span><input className="admin-search" placeholder="Имя, email или ID" value={search} onChange={event => setSearch(event.target.value)} /></label>
        <label><span>Тип аккаунта</span><select value={roleFilter} onChange={event => setRoleFilter(event.target.value as RoleFilter)}><option value="all">Все типы ({roleCounts.all})</option><option value="user">Пользователи ({roleCounts.user})</option><option value="vip">VIP ({roleCounts.vip})</option><option value="guest">Гости ({roleCounts.guest})</option><option value="admin">Администраторы ({roleCounts.admin})</option></select></label>
        <label><span>Статус</span><select value={statusFilter} onChange={event => setStatusFilter(event.target.value as StatusFilter)}><option value="all">Любой статус</option><option value="active">Активные</option><option value="banned">Заблокированные</option></select></label>
      </div>
      <div className="admin-user-list">{filteredUsers.map(item => {
        const isAdmin = item.role === 'admin'
        const roleLabel = item.is_guest ? 'Гость' : isAdmin ? 'Администратор' : item.role === 'vip' ? 'VIP' : 'Пользователь'
        const topicLimit = item.is_guest ? 1 : item.max_topics ?? (isAdmin || item.role === 'vip' ? '∞' : 10)
        const limitValue = limits[item.id] ?? String(item.max_topics ?? (item.role === 'vip' ? 100 : 10))
        return <article className={`card admin-user-card ${item.banned ? 'is-banned' : ''}`} key={item.id}>
          <div className="admin-user-main"><div className="admin-user-avatar" aria-hidden="true">{(item.nickname.trim()[0] || item.email?.[0] || '?').toUpperCase()}</div><div className="admin-user-identity"><strong>{item.nickname || 'Без имени'}</strong><span>{item.email || 'Гостевой аккаунт'}</span><small>ID: {item.id}</small></div><div className="admin-user-badges"><span className={`admin-badge role-${item.is_guest ? 'guest' : item.role}`}>{roleLabel}</span><span className={`admin-badge ${item.banned ? 'status-banned' : 'status-active'}`}>{item.banned ? 'Заблокирован' : 'Активен'}</span><span className={`admin-badge ${item.ads_disabled ? 'ads-off' : 'ads-on'}`}>{item.ads_disabled ? 'Без рекламы' : 'С рекламой'}</span></div><span className="admin-user-topics">Темы <strong>{item.topic_count} / {topicLimit}</strong></span></div>
          <details className="admin-user-details"><summary>Управление аккаунтом <span>Создан {new Date(item.created_at).toLocaleDateString('ru-RU')}</span></summary>
            <div className="admin-user-controls">
              {!isAdmin && !item.is_guest && <div className="admin-limit-control"><label>Лимит тем<input type="number" min="0" max="10000" value={limitValue} onChange={event => setLimits(current => ({ ...current, [item.id]: event.target.value }))} /></label><button className="btn" disabled={busy || !/^\d+$/.test(limitValue)} onClick={() => void runAction(() => adminRpc('admin_set_limit', { p_uid: item.id, p_limit: Number(limitValue) }))}>Сохранить лимит</button></div>}
              {!isAdmin && !item.is_guest && <button className={`btn ${item.role === 'vip' ? '' : 'primary'}`} disabled={busy} onClick={() => void runAction(() => adminRpc('admin_set_vip', { p_uid: item.id, p_enabled: item.role !== 'vip', p_limit: 100 }))}>{item.role === 'vip' ? 'Снять VIP' : 'Назначить VIP (лимит 100)'}</button>}
              <button className="btn" disabled={busy || isAdmin} onClick={() => void runAction(() => adminRpc('admin_set_ads', { p_uid: item.id, p_disabled: !item.ads_disabled }))}>{item.ads_disabled ? 'Включить рекламу' : 'Отключить рекламу'}</button>
              {!isAdmin && <div className="admin-ban-control"><label>Причина блокировки<input maxLength={500} placeholder="Необязательно" value={banReasons[item.id] ?? item.ban_reason ?? ''} onChange={event => setBanReasons(current => ({ ...current, [item.id]: event.target.value }))} /></label><button className={`btn ${item.banned ? '' : 'danger'}`} disabled={busy} onClick={() => void runAction(() => adminRpc('admin_ban', { p_uid: item.id, p_banned: !item.banned, p_reason: banReasons[item.id] ?? item.ban_reason ?? '' }))}>{item.banned ? 'Разблокировать' : 'Заблокировать'}</button></div>}
            </div>
          </details>
        </article>
      })}{filteredUsers.length === 0 && <div className="admin-empty">По заданным фильтрам пользователей нет.</div>}</div>
    </article>

    <article className="card admin-announcement"><div className="admin-section-heading"><div><h2>Объявление</h2><p className="muted">Активное объявление появляется на главной странице на 10 минут.</p></div></div><textarea maxLength={500} value={announcement} onChange={event => setAnnouncement(event.target.value)} placeholder="Текст объявления"/><div className="admin-announcement-actions"><label><input type="checkbox" checked={announcementActive} onChange={event => setAnnouncementActive(event.target.checked)} /> Показывать</label><button className="btn primary" disabled={busy} onClick={() => void runAction(() => adminRpc('admin_announcement', { p_body: announcement, p_active: announcementActive }))}>Сохранить</button><button className="btn" disabled={busy || !announcement.trim()} onClick={() => void runAction(async () => { await adminRpc('admin_announcement', { p_body: announcement, p_active: true }); setAnnouncementActive(true) }, 'Объявление показано на главной на 10 минут.')}>Объявить на 10 минут</button></div></article>

    <article className="card admin-reports"><div className="admin-section-heading"><div><h2>Репорты</h2><p className="muted">{openReports} требуют внимания</p></div><button className="btn" disabled={busy} onClick={() => void runAction(() => adminRpc('admin_clear_resolved_reports'))}>Очистить решённые</button></div>{reports.length === 0 ? <div className="admin-empty">Обращений пока нет.</div> : <div className="admin-report-list">{reports.map(report => <article className={`admin-report ${report.resolved ? 'is-resolved' : ''}`} key={report.id}><div><strong>{report.topic_name ?? 'Тема'} · {report.question_text ?? 'Вопрос'}</strong><p>{report.message}</p><small>{report.reporter ?? 'Гость'} · {new Date(report.created_at).toLocaleString('ru-RU')} · {report.id}</small></div><div className="admin-report-actions"><button className="btn" disabled={busy} onClick={() => void runAction(async () => { const { error } = await supabase?.from('reports').update({ resolved: !report.resolved }).eq('id', report.id) ?? { error: null }; if (error) throw error })}>{report.resolved ? 'Вернуть в работу' : 'Отметить решённым'}</button><button className="btn danger" disabled={busy} onClick={() => void runAction(() => adminRpc('admin_delete_report', { p_id: report.id }))}>Удалить</button></div></article>)}</div>}</article>
  </div>
}
