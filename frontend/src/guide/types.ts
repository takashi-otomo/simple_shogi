/**
 * 遊び方ガイドの内容の型。
 * 同じ内容から (1) アプリ内の「遊び方」ダイアログ、(2) docs/manual/README.md、
 * (3) Playwright による注釈付きスクリーンショットを作る。
 */

import type { TacticId } from './tactics/sequences'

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
  | 'start-settings'
  | 'timed'
  | 'timeout'

/**
 * 戦法の局面のシナリオ名。`tactic:<戦法の id>:<手数>` = 戦法の指し手の列の先頭 <手数> 手を指した局面
 * （例: 'tactic:bougin:7'）
 */
export type TacticScenarioName = `tactic:${TacticId}:${number}`

/** 撮影の 1 枚が再現する画面（共通のシナリオか、戦法の局面） */
export type GuideScenario = ScenarioName | TacticScenarioName

/** 画面上の要素の指定。Playwright の getByRole か CSS セレクタで解決する */
export type GuideTarget =
  | {
      role: 'button' | 'dialog' | 'region' | 'tab' | 'status' | 'list' | 'img' | 'group'
      name: string
      exact?: boolean
    }
  | { css: string }

/** スクリーンショットに付ける赤枠と番号 */
/** 丸数字の置き場所。枠の四隅と各辺の中央（自動ではこの順に試す） */
export const GUIDE_BADGE_POSITIONS = [
  'top-left',
  'top-right',
  'bottom-left',
  'bottom-right',
  'top',
  'bottom',
  'left',
  'right'
] as const
export type GuideBadgePosition = (typeof GUIDE_BADGE_POSITIONS)[number]

/** 赤枠の余白の下限と上限（px）。負の値は、枠を要素の内側へ下げることを表す */
export const GUIDE_PAD_MIN = -5
export const GUIDE_PAD_MAX = 24

/**
 * 注釈の手動調整。自動の配置で直しきれないときだけ書く。
 * 座標ではなく、対象の要素からの相対の指定なので、画面の配置が変わっても同じ意味で当てはまる
 */
export interface GuideAnnotationAdjust {
  /** 丸数字の置き場所 */
  badge?: GuideBadgePosition
  /** 赤枠の余白（px）。書いた辺だけ上書きし、書かない辺は自動のまま */
  pad?: Partial<Record<'top' | 'right' | 'bottom' | 'left', number>>
}

export interface GuideHighlight {
  target: GuideTarget
  /** 丸数字の番号（1 から） */
  label: number
  /** 番号の説明（アプリ内ガイドと Markdown の凡例に出す） */
  caption: string
  /** その番号が何のポイントなのかの説明（戦法の場面で使う。凡例で caption の後ろに続ける。#72） */
  point?: string
  /** 手動調整（任意） */
  adjust?: GuideAnnotationAdjust
  /**
   * 対象の名前（アクセシブル名）に含まれるはずの文字（任意）。撮影時の検査で、
   * 対象が意図した要素かを確かめる（例: マスを指すときの駒の名前 '歩'）
   */
  expect?: string
}

/** 撮影前に行う操作 */
export type GuideAction = { type: 'click'; target: GuideTarget } | { type: 'press'; key: string }

export interface GuideShot {
  /** 画像ファイル名（拡張子なし）。frontend/public/guide/images/<id>.png */
  id: string
  scenario: GuideScenario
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
  /** 効果音。省略時は click の操作なら 'click'、それ以外は 'none' */
  sfx?: GuideVideoSfx
  /** この手順の開始から映像に焼き込む強調の文字（フェーズ 5）。読み上げはしない */
  telop?: GuideVideoTelop
  /**
   * この手順の開始で、カメラをどこに向けるか（フェーズ 6）。録画のあとに映像を切り抜いて拡大する。
   * カメラが動くあいだ（GUIDE_CAMERA_MOVE_SECONDS）は、カーソルを動かさずに待つ
   */
  camera?: GuideVideoCamera
}

/**
 * カメラの向き。対象に寄るか、'reset' で全体に戻る。
 * zoom を省くと、対象が画面の GUIDE_CAMERA_FILL に収まる倍率（1〜GUIDE_CAMERA_MAX_ZOOM）にする
 */
export type GuideVideoCamera = { target: GuideTarget; zoom?: number } | 'reset'

/** カメラが寄る・戻るのにかける秒数 */
export const GUIDE_CAMERA_MOVE_SECONDS = 0.8
/** カメラの倍率の上限（これより寄ると文字がぼやける） */
export const GUIDE_CAMERA_MAX_ZOOM = 2
/** zoom を省いたとき、対象が画面に占める割合（幅と高さの小さいほう） */
export const GUIDE_CAMERA_FILL = 0.6

/** テロップの位置。'top-left' は画面の左上、'middle' は画面の縦中央。盤の下は字幕の場所なので使わない */
export type GuideVideoTelopPosition = 'top-left' | 'middle'

export interface GuideVideoTelop {
  /** 1 行、空白を含めて GUIDE_TELOP_MAX_CHARS 文字以内。読み上げの言い換えではなく、要点を短く言い切る */
  text: string
  /** 既定は 'top-left' */
  position?: GuideVideoTelopPosition
  /** 表示する手順の数。既定は 1（この手順の開始から、次の手順の開始まで） */
  steps?: number
}

/** テロップ 1 つの最大の文字数（空白を含む） */
export const GUIDE_TELOP_MAX_CHARS = 13
/** 動画 1 本あたりのテロップの最大の数 */
export const GUIDE_TELOP_MAX_PER_VIDEO = 3
/** テロップのフェードイン・フェードアウトの秒数 */
export const GUIDE_TELOP_FADE_SECONDS = 0.3

export type GuideVideoSfx = 'click' | 'success' | 'none'

/** 手順の効果音（省略時の既定を含む） */
export function stepSfx(step: GuideVideoStep): GuideVideoSfx {
  return step.sfx ?? (step.action.type === 'click' ? 'click' : 'none')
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
  /** 開始の局面（戦法の動画は 'tactic:<id>:0'） */
  scenario: GuideScenario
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

/**
 * 操作動画の読み上げと効果音の設定（動画全体で 1 か所）。
 * 値を変えると定義のハッシュが変わり、3 本とも作り直される
 */
export interface GuideVoiceSettings {
  /** 読み上げエンジン（いまは VOICEVOX だけ） */
  engine: 'voicevox'
  /** VOICEVOX の話し方の ID（/speakers の styles[].id） */
  styleId: number
  /** クレジットに出す話者の名前 */
  speakerName: string
  /** 話し方の名前（記録用） */
  styleName: string
  /** 話す速さ（1.0 が初期値） */
  speedScale: number
  /** 抑揚の強さ（1.0 が初期値） */
  intonationScale: number
  /** 声の高さ（0 が初期値） */
  pitchScale: number
  /** 読み上げの音量（1.0 が初期値） */
  volumeScale: number
  /** 効果音の音量（読み上げを 1.0 としたときの比。読み上げより小さくする） */
  sfxVolume: number
}

export interface Guide {
  title: string
  intro: string
  /** 操作動画の読み上げと効果音の設定 */
  voice: GuideVoiceSettings
  sections: GuideSection[]
}

/** クレジット表記（例: 「VOICEVOX:冥鳴ひまり」）。「遊び方」とマニュアルの末尾に出す */
export function voiceCredit(voice: GuideVoiceSettings): string {
  return `VOICEVOX:${voice.speakerName}`
}

/** 読み上げが終わってから次の手順に進むまでの最小の間（秒） */
export const NARRATION_GAP_SECONDS = 0.3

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

/** 戦法の解説の 1 場面（画像 1 枚と文章） */
export interface GuideTacticScene {
  /** 画像ファイル名（拡張子なし）。遊び方の画像の id とも、ほかの戦法の場面とも重ならない。例: 'bougin-01' */
  id: string
  /** 戦法の指し手の列の先頭から何手目まで指した局面か（1 以上、列の長さ以下） */
  ply: number
  title: string
  /** 段落ごとの本文 */
  body: string[]
  highlights: GuideHighlight[]
  /** 画像の代替テキスト */
  alt: string
}

export interface GuideTactic {
  id: TacticId
  title: string
  /** 戦法の一覧に出す 1 文の説明 */
  summary: string
  scenes: GuideTacticScene[]
}

/** 戦法の場面を、撮影の 1 枚（GuideShot）にする */
export function tacticSceneShot(tactic: GuideTactic, scene: GuideTacticScene): GuideShot {
  return {
    id: scene.id,
    scenario: `tactic:${tactic.id}:${scene.ply}`,
    highlights: scene.highlights,
    alt: scene.alt
  }
}
