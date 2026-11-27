// 通用小工具：只依赖 YesPlayMusic 插件环境提供的全局对象。

export const QUALITY_LX = {
  standard: '128k',
  high: '320k',
  lossless: 'flac',
  flac24bit: 'flac24bit',
  hires: 'flac24bit',
}

export const LX_QUALITY_FALLBACK = {
  flac24bit: ['flac24bit', 'flac', '320k', '128k'],
  flac: ['flac', '320k', '128k'],
  '320k': ['320k', '128k'],
  '128k': ['128k'],
}

export function setupError(message) {
  const error = new Error(message)
  error.code = 'setup'
  return error
}

export function unavailableError(message) {
  const error = new Error(message)
  error.code = 'unavailable'
  return error
}

export function timeoutSignal(ms, signal) {
  if (
    signal &&
    typeof AbortSignal !== 'undefined' &&
    typeof AbortSignal.any === 'function' &&
    typeof AbortSignal.timeout === 'function'
  ) {
    return AbortSignal.any([AbortSignal.timeout(ms), signal])
  }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), ms)
  if (signal) {
    if (signal.aborted) controller.abort()
    else signal.addEventListener('abort', () => controller.abort(), { once: true })
  }
  const wrapped = controller.signal
  if (typeof wrapped.addEventListener === 'function') {
    wrapped.addEventListener('abort', () => clearTimeout(timer), { once: true })
  }
  return wrapped
}

export async function fetchText(url, { headers = {}, timeout = 15000, signal } = {}) {
  const response = await fetch(url, {
    headers,
    signal: timeoutSignal(timeout, signal),
  })
  if (!response.ok) throw new Error(`HTTP ${response.status} ${response.statusText}`.trim())
  return response.text()
}

export async function fetchJSON(url, { headers = {}, timeout = 15000, signal } = {}) {
  const text = await fetchText(url, { headers, timeout, signal })
  try {
    return JSON.parse(text)
  } catch {
    // 一些接口返回 jsonp，尝试提取 JSON 对象
    const start = text.indexOf('{')
    const end = text.lastIndexOf('}')
    if (start >= 0 && end > start) return JSON.parse(text.slice(start, end + 1))
    throw new Error('响应不是有效 JSON')
  }
}

export function parseTrackId(id) {
  const text = String(id || '')
  const index = text.indexOf(':')
  if (index <= 0) return { source: '', value: text }
  return { source: text.slice(0, index), value: text.slice(index + 1) }
}

export function trackId(source, value) {
  return `${source}:${value}`
}

export function normalizeArtists(artists) {
  if (Array.isArray(artists)) {
    return artists
      .map((artist) => {
        if (typeof artist === 'string') return { id: artist, name: artist }
        if (!artist) return null
        return { id: String(artist.id ?? artist.name ?? ''), name: String(artist.name ?? '') }
      })
      .filter(Boolean)
  }
  if (typeof artists === 'string' && artists) {
    return artists.split(/[、,，/;；&]+/).map((name) => ({ id: name.trim(), name: name.trim() }))
  }
  return []
}

export function durationMs(seconds) {
  const value = Number(seconds)
  if (!Number.isFinite(value) || value <= 0) return undefined
  return value > 100000 ? Math.round(value) : Math.round(value * 1000)
}

export function audioTypeFromUrl(url, fallback = 'mp3') {
  const match = String(url || '').match(/\.(flac|m4a|mp3|ogg|wav|aac)(?:\?|$)/i)
  if (match) return match[1].toLowerCase()
  if (/\/flac/i.test(url)) return 'flac'
  if (/\/m4a|\.m4a/i.test(url)) return 'm4a'
  return fallback
}

export function parseScriptHeader(script) {
  const header = String(script || '').slice(0, 4096)
  const match = header.match(/\/\*\*([\s\S]*?)\*\//)
  const info = {
    name: '',
    description: '',
    version: '',
    author: '',
    homepage: '',
    rawScript: String(script || ''),
  }
  if (!match) return info
  for (const line of match[1].split('\n')) {
    const item = line.replace(/^\s*\*\s?/, '').match(/^@(\w+)\s+(.*)$/)
    if (item && Object.prototype.hasOwnProperty.call(info, item[1])) {
      info[item[1]] = item[2].trim()
    }
  }
  return info
}

export function debounceMapCleanup(map, maxSize) {
  const keys = Object.keys(map)
  if (keys.length <= maxSize) return
  for (const key of keys.slice(0, keys.length - maxSize)) delete map[key]
}
