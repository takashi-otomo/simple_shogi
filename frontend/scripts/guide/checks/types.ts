/**
 * 注釈の検査の部品の型。検査 1 つ = { id, layer, level, weight, run }。
 * 検査は純粋関数で、撮影で測った値（CheckContext）だけを読む。撮影やブラウザには触れない
 */
import type { AnnotationItem, AnnotationLayout } from '../annotation-layout'

/** 警告の段階。error: 撮影を止める / warning: 要確認に載せ、人が確かめる / recommend: 確かめるとよい */
export type Level = 'error' | 'warning' | 'recommend'

/** 検査の層。1 配置 / 2 対象 / 3 見た目 / 4 変化（5 AI は未実装、6 抜き出しは sampling.ts） */
export type Layer = 1 | 2 | 3 | 4

/** 画面に見えている文字の矩形（ビューポート座標） */
export interface TextBox {
  text: string
  left: number
  top: number
  right: number
  bottom: number
}

export interface Finding {
  /** 検査の id */
  check: string
  level: Level
  /** 注釈の番号（画像全体の指摘なら無し） */
  label?: number
  message: string
  /** 束ねるための印。同じ印だけを理由に持つ画像は、概要で代表 1 枚にまとめる */
  group?: string
}

/** 撮影のとき、注釈の対象ごとに測った値（層 2・3 の入力） */
export interface TargetMeasure {
  label: number
  /** アクセシブル名（aria-label、aria-labelledby、alt、title、中の文字の順） */
  name: string
  /** 内容定義の expect（対象の名前に含まれるはずの文字） */
  expect?: string
  /** 要素の見えている範囲の中心で elementFromPoint した要素が、対象の中（または対象そのもの）か */
  centerInside: boolean
  /** 中心にある別の要素の説明（centerInside が false のとき） */
  coveredBy?: string
  /** 見えている範囲の大きさ（px） */
  width: number
  height: number
  /** 文字色 */
  textColor: string
  /** 実際の背景色（透明なら親をたどって決めた色） */
  backgroundColor: string
}

/** 層 4: 前回の画像・内容定義との比較（前の画像が無いときは changedRatio が null） */
export interface ChangeMeasure {
  /** 今の内容定義のハッシュ */
  definition: string
  /** 前回の報告の内容定義のハッシュ（無ければ undefined） */
  previousDefinition?: string
  /** 前の画像と色が違う画素の割合（0〜1）。前の画像が無ければ null */
  changedRatio: number | null
  /** 描画の揺れ程度の違いで、前の画像を残したか */
  unchanged: boolean
  /** 変わった範囲（升目）。前の画像が無いか、変わっていなければ無し */
  changedRegion?: { key: string; text: string } | null
}

export interface CheckContext {
  shotId: string
  viewport: { width: number; height: number }
  items: AnnotationItem[]
  layout: AnnotationLayout
  texts: TextBox[]
  targets: TargetMeasure[]
  /** 手動調整（adjust）の判定の結果。番号つき */
  adjust: { stale: { label: number; message: string }[]; unneeded: number[] }
  /** 撮影の後に比べて入れる（無ければ層 4 は何も出さない） */
  change?: ChangeMeasure
}

/** run が返す指摘。check と level は runChecks が登録の値で埋める */
export type Draft = Pick<Finding, 'label' | 'message' | 'group'>

export interface Check {
  id: string
  layer: Layer
  /** 既定の段階。LEVEL_OVERRIDES で上書きできる */
  level: Level
  /** 重さ（1〜10）。優先度 = Σ（重さ × 段階の係数） */
  weight: number
  /** 何を見る検査か（README と報告用） */
  description: string
  run: (context: CheckContext) => Draft[]
}
