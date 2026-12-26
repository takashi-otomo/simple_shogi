import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import type { AppServices } from '../application/appServices'
import { createGameSession, gameSessionReducer, type GameSession } from '../application/gameSession'
import { exportGameKif, exportRecordKif, type KifFile } from '../application/kifu/exportKif'
import { recordFinishedGame } from '../application/recordFinishedGame'
import { soundForChange } from '../application/soundForChange'
import { startGame } from '../application/startGame'
import { decideHumanSide, type SideChoice } from '../application/cpuOpponent'
import type { Thinking } from '../domain/cpu/chooseMove'
import type { GameRecord } from '../domain/record/types'
import type { GameSettings } from '../domain/settings/types'
import { opponent } from '../domain/shogi/pieces'
import { useCpuTurn } from './useCpuTurn'
import { useGameClock } from './useGameClock'
import { useGameHistory } from './useGameHistory'
import { useSound } from './useSound'

/** CPU と対局するときに選ぶこと */
export interface CpuChoice {
  humanSide: SideChoice
  thinking: Thinking
}

/** 対局の進行を React の状態につなぎ、終局の記録・時間切れ・音のユースケースを呼ぶ */
export function useGameController(services: AppServices, initialSession?: GameSession) {
  const [session, dispatch] = useReducer(
    gameSessionReducer,
    initialSession,
    (initial) => initial ?? createGameSession()
  )
  const { game } = session
  // 開始のダイアログで選ぶ設定（ブラウザに保存）と、いまの対局に使っている設定
  const [settings, setSettings] = useState<GameSettings>(() => services.settings.load())
  const [gameSettings, setGameSettings] = useState<GameSettings>(settings)
  const clock = useGameClock(game.status, game.position.turn, gameSettings.timeControl)
  const { add: addRecord, ...history } = useGameHistory(services.records)
  const { play: playSound, ...sound } = useSound(services.soundPlayer, services.soundSetting)

  // 対局中の状態から始めた場合は、表示した時刻を開始時刻にする
  const [mountedAt] = useState(() => services.clock.now())
  const startedAtRef = useRef(mountedAt)

  // 終局した対局を 1 回だけ保存する（StrictMode で effect が 2 回走っても重複させない）
  const savedRef = useRef(false)
  useEffect(() => {
    if (game.status !== 'finished') {
      savedRef.current = false
      return
    }
    if (savedRef.current) return
    savedRef.current = true
    recordFinishedGame(
      { records: { add: addRecord }, clock: services.clock },
      { game, clock, startedAt: startedAtRef.current, settings: gameSettings }
    )
  }, [game, clock, addRecord, services, gameSettings])

  // 時間を使い切ったら終局する（対局中で手番の側のときしか受け付けないので、二度送っても結果は同じ）
  const { timedOut } = clock
  useEffect(() => {
    if (timedOut && game.status === 'playing') dispatch({ type: 'TIMEOUT', loser: timedOut })
  }, [timedOut, game.status])

  useCpuTurn(services.cpu, session, dispatch)

  const lastGameRef = useRef(game)
  useEffect(() => {
    const kind = soundForChange(lastGameRef.current, game)
    lastGameRef.current = game
    if (kind) playSound(kind)
  }, [game, playSound])

  const start = useCallback(
    (chosen?: GameSettings, cpu?: CpuChoice) => {
      const started = startGame(services, { current: settings, chosen })
      setSettings(started.settings)
      setGameSettings(started.settings)
      startedAtRef.current = started.startedAt
      dispatch({
        type: 'START',
        cpu: cpu && {
          side: opponent(decideHumanSide(cpu.humanSide, services.random)),
          thinking: cpu.thinking
        }
      })
    },
    [services, settings]
  )

  const gameKif = (): KifFile =>
    exportGameKif(
      { game, startedAt: startedAtRef.current, players: gameSettings.players },
      services.clock.now()
    )
  const recordKif = (record: GameRecord): KifFile => exportRecordKif(record, services.clock.now())
  const copyKif = async ({ text }: KifFile) => services.clipboard.write(text)
  const saveKif = ({ fileName, text }: KifFile) => services.fileSaver.save(fileName, text)

  return {
    session,
    dispatch,
    start,
    settings,
    players: gameSettings.players,
    clock,
    history,
    sound,
    /** 棋譜のコピーと保存の操作（KifuExport に渡す） */
    gameKifOutput: {
      onCopy: async () => copyKif(gameKif()),
      onSave: () => saveKif(gameKif())
    },
    recordKifOutput: (record: GameRecord) => ({
      onCopy: async () => copyKif(recordKif(record)),
      onSave: () => saveKif(recordKif(record))
    })
  }
}
