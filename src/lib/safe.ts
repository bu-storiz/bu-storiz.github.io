export const safeName = (value: unknown, fallback = 'Без названия'): string => typeof value === 'string' && value.trim() ? value.trim() : fallback
export const safeArray = <T>(value: unknown): T[] => Array.isArray(value) ? value as T[] : []
export const cleanText = (value: unknown): string => typeof value === 'string' ? value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim() : ''
export const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)
export const toIdString = (value: unknown, fallback = ''): string => typeof value === 'string' || typeof value === 'number' ? String(value) : fallback
export const newId = (): string => globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`
export const shuffle = <T>(items: readonly T[]): T[] => { const result = [...items]; for (let i = result.length - 1; i > 0; i -= 1) { const j = Math.floor(Math.random() * (i + 1)); [result[i], result[j]] = [result[j] as T, result[i] as T] } return result }
export const ratio = (part: number, total: number): number => total > 0 ? Math.max(0, Math.min(1, part / total)) : 0
export const formatPercent = (part: number, total: number): string => `${Math.round(ratio(part, total) * 100)}%`
export const sameIndexSet = (a: readonly number[], b: readonly number[]): boolean => { const x = [...new Set(a)].sort((m,n)=>m-n); const y=[...new Set(b)].sort((m,n)=>m-n); return x.length===y.length && x.every((v,i)=>v===y[i]) }
export const plural = (n: number, forms: readonly [string,string,string]): string => { const x=Math.abs(n)%100; const d=x%10; return x>10&&x<20?forms[2]:d>1&&d<5?forms[1]:d===1?forms[0]:forms[2] }
export const errorMessage = (error: unknown): string => {if(error instanceof Error)return error.message; if(typeof error==='string'&&error.trim())return error; if(typeof error==='object'&&error!==null){const value=error as Record<string,unknown>;for(const key of ['message','error_description','details','hint'])if(typeof value[key]==='string'&&value[key].trim())return value[key] as string}return 'Произошла неизвестная ошибка.'}
