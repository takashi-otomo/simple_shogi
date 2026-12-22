/** 層 4: 変化。前回の画像と内容定義の変化が食い違っていないか */
import { GUIDE_VIEWPORT } from '../../../src/guide/config'
import type { Check } from './types'

/** 内容定義が同じなのに、変わった画素がこの割合を超えたら食い違い（画面全体の 2%） */
export const CHANGED_RATIO = 0.02

export const changedWithoutDefinition: Check = {
  id: 'changed-without-definition',
  layer: 4,
  level: 'recommend',
  weight: 4,
  description: `内容定義は同じなのに、画像が ${CHANGED_RATIO * 100}% を超えて変わった`,
  run({ change }) {
    if (
      !change ||
      change.previousDefinition === undefined ||
      change.previousDefinition !== change.definition ||
      change.changedRatio === null ||
      change.changedRatio <= CHANGED_RATIO
    ) {
      return []
    }
    const region = change.changedRegion
    const where = region ? `変わった範囲: ${region.text}。` : ''
    return [
      {
        message: `内容定義は前回と同じですが、画像の ${(change.changedRatio * 100).toFixed(1)}% が変わりました（${where}画面の実装の変更なら想定どおりです）`,
        ...(region ? { group: `region:${region.key}` } : {})
      }
    ]
  }
}

export const definitionWithoutChange: Check = {
  id: 'definition-without-change',
  layer: 4,
  level: 'warning',
  weight: 5,
  description: '内容定義が変わったのに、画像が同じ',
  run({ change }) {
    if (
      !change ||
      change.previousDefinition === undefined ||
      change.previousDefinition === change.definition ||
      change.changedRatio === null ||
      !change.unchanged
    ) {
      return []
    }
    return [
      { message: '内容定義が前回から変わりましたが、画像は同じです（変更が画像に効いていません）' }
    ]
  }
}

/**
 * 違いを描画の揺れとみなして前の画像を残したのに、違う画素があった。
 * 小さな見た目の変更（字の点 1 つなど）を捨てていないか、人が確かめられるようにする
 */
export const smallChangeDiscarded: Check = {
  id: 'small-change-discarded',
  layer: 4,
  level: 'recommend',
  weight: 3,
  description: '違いを描画の揺れとみなして、前の画像を残した',
  run({ change }) {
    if (!change || !change.unchanged || !change.changedRatio) return []
    const pixels = Math.round(change.changedRatio * GUIDE_VIEWPORT.width * GUIDE_VIEWPORT.height)
    const region = change.changedRegion
    const where = region ? `（違った範囲: ${region.text}）` : ''
    return [
      {
        message: `前の画像と ${pixels} 画素違いましたが、描画の揺れとみなして前の画像を残しました${where}。小さな見た目の変更なら、画像を消して撮り直してください`,
        ...(region ? { group: `region:${region.key}` } : {})
      }
    ]
  }
}

export const changeChecks: Check[] = [
  changedWithoutDefinition,
  definitionWithoutChange,
  smallChangeDiscarded
]
