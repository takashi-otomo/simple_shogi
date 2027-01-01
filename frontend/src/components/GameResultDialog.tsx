import type { ReactNode } from 'react'
import { isWatch, type SessionCpu } from '../application/cpuWatch'
import { personName, sideName, winnerlessTitle } from '../presentation/resultLabel'
import { formatClock, formatDuration } from '../presentation/format'
import { sideTitle, type Handicap } from '../domain/shogi/handicap'
import type { CpuCharacter } from '../domain/cpu/character'
import { kingChar, opponent } from '../domain/shogi/pieces'
import { REPETITION_COUNT } from '../domain/shogi/repetition'
import type { EndReason } from '../domain/game/types'
import type { Player } from '../domain/shogi/types'
import type { PlayerNames } from '../domain/settings/types'
import { prefersReducedMotion } from '../hooks/useArrival'
import { termsName } from '../presentation/challengeText'
import { characterText, cpuComment } from '../presentation/cpuCharacters'
import { typing } from '../presentation/scenes'
import { Button } from './Button'
import { CpuAvatar } from './CpuAvatar'
import { Dialog } from './Dialog'
import './GameResultDialog.css'

export interface GameResultDialogProps {
  open: boolean
  /** 引き分けのときは null */
  winner: Player | null
  endReason: EndReason
  totalMoves: number
  elapsedSeconds: number
  senteSeconds: number
  goteSeconds: number
  /** 対局者名。名前のある側は「先手（山田）」と表示する */
  players?: PlayerNames
  /** 駒落ち。平手なら null */
  handicap?: Handicap | null
  /** 対局の CPU。CPU との対局では「あなた」「CPU」と表示する。観戦は記録に残さない */
  cpu?: SessionCpu
  /** オンラインの対局での自分の側 */
  you?: Player | null
  /** 相手のひとことを、1 文字ずつ出すか（「動き あり」） */
  typesComment?: boolean
  /** 統計の下に足して出すもの */
  extra?: ReactNode
  onViewBoard: () => void
  /** 「この一手を見る」。記録を残さない対局では省く */
  onViewKeyMove?: () => void
  onNewGame: () => void
  /** 負けたあとに、同じ相手・同じ条件ですぐ始める。再戦できない対局では省く */
  onRematch?: () => void
  /** ストーリーで開いた次の相手。いれば、すぐに対局を始めるボタンを出す */
  next?: CpuCharacter | null
  onStartNext?: (next: CpuCharacter) => void
  /** ほかの続け方の代わりに出す、主なボタン */
  onward?: string
  onOnward?: () => void
  /** 縛りでバッジが着いたときに、続けて挑む相手を選ぶ */
  onChooseNext?: () => void
}

/** 「先手」、名前があれば「先手（山田）」 */
function labelWith(
  players: PlayerNames | undefined,
  player: Player,
  handicap: Handicap | null
): string {
  const name = players?.[player].trim()
  const title = sideTitle(player, handicap)
  return name ? `${title}（${name}）` : title
}

/** 終局の理由を説明する文 */
function causeText(
  winner: Player | null,
  endReason: EndReason,
  label: (player: Player) => string
): string {
  if (endReason === 'stopped') return '運営が対局を終了しました。'
  if (endReason === 'moveLimit') return '手数の上限に達したため、引き分けになりました。'
  if (winner === null) {
    return `同じ局面が${REPETITION_COUNT}回現れたため、千日手で引き分けになりました。`
  }
  const loser = label(opponent(winner))
  if (endReason === 'timeout') return `${loser}の持ち時間が切れました。`
  if (endReason === 'abandoned') return `${loser}の通信が切れたままでした。`
  if (endReason === 'noMoves') return `${loser}の指せる手がなくなりました。`
  if (endReason === 'resign') return `${loser}が投了しました。`
  if (endReason === 'perpetualCheck') {
    return `${loser}が連続王手の千日手を指したため、反則負けになりました。`
  }
  return `${loser}の${kingChar(opponent(winner))}が詰みました。`
}

/** 相手のひとこと。読み上げには、はじめから全文を渡す */
function Comment({ text, types }: { text: string; types: boolean }) {
  if (!types) return <p>{text}</p>
  return (
    <p role="img" aria-label={text}>
      {typing(text).chars.map(({ char, at }, index) => (
        <i key={index} style={{ animationDelay: `${at}ms` }}>
          {char}
        </i>
      ))}
    </p>
  )
}

export function GameResultDialog({
  open,
  winner,
  endReason,
  totalMoves,
  elapsedSeconds,
  senteSeconds,
  goteSeconds,
  players,
  handicap = null,
  cpu = null,
  you = null,
  typesComment = false,
  extra,
  onViewBoard,
  onViewKeyMove,
  onNewGame,
  onRematch,
  next,
  onStartNext,
  onChooseNext,
  onward,
  onOnward
}: GameResultDialogProps) {
  const label = (player: Player) =>
    you
      ? personName(player, you)
      : cpu
        ? sideName(player, cpu, handicap)
        : labelWith(players, player, handicap)
  const title = winner === null ? winnerlessTitle(endReason) : `${label(winner)}の勝ち`
  const challenger = cpu && !isWatch(cpu) && (cpu.challenge || cpu.character?.guest) ? cpu : null
  const cause =
    challenger && winner !== null && winner !== challenger.side
      ? `${termsName(challenger.challenge ?? null, challenger.level)}で勝ちました。`
      : causeText(winner, endReason, label)
  const goesOn = !!onward || !!next || !!onChooseNext || !!onRematch
  // CPU との対局の相手のひとこと。観戦と、戦法のない CPU には無い
  const opposing =
    cpu && !isWatch(cpu) && cpu.character ? { ...cpu, character: cpu.character } : null
  const stats = [
    [`${totalMoves}手`, '手数'],
    [formatDuration(elapsedSeconds), '対局時間'],
    [formatClock(senteSeconds), `${sideTitle('sente', handicap)}の使用時間`],
    [formatClock(goteSeconds), `${sideTitle('gote', handicap)}の使用時間`]
  ]

  return (
    <Dialog
      open={open}
      title={title}
      message={isWatch(cpu) ? cause : `${cause}結果を対局履歴に保存しました。`}
      className={`game-result-dialog${goesOn ? ' game-result-dialog--next' : ''}`}
      onClose={onViewBoard}
      actions={
        <>
          <Button onClick={onViewBoard}>盤面を見る</Button>
          {onViewKeyMove && <Button onClick={onViewKeyMove}>この一手を見る</Button>}
          <Button kind={goesOn ? undefined : 'primary'} onClick={onNewGame}>
            新しい対局を始める
          </Button>
          {onward && (
            <Button kind="primary" onClick={onOnward}>
              {onward}
            </Button>
          )}
          {!onward && onRematch && (
            <Button kind="primary" onClick={onRematch}>
              もう一度対局する
            </Button>
          )}
          {!onward && onChooseNext && (
            <Button kind="primary" onClick={onChooseNext}>
              次の相手を選ぶ
            </Button>
          )}
          {!onward && next && (
            <Button kind="primary" onClick={() => onStartNext?.(next)}>
              {`${characterText(next).name}と対局する`}
            </Button>
          )}
        </>
      }
    >
      {opposing && (
        <div className="game-result-comment">
          <CpuAvatar
            character={opposing.character}
            mood={winner === null ? 'fun' : winner === opposing.side ? 'joy' : 'sorrow'}
          />
          <Comment
            text={`${characterText(opposing.character).name}「${cpuComment(opposing, winner)}」`}
            types={typesComment && !prefersReducedMotion()}
          />
        </div>
      )}
      <ul className="game-result-stats">
        {stats.map(([value, label]) => (
          <li key={label}>
            <span className="game-result-stats__value">{value}</span>
            <span className="game-result-stats__label">{label}</span>
          </li>
        ))}
      </ul>
      {extra}
    </Dialog>
  )
}
