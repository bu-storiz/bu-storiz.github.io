import ConfirmDeleteTopic from '../components/ConfirmDeleteTopic'
import { Icon } from '../components/Icon'
import { useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import UsageBar from '../components/UsageBar'
import { countTopics } from '../db/topics'
import { useProfile } from '../lib/cloud'
import { useI18n } from '../lib/useI18n'
import { useAccess } from '../lib/access'
import { adsConfigured } from '../lib/ads'
import { rpc } from '../db/api'
import { friendly } from '../lib/dbErrors'
import { currentLanguage } from '../lib/settings'

export default function ProfilePage() {
  const [confirming, setConfirming] = useState(false)
  const { t } = useI18n()
  const { user, signOut, refreshProfile } = useAuth()
  const profile = useProfile()
  const access = useAccess()
  const [topicCount, setTopicCount] = useState(0)
  const [nickname, setNickname] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let active = true
    void countTopics().then(count => {
      if (active) setTopicCount(count)
    }).catch(cause => {
      if (active) setError(friendly(cause, currentLanguage()))
    })
    return () => { active = false }
  }, [])
  useEffect(() => setNickname(profile?.nickname ?? ''), [profile?.nickname])

  const save = async () => {
    setBusy(true)
    setMessage('')
    try {
      await rpc<void>('update_my_nickname', { p_nickname: nickname.trim() })
      refreshProfile()
      setMessage(t('nicknameSaved'))
    } catch (cause) {
      setError(friendly(cause, currentLanguage()))
    } finally {
      setBusy(false)
    }
  }
  const remove = async () => {
    setBusy(true)
    try {
      await rpc<void>('delete_my_account', {})
      await signOut()
    } catch (cause) {
      setError(friendly(cause, currentLanguage()))
      setBusy(false)
    }
  }

  const role = profile?.role === 'admin' ? t('admin') : profile?.role === 'vip' ? t('vip') : (user?.is_anonymous || profile?.is_guest) ? t('guest') : t('user')
  const isGuest = Boolean(user?.is_anonymous || profile?.is_guest)
  const isAdmin = profile?.role === 'admin'
  const limit = isAdmin || (profile?.role === 'vip' && profile.max_topics === null) ? null : isGuest ? 1 : profile?.max_topics ?? access.maxTopics
  const isUnlimited = isAdmin || limit === null
  const remainingTopics = Math.max(0, (limit ?? 0) - topicCount)
  const adState = !adsConfigured ? t('adNotConfigured') : profile?.ads_disabled ? t('adDisabled') : t('adActive')
  return <div className="profile-page">
    <header className="profile-heading"><div className="profile-avatar" aria-hidden="true">{(nickname.trim()[0] || user?.email?.[0] || 'S').toUpperCase()}</div><div><h1>{t('profileTitle')}</h1><p className="muted">{t('profileSubtitle')}</p></div></header>
    <section className="profile-status-grid">
      <article className="card profile-status-card"><span className="profile-status-icon"><Icon name="user" /></span><div><small>{t('accountStatus')}</small><strong>{profile?.banned ? t('accountBlocked') : user?.is_anonymous ? t('guest') : t('accountActive')}</strong></div><span className="pill">{role}</span></article>
      <article className="card profile-status-card"><span className="profile-status-icon"><Icon name="display" /></span><div><small>{t('advertisingStatus')}</small><strong>{adState}</strong></div><span className={'status-dot ' + (adsConfigured && !profile?.ads_disabled ? 'on' : '')}/></article>
      <article className="card profile-quota-card"><div className="profile-quota-heading"><div><small>{t('quizLimit')}</small><strong>{isUnlimited ? t('unlimited') : t('topicUsage',{count:topicCount,max:limit})}</strong></div><span className="pill">{isUnlimited ? t('unlimited') : t('topicsAvailable',{count:remainingTopics})}</span></div><UsageBar count={topicCount} max={isUnlimited ? Math.max(topicCount,1) : limit}/><small className="muted">{isUnlimited ? t('noTopicLimit') : t('quizLimitDescription')}</small></article>
    </section>
    <section className="card profile-edit-card"><div className="profile-section-heading"><div><h2>{t('accountDetails')}</h2><p className="muted">{t('accountDetailsDescription')}</p></div></div><div className="profile-details-grid"><div className="profile-detail"><small>{t('email')}</small><strong>{user?.email ?? t('guest')}</strong></div><div className="profile-detail"><small>{t('accountStatus')}</small><strong>{role}</strong></div></div><label className="field">{t('nickname')}<input maxLength={40} value={nickname} onChange={event => setNickname(event.target.value)} placeholder={t('username')}/></label><div className="profile-actions"><button className="btn primary" disabled={busy} onClick={() => void save()}>{busy ? t('loading') : t('saveProfile')}</button><button className="btn" disabled={busy} onClick={() => void signOut()}>{t('signOut')}</button></div>{message && <p className="alert success" role="status">{message}</p>}{error && <p className="alert error" role="alert">{error}</p>}</section>
    {!user?.is_anonymous && <section className="card danger-zone profile-danger"><div><h2>{t('deleteAccount')}</h2><p className="muted">{t('confirmDeleteAccount')}</p></div><button className="btn danger" disabled={busy} onClick={() => setConfirming(true)}>{t('deleteAccount')}</button>
      {confirming && <ConfirmDeleteTopic title={t('deleteAccount')} description={t('confirmDeleteAccount')}
        onCancel={() => setConfirming(false)} onConfirm={() => { setConfirming(false); void remove() }} />}</section>}
  </div>
}
