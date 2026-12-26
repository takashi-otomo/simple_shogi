/**
 * 戦法の説明動画を、戦法の定義（指し手の列と場面）から作る（#70）。
 * 場面ごとに 1 チャプターにし、前の場面からその場面までの指し手を盤のクリックで指してから、
 * 場面の本文を読み上げる。手で書かないので、場面や指し手を直せば動画の定義も追従する。
 */
import { pieceAt } from '../../domain/shogi/board'
import { ALL_SQUARES, BOARD_SIZE, squareName } from '../../domain/shogi/square'
import { parseMoveCode } from '../../domain/shogi/moveCode'
import { handPieceChar } from '../../domain/shogi/pieces'
import type { Square } from '../../domain/shogi/types'
import { GUIDE_CAMERA_MAX_ZOOM } from '../config'
import { tacticGame } from '../scenarios'
import { cell, hand } from '../targets'
import type {
  GuideTactic,
  GuideTacticScene,
  GuideTarget,
  GuideVideo,
  GuideVideoChapter,
  GuideVideoStep
} from '../types'
import { TACTIC_MOVES } from './sequences'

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
  const command = parseMoveCode(code)
  const press = (target: GuideTarget, pauseAfter: number): GuideVideoStep => ({
    action: { type: 'click', target },
    pauseAfter
  })
  const to = cell(squareName(command.to)).target
  if (command.kind === 'drop') {
    const owner = index % 2 === 0 ? '先手' : '後手'
    return [
      press(hand(owner, handPieceChar(command.pieceType)).target, SELECT_PAUSE),
      press(to, MOVE_PAUSE)
    ]
  }
  const from = press(cell(squareName(command.from)).target, SELECT_PAUSE)
  if (command.promote === undefined) return [from, press(to, MOVE_PAUSE)]
  const choice = command.promote ? '成る' : '成らない'
  return [
    from,
    press(to, SELECT_PAUSE),
    press({ role: 'button', name: choice, exact: true }, MOVE_PAUSE)
  ]
}

/** 寄る範囲の一辺のマスの数。説明するマスと、その周りの駒の形が見える広さ */
const WINDOW = 5
const SQUARE = /[１-９][一二三四五六七八九]/g
const SENTE_HAND = '[aria-label="先手の持ち駒"]'

/** 文の説明している場所。カメラが寄る範囲（なければ全体）と、赤枠で囲う対象 */
interface Focus {
  camera?: { target: GuideTarget; zoom: number }
  /** camera が映すマス */
  covers: (square: Square) => boolean
  marks: GuideTarget
}

const cssOf = (squares: readonly string[]): GuideTarget => ({
  css: squares.map((name) => `.board [aria-label^="${name}"]`).join(', ')
})

/** マスを中心にした 5×5 マスに寄る。盤の端では内側にずらす。マスが 5×5 に収まらなければ undefined */
function focusOn(names: readonly string[]): Focus | undefined {
  if (names.length === 0) return undefined
  const squares = names.map(squareOf)
  const start = (values: number[]): number | undefined => {
    const min = Math.min(...values)
    const max = Math.max(...values)
    if (max - min >= WINDOW) return undefined
    const from = Math.floor((min + max) / 2) - Math.floor(WINDOW / 2)
    return Math.min(Math.max(from, 0), BOARD_SIZE - WINDOW)
  }
  const row = start(squares.map((s) => s.row))
  const col = start(squares.map((s) => s.col))
  if (row === undefined || col === undefined) return undefined
  const corners = [
    { row, col },
    { row: row + WINDOW - 1, col: col + WINDOW - 1 }
  ]
  return {
    camera: { target: cssOf(corners.map(squareName)), zoom: GUIDE_CAMERA_MAX_ZOOM },
    covers: (s) => s.row >= row && s.row < row + WINDOW && s.col >= col && s.col < col + WINDOW,
    marks: cssOf(names)
  }
}

const squareOf = (name: string): Square => ALL_SQUARES.find((s) => squareName(s) === name)!

/**
 * 「先手は飛車を…」「先手は居飛車の…」のように、指す側から始まる飛車の話なら、その側の飛車のマス。
 * 印の付いた駒だけで選ぶと、相手の飛車を囲ってしまうことがある
 */
function rookOfSpeaker(sentence: string, moves: readonly string[], ply: number): string[] {
  const side = /^(先手|後手)は[^。]*飛車/.exec(sentence)?.[1]
  if (!side) return []
  const { board } = tacticGame(moves, ply).game.position
  const owner = side === '先手' ? 'sente' : 'gote'
  return ALL_SQUARES.filter((square) => {
    const piece = pieceAt(board, square)
    return piece?.owner === owner && piece.type === 'rook'
  }).map(squareName)
}

/**
 * 1 文ごとの説明している場所。
 * - 文で触れたマス。5×5 に収まらなければ、そのうち場面の印が付いたマスだけにする
 * - 「持ち駒」の話で、先手の持ち駒に印があれば、全体を映して持ち駒を囲う
 * - マスの名前がなく、「先手は飛車を…」のように指す側の飛車の話なら、その側の飛車
 * - マスの名前がなければ、文に出てくる駒のうち、印の付いた駒（「歩」「飛車」など。収まらなければ先に出てくる駒）
 * - どれもなければ前の文のまま。最初の文なら、場面の印（収まらなければ最後に動いた駒）
 */
function focusesOf(
  scene: GuideTacticScene,
  sentences: string[],
  lastTo: string,
  moves: readonly string[]
): Focus[] {
  const targets = scene.highlights.map(({ target }) => ('css' in target ? target.css : ''))
  const marked = targets.flatMap((css) =>
    css.startsWith('.board') ? (css.match(SQUARE) ?? []) : []
  )
  const handTarget = targets.find((css) => css.startsWith(SENTE_HAND))
  /** 印の付いた駒のうち、文に名前が出てくるものを、出てくる順に並べる */
  const namedIn = (sentence: string): string[] =>
    scene.highlights
      .flatMap(({ target, expect }) => {
        const name = 'css' in target && target.css.startsWith('.board') && target.css.match(SQUARE)
        // 「飛車から遠く」「玉に近い」の駒は、場所を比べる相手なので囲わない
        const at = expect
          ? sentence.search(new RegExp(`${expect.slice(-1)}(?!車?(から|に近))`))
          : -1
        return name && at >= 0 ? [{ name: name[0], at }] : []
      })
      .sort((a, b) => a.at - b.at)
      .map(({ name }) => name)
  const focuses: Focus[] = []
  for (const sentence of sentences) {
    const said = [...new Set(sentence.match(SQUARE) ?? [])]
    const named = said.length === 0 ? namedIn(sentence) : []
    const spoken =
      focusOn(said) ??
      focusOn(said.filter((name) => marked.includes(name))) ??
      (said.length === 0 && handTarget && sentence.includes('持ち駒')
        ? { covers: () => true, marks: { css: handTarget } }
        : undefined) ??
      focusOn(said.length === 0 ? rookOfSpeaker(sentence, moves, scene.ply) : []) ??
      focusOn(named) ??
      focusOn(named.slice(0, 1))
    focuses.push(spoken ?? focuses.at(-1) ?? focusOn(marked) ?? focusOn([lastTo])!)
  }
  return focuses
}

/**
 * カメラと赤枠の決まり（#196）:
 * - 説明しているマスを中心に、5×5 マスへ 2 倍で寄り、そのマスを赤枠で囲う。文が別のマスの話に移れば、カメラと赤枠も移る
 * - 場面の最後の手は、寄ってから指す（移動元と移動先が範囲に入り、成るかどうかを選ばない手だけ）
 * - それより前の手は全体を映して指す。動画の最後も全体に戻す
 */
export function tacticVideo(tactic: GuideTactic): GuideVideo {
  const moves = TACTIC_MOVES[tactic.id]
  let ply = 0
  /** いま寄っている範囲（全体なら undefined） */
  let current: Focus['camera']
  const moveCamera = (next: Focus['camera']): Pick<GuideVideoStep, 'camera'> => {
    if (JSON.stringify(next) === JSON.stringify(current)) return {}
    current = next
    return { camera: next ?? 'reset' }
  }
  const chapters: GuideVideoChapter[] = tactic.scenes.map((scene) => {
    const sentences = sentencesOf(scene.body)
    const last = parseMoveCode(moves[scene.ply - 1])
    const focuses = focusesOf(scene, sentences, squareName(last.to), moves)
    const steps: GuideVideoStep[] = []
    for (; ply < scene.ply; ply++) {
      const zoomed =
        ply === scene.ply - 1 &&
        last.kind === 'move' &&
        last.promote === undefined &&
        focuses[0].covers(last.from) &&
        focuses[0].covers(last.to)
      const [first, ...rest] = moveSteps(moves[ply], ply)
      steps.push({ ...first, ...moveCamera(zoomed ? focuses[0].camera : undefined) }, ...rest)
    }
    // 本文を 1 文ずつ字幕にして読み上げる（まとめると字幕が 2 行に収まらない）
    for (const [i, sentence] of sentences.entries()) {
      steps.push({
        action: { type: 'wait', seconds: i === 0 ? SCENE_WAIT : SENTENCE_WAIT },
        narration: sentence,
        ...moveCamera(focuses[i].camera),
        marks: focuses[i].marks
      })
    }
    return { title: scene.title, steps }
  })
  // 動画の最後は全体に戻し、赤枠を消す
  chapters
    .at(-1)!
    .steps.push({ action: { type: 'wait', seconds: END_WAIT }, ...moveCamera(undefined) })
  return {
    id: `tactic-${tactic.id}`,
    title: `${tactic.title}の流れ`,
    scenario: `tactic:${tactic.id}:0`,
    poster: tactic.scenes[0].id,
    chapters
  }
}
