import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import {
  canUndo,
  createGameSession,
  gameSessionReducer,
  type GameSession
} from './application/gameSession'
import { AppHeader } from './components/AppHeader'
import { Board } from './components/Board'
import { ConfirmDialog } from './components/ConfirmDialog'
import { GameResultDialog } from './components/GameResultDialog'
import { GameStartDialog } from './components/GameStartDialog'
import { HistoryPanel } from './components/HistoryPanel'
import { KifuExport } from './components/KifuExport'
import { ReplayDialog } from './components/ReplayDialog'
import { RecordPanel } from './components/RecordPanel'
import { Komadai } from './components/Komadai'
import { MoveList } from './components/MoveList'
import { NoticeToast } from './components/NoticeToast'
import { PlayerPlate } from './components/PlayerPlate'
import { PromotionDialog } from './components/PromotionDialog'
import { TurnIndicator } from './components/TurnIndicator'
import { pieceAt } from './domain/board'
import { formatRecordDate } from './domain/format'
import { createRecordId, resultParts } from './domain/history'
import { kifFileName, toKif } from './domain/kif'
import { encodeMove, replayMoveCodes } from './domain/moveCode'
import { displayName } from './domain/settings'
import { opponent, playerName } from './domain/pieces'
import { findKing } from './domain/rules'
import type { GameRecord, GameSettings, GameStatus, Player, Square } from './domain/types'
import { useGameClock } from './hooks/useGameClock'
import { useGameHistory } from './hooks/useGameHistory'
import { useSound } from './hooks/useSound'
import { createWebAudioSoundPlayer } from './infrastructure/audio/webAudioSoundPlayer'
import { createLocalStorageGameRecordRepository } from './infrastructure/storage/localStorageGameRecordRepository'
import { createLocalStorageGameSettingsRepository } from './infrastructure/storage/localStorageGameSettingsRepository'
import { createLocalStorageSoundSettingRepository } from './infrastructure/storage/localStorageSoundSettingRepository'
import { forcedPromotionMessage } from './presentation/notices'
import { turnIndicator } from './presentation/turnIndicator'
import './App.css'

/** 実装の選択。#119 で src/composition/ に移すまでの仮の置き場所 */
const createServices = () => ({
  records: createLocalStorageGameRecordRepository(),
  settings: createLocalStorageGameSettingsRepository(),
  soundPlayer: createWebAudioSoundPlayer(),
  soundSetting: createLocalStorageSoundSettingRepository()
})

/** 確認ダイアログで確定を待っている操作 */
type Confirmation =
  | { kind: 'resign' }
  | { kind: 'reset' }
  | { kind: 'delete'; record: GameRecord }
  | { kind: 'clear' }

export interface AppProps {
  /** テスト用の開始状態。省略時は対局前の初期局面 */
  initialSession?: GameSession
}

export function App({ initialSession }: AppProps) {
  const [services] = useState(createServices)
  const [session, dispatch] = useReducer(
    gameSessionReducer,
    initialSession,
    (initial) => initial ?? createGameSession()
  )
  const { game, selection, pendingPromotion } = session
  const { status, position, inCheck, kifu } = game
  const result = game.status === 'finished' ? game.result : null
  // 開始のダイアログで選ぶ設定（ブラウザに保存）と、いまの対局に使っている設定
  const [settings, setSettings] = useState<GameSettings>(() => services.settings.load())
  const [gameSettings, setGameSettings] = useState<GameSettings>(settings)
  const clock = useGameClock(status, position.turn, gameSettings.timeControl)
  const history = useGameHistory(services.records)
  const sound = useSound(services.soundPlayer, services.soundSetting)
  const players = gameSettings.players

  const [startOpen, setStartOpen] = useState(status === 'idle')
  const [resultClosed, setResultClosed] = useState(false)
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null)
  const [replayRecord, setReplayRecord] = useState<GameRecord | null>(null)
  // 対局履歴の開け閉め。対局中は最初は閉じ、対局前と終局後は開く（#102 の決定）。
  // 利用者が選んだ開き方は、その状態のあいだだけ守り、状態が変わると決まりの開き方に戻す
  const [historyChoice, setHistoryChoice] = useState<{ status: GameStatus; open: boolean } | null>(
    null
  )
  const historyOpen = historyChoice?.status === status ? historyChoice.open : status !== 'playing'
  const setHistoryOverride = (open: boolean) => setHistoryChoice({ status, open })

  // 対局中の状態から始めた場合は、表示した時刻を開始時刻にする
  const [mountedAt] = useState(() => new Date().toISOString())
  const startedAtRef = useRef(mountedAt)
  const savedRef = useRef(false)

  const resultOpen = status === 'finished' && !resultClosed
  const dialogOpen =
    startOpen ||
    resultOpen ||
    confirmation !== null ||
    pendingPromotion !== null ||
    replayRecord !== null

  // 終局した対局を 1 回だけ保存する（StrictMode で effect が 2 回走っても重複させない）
  const addRecord = history.add
  useEffect(() => {
    if (!result) {
      savedRef.current = false
      return
    }
    if (savedRef.current) return
    savedRef.current = true
    const now = new Date()
    addRecord({
      id: createRecordId(now),
      startedAt: startedAtRef.current,
      endedAt: now.toISOString(),
      winner: result.winner,
      endReason: result.endReason,
      totalMoves: kifu.length,
      elapsedSeconds: clock.elapsed,
      senteSeconds: clock.sente,
      goteSeconds: clock.gote,
      moves: kifu.map((entry) => encodeMove(entry.move)),
      players,
      timeControl: gameSettings.timeControl
    })
  }, [result, kifu, clock, addRecord, players, gameSettings])

  // 時間を使い切ったら終局する（reducer は対局中しか受け付けないので、二度送っても結果は同じ）
  const timedOut = clock.timedOut
  useEffect(() => {
    if (timedOut && status === 'playing') dispatch({ type: 'TIMEOUT', loser: timedOut })
  }, [timedOut, status])

  // 指したら駒音、王手なら王手の音。待ったで手数が減ったときは鳴らさない
  const playSound = sound.play
  const lastKifuLengthRef = useRef(kifu.length)
  useEffect(() => {
    const grew = kifu.length > lastKifuLengthRef.current
    lastKifuLengthRef.current = kifu.length
    if (!grew) return
    playSound(inCheck ? 'check' : 'move')
  }, [kifu.length, inCheck, playSound])

  useEffect(() => {
    if (dialogOpen) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      // ヘッダーが開く「遊び方」などのダイアログが出ているときは、ダイアログを閉じる操作にだけ使う
      if (document.querySelector('[role="dialog"]')) return
      dispatch({ type: 'CLEAR_SELECTION' })
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [dialogOpen])

  const startGame = useCallback(
    (chosen?: GameSettings) => {
      if (chosen) {
        setSettings(chosen)
        services.settings.save(chosen)
      }
      setGameSettings(chosen ?? settings)
      startedAtRef.current = new Date().toISOString()
      setStartOpen(false)
      dispatch({ type: 'START' })
    },
    [settings, services]
  )

  const newGame = () => {
    dispatch({ type: 'RESET' })
    setResultClosed(false)
    setStartOpen(true)
  }

  const closeConfirmation = () => setConfirmation(null)

  const confirm = () => {
    if (confirmation?.kind === 'resign') dispatch({ type: 'RESIGN' })
    if (confirmation?.kind === 'reset') newGame()
    if (confirmation?.kind === 'delete') history.remove(confirmation.record.id)
    if (confirmation?.kind === 'clear') history.clear()
    closeConfirmation()
  }

  const showCheck = inCheck && (status === 'playing' || result?.endReason === 'checkmate')
  const promotingPiece = pendingPromotion && pieceAt(position.board, pendingPromotion.from)

  const selectSquare = (square: Square) => dispatch({ type: 'SELECT_SQUARE', square })

  const komadai = (owner: Player) => (
    <Komadai
      owner={owner}
      hand={position.hands[owner]}
      selectedType={
        position.turn === owner && selection?.kind === 'hand' ? selection.pieceType : null
      }
      selectable={status === 'playing' && position.turn === owner && !pendingPromotion}
      onSelect={(pieceType) => dispatch({ type: 'SELECT_HAND', pieceType })}
    />
  )

  const plate = (owner: Player) => (
    <PlayerPlate
      owner={owner}
      active={status === 'playing' && position.turn === owner}
      totalSeconds={clock[owner]}
      thinkSeconds={clock.currentThink}
      name={displayName(players, owner)}
      limit={clock.limits?.[owner] ?? null}
    />
  )

  return (
    <div className="app">
      <AppHeader
        status={status}
        elapsedSeconds={clock.elapsed}
        canUndo={canUndo(session)}
        onStart={status === 'finished' ? newGame : () => startGame()}
        onUndo={() => dispatch({ type: 'UNDO' })}
        onResign={() => setConfirmation({ kind: 'resign' })}
        onReset={() => setConfirmation({ kind: 'reset' })}
        soundEnabled={sound.enabled}
        onToggleSound={() => sound.setEnabled(!sound.enabled)}
      />

      <main className="app__main">
        {/* 中央に対局の列（後手の帯・状態の行・盤・先手の帯）、右に記録の列（リデザイン #99、デザイン CX-008） */}
        <div className="app__game">
          <div className="player-band player-band--gote">
            {plate('gote')}
            {komadai('gote')}
          </div>
          <div className="app__status">
            <TurnIndicator {...turnIndicator(game)} />
          </div>
          <div className="app__board">
            <Board
              board={position.board}
              selected={selection?.kind === 'square' ? selection.square : null}
              targets={session.legalTargets}
              checkSquare={showCheck ? findKing(position.board, position.turn) : null}
              onSquareClick={selectSquare}
            />
          </div>
          <div className="player-band player-band--sente">
            {plate('sente')}
            {komadai('sente')}
          </div>
        </div>
        <div className="app__records">
          <RecordPanel
            title="棋譜"
            meta={`${kifu.length}手`}
            footer={
              <KifuExport
                disabled={kifu.length === 0}
                fileName={() => kifFileName(startedAtRef.current)}
                getKif={() =>
                  toKif({
                    moves: kifu.map((entry) => entry.move),
                    startedAt: startedAtRef.current,
                    players: kifPlayers(players),
                    result: result ?? undefined
                  })
                }
              />
            }
          >
            <MoveList entries={kifu.map((entry) => entry.notation)} status={status} />
          </RecordPanel>
          <RecordPanel
            title="対局履歴"
            meta={`${history.records.length}局`}
            collapsible={{ open: historyOpen, onToggle: () => setHistoryOverride(!historyOpen) }}
          >
            <HistoryPanel
              records={history.records}
              onRequestDelete={(record) => setConfirmation({ kind: 'delete', record })}
              onReplay={setReplayRecord}
              onRequestClearAll={() => setConfirmation({ kind: 'clear' })}
            />
          </RecordPanel>
        </div>
      </main>

      <NoticeToast
        notice={session.notice && forcedPromotionMessage(session.notice)}
        onDismiss={() => dispatch({ type: 'DISMISS_NOTICE' })}
      />

      <GameStartDialog
        open={startOpen}
        settings={settings}
        onStart={startGame}
        onCancel={() => setStartOpen(false)}
      />

      {pendingPromotion && promotingPiece && (
        <PromotionDialog
          open
          piece={promotingPiece}
          from={pendingPromotion.from}
          to={pendingPromotion.to}
          onChoose={(promote) => dispatch({ type: 'CHOOSE_PROMOTION', promote })}
        />
      )}

      {result && (
        <GameResultDialog
          open={resultOpen}
          winner={result.winner}
          endReason={result.endReason}
          players={players}
          totalMoves={kifu.length}
          elapsedSeconds={clock.elapsed}
          senteSeconds={clock.sente}
          goteSeconds={clock.gote}
          onViewBoard={() => setResultClosed(true)}
          onNewGame={newGame}
        />
      )}

      {replayRecord && (
        <ReplayDialog
          open
          record={replayRecord}
          onClose={() => setReplayRecord(null)}
          extraActions={
            <KifuExport
              fileName={kifFileName(replayRecord.startedAt)}
              getKif={() => recordKif(replayRecord)}
            />
          }
        />
      )}

      <ConfirmDialog
        {...confirmationText(confirmation, position.turn, history.records.length)}
        open={confirmation !== null}
        danger
        onConfirm={confirm}
        onCancel={closeConfirmation}
      />
    </div>
  )
}

function confirmationText(
  confirmation: Confirmation | null,
  turn: Player,
  recordCount: number
): { title: string; message: string; confirmLabel: string; cancelLabel?: string } {
  switch (confirmation?.kind) {
    case 'resign':
      return {
        title: `${playerName(turn)}が投了しますか？`,
        message: `投了すると${playerName(opponent(turn))}の勝ちで対局が終わり、結果が対局履歴に保存されます。`,
        confirmLabel: '投了する',
        cancelLabel: '対局を続ける'
      }
    case 'reset':
      return {
        title: '初めからやり直しますか？',
        message: 'いまの局面と棋譜は消え、初期配置に戻ります。この対局は履歴に残りません。',
        confirmLabel: 'やり直す'
      }
    case 'delete': {
      const { startedAt } = confirmation.record
      const { outcome, reason } = resultParts(confirmation.record)
      return {
        title: 'この対局を削除しますか？',
        message: `${formatRecordDate(startedAt)} の対局（${outcome}・${reason}）を履歴から削除します。統計も計算し直します。元に戻せません。`,
        confirmLabel: '削除する'
      }
    }
    case 'clear':
      return {
        title: '対局履歴をすべて削除しますか？',
        message: `${recordCount}局の記録と統計がすべて消えます。元に戻せません。`,
        confirmLabel: 'すべて削除する'
      }
    default:
      // ダイアログは閉じているので表示されない
      return { title: '', message: '', confirmLabel: '' }
  }
}

/** 対局履歴の 1 件を KIF にする（再生のダイアログから書き出す） */
function recordKif(record: GameRecord): string {
  const { entries } = replayMoveCodes(record.moves ?? [])
  return toKif({
    moves: entries.map((entry) => entry.move),
    startedAt: record.startedAt,
    endedAt: record.endedAt,
    players: record.players && kifPlayers(record.players),
    result: { winner: record.winner, endReason: record.endReason }
  })
}

/** KIF の対局者名。名前が空なら「先手」「後手」 */
function kifPlayers(names: GameSettings['players']): { sente: string; gote: string } {
  return { sente: displayName(names, 'sente'), gote: displayName(names, 'gote') }
}
