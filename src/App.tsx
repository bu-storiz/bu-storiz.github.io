import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react'
import { Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from './context/AuthContext'
import Layout from './components/Layout'
import AccessGate from './components/AccessGate'
import { useI18n } from './lib/useI18n'
import { useProfile } from './lib/cloud'
import { useReloadCheck } from './lib/appConfig'
import { supabase } from './lib/supabase'
import { safeName } from './lib/safe'
import { readSetting, writeSetting } from './lib/settings'

window.addEventListener('vite:preloadError', (event: Event) => {
  // One retry for stale chunk URLs after a deploy. Don't loop when offline.
  if (!navigator.onLine) return
  try {
    const key = 'med-quiz:last-preload-retry'
    const now = Date.now()
    if (now - Number(sessionStorage.getItem(key)) < 60_000) return
    sessionStorage.setItem(key, String(now))
  } catch {
    return
  }
  event.preventDefault()
  window.location.reload()
})

const HomePage=lazy(()=>import('./pages/HomePage'))
const WelcomePage=lazy(()=>import('./pages/WelcomePage'))
const ImportPage=lazy(()=>import('./pages/ImportPage'))
const TopicPage=lazy(()=>import('./pages/TopicPage'))
const QuizPage=lazy(()=>import('./pages/QuizPage'))
const ResultPage=lazy(()=>import('./pages/ResultPage'))
const LoginPage=lazy(()=>import('./pages/LoginPage'))
const ProfilePage=lazy(()=>import('./pages/ProfilePage'))
const StatsPage=lazy(()=>import('./pages/StatsPage'))
const SettingsPage=lazy(()=>import('./pages/SettingsPage'))
const AdminPage=lazy(()=>import('./pages/AdminPage'))
const ChapterEditPage=lazy(()=>import('./pages/ChapterEditPage'))
const StudyPage=lazy(()=>import('./pages/StudyPage'))
const SharedTopicPage=lazy(()=>import('./pages/SharedTopicPage'))

function RequireAdmin({children}:{children:ReactNode}) {
  const {user}=useAuth()
  const {t}=useI18n()
  const [state,setState]=useState<'checking'|'allowed'|'denied'>('checking')
  useEffect(()=>{
    let active=true
    if(!user||!supabase){setState('denied');return}
    void supabase.from('profiles').select('role').eq('id',user.id).maybeSingle().then(({data,error})=>{
      if(active)setState(!error&&data?.role==='admin'?'allowed':'denied')
    })
    return()=>{active=false}
  },[user?.id])
  if(state==='checking')return <div className="card">{t('loading')}</div>
  if(state==='denied')return <Navigate to="/" replace/>
  return <>{children}</>
}

function GuestApp() {
  const {t}=useI18n()
  return <Suspense fallback={<div className="card">{t('loadingPage')}</div>}><Routes>
    <Route path="/login" element={<LoginPage/>}/>
    <Route path="*" element={<WelcomePage/>}/>
  </Routes></Suspense>
}

export default function App() {
  const {user,loading,signOut,passwordRecovery}=useAuth()
  const {t}=useI18n()
  const location=useLocation()
  const navigate=useNavigate()
  const profile=useProfile()
  useReloadCheck(Boolean(user) && !passwordRecovery)
  useEffect(()=>{
    if(!user||loading)return
    const savedToken=readSetting<string>('pending-share-token','')
    const next=new URLSearchParams(window.location.search).get('next')??''
    const nextToken=next.match(/^\/share\/([0-9a-f-]{36})$/i)?.[1]??''
    const token=savedToken||nextToken
    if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(token))return
    writeSetting('pending-share-token','')
    if(location.pathname!==`/share/${token}`)navigate(`/share/${token}`,{replace:true})
    if(nextToken){const url=new URL(window.location.href);url.searchParams.delete('next');window.history.replaceState(null,'',url)}
  },[user?.id,loading,location.pathname,navigate])
  if(loading)return <div className="app-shell">{t('loadingAccount')}</div>
  if(passwordRecovery && user)return <Suspense fallback={<div className="card">{t('loadingPage')}</div>}><LoginPage recoveryMode/></Suspense>
  if(user && profile?.banned)return <div className="app-shell"><div className="card"><h1>{t('accountBlocked')}</h1><p>{safeName(profile.ban_reason,t('noBanReason'))}</p><button className="btn" onClick={()=>void signOut()}>{t('signOut')}</button></div></div>
  if(!user)return <GuestApp/>
  return <Layout key={user.id}><AccessGate><Suspense fallback={<div className="card">{t('loadingPage')}</div>}><Routes>
    <Route path="/" element={<HomePage/>}/>
    <Route path="/import" element={<ImportPage/>}/>
    <Route path="/login" element={<Navigate to="/" replace/>}/>
    <Route path="/topic/:id" element={<TopicPage/>}/>
    <Route path="/share/:token" element={<SharedTopicPage/>}/>
    <Route path="/study/:topicId" element={<StudyPage/>}/>
    <Route path="/topic/:topicId/chapter/:chapterId/edit" element={<ChapterEditPage/>}/>
    <Route path="/quiz/:topicId/:chapterId/:mode" element={<QuizPage/>}/>
    <Route path="/quiz/:topicId/:mode" element={<QuizPage/>}/>
    <Route path="/resume/:attemptId" element={<QuizPage/>}/>
    <Route path="/result/:attemptId" element={<ResultPage/>}/>
    <Route path="/stats" element={<StatsPage/>}/>
    <Route path="/profile" element={<ProfilePage/>}/>
    <Route path="/settings" element={<SettingsPage/>}/>
    <Route path="/admin" element={<RequireAdmin><AdminPage/></RequireAdmin>}/>
    <Route path="*" element={<div><h1>{t('empty')}</h1><Link to="/">{t('home')}</Link></div>}/>
  </Routes></Suspense></AccessGate></Layout>
}
