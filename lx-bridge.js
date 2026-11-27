// 在 YesPlayMusic 的 QuickJS 插件环境里复现洛雪音乐自定义源（globalThis.lx）协议。
// 参考：lx-music-desktop src/main/modules/userApi/renderer/preload.js

import pako from './vendor/pako.js'
import { createUtils } from './lx-crypto.js'
import { builtinSources } from './sources/bundled/index.js'
import { parseScriptHeader, setupError } from './utils.js'

const EVENT_NAMES = {
  request: 'request',
  inited: 'inited',
  updateAlert: 'updateAlert',
}

const ALL_SOURCES = ['kw', 'kg', 'tx', 'wy', 'mg', 'local']
const SUPPORT_QUALITYS = {
  kw: ['128k', '320k', 'flac', 'hires', 'atmos', 'atmos_plus', 'master'],
  kg: ['128k', '320k', 'flac', 'hires', 'atmos', 'master'],
  tx: ['128k', '320k', 'flac', 'hires', 'atmos', 'atmos_plus', 'master'],
  wy: ['128k', '320k', 'flac', 'hires', 'atmos', 'master'],
  mg: ['128k', '320k', 'flac', 'hires'],
  local: [],
}
const SUPPORT_ACTIONS = {
  kw: ['musicUrl'],
  kg: ['musicUrl'],
  tx: ['musicUrl'],
  wy: ['musicUrl'],
  mg: ['musicUrl'],
  local: ['musicUrl', 'lyric', 'pic'],
}

let cached = null

function headersToObject(headers) {
  const result = {}
  if (!headers) return result
  if (typeof headers.forEach === 'function') {
    headers.forEach((value, key) => {
      result[key] = value
    })
    return result
  }
  if (Array.isArray(headers)) {
    for (const [key, value] of headers) result[key] = value
    return result
  }
  for (const [key, value] of Object.entries(headers)) result[key] = value
  return result
}

function buildFetchOptions(options = {}) {
  const method = String(options.method || 'GET').toUpperCase()
  const headers = new Headers(options.headers || {})
  let body
  if (options.body !== undefined && options.body !== null) {
    if (typeof options.body === 'string' || options.body instanceof Uint8Array || options.body instanceof ArrayBuffer) {
      body = options.body
    } else {
      body = JSON.stringify(options.body)
      if (!headers.has('Content-Type')) headers.set('Content-Type', 'application/json')
    }
  } else if (options.form) {
    const params = new URLSearchParams()
    for (const [key, value] of Object.entries(options.form)) {
      if (value !== undefined && value !== null) params.append(key, String(value))
    }
    body = params.toString()
    if (!headers.has('Content-Type')) headers.set('Content-Type', 'application/x-www-form-urlencoded')
  } else if (options.formData) {
    const form = new FormData()
    for (const [key, value] of Object.entries(options.formData)) {
      if (value !== undefined && value !== null) form.append(key, String(value))
    }
    body = form
  }

  const timeout = Math.min(Math.max(Number(options.timeout) || 60000, 1), 60000)
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeout)
  return { method, headers, body, signal: controller.signal, timer, controller }
}

// 洛雪的 request(url, options, callback) 实现；resp.body 会自动 JSON.parse。
function createLxRequest() {
  return function lxRequest(url, options = {}, callback = () => {}) {
    if (typeof options === 'function') {
      callback = options
      options = {}
    }
    let optionsBuilt
    try {
      optionsBuilt = buildFetchOptions(options)
    } catch (error) {
      callback(error, null, null)
      return () => {}
    }
    const { method, headers, body, signal, timer, controller } = optionsBuilt
    let cancelled = false
    fetch(url, { method, headers, body, signal })
      .then(async (response) => {
        const raw = await response.text()
        let parsed = raw
        try {
          parsed = JSON.parse(raw)
        } catch {
          // 非 JSON 响应保持字符串
        }
        const resp = {
          statusCode: response.status,
          statusMessage: response.statusText,
          headers: headersToObject(response.headers),
          bytes: raw.length,
          raw,
          body: parsed,
        }
        callback(null, resp, parsed)
      })
      .catch((error) => {
        callback(cancelled ? new Error('请求已取消') : error, null, null)
      })
      .finally(() => clearTimeout(timer))
    return () => {
      cancelled = true
      controller.abort()
    }
  }
}

function normalizeInitedInfo(data) {
  const sources = {}
  const declared = (data && data.sources) || {}
  for (const source of ALL_SOURCES) {
    const item = declared[source]
    if (!item || item.type !== 'music') continue
    const actions = Array.isArray(item.actions) ? item.actions : []
    const qualitys = Array.isArray(item.qualitys) ? item.qualitys : []
    sources[source] = {
      type: 'music',
      actions: SUPPORT_ACTIONS[source].filter((action) => actions.includes(action)),
      qualitys: SUPPORT_QUALITYS[source].filter((quality) => qualitys.includes(quality)),
    }
  }
  return { sources }
}

function setGlobalAlias(name, value) {
  try {
    if (typeof globalThis[name] === 'undefined') globalThis[name] = value
  } catch {
    // 环境禁止写入时忽略
  }
}

function evaluateScript(script, lx) {
  const previous = globalThis.lx
  globalThis.lx = lx
  setGlobalAlias('window', globalThis)
  setGlobalAlias('self', globalThis)
  try {
    // 间接 eval：脚本里的顶层 const/let 不进入当前作用域，只会读取 globalThis.lx，
    // 与 LX 在隐藏窗口里用 script 标签执行的语义一致。
    const indirectEval = eval
    indirectEval(script)
  } finally {
    if (previous === undefined) {
      try {
        delete globalThis.lx
      } catch {
        globalThis.lx = undefined
      }
    } else {
      globalThis.lx = previous
    }
  }
}

export async function createLxBridge({ bundledKey = 'jiexiang', source = 'auto' } = {}) {
  const item = builtinSources[bundledKey]
  if (!item) throw setupError(`未找到内置音源：${bundledKey}`)
  const script = String(item.script || '').trim()
  if (!script) throw setupError('音源脚本内容为空')

  let handler = null
  let initedInfo = null
  let isInited = false
  let resolveInit
  let initTimer
  const initPromise = new Promise((resolve) => {
    resolveInit = resolve
  })
  const scriptInfo = parseScriptHeader(script)

  const lx = {
    version: '2.0.0',
    env: 'desktop',
    currentScriptInfo: scriptInfo,
    EVENT_NAMES,
    request: createLxRequest(),
    utils: createUtils(pako),
    on(eventName, fn) {
      // 部分音源会注册非标准事件；静默忽略，避免未处理 rejection。
      if (eventName !== EVENT_NAMES.request) return Promise.resolve()
      if (typeof fn !== 'function') return Promise.reject(new Error('处理器必须是函数'))
      handler = fn
      return Promise.resolve()
    },
    send(eventName, data) {
      if (eventName === EVENT_NAMES.inited) {
        if (isInited) return Promise.reject(new Error('Script is inited'))
        isInited = true
        initedInfo = normalizeInitedInfo(data)
        resolveInit(initedInfo)
        return Promise.resolve()
      }
      if (eventName === EVENT_NAMES.updateAlert) {
        return Promise.resolve()
      }
      return Promise.resolve()
    },
  }

  try {
    evaluateScript(script, lx)
  } catch (error) {
    throw setupError(`音源脚本初始化失败：${error.message}`)
  }
  if (!isInited) {
    // 有些音源会先请求远程配置，再异步调用 send(inited)。
    await Promise.race([
      initPromise,
      new Promise((_, reject) => {
        initTimer = setTimeout(() => reject(new Error('等待 send(inited) 超时')), 15000)
      }),
    ]).catch((error) => {
      throw setupError(`音源脚本未初始化：${error.message}`)
    })
  }
  clearTimeout(initTimer)

  const preferredSources = Object.keys(initedInfo.sources).filter((key) =>
    initedInfo.sources[key].actions.includes('musicUrl')
  )

  return {
    source,
    info: initedInfo,
    scriptInfo,
    preferredSource: preferredSources.length === 1 ? preferredSources[0] : '',
    supports(lxSource, action) {
      const item = initedInfo.sources[lxSource]
      return !!item && item.actions.includes(action)
    },
    async request(lxSource, action, info) {
      if (!handler) throw new Error('音源脚本没有注册 request 事件')
      const result = await handler.call(lx, { source: lxSource, action, info })
      return result
    },
    async musicUrl(lxSource, musicInfo, type) {
      const result = await this.request(lxSource, 'musicUrl', { type, musicInfo })
      const value = result && typeof result === 'object' && !Array.isArray(result) ? result.url : result
      if (typeof value !== 'string' || value.length > 2048 || !/^https?:\/\//i.test(value)) {
        throw new Error(`音源返回的播放地址无效：${String(value).slice(0, 120)}`)
      }
      return {
        url: value,
        type: result?.type,
        quality: result?.quality || type,
        raw: result,
      }
    },
    async lyric(lxSource, musicInfo) {
      const result = await this.request(lxSource, 'lyric', { musicInfo })
      if (!result || typeof result !== 'object') return null
      return {
        lrc: typeof result.lyric === 'string' ? result.lyric : undefined,
        translation: typeof result.tlyric === 'string' ? result.tlyric : undefined,
        rlyric: typeof result.rlyric === 'string' ? result.rlyric : undefined,
        lxlyric: typeof result.lxlyric === 'string' ? result.lxlyric : undefined,
      }
    },
  }
}

// 设置变化时自动重新加载音源脚本。
export async function getLxBridge(settings) {
  const bundledSource = settings?.bundledSource || 'jiexiang'
  if (cached && cached.key === bundledSource) return cached.bridge
  const promise = createLxBridge({ bundledKey: bundledSource })
  cached = { key: bundledSource, bridge: promise }
  promise.catch(() => {
    if (cached && cached.key === bundledSource) cached = null
  })
  return promise
}

export function resetLxBridgeCache() {
  cached = null
}
