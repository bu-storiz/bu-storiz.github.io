const image = import.meta.env.VITE_SPONSOR_IMAGE?.trim() ?? ''
const target = import.meta.env.VITE_SPONSOR_URL?.trim() ?? ''

const isWebUrl = (value: string): boolean => {
  try { return ['https:', 'http:'].includes(new URL(value).protocol) } catch { return false }
}

export const monetagConfigured = true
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
