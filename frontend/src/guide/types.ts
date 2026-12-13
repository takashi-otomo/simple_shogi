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
  | 'drop-ready'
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

/** 動画で行う操作。撮影前の操作（GuideAction）に「待つだけ」を足したもの */
export type GuideVideoAction = GuideAction | { type: 'wait'; seconds: number }

export interface GuideVideoStep {
  action: GuideVideoAction
  /**
   * 字幕（フェーズ 3 からは読み上げにも使う）。この手順の開始（カーソルが動き出す時点）から、
   * 次の手順の開始まで表示する
   */
  narration?: string
  /** この操作のあとに待つ秒数。省略時は GUIDE_VIDEO_STEP_PAUSE。字幕が長いときは自動で延ばす */
  pauseAfter?: number
}

export interface GuideVideoChapter {
  title: string
  steps: GuideVideoStep[]
}

/**
 * セクションの先頭に置く操作動画。静止画を補うもので、置き換えない。
 * frontend/public/guide/videos/<id>.mp4 に書き出す
 */
export interface GuideVideo {
  /** ファイル名（拡張子なし）。shot の id とも重ならないようにする */
  id: string
  /** 動画の題名（video 要素のアクセシブル名と、Markdown のリンクの文に使う） */
  title: string
  /** 開始の局面 */
  scenario: ScenarioName
  /** サムネイルにする静止画の shot.id（既存の画像を使い回す） */
  poster: string
  chapters: GuideVideoChapter[]
}

export interface GuideSection {
  id: string
  title: string
  intro?: string
  /** セクションの先頭に置く操作動画（任意） */
  video?: GuideVideo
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

/** 動画の出力サイズ（録画は GUIDE_VIEWPORT の画面で行い、この大きさに縮める） */
export const GUIDE_VIDEO_SIZE = { width: 1280, height: 800 } as const

/** 動画の操作と操作の間の既定の待ち時間（秒） */
export const GUIDE_VIDEO_STEP_PAUSE = 1.2

/** アプリから見た動画の URL（vite の public/guide/videos） */
export const GUIDE_VIDEO_URL_BASE = '/guide/videos'

/** 字幕を読むのにかかる時間の目安（1 秒あたりの文字数） */
export const NARRATION_CHARS_PER_SECOND = 6

/**
 * 操作のあとに待つ秒数。字幕があれば、読み終わるまでの時間（文字数 ÷ NARRATION_CHARS_PER_SECOND、
 * 0.1 秒単位で切り上げ）より短くしない
 */
export function stepPauseSeconds(step: GuideVideoStep): number {
  const base = step.pauseAfter ?? GUIDE_VIDEO_STEP_PAUSE
  if (!step.narration) return base
  const reading = Math.ceil((step.narration.length / NARRATION_CHARS_PER_SECOND) * 10) / 10
  return Math.max(base, reading)
}

/**
 * 録画したときのチャプターの時刻（src/guide/videoTimeline.json）。
 * scripts/guide/capture-video.ts が動画を作り直すたびに書き出す。手で編集しない
 */
export interface GuideVideoTimeline {
  /** 動画の長さ（秒、小数 3 桁） */
  durationSeconds: number
  /** 各チャプターの開始（秒、小数 3 桁）。content.ts のチャプターと同じ順 */
  chapters: { title: string; startSeconds: number }[]
}
