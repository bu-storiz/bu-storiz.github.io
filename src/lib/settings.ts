const prefix='med-quiz:'
export function readSetting<T>(key:string,fallback:T):T { try { const raw=localStorage.getItem(prefix+key); return raw===null?fallback:JSON.parse(raw) as T } catch { return fallback } }
export function writeSetting<T>(key:string,value:T):void { try { localStorage.setItem(prefix+key,JSON.stringify(value)) } catch { /* Storage may be disabled in private browsing. */ } }
export const initialLanguage = (): 'ru'|'ro'|'en' => { const saved=readSetting<string>('language',''); if(saved==='ru'||saved==='ro'||saved==='en') return saved; const lang=navigator.language.toLowerCase(); return lang.startsWith('ro')?'ro':lang.startsWith('en')?'en':'ru' }
export const currentLanguage=():'ru'|'ro'|'en'=>{const lang=readSetting<string>('language','ru');return lang==='en'||lang==='ro'?lang:'ru'}

