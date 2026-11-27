// YesPlayMusic v3 插件：复用洛雪音乐 / ikun-music-desktop 的自定义音源。
// 协议文档：https://github.com/qier222/YesPlayMusic/blob/v3.0.0/docs/plugins.md

import { getLxBridge } from './lx-bridge.js'
import { boardPlaylists, discoveryPlaylists, parsePlaylistId, playlistDetail } from './discovery.js'
import { fallbackLyrics, searchProvider } from './providers.js'
import {
  audioTypeFromUrl,
  debounceMapCleanup,
  LX_QUALITY_FALLBACK,
  parseTrackId,
  QUALITY_LX,
  unavailableError,
} from './utils.js'

const metaMemory = new Map()
const META_TTL = 7 * 24 * 60 * 60 * 1000

function readSettings() {
  const sourceValue = host.setting('source') || 'auto'
  return {
    bundledSource: sourceValue === 'auto' ? 'jiexiang' : sourceValue,
    searchProvider: host.setting('searchProvider') || 'wy',
    defaultQuality: host.setting('defaultQuality') || 'lossless',
    downloadDir: host.setting('downloadDir') || '%USERPROFILE%\\Music',
  }
}

async function loadBridge(settings) {
  try {
    return await getLxBridge(settings)
  } catch (error) {
    console.warn('[lx-bridge] 音源脚本加载失败：', error.message)
    return null
  }
}

function saveMeta(id, meta) {
  const value = { time: Date.now(), meta }
  metaMemory.set(id, meta)
  debounceMapCleanup(metaMemory, 2000)
  try {
    host.storage.set(`lx-meta:${id}`, value)
  } catch (error) {
    console.warn('[lx-bridge] 缓存歌曲信息失败：', error.message)
  }
}

function getMeta(id) {
  if (metaMemory.has(id)) return metaMemory.get(id)
  const cached = host.storage.get(`lx-meta:${id}`)
  if (cached?.meta && Date.now() - cached.time < META_TTL) return cached.meta

  const { source, value } = parseTrackId(id)
  if (!value) return null
  const sourceMap = { tx: 'tx', wy: 'wy', kg: 'kg', kw: 'kw' }
  if (!sourceMap[source]) return null
  return {
    source: sourceMap[source],
    songmid: value,
    name: '',
    singer: '',
    albumName: '',
  }
}

function lxSourceFor(meta, id, configuredSource, bridge, action = 'musicUrl') {
  if (configuredSource && configuredSource !== 'auto') return configuredSource
  const { source } = parseTrackId(id)
  const map = { tx: 'tx', wy: 'wy', kg: 'kg', kw: 'kw', mg: 'mg', local: 'local' }
  const guessed = map[source] || meta?.source || 'auto'
  if (bridge) {
    if (bridge.supports(guessed, action)) return guessed
    // 音源脚本只声明了一个 key 时，直接用它，避免搜索来源与音源 key 不一致导致播放失败。
    if (bridge.preferredSource && bridge.supports(bridge.preferredSource, action)) {
      return bridge.preferredSource
    }
    // 非 local 源的 lyric 不会出现在 inited.actions 白名单里，但不少脚本仍实现了 lyric。
    if (action === 'lyric' && bridge.preferredSource) return bridge.preferredSource
  }
  return guessed
}

function buildMusicInfo(lxSource, meta) {
  const base = {
    songmid: meta?.songmid || '',
    songId: meta?.songid || meta?.songmid || '',
    id: meta?.songid || meta?.songmid || '',
    name: meta?.name || '',
    singer: meta?.singer || '',
    albumName: meta?.albumName || '',
    albumId: meta?.albumId || '',
    img: meta?.img || '',
    duration: meta?.interval,
  }
  switch (lxSource) {
    case 'kg':
      return { ...base, hash: meta?.hash || meta?.songmid || '', albumId: meta?.albumId || '' }
    case 'kw':
      return { ...base, rid: meta?.rid || meta?.songmid || '' }
    case 'mg':
      return { ...base, songId: meta?.songid || meta?.songmid || '' }
    case 'git':
      return { ...base, ...(meta?.item || {}), songmid: meta?.songmid || '' }
    default:
      return base
  }
}

function qualityCandidates(quality, settings) {
  const wanted = QUALITY_LX[quality] || QUALITY_LX[settings.defaultQuality] || '320k'
  return LX_QUALITY_FALLBACK[wanted] || [wanted]
}

export async function search({ query, kind = 'tracks', offset = 0 } = {}) {
  if (kind && kind !== 'tracks') return {}
  const text = String(query || '').trim()
  if (!text) return { tracks: [] }

  const settings = readSettings()
  const limit = 30
  const { results, total } = await searchProvider(settings.searchProvider, text, Number(offset) || 0, limit)

  for (const item of results) saveMeta(item.id, item.meta)
  return {
    tracks: results.map((item) => item.track),
    total,
    more: results.length === limit && (typeof total !== 'number' || Number(offset) + results.length < total),
  }
}

export async function suggest({ query } = {}) {
  const text = String(query || '').trim()
  if (!text) return []
  try {
    const result = await search({ query: text, kind: 'tracks', offset: 0 })
    return (result.tracks || []).slice(0, 8).map((track) => track.name).filter(Boolean)
  } catch {
    return []
  }
}

export async function stream({ id, quality } = {}) {
  const settings = readSettings()
  const meta = getMeta(id)
  if (!meta) throw unavailableError(`找不到歌曲信息：${id}`)

  const bridge = await loadBridge(settings)
  const lxSource = lxSourceFor(meta, id, settings.source, bridge, 'musicUrl')

  const headers = {}
  if (settings.referer) headers.Referer = settings.referer

  if (bridge && bridge.supports(lxSource, 'musicUrl')) {
    const musicInfo = buildMusicInfo(lxSource, meta)
    const candidates = qualityCandidates(quality, settings).filter((type) =>
      bridge.info.sources[lxSource].qualitys.includes(type)
    )
    const tryList = candidates.length ? candidates : qualityCandidates(quality, settings)
    let lastError
    for (const type of tryList) {
      try {
        const result = await bridge.musicUrl(lxSource, musicInfo, type)
        return {
          url: result.url,
          type: audioTypeFromUrl(result.url, result.type),
          quality: result.quality || type,
          headers: Object.keys(headers).length ? headers : undefined,
        }
      } catch (error) {
        lastError = error
      }
    }
    throw unavailableError(`音源未能提供播放地址：${lastError?.message || '未知错误'}`)
  }

  const message = bridge
    ? `当前音源脚本没有注册 ${lxSource} 的 musicUrl`
    : '请先设置洛雪音源脚本 URL / 内置音源 / 本地文件'
  throw unavailableError(message)
}

export async function lyrics({ id } = {}) {
  const settings = readSettings()
  const meta = getMeta(id)
  if (!meta) return {}

  const bridge = await loadBridge(settings, false)
  if (bridge) {
    const lxSource = lxSourceFor(meta, id, settings.source, bridge, 'lyric')
    try {
      const result = await bridge.lyric(lxSource, buildMusicInfo(lxSource, meta))
      if (result && result.lrc) return result
    } catch (error) {
      console.warn('[lx-bridge] 音源歌词失败：', error.message)
    }
  }

  try {
    return (await fallbackLyrics(meta)) || {}
  } catch (error) {
    console.warn('[lx-bridge] 兜底歌词失败：', error.message)
    return {}
  }
}

export async function hotSearches() {
  return ['周杰伦', '陈奕迅', 'Taylor Swift', '周深', '毛不易']
}

// ---------- 发现 / 排行榜 ----------

function saveDiscoveredItems(items) {
  for (const item of items || []) saveMeta(item.id, item.meta)
}

function playlistWithTracks(playlistInfo, items, limit = 5) {
  return { ...playlistInfo, tracks: (items || []).slice(0, limit).map((item) => item.track) }
}

async function settle(promise, fallback) {
  try {
    return await promise
  } catch (error) {
    console.warn('[lx-bridge] 发现页数据失败：', error.message)
    return fallback
  }
}

export async function home() {
  const settings = readSettings()
  const provider = settings.searchProvider
  const discovered = await settle(discoveryPlaylists(provider), [])
  return {
    title: '洛雪音源',
    subtitle: `${provider.toUpperCase()} 推荐歌单`,
    sections: [
      {
        title: '推荐歌单',
        style: 'shelf',
        playlists: discovered.slice(0, 12),
        morePage: 'playlists',
        empty: '暂时无法获取推荐歌单',
      },
    ],
  }
}

async function rankPage(provider) {
  const boards = boardPlaylists(provider)
  const topBoard = boards[0]
  const topTracks = topBoard
    ? await settle(
        playlistDetail(provider, parsePlaylistId(topBoard.id).value, { rank: true }).then((detail) => {
          saveDiscoveredItems(detail.items)
          return detail.items
        }),
        []
      )
    : []
  return {
    title: '排行榜',
    subtitle: `${provider.toUpperCase()} 榜单`,
    sections: [
      {
        title: '全部榜单',
        style: 'charts',
        playlists: boards.map((board, index) =>
          index === 0 ? playlistWithTracks(board, topTracks, 5) : board
        ),
      },
    ],
  }
}

export async function browse({ page } = {}) {
  const provider = readSettings().searchProvider
  if (page === 'discover' || page === 'rank') return rankPage(provider)
  if (page === 'playlists') {
    const playlists = await settle(discoveryPlaylists(provider), [])
    return {
      title: '推荐歌单',
      subtitle: `${provider.toUpperCase()} 歌单`,
        sections: [
        { title: '推荐歌单', style: 'shelf', playlists, empty: '暂时无法获取推荐歌单' },
      ],
    }
  }
  return home()
}

export async function playlist({ id } = {}) {
  const parsed = parsePlaylistId(id)
  if (!parsed) throw unavailableError(`无效的歌单 ID：${id}`)
  const detail = await playlistDetail(parsed.provider, parsed.value, { rank: parsed.kind === 'rank' })
  saveDiscoveredItems(detail.items)
  const board = boardPlaylists(parsed.provider).find((item) => item.id === id)
  return {
    id,
    name: detail.playlist?.name || board?.name || (parsed.kind === 'rank' ? '排行榜' : '歌单'),
    imageUrl: detail.playlist?.imageUrl || board?.imageUrl || '',
    description: detail.playlist?.description || board?.description || '',
    subtitle: parsed.kind === 'rank' ? '排行榜' : detail.playlist?.owner || '',
    trackCount: detail.playlist?.trackCount ?? detail.items?.length ?? 0,
    tracks: (detail.items || []).map((item) => item.track),
  }
}

// ---------- 下载 / 复制播放地址 ----------

function sanitizeFileName(text) {
  return (
    String(text ?? '')
      .replace(/[<>:\"/\\|?*\u0000-\u001f]/g, '_')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 120) || 'audio'
  )
}

function joinPath(dir, name) {
  const separator = host.platform === 'windows' ? '\\' : '/'
  return String(dir || host.dataDir || '.').replace(/[\\/]+$/, '') + separator + name
}

let homeDirPromise

async function getHomeDir() {
  if (homeDirPromise) return homeDirPromise
  homeDirPromise = new Promise((resolve) => {
    try {
      const processHandle = host.spawn('node', [
        '-p',
        'process.env.USERPROFILE || process.env.HOME || require("os").homedir()',
      ])
      let output = ''
      ;(async () => {
        let line
        while ((line = await processHandle.readLine()) !== null) output += line + '\n'
        await processHandle.wait()
        resolve(output.trim() || '')
      })().catch(() => resolve(''))
    } catch {
      resolve('')
    }
  })
  return homeDirPromise
}

async function resolveDownloadDir(settings) {
  const configured = settings.downloadDir || ''
  if (configured && !/%USERPROFILE%/i.test(configured)) return configured
  const home = await getHomeDir()
  if (!home) return configured || host.dataDir || ''
  if (!configured) return joinPath(home, 'Music')
  return configured.replace(/%USERPROFILE%/gi, home)
}

function downloadFileName(track, type) {
  const artist = (track?.artists || []).map((item) => item.name).filter(Boolean).join('、')
  const base = sanitizeFileName(artist ? `${artist} - ${track?.name || 'audio'}` : track?.name || 'audio')
  const extension = ['flac', 'm4a', 'mp3', 'ogg', 'wav', 'aac', 'lrc'].includes(String(type)) ? type : 'mp3'
  return `${base}.${extension}`
}

function headerArgs(headers) {
  const referer = headers?.Referer || headers?.referer
  return referer ? ['-H', `Referer: ${referer}`] : []
}

async function startDownload(audio, fileName, settings) {
  const dir = await resolveDownloadDir(settings)
  const fullPath = joinPath(dir, fileName)
  const args = ['-L', '--fail', '--retry', '2', '-o', fullPath, ...headerArgs(audio.headers), audio.url]
  host.spawn('curl', args)
  return { command: 'curl', path: fullPath }
}

function mergeLrc(lrc, translation) {
  if (!translation) return String(lrc || '')
  const translations = new Map()
  for (const line of String(translation).split('\n')) {
    const match = line.match(/^\[(\d+:\d+(?:\.\d+)?)\]/)
    if (match) translations.set(match[1], line.slice(match[0].length).trim())
  }
  const lines = String(lrc || '').split('\n').map((line) => {
    const match = line.match(/^\[(\d+:\d+(?:\.\d+)?)\]/)
    const text = match && translations.get(match[1])
    return text ? `${line} / ${text}` : line
  })
  return lines.join('\n')
}

async function handleLyricAction(id, track, settings) {
  const data = await lyrics({ id: track.id })
  const content = mergeLrc(data.lrc, data.translation)
  if (!content.trim()) return { toast: '没有可用歌词' }
  if (id === 'lx-copy-lyric') return { copy: content, toast: '已复制歌词' }

  const dir = await resolveDownloadDir(settings)
  const filePath = joinPath(dir, downloadFileName(track, 'lrc'))
  try {
    host.spawn('node', [
      '-e',
      'require("node:fs").writeFileSync(process.argv[1], process.argv[2], "utf8")',
      filePath,
      content,
    ])
    return { toast: `已保存歌词：${filePath}` }
  } catch (error) {
    return { toast: `无法写入文件：${error.message}` }
  }
}

export function trackMenu({ track } = {}) {
  if (!track?.id) return { items: [] }
  return {
    items: [
      { id: 'lx-download-audio', title: '下载音频' },
      { id: 'lx-copy-stream-url', title: '复制播放地址' },
      { id: 'lx-download-lyric', title: '下载歌词' },
      { id: 'lx-copy-lyric', title: '复制歌词' },
    ],
  }
}

export async function menuAction({ id, track } = {}) {
  if (!track?.id) return {}
  const settings = readSettings()
  if (id === 'lx-download-lyric' || id === 'lx-copy-lyric') {
    return handleLyricAction(id, track, settings)
  }
  const audio = await stream({ id: track.id, quality: undefined })

  if (id === 'lx-copy-stream-url') {
    return { copy: audio.url, toast: '已复制播放地址' }
  }

  if (id !== 'lx-download-audio') return {}

  const fileName = downloadFileName(track, audio.type)
  try {
    const started = await startDownload(audio, fileName, settings)
    return { toast: `已开始下载：${started.command} → ${started.path}` }
  } catch (error) {
    return { toast: `下载启动失败：${error.message}；请允许本插件运行本机程序` }
  }
}
