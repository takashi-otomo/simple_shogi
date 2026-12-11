/**
 * 遊び方ガイドの内容の型。
 * 同じ内容から (1) アプリ内の「遊び方」ダイアログ、(2) docs/manual/README.md、
 * (3) Playwright による注釈付きスクリーンショットを作る。
 */

/** 撮影用に画面を再現するシナリオの名前（src/guide/scenarios.ts で定義） */
export type ScenarioName =
  | 'start'
  | 'playing'
  | 'select-piece'
  | 'drop'
  | 'check'
  | 'promotion'
  | 'forced-promotion'
  | 'checkmate'
  | 'resign-confirm'
  | 'repetition'
  | 'history'

/** 画面上の要素の指定。Playwright の getByRole か CSS セレクタで解決する */
export type GuideTarget =
  | {
      role: 'button' | 'dialog' | 'region' | 'tab' | 'status' | 'list' | 'img'
      name: string
      exact?: boolean
    }
  | { css: string }

/** スクリーンショットに付ける赤枠と番号 */
export interface GuideHighlight {
  target: GuideTarget
  /** 丸数字の番号（1 から） */
  label: number
  /** 番号の説明（アプリ内ガイドと Markdown の凡例に出す） */
  caption: string
}

/** 撮影前に行う操作 */
export type GuideAction = { type: 'click'; target: GuideTarget } | { type: 'press'; key: string }

export interface GuideShot {
  /** 画像ファイル名（拡張子なし）。frontend/public/guide/images/<id>.png */
  id: string
  scenario: ScenarioName
  actions?: GuideAction[]
  highlights: GuideHighlight[]
  /** 画像の代替テキスト */
  alt: string
}

export interface GuideStep {
  title: string
  /** 段落ごとの本文 */
  body: string[]
  shot?: GuideShot
}

export interface GuideSection {
  id: string
  title: string
  intro?: string
  steps: GuideStep[]
}

export interface Guide {
  title: string
  intro: string
  sections: GuideSection[]
}

/** 撮影時の画面サイズ（すべての画像で共通） */
export const GUIDE_VIEWPORT = { width: 1440, height: 900 } as const

/** アプリから見た画像の URL（vite の public/guide/images） */
export const GUIDE_IMAGE_URL_BASE = '/guide/images'
