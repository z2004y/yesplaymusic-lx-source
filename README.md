# 洛雪音源桥（YesPlayMusic v3 插件）

聚合版洛雪音源插件：一个插件切换四个平台，搜索、首页推荐和排行榜都会跟随当前平台。

## 实现来源

本插件移植自 [ikunshare/ikun-music-desktop](https://github.com/ikunshare/ikun-music-desktop)：

- 搜索：ikun `src/renderer/utils/musicSdk/{tx,wy,kg,kw}/musicSearch.ts`
- 排行榜：ikun `src/renderer/utils/musicSdk/{tx,wy,kg,kw}/leaderboard.ts`
- 推荐歌单：ikun `src/renderer/utils/musicSdk/{tx,wy,kg,kw}/songList.ts`
- 自定义音源协议：ikun `src/main/modules/userApi/renderer/preload.js`

在这些接口基础上改写成 YesPlayMusic v3 的 ES 模块插件，统一输出 `Track` / `Playlist` / `Browse` 结构。

## 设置

| 设置项 | 说明 |
| --- | --- |
| 平台选择 | 网易云音乐（默认）、QQ 音乐、酷狗音乐、酷我音乐 |
| 选择源 | 默认自动，也可指定杰翔 / 长青 / 全豆要 / 星澜 |
| 音质 | 默认无损 flac，不可用时自动降到 320k、128k |
| 下载目录 | 默认 `%USERPROFILE%\\Music` |

切换平台后，搜索、首页推荐歌单、排行榜都会使用新平台，不需要重装或重启插件。

## 页面

- 主页：只显示当前平台的推荐歌单
- 发现页：只显示当前平台的排行榜，带平台图标和前几名歌曲
- 歌单页：更多推荐歌单

## 右键菜单

只有四项：

- 下载音频
- 复制播放地址
- 下载歌词
- 复制歌词

音频下载默认使用 curl，歌词保存为 `.lrc`。

## 内置音源

内置 4 个实测音源：杰翔聚合、长青 SVIP、全豆要聚合、星澜音源。默认 `auto` 使用杰翔聚合。

内置音源逐字复制自 <https://github.com/pdone/lx-music-source>，版权归原作者所有。上游已下架的 LX（独家音源）未包含。

搜索、排行榜、推荐歌单的逻辑移植自 ikun-music-desktop，并按 YesPlayMusic 插件 API 与当前公开接口做了精简适配。
