// 发现页与排行榜：移植 ikun-music-desktop 的
// src/renderer/utils/musicSdk/{tx,wy,kg,kw}/leaderboard.ts 与 songList.ts，
// 返回 YesPlayMusic 的 Playlist / Browse 所需结构。

import { fetchText, normalizeArtists, timeoutSignal, trackId } from './utils.js'

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36'

const PLATFORM_ICONS = {
  tx: 'https://y.qq.com/favicon.ico',
  wy: 'https://s1.music.126.net/style/favicon.ico',
  kg: 'https://www.kugou.com/favicon.ico',
  kw: 'https://www.kuwo.cn/favicon.ico',
}

export const BOARDS = {
  tx: [
    ["4", "流行指数榜"],
    ["26", "热歌榜"],
    ["27", "新歌榜"],
    ["62", "飙升榜"],
    ["58", "说唱榜"],
    ["57", "喜力电音榜"],
    ["28", "网络歌曲榜"],
    ["5", "内地榜"],
    ["3", "欧美榜"],
    ["59", "香港地区榜"],
    ["16", "韩国榜"],
    ["60", "抖快榜"],
    ["29", "影视金曲榜"],
    ["17", "日本榜"],
    ["52", "腾讯音乐人原创榜"],
    ["36", "K歌金曲榜"],
    ["61", "台湾地区榜"],
    ["63", "DJ舞曲榜"],
    ["64", "综艺新歌榜"],
    ["65", "国风热歌榜"],
    ["67", "听歌识曲榜"],
    ["72", "动漫音乐榜"],
    ["73", "游戏音乐榜"],
    ["75", "有声榜"],
    ["131", "校园音乐人排行榜"],
  ],
  wy: [
    ["19723756", "飙升榜"],
    ["3779629", "新歌榜"],
    ["2884035", "原创榜"],
    ["3778678", "热歌榜"],
    ["991319590", "说唱榜"],
    ["71384707", "古典榜"],
    ["1978921795", "电音榜"],
    ["5453912201", "黑胶VIP爱听榜"],
    ["71385702", "ACG榜"],
    ["745956260", "韩语榜"],
    ["10520166", "国电榜"],
    ["180106", "UK排行榜周榜"],
    ["60198", "美国Billboard榜"],
    ["3812895", "Beatport全球电子舞曲榜"],
    ["21845217", "KTV唛榜"],
    ["60131", "日本Oricon榜"],
    ["2809513713", "欧美热歌榜"],
    ["2809577409", "欧美新歌榜"],
    ["27135204", "法国 NRJ Vos Hits 周榜"],
    ["3001835560", "ACG动画榜"],
    ["3001795926", "ACG游戏榜"],
    ["3001890046", "ACG VOCALOID榜"],
    ["3112516681", "中国新乡村音乐排行榜"],
    ["5059644681", "日语榜"],
    ["5059633707", "摇滚榜"],
    ["5059642708", "国风榜"],
    ["5338990334", "潜力爆款榜"],
    ["5059661515", "民谣榜"],
    ["6688069460", "听歌识曲榜"],
    ["6723173524", "网络热歌榜"],
    ["6732051320", "俄语榜"],
    ["6732014811", "越南语榜"],
    ["6886768100", "中文DJ榜"],
    ["6939992364", "俄罗斯top hit流行音乐榜"],
    ["7095271308", "泰语榜"],
    ["7356827205", "BEAT排行榜"],
    ["7325478166", "编辑推荐榜VOL.44 天才女子摇滚乐队boygenius剖白卑微心迹"],
    ["7603212484", "LOOK直播歌曲榜"],
    ["7775163417", "赏音榜"],
    ["7785123708", "黑胶VIP新歌榜"],
    ["7785066739", "黑胶VIP热歌榜"],
    ["7785091694", "黑胶VIP爱搜榜"],
  ],
  kg: [
    ["8888", "TOP500"],
    ["6666", "飙升榜"],
    ["59703", "蜂鸟流行音乐榜"],
    ["52144", "抖音热歌榜"],
    ["52767", "快手热歌榜"],
    ["24971", "DJ热歌榜"],
    ["23784", "网络红歌榜"],
    ["44412", "说唱先锋榜"],
    ["31308", "内地榜"],
    ["33160", "电音榜"],
    ["31313", "香港地区榜"],
    ["51341", "民谣榜"],
    ["54848", "台湾地区榜"],
    ["31310", "欧美榜"],
    ["33162", "ACG新歌榜"],
    ["31311", "韩国榜"],
    ["31312", "日本榜"],
    ["49225", "80后热歌榜"],
    ["49223", "90后热歌榜"],
    ["49224", "00后热歌榜"],
    ["33165", "粤语金曲榜"],
    ["33166", "欧美金曲榜"],
    ["33163", "影视金曲榜"],
    ["51340", "伤感榜"],
    ["35811", "会员专享榜"],
    ["37361", "雷达榜"],
    ["21101", "分享榜"],
    ["46910", "综艺新歌榜"],
    ["30972", "酷狗音乐人原创榜"],
    ["60170", "闽南语榜"],
    ["65234", "儿歌榜"],
    ["4681", "美国BillBoard榜"],
    ["25028", "Beatport电子舞曲榜"],
    ["4680", "英国单曲榜"],
    ["38623", "韩国Melon音乐榜"],
    ["42807", "joox本地热歌榜"],
    ["36107", "小语种热歌榜"],
    ["4673", "日本公信榜"],
    ["46868", "日本SPACE SHOWER榜"],
    ["42808", "KKBOX风云榜"],
    ["60171", "越南语榜"],
    ["60172", "泰语榜"],
    ["59895", "R&B榜"],
    ["59896", "摇滚榜"],
    ["59897", "爵士榜"],
    ["59898", "乡村音乐榜"],
    ["59900", "纯音乐榜"],
    ["59899", "古典榜"],
    ["22603", "5sing音乐榜"],
    ["21335", "繁星音乐榜"],
    ["33161", "古风新歌榜"],
  ],
  kw: [
    ["93", "飙升榜"],
    ["17", "新歌榜"],
    ["16", "热歌榜"],
    ["158", "抖音热歌榜"],
    ["292", "铃声榜"],
    ["284", "热评榜"],
    ["290", "ACG新歌榜"],
    ["286", "台湾KKBOX榜"],
    ["279", "冬日暖心榜"],
    ["281", "巴士随身听榜"],
    ["255", "KTV点唱榜"],
    ["280", "家务进行曲榜"],
    ["282", "熬夜修仙榜"],
    ["283", "枕边轻音乐榜"],
    ["278", "古风音乐榜"],
    ["264", "Vlog音乐榜"],
    ["242", "电音榜"],
    ["187", "流行趋势榜"],
    ["204", "现场音乐榜"],
    ["186", "ACG神曲榜"],
    ["185", "最强翻唱榜"],
    ["26", "经典怀旧榜"],
    ["104", "华语榜"],
    ["182", "粤语榜"],
    ["22", "欧美榜"],
    ["184", "韩语榜"],
    ["183", "日语榜"],
    ["145", "会员畅听榜"],
    ["153", "网红新歌榜"],
    ["64", "影视金曲榜"],
    ["176", "DJ嗨歌榜"],
    ["106", "真声音"],
    ["12", "Billboard榜"],
    ["49", "iTunes音乐榜"],
    ["180", "beatport电音榜"],
    ["13", "英国UK榜"],
    ["164", "百大DJ榜"],
    ["246", "YouTube音乐排行榜"],
    ["265", "韩国Genie榜"],
    ["14", "韩国M-net榜"],
    ["8", "香港电台榜"],
    ["15", "日本公信榜"],
    ["151", "腾讯音乐人原创榜"],
  ],
}

function decodeHtml(text) {
  return String(text ?? '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
}

async function getJson(url, { method = 'GET', headers = {}, body, timeout = 20000 } = {}) {
  const response = await fetch(url, {
    method,
    headers: { 'User-Agent': UA, ...headers },
    body,
    signal: timeoutSignal(timeout),
  })
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  const text = await response.text()
  try {
    return JSON.parse(text)
  } catch {
    const start = text.indexOf('{')
    const end = text.lastIndexOf('}')
    if (start >= 0 && end > start) return JSON.parse(text.slice(start, end + 1))
    throw new Error('响应不是有效 JSON')
  }
}


let txPeriodsPromise

async function getTxPeriods() {
  if (txPeriodsPromise) return txPeriodsPromise
  txPeriodsPromise = (async () => {
    const html = await fetchText('https://c.y.qq.com/node/pc/wk_v15/top.html', {
      headers: { Referer: 'https://y.qq.com/' },
    })
    const periods = {}
    const items = html.match(/<i class="play_cover__btn c_tx_link js_icon_play" data-listkey=".+?" data-listname=".+?" data-tid=".+?" data-date=".+?" .+?<\/i>/g) || []
    for (const item of items) {
      const match = item.match(/data-listname="(.+?)" data-tid=".*?\/(.+?)" data-date="(.+?)" .+?<\/i>/)
      if (match) periods[match[2]] = match[3]
    }
    return periods
  })().catch(() => ({}))
  return txPeriodsPromise
}

function num(value) {
  const n = Number(value)
  return Number.isFinite(n) ? n : undefined
}

function buildTrack(provider, id, fields) {
  const meta = { source: provider, songmid: String(id), ...fields }
  const track = {
    id: trackId(provider, String(id)),
    name: meta.name || '',
    artists: normalizeArtists(meta.singer || ''),
    album: {
      id: String(meta.albumId || ''),
      name: meta.albumName || '',
      imageUrl: meta.img || '',
    },
    duration: num(meta.durationMs) ?? (num(meta.interval) !== undefined ? Math.round(num(meta.interval) * 1000) : undefined),
  }
  return { id: track.id, track, meta }
}

export function boardPlaylists(provider) {
  return (BOARDS[provider] || []).map(([bangid, name]) => ({
    id: `rank:${provider}:${bangid}`,
    name,
    subtitle: '排行榜',
    description: `来自 ${provider.toUpperCase()} 的${name}`,
    imageUrl: PLATFORM_ICONS[provider] || '',
    trackCount: 100,
  }))
}

async function discoveryPlaylistsTx() {
  const data = JSON.stringify({
    comm: { cv: 1602, ct: 20 },
    playlist: {
      method: 'get_playlist_by_tag',
      param: { id: 10000000, sin: 0, size: 30, order: 5, cur_page: 1 },
      module: 'playlist.PlayListPlazaServer',
    },
  })
  const url = `https://u.y.qq.com/cgi-bin/musicu.fcg?${new URLSearchParams({
    loginUin: '0', hostUin: '0', format: 'json', inCharset: 'utf-8', outCharset: 'utf-8',
    notice: '0', platform: 'wk_v15.json', needNewCode: '0', data,
  })}`
  const result = await getJson(url, { headers: { Referer: 'https://y.qq.com/' } })
  const list = result?.playlist?.data?.v_playlist || []
  return list.map((item) => ({
    id: `pl:tx:${item.dissid}`,
    name: decodeHtml(item.title || item.dissname),
    imageUrl: item.logo || (item.album_pic_mid ? `https://qpic.y.qq.com/music_cover/${item.album_pic_mid}/300` : ''),
    description: decodeHtml(item.desc),
    owner: item.nick || item.owner_name || '',
    trackCount: num(item.songnum) ?? num(item.listnum),
    plays: num(item.access_num),
  }))
}

async function discoveryPlaylistsWy() {
  const url = 'https://music.163.com/api/playlist/list?cat=%E5%85%A8%E9%83%A8&order=hot&limit=30&offset=0'
  const result = await getJson(url, { headers: { Referer: 'https://music.163.com/' } })
  return (result?.playlists || []).map((item) => ({
    id: `pl:wy:${item.id}`,
    name: decodeHtml(item.name),
    imageUrl: item.coverImgUrl || '',
    description: decodeHtml(item.description),
    owner: item.creator?.nickname || '',
    trackCount: num(item.trackCount),
    plays: num(item.playCount),
  }))
}

async function discoveryPlaylistsKg() {
  const url = 'http://www2.kugou.kugou.com/yueku/v9/special/getSpecial?is_ajax=1&cdn=cdn&t=5&c=&p=1'
  const result = await getJson(url, { headers: { Referer: 'https://www.kugou.com/' } })
  return (result?.special_db || []).map((item) => ({
    id: `pl:kg:${item.specialid}`,
    name: decodeHtml(item.specialname),
    imageUrl: item.img || '',
    description: decodeHtml(item.intro),
    owner: item.nickname || '',
    trackCount: num(item.song_count),
    plays: num(item.total_play_count?.replace(/[^0-9.]/g, '')),
  }))
}

async function discoveryPlaylistsKw() {
  const url = 'http://wapi.kuwo.cn/api/pc/classify/playlist/getRcmPlayList?loginUid=0&loginSid=0&appUid=76039576&pn=1&rn=30&order=hot'
  const result = await getJson(url, { headers: { Referer: 'https://www.kuwo.cn/' } })
  return (result?.data?.data || []).map((item) => ({
    id: `pl:kw:${item.id}`,
    name: decodeHtml(item.name),
    imageUrl: item.img || '',
    description: decodeHtml(item.desc || item.info),
    owner: item.uname || '',
    trackCount: num(item.total),
    plays: num(item.listencnt),
  }))
}

export async function discoveryPlaylists(provider) {
  switch (provider) {
    case 'tx': return discoveryPlaylistsTx()
    case 'wy': return discoveryPlaylistsWy()
    case 'kg': return discoveryPlaylistsKg()
    case 'kw': return discoveryPlaylistsKw()
    default: return []
  }
}

async function rankTracksTx(bangid) {
  const periods = await getTxPeriods()
  const body = {
    toplist: {
      module: 'musicToplist.ToplistInfoServer',
      method: 'GetDetail',
      param: { topid: Number(bangid), num: 100, period: periods[bangid] || '' },
    },
    comm: { uin: 0, format: 'json', ct: 20, cv: 1859 },
  }
  const result = await getJson('https://u.y.qq.com/cgi-bin/musicu.fcg', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Referer: 'https://y.qq.com/' },
    body: JSON.stringify(body),
  })
  const list = result?.toplist?.data?.songInfoList || []
  return list.map((item) => buildTrack('tx', item.mid, {
    name: item.title,
    singer: (item.singer || []).map((s) => s.name).join('、'),
    albumName: item.album?.name || '',
    albumId: item.album?.mid || '',
    interval: item.interval,
    img: `https://y.qq.com/music/photo_new/T002R300x300M000${item.album?.mid || ''}.jpg`,
    songId: String(item.id || ''),
  }))
}

async function rankTracksKg(bangid) {
  const url = `http://mobilecdnbj.kugou.com/api/v3/rank/song?version=9108&ranktype=1&plat=0&pagesize=100&area_code=1&page=1&rankid=${encodeURIComponent(bangid)}&with_res_tag=0&show_portrait_mv=1`
  const result = await getJson(url, { headers: { Referer: 'https://www.kugou.com/' } })
  return (result?.data?.info || []).map((item) => buildTrack('kg', item.FileHash || item.hash, {
    name: item.SongName || item.songname,
    singer: item.SingerName || item.singername || '',
    albumName: item.AlbumName || item.album_name || '',
    albumId: String(item.AlbumID || item.album_id || ''),
    interval: item.Duration || item.duration,
    img: item.img || '',
  }))
}

async function rankTracksKw(bangid) {
  const url = `http://kbangserver.kuwo.cn/ksong.s?from=pc&fmt=json&pn=0&rn=100&type=bang&data=content&id=${encodeURIComponent(bangid)}&show_copyright_off=0&pcmp4=1&isbang=1`
  const result = await getJson(url, { headers: { Referer: 'https://www.kuwo.cn/' } })
  return (result?.musiclist || []).map((item) => buildTrack('kw', item.id, {
    name: decodeHtml(item.name),
    singer: decodeHtml(item.artist || item.aartist),
    albumName: decodeHtml(item.album),
    albumId: item.albumid,
    interval: item.duration,
    img: item.pic || item.albumpic || '',
  }))
}

async function playlistTracksTx(id) {
  const url = `https://c.y.qq.com/qzone/fcg-bin/fcg_ucc_getcdinfo_byids_cp.fcg?${new URLSearchParams({
    type: '1', json: '1', utf8: '1', onlysong: '0', new_format: '1', disstid: String(id),
    loginUin: '0', hostUin: '0', format: 'json', inCharset: 'utf8', outCharset: 'utf-8',
    notice: '0', platform: 'yqq.json', needNewCode: '0',
  })}`
  const result = await getJson(url, { headers: { Referer: 'https://y.qq.com/' } })
  const info = result?.cdlist?.[0]
  return {
    playlist: {
      name: decodeHtml(info?.dissname || ''),
      imageUrl: info?.logo || '',
      description: decodeHtml(info?.desc || ''),
      owner: info?.nick || '',
      trackCount: (info?.songlist || []).length,
    },
    items: (info?.songlist || []).map((item) => buildTrack('tx', item.songmid, {
      name: item.songname || item.title,
      singer: (item.singer || []).map((s) => s.name).join('、'),
      albumName: item.albumname || '',
      albumId: item.albummid || '',
      interval: item.interval,
      img: `https://y.qq.com/music/photo_new/T002R300x300M000${item.albummid || ''}.jpg`,
      songId: String(item.songid || ''),
    })),
  }
}

async function playlistTracksWy(id, { rank = false } = {}) {
  const result = await getJson(`https://music.163.com/api/playlist/detail?id=${encodeURIComponent(id)}`, {
    headers: { Referer: 'https://music.163.com/' },
  })
  const info = result?.result || {}
  return {
    playlist: {
      name: decodeHtml(info.name || ''),
      imageUrl: info.coverImgUrl || '',
      description: decodeHtml(info.description || ''),
      owner: info.creator?.nickname || '',
      trackCount: (info.tracks || []).length,
    },
    items: (info.tracks || []).map((item) => buildTrack('wy', item.id, {
      name: item.name,
      singer: (item.artists || []).map((s) => s.name).join('、'),
      albumName: item.album?.name || '',
      albumId: String(item.album?.id || ''),
      durationMs: item.duration,
      img: item.album?.picUrl || '',
    })),
  }
}

async function playlistTracksKg(id) {
  const url = `http://www2.kugou.kugou.com/yueku/v9/special/single/${encodeURIComponent(id)}-5-9999.html`
  const response = await fetch(url, { headers: { 'User-Agent': UA }, signal: timeoutSignal(20000) })
  const html = await response.text()
  const match = html.match(/global\.data\s*=\s*(\[.+?\]);/s)
  if (!match) throw new Error('酷狗歌单解析失败')
  const list = JSON.parse(match[1])
  return {
    playlist: { name: '', imageUrl: '', description: '', owner: '', trackCount: list.length },
    items: list.map((item) => buildTrack('kg', item.hash, {
      name: item.songname,
      singer: item.singername || '',
      albumName: item.album_name || '',
      albumId: item.album_id,
      interval: item.duration,
      img: '',
    })),
  }
}

async function playlistTracksKw(id) {
  const url = `http://nplserver.kuwo.cn/pl.svc?op=getlistinfo&pid=${encodeURIComponent(id)}&pn=0&rn=100&encode=utf8&keyset=pl2012&identity=kuwo&pcmp4=1&vipver=MUSIC_9.0.5.0_W1&newver=1`
  const result = await getJson(url, { headers: { Referer: 'https://www.kuwo.cn/' } })
  return {
    playlist: {
      name: decodeHtml(result?.title || ''),
      imageUrl: result?.pic || '',
      description: decodeHtml(result?.info || ''),
      owner: result?.uname || '',
      trackCount: (result?.musiclist || []).length,
    },
    items: (result?.musiclist || []).map((item) => buildTrack('kw', item.id, {
      name: decodeHtml(item.name || item.FSONGNAME),
      singer: decodeHtml(item.artist || item.ARTIST || ''),
      albumName: decodeHtml(item.album || ''),
      albumId: item.albumid,
      interval: item.duration,
      img: item.musicPic || item.albumpic || '',
    })),
  }
}

export async function playlistDetail(provider, id, { rank = false } = {}) {
  switch (provider) {
    case 'tx': return rank ? { playlist: { name: '', trackCount: 0 }, items: await rankTracksTx(id) } : playlistTracksTx(id)
    case 'wy': return playlistTracksWy(id, { rank })
    case 'kg': return rank ? { playlist: { name: '', trackCount: 0 }, items: await rankTracksKg(id) } : playlistTracksKg(id)
    case 'kw': return rank ? { playlist: { name: '', trackCount: 0 }, items: await rankTracksKw(id) } : playlistTracksKw(id)
    default: throw new Error(`不支持的平台：${provider}`)
  }
}

export function parsePlaylistId(id) {
  const match = String(id || '').match(/^(rank|pl):(tx|wy|kg|kw):(.+)$/)
  if (!match) return null
  return { kind: match[1], provider: match[2], value: match[3] }
}
