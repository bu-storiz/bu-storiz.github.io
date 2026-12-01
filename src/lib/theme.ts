import { readSetting, writeSetting } from './settings'
export type Theme='system'|'light'|'dark'
export const getTheme=():Theme=>{ const t=readSetting<string>('theme','system'); return t==='light'||t==='dark'?t:'system' }
export const setTheme=(theme:Theme):void=>{writeSetting('theme',theme);applyTheme(theme)}
export function applyTheme(theme:Theme):void { const dark=theme==='dark'||(theme==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches); document.documentElement.dataset.theme=dark?'dark':'light' }
export const getScale=():number=>{const v=readSetting<number>('scale',100);return [90,100,110,125,150,175].includes(v)?v:100}
export const setScale=(v:number):void=>{const n=[90,100,110,125,150,175].includes(v)?v:100;document.documentElement.style.fontSize=`${n}%`;writeSetting('scale',n)}
