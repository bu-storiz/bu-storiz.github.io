import { useAuth } from '../context/AuthContext'
import { supabase } from './supabase'

export interface CloudProfile {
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
}

export function useProfile() {
  return useAuth().profile
}

export async function adminRpc(name:string,args:Record<string,unknown>={}){if(!supabase)throw new Error('Supabase не настроен');const{data,error}=await supabase.rpc(name,args);if(error)throw error;return data}

