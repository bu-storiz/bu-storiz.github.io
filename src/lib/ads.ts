const image = import.meta.env.VITE_SPONSOR_IMAGE?.trim() ?? ''
const target = import.meta.env.VITE_SPONSOR_URL?.trim() ?? ''

export const monetagZones = {
  inPagePush: ['12490697', '12398468'],
  vignette: '12398469'
} as const

const isWebUrl = (value: string): boolean => {
  try { return ['https:', 'http:'].includes(new URL(value).protocol) } catch { return false }
}

export const monetagConfigured = [...monetagZones.inPagePush, monetagZones.vignette].some(zone => /^\d+$/.test(zone))
export const adsConfigured = (isWebUrl(image) && isWebUrl(target)) || monetagConfigured

export async function detectAdBlock(): Promise<boolean> {
  if (!adsConfigured || !navigator.onLine) return false
  const bait = document.createElement('div')
  bait.className = 'adsbox ad-banner ad-placement textads banner-ads'
  bait.setAttribute('aria-hidden', 'true')
  bait.style.cssText = 'position:absolute;left:-10000px;top:0;width:10px;height:10px;pointer-events:none'
  document.body.append(bait)
  await new Promise(resolve => window.setTimeout(resolve, 60))
  const blocked = bait.offsetHeight === 0 || getComputedStyle(bait).display === 'none' || getComputedStyle(bait).visibility === 'hidden'
  bait.remove()
  return blocked
}
