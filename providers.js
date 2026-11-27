// 搜索提供者。洛雪自定义源协议本身不负责搜索；这里移植自 ikun-music-desktop 的
// src/renderer/utils/musicSdk/{tx,wy,kg,kw}/musicSearch.ts，并适配为 YesPlayMusic 插件接口。

import {
  durationMs,
  fetchJSON,
  fetchText,
  normalizeArtists,
  setupError,
  trackId,
} from './utils.js'

const SEARCH_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36',
}

function decodeHtml(text) {
  return String(text ?? '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
}

function pageInfo(offset, limit) {
  const size = Math.max(1, Number(limit) || 30)
  return { page: Math.floor(Math.max(0, Number(offset) || 0) / size) + 1, size }
}

function makeResult(id, track, meta) {
  return { id, track, meta }
}

async function searchTx(query, offset, limit) {
  const { page, size } = pageInfo(offset, limit)
  const params = new URLSearchParams({
    p: String(page),
    n: String(size),
    w: query,
    format: 'json',
    g_tk: '5381',
    platform: 'yqq.json',
    hostUin: '0',
    inCharset: 'utf-8',
    outCharset: 'utf-8',
    notice: '0',
  })
  const data = await fetchJSON(`https://c.y.qq.com/soso/fcgi-bin/client_search_cp?${params}`, {
    headers: { ...SEARCH_HEADERS, Referer: 'https://y.qq.com/' },
  })
  const song = data?.data?.song || {}
  const list = Array.isArray(song.list) ? song.list : []
  const results = list
    .filter((item) => item.songmid)
    .map((item) => {
      const songmid = String(item.songmid)
      const albummid = String(item.albummid || '')
      const meta = {
        source: 'tx',
        songmid,
        songid: String(item.songid || ''),
        name: item.songname || item.title || '',
        singer: (item.singer || []).map((artist) => artist.name).join('、'),
        albumName: item.albumname || '',
        albumMid: albummid,
        interval: item.interval,
        img: albummid ? `https://y.qq.com/music/photo_new/T002R300x300M000${albummid}.jpg` : '',
      }
      const id = trackId('tx', songmid)
      return makeResult(
        id,
        {
          id,
          name: meta.name,
          artists: normalizeArtists(item.singer || meta.singer),
          album: { id: albummid, name: meta.albumName, imageUrl: meta.img },
          duration: durationMs(meta.interval),
        },
        meta
      )
    })
    .filter(Boolean)
  return { results, total: Number(song.total) || undefined }
}

async function searchWy(query, offset, limit) {
  const params = new URLSearchParams({
    s: query,
    offset: String(Math.max(0, Number(offset) || 0)),
    limit: String(Math.max(1, Number(limit) || 30)),
    type: '1',
  })
  const headers = { ...SEARCH_HEADERS, Referer: 'https://music.163.com/' }
  let data
  try {
    data = await fetchJSON(`https://music.163.com/api/search/get/web?${params}`, { headers })
  } catch {
    data = await fetchJSON(`https://api.music.163.com/api/search/get/web?${params}`, { headers })
  }
  const result = data?.result || {}
  const songs = Array.isArray(result.songs) ? result.songs : []
  const results = songs.map((song) => {
    const songid = String(song.id)
    const meta = {
      source: 'wy',
      songmid: songid,
      songid,
      name: song.name || '',
      singer: (song.artists || []).map((artist) => artist.name).join('、'),
      albumName: song.album?.name || '',
      albumId: String(song.album?.id || ''),
      interval: song.duration ? Number(song.duration) / 1000 : undefined,
      img: song.album?.picUrl || song.album?.blurPicUrl || '',
    }
    const id = trackId('wy', songid)
    return makeResult(
      id,
      {
        id,
        name: meta.name,
        artists: normalizeArtists(song.artists || meta.singer),
        album: { id: meta.albumId, name: meta.albumName, imageUrl: meta.img },
        duration: durationMs(meta.interval),
      },
      meta
    )
  })
  return { results, total: Number(result.songCount) || undefined }
}

async function searchKg(query, offset, limit) {
  const { page, size } = pageInfo(offset, limit)
  const params = new URLSearchParams({
    keyword: query,
    page: String(page),
    pagesize: String(size),
  })
  const data = await fetchJSON(`https://songsearch.kugou.com/song_search_v2?${params}`, {
    headers: { ...SEARCH_HEADERS, Referer: 'https://www.kugou.com/' },
  })
  const list = data?.data?.lists || []
  const results = list
    .filter((item) => item.FileHash)
    .map((item) => {
      const meta = {
        source: 'kg',
        songmid: item.FileHash,
        hash: item.FileHash,
        albumId: String(item.AlbumID || ''),
        name: item.SongName || '',
        singer: item.SingerName || '',
        albumName: item.AlbumName || '',
        interval: item.Duration,
        img: item.img || item.ImageUrl || '',
      }
      const id = trackId('kg', item.FileHash)
      return makeResult(
        id,
        {
          id,
          name: meta.name,
          artists: normalizeArtists(meta.singer),
          album: { id: meta.albumId, name: meta.albumName, imageUrl: meta.img },
          duration: durationMs(meta.interval),
        },
        meta
      )
    })
  return { results, total: Number(data?.data?.total) || undefined }
}

async function searchKw(query, offset, limit) {
  // 酷我新版 Web API 需要动态 csrf，这里改用公开的 r.s 搜索接口。
  // 它返回单引号 JSON，需要放宽解析。
  const { page, size } = pageInfo(offset, limit)
  const params = new URLSearchParams({
    all: query,
    ft: 'music',
    itemset: 'web_2013',
    client: 'kt',
    pn: String(page),
    rn: String(size),
    rformat: 'json',
    encoding: 'utf8',
  })
  const text = await fetchText(`https://search.kuwo.cn/r.s?${params}`, {
    headers: { ...SEARCH_HEADERS, Referer: 'https://www.kuwo.cn/' },
  })
  let data
  try {
    data = JSON.parse(text.replace(/'/g, '"'))
  } catch {
    data = JSON.parse(text)
  }
  const list = Array.isArray(data?.abslist) ? data.abslist : []
  const results = list.map((item) => {
    const rid = String(item.MUSICRID || '').match(/MUSIC_(\d+)/)?.[1] || String(item.DC_TARGETID || '')
    const meta = {
      source: 'kw',
      songmid: rid,
      rid,
      name: decodeHtml(item.SONGNAME || item.NAME),
      singer: decodeHtml(item.ARTIST || item.AARTIST),
      albumName: decodeHtml(item.ALBUM),
      interval: item.DURATION,
      img: item.PICPATH || '',
    }
    const id = trackId('kw', rid)
    return makeResult(
      id,
      {
        id,
        name: meta.name,
        artists: normalizeArtists(meta.singer),
        album: { id: String(item.ALBUMID || ''), name: meta.albumName, imageUrl: meta.img },
        duration: durationMs(meta.interval),
      },
      meta
    )
  }).filter((item) => item.meta.songmid)
  return { results, total: Number(data?.TOTAL) || undefined }
}

export async function searchProvider(provider, query, offset, limit) {
  switch (provider) {
    case 'tx':
      return searchTx(query, offset, limit)
    case 'wy':
      return searchWy(query, offset, limit)
    case 'kg':
      return searchKg(query, offset, limit)
    case 'kw':
      return searchKw(query, offset, limit)
    default:
      throw setupError(`未知的搜索来源：${provider}`)
  }
}

// 歌词兜底：优先调用洛雪音源脚本的 lyric action，失败后走公开接口。
export async function fallbackLyrics(meta) {
  if (!meta) return null
  if (meta.source === 'wy') {
    const params = new URLSearchParams({ id: meta.songid || meta.songmid, lv: '1', kv: '1', tv: '-1' })
    const data = await fetchJSON(`https://music.163.com/api/song/lyric?${params}`, {
      headers: { ...SEARCH_HEADERS, Referer: 'https://music.163.com/' },
    })
    return {
      lrc: data?.lrc?.lyric || undefined,
      translation: data?.tlyric?.lyric || undefined,
    }
  }

  if (meta.source === 'tx') {
    const params = new URLSearchParams({
      songmid: meta.songmid,
      g_tk: '5381',
      format: 'json',
      nobase64: '1',
    })
    const data = await fetchJSON(`https://c.y.qq.com/lyric/fcgi-bin/fcg_query_lyric_new.fcg?${params}`, {
      headers: { ...SEARCH_HEADERS, Referer: 'https://y.qq.com/' },
    })
    return {
      lrc: data?.lyric || undefined,
      translation: data?.trans || undefined,
    }
  }

  if (meta.source === 'kg') {
    const search = await fetchJSON(
      `https://lyrics.kugou.com/search?ver=1&man=yes&client=pc&hash=${encodeURIComponent(meta.hash || meta.songmid)}&keyword=${encodeURIComponent(meta.name || '')}&duration=${Math.round((meta.interval || 0) * 1000)}`,
      { headers: { ...SEARCH_HEADERS, Referer: 'https://www.kugou.com/' } }
    )
    const item = search?.candidates?.[0]
    if (!item) return null
    const data = await fetchJSON(
      `https://lyrics.kugou.com/download?ver=1&client=pc&id=${encodeURIComponent(item.id)}&accesskey=${encodeURIComponent(item.accesskey)}&fmt=lrc&charset=utf8`,
      { headers: { ...SEARCH_HEADERS, Referer: 'https://www.kugou.com/' } }
    )
    let lrc = data?.content || ''
    try {
      const binary = atob(lrc)
      const bytes = new Uint8Array(binary.length)
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
      lrc = typeof TextDecoder !== 'undefined' ? new TextDecoder('utf-8').decode(bytes) : binary
    } catch {
      // 已经是明文
    }
    return { lrc: lrc || undefined }
  }

  if (meta.source === 'kw') {
    const params = new URLSearchParams({ musicId: meta.songmid })
    const data = await fetchJSON(`https://www.kuwo.cn/api/v1/www/music/lyric?${params}`, {
      headers: { ...SEARCH_HEADERS, Referer: 'https://www.kuwo.cn/' },
    })
    return { lrc: data?.data?.lyric || undefined, translation: data?.data?.tlyric || undefined }
  }

  return null
}

