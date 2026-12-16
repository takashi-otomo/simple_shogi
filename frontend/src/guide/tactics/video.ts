/**
 * 戦法の説明動画を、戦法の定義（指し手の列と場面）から作る（#70）。
 * 場面ごとに 1 チャプターにし、前の場面からその場面までの指し手を盤のクリックで指してから、
 * 場面の本文を読み上げる。手で書かないので、場面や指し手を直せば動画の定義も追従する。
 */
import { cell, hand } from '../targets'
import type {
  GuideHighlight,
  GuideTactic,
  GuideTarget,
  GuideVideo,
  GuideVideoChapter,
  GuideVideoStep
} from '../types'
import { GUIDE_TACTICS } from './content'
import { TACTIC_MOVES, type TacticId } from './sequences'

/** 動画を作る戦法。試作は棒銀だけ（筆者の確認のあとで広げる） */
export const TACTIC_VIDEO_IDS: readonly TacticId[] = ['bougin']

const HAND_CHAR: Record<string, string> = {
  rook: '飛',
  bishop: '角',
  gold: '金',
  silver: '銀',
  knight: '桂',
  lance: '香',
  pawn: '歩'
}
const FILE = '０１２３４５６７８９'
const RANK = '〇一二三四五六七八九'

/** '26' → '２六' */
function squareName(code: string): string {
  return `${FILE[Number(code[0])]}${RANK[Number(code[1])]}`
}

/** 移動元を選んでから移動先を押すまでの間（秒）。指し終えたあとの間 */
const SELECT_PAUSE = 0.2
const MOVE_PAUSE = 0.4
/** 場面の局面になってから読み上げるまでの間（秒） */
const SCENE_WAIT = 0.4

/** 最後に全体へ引いてから終わるまでの間（秒） */
const END_WAIT = 0.6
/** 文と文の間（秒） */
const SENTENCE_WAIT = 0.1

/** 本文を「。」で文に分ける（「。」は文の側に残す） */
function sentencesOf(body: string[]): string[] {
  return body.flatMap((paragraph) => paragraph.split(/(?<=。)/).filter((s) => s.trim() !== ''))
}

/** 1 手を、クリックの手順にする。index は列の何手目か（0 始まり、偶数が先手） */
function moveSteps(code: string, index: number): GuideVideoStep[] {
  const drop = code.split('*')
  if (drop.length === 2) {
    const owner = index % 2 === 0 ? '先手' : '後手'
    return [
      {
        action: { type: 'click', target: hand(owner, HAND_CHAR[drop[0]]).target },
        pauseAfter: SELECT_PAUSE
      },
      {
        action: { type: 'click', target: cell(squareName(drop[1])).target },
        pauseAfter: MOVE_PAUSE
      }
    ]
  }
  const steps: GuideVideoStep[] = [
    {
      action: { type: 'click', target: cell(squareName(code.slice(0, 2))).target },
      pauseAfter: SELECT_PAUSE
    },
    {
      action: { type: 'click', target: cell(squareName(code.slice(2, 4))).target },
      pauseAfter: code.length === 5 ? SELECT_PAUSE : MOVE_PAUSE
    }
  ]
  if (code.length === 5) {
    steps.push({
      action: {
        type: 'click',
        target: { role: 'button', name: code[4] === '+' ? '成る' : '成らない', exact: true }
      },
      pauseAfter: MOVE_PAUSE
    })
  }
  return steps
}

/**
 * 場面の赤枠の対象を、カメラが寄る 1 つの対象にまとめる（CSS のセレクタを並べる。録画はすべての要素を囲む範囲に寄る）。
 * 対象が無ければ undefined（寄らない）
 */
function focusOf(highlights: GuideHighlight[]): GuideTarget | undefined {
  const selectors = highlights.map(({ target }) =>
    'css' in target ? target.css : `[aria-label="${target.name}"]`
  )
  return selectors.length > 0 ? { css: selectors.join(', ') } : undefined
}

/**
 * カメラの決まり（#70）:
 * - 指している間は盤全体を映す（手ごとに左右へ振ると目が回る）
 * - 場面の本文を読み上げる間は、その場面の赤枠の対象をまとめた範囲に寄る
 * - 次の場面の最初の手で全体に引く
 */
export function tacticVideo(tactic: GuideTactic): GuideVideo {
  const moves = TACTIC_MOVES[tactic.id]
  let ply = 0
  let zoomed = false
  const chapters: GuideVideoChapter[] = tactic.scenes.map((scene) => {
    const steps = moves
      .slice(ply, scene.ply)
      .flatMap((code, offset) => moveSteps(code, ply + offset))
    ply = Math.max(ply, scene.ply)
    if (zoomed && steps.length > 0) steps[0] = { ...steps[0], camera: 'reset' }
    const focus = focusOf(scene.highlights)
    // 本文を 1 文ずつ字幕にして読み上げる（まとめると字幕が 2 行に収まらない）。寄るのは最初の文で
    for (const [i, sentence] of sentencesOf(scene.body).entries()) {
      steps.push({
        action: { type: 'wait', seconds: i === 0 ? SCENE_WAIT : SENTENCE_WAIT },
        narration: sentence,
        ...(i === 0 && focus && { camera: { target: focus } })
      })
    }
    zoomed = focus !== undefined
    return { title: scene.title, steps }
  })
  // 動画の最後は全体に戻す（カメラの検査の決まり）
  if (zoomed) {
    chapters.at(-1)!.steps.push({ action: { type: 'wait', seconds: END_WAIT }, camera: 'reset' })
  }
  return {
    id: `tactic-${tactic.id}`,
    title: `${tactic.title}の流れ`,
    scenario: `tactic:${tactic.id}:0`,
    poster: tactic.scenes[0].id,
    chapters
  }
}

/** 動画を作る戦法なら、その動画。作らない戦法なら undefined */
export function tacticVideoFor(id: TacticId): GuideVideo | undefined {
  if (!TACTIC_VIDEO_IDS.includes(id)) return undefined
  const tactic = GUIDE_TACTICS.find((t) => t.id === id)
  return tactic ? tacticVideo(tactic) : undefined
}
