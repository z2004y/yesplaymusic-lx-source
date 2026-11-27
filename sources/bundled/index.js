// 自动生成：pdone/lx-music-source 的 latest.js 内置音源。
import { meta as changqingMeta, script as changqingScript } from './changqing.js'
import { meta as jiexiangMeta, script as jiexiangScript } from './jiexiang.js'
import { meta as qdyMeta, script as qdyScript } from './qdy.js'
import { meta as xinglanMeta, script as xinglanScript } from './xinglan.js'

export const builtinSources = {
  changqing: { ...changqingMeta, script: changqingScript },
  jiexiang: { ...jiexiangMeta, script: jiexiangScript },
  qdy: { ...qdyMeta, script: qdyScript },
  xinglan: { ...xinglanMeta, script: xinglanScript }
}

export const builtinSourceKeys = ["changqing","jiexiang","qdy","xinglan"]
