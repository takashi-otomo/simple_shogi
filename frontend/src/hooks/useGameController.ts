import {
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useReducer,
  useRef,
  useState
} from 'react'
import { awardGame, loadAchievements } from '../application/achievements'
import type { AppServices } from '../application/appServices'
import type { Cast } from '../domain/cpu/cast'
import { createGameSession, gameSessionReducer, type GameSession } from '../application/gameSession'
import { exportGameKif, exportRecordKif, type KifFile } from '../application/kifu/exportKif'
import { gameUsage, outcomeOf } from '../application/gameUsage'
import { recordFinishedGame } from '../application/recordFinishedGame'
import { soundForChange } from '../application/soundForChange'
import {
  awardStoryWin,
  beatenStory,
  beyondReward,
  loadStoryWins,
  newSteps,
  NO_REWARD,
  openStory,
  resetStoryWins,
  rewardOf,
  selectNextOpponent,
  settleCharacters,
  settleStory,
  type StoryReward
} from '../application/storyProgress'
import type { StoryBadges, StoryWins } from '../domain/record/storyProgress'
import { startGame } from '../application/startGame'
import {
  createBeyondOpponent,
  createCpuOpponent,
  createCpuWatch,
  createStoryOpponent,
  playerNamesOf
} from '../application/cpuOpponent'
import { reportWin, type CpuNotes, type StoryTicket } from '../application/online/storyProof'
import type { ClaimResult, StoryReferee } from '../application/ports/storyReferee'
import { isWatch, isWatchOver, settingsInPlay, type SessionCpu } from '../application/cpuWatch'
import { findBeyond, isLastOpponent, type Beyonds } from '../domain/record/beyond'
import type { Challenge } from '../domain/cpu/challenge'
import type { CpuOpponent } from '../domain/cpu/opponent'
import type { CpuCharacter, StoryId } from '../domain/cpu/character'
import { isLosingStreak } from '../domain/record/losingStreak'
import type { AchievementId, GameRecord } from '../domain/record/types'
import type { Game } from '../domain/game/game'
import type { RoomTerms } from '../application/online/protocol'
import type { Player } from '../domain/shogi/types'
import type { GameSettings, WatchSpeed } from '../domain/settings/types'
import { ARRIVAL_MS, prefersReducedMotion } from './useArrival'
import { useCpuTurn } from './useCpuTurn'
import { useGameClock } from './useGameClock'
import { useGameHistory } from './useGameHistory'
import { useSound } from './useSound'
import { useWatchPace } from './useWatchPace'

/** 始める前に決めておく、ストーリーの相手。もう勝った相手なら、確かめる勝ちがないので、券は要らない */
export interface PreparedStory {
  readonly cpu: CpuOpponent
  readonly ticket: StoryTicket | null
}

/** サーバーで勝ちを確かめる対局 */
interface GuardedGame {
  readonly character: CpuCharacter
  readonly challenge?: Challenge
  readonly ticket: StoryTicket
  readonly notes: CpuNotes
}

/** 対局の進行を React の状態につなぎ、終局の記録・時間切れ・音のユースケースを呼ぶ */
export function useGameController(
  services: AppServices,
  cast: Cast,
  initialSession?: GameSession,
  /** CPU の駒を動かして見せるか。見せるなら、駒音は着いたときに鳴らす */
  animatesMoves = false
) {
  const [session, dispatch] = useReducer(
    gameSessionReducer,
    initialSession,
    (initial) => initial ?? createGameSession()
  )
  const { game, cpu, cpuMove, usedUndo, online } = session
  const you = online?.you ?? null
  // 開始のダイアログで選ぶ設定（ブラウザに保存）と、いまの対局に使っている設定
  const [chosenSettings, setSettings] = useState<GameSettings>(() => services.settings.load())
  // 外したストーリーが選んであれば、替える。保存は変えず、戻したときに元の選択へ戻るようにする
  const settings = useMemo(() => settleStory(chosenSettings, cast), [chosenSettings, cast])
  const [gameSettings, setGameSettings] = useState<GameSettings>(settings)
  const players = useMemo(() => playerNamesOf(gameSettings, cpu), [gameSettings, cpu])
  // 観戦を打ち切ったら、時計も止める
  const status = isWatchOver(session) ? 'finished' : game.status
  const clock = useGameClock(status, game.position.turn, gameSettings.timeControl, online?.clock)
  const { add: addRecord, ...history } = useGameHistory(services.records)
  const { play: playSound, ...sound } = useSound(services.soundPlayer, services.soundSetting)

  // 達成の保存がまだ無ければ、最初の描画で履歴からさかのぼる（今の対局を足す前に）
  useState(() => loadAchievements(services))
  // ストーリーの進みは、達成から引き継ぐので、その後に読む
  const [wins, setWins] = useState(() => loadStoryWins(services))
  /** 縛りで勝った人物 */
  const [badges, setBadges] = useState(() => services.storyProgress.loadBadges())
  const { referee } = services
  /** ストーリーごとの、レベル 20 の先の相手 */
  const [beyonds, setBeyonds] = useState<Beyonds>(() => referee?.beyonds() ?? {})
  /** 使われ方として、もう送った（または開いたときに届いていた）進み */
  const reportedRef = useRef({ wins, badges })
  /** 保存が変わった後に、画面の進みをそろえる。新しい進みを返す */
  const reloadProgress = useCallback(() => {
    const newWins = loadStoryWins(services)
    const newBadges = services.storyProgress.loadBadges()
    const next = { wins: newWins, badges: newBadges }
    for (const step of newSteps(reportedRef.current, next, cast.stories)) {
      services.usage.report({ name: 'story_step', params: step })
    }
    reportedRef.current = next
    setWins(newWins)
    setBadges(newBadges)
    setBeyonds(services.referee?.beyonds() ?? {})
    return newWins
  }, [services, cast])
  /** 終わった対局の、新しい達成と次の相手 */
  const [reward, setReward] = useState<
    | (StoryReward & {
        game: Game
        earned: readonly AchievementId[]
        suggestsPractice: boolean
        /** サーバーでの確かめの様子。確かめない対局では省く */
        proof?: 'checking' | ClaimResult
      })
    | null
  >(null)
  const [guard, setGuard] = useState<GuardedGame | null>(null)

  /** この画面で始めたばかりの、CPU との対局の相手。途中の状態から表示した対局では名乗らない */
  const [intro, setIntro] = useState<CpuOpponent | null>(null)

  // 対局中の状態から始めた場合は、表示した時刻を開始時刻にする
  const [mountedAt] = useState(() => services.clock.now())
  const startedAtRef = useRef(mountedAt)

  // 前に送れなかった勝ちを送り直す
  useEffect(() => referee?.watch(reloadProgress), [referee, reloadProgress])

  /** 勝った後に、開始の画面で「次の相手」が選ばれているようにする */
  const chooseNext = (newWins: StoryWins) => {
    const changed = selectNextOpponent(settings, newWins, cast.stories)
    setSettings(changed)
    services.settings.save(changed)
  }

  /** 確かめ終わった勝ちを、進みと結果の画面に反映する */
  const settleClaim = useEffectEvent(
    (
      ended: Game,
      guarded: GuardedGame,
      before: { wins: StoryWins; badges: StoryBadges; beyonds: Beyonds },
      proof: ClaimResult
    ) => {
      const accepted = proof === 'accepted'
      const { character } = guarded
      const story = accepted
        ? {
            ...(character.guest ? NO_REWARD : rewardOf(guarded, before, cast.stories)),
            ...beyondReward(
              guarded,
              before.beyonds[character.story],
              referee?.beyonds()[character.story]
            )
          }
        : NO_REWARD
      setReward((current) => (current?.game === ended ? { ...current, ...story, proof } : current))
      const newWins = reloadProgress()
      if (accepted) chooseNext(newWins)
    }
  )
  const selectNext = useEffectEvent(chooseNext)

  // 終局した対局を 1 回だけ保存する（StrictMode で effect が 2 回走っても重複させない）
  const savedRef = useRef(false)
  useEffect(() => {
    if (game.status !== 'finished') {
      savedRef.current = false
      return
    }
    if (savedRef.current) return
    savedRef.current = true
    services.usage.report({
      name: 'game_end',
      params: {
        ...gameUsage(gameSettings, cpu, you),
        outcome: outcomeOf(cpu, game.result, you),
        reason: game.result.endReason,
        moves: game.kifu.length
      }
    })
    const record = recordFinishedGame(
      { records: { add: addRecord }, clock: services.clock },
      {
        game,
        clock,
        startedAt: startedAtRef.current,
        settings: { ...gameSettings, players },
        cpu,
        usedUndo
      }
    )
    if (!record?.cpu) return
    const others = services.records.load().filter(({ id }) => id !== record.id)
    const records = [record, ...others]
    const inStory = gameSettings.mode === 'story'
    const won = record.winner !== null && record.winner !== record.cpu.side
    const facesLast = !isWatch(cpu) && isLastOpponent(cpu?.character)
    // 最後の相手との引き分けは、連勝を保つために、勝ちと同じように届ける
    const claiming = (won || (facesLast && record.winner === null)) && referee ? guard : null
    const before = {
      beyonds: referee?.beyonds() ?? {},
      wins: loadStoryWins(services),
      badges: services.storyProgress.loadBadges()
    }
    const story = claiming
      ? { ...NO_REWARD, proof: 'checking' as const }
      : awardStoryWin(services.storyProgress, cpu, record.winner, cast.stories)
    const newWins = reloadProgress()
    const lost = facesLast && record.winner === record.cpu.side
    setReward({
      game,
      earned: awardGame(services.achievements, record),
      // まだだれにも勝っていなければ、対 CPU 戦は選べない
      suggestsPractice:
        isLosingStreak(records) &&
        beatenStory(gameSettings.story, newWins, cast.stories).members.length > 0,
      ...story,
      ...(lost && { streak: 0 })
    })
    if (claiming) {
      void referee
        ?.claim(claiming.character.story, claiming.ticket, reportWin(game, claiming.notes))
        .then((proof) => settleClaim(game, claiming, before, proof))
    } else if (inStory && won) selectNext(newWins)
  }, [
    game,
    clock,
    addRecord,
    services,
    gameSettings,
    players,
    cpu,
    you,
    usedUndo,
    cast,
    guard,
    referee,
    reloadProgress
  ])

  // 時間を使い切ったら終局する（対局中で手番の側のときしか受け付けないので、二度送っても結果は同じ）
  const { timedOut } = clock
  useEffect(() => {
    if (timedOut && game.status === 'playing') dispatch({ type: 'TIMEOUT', loser: timedOut })
  }, [timedOut, game.status])

  const { reset: resetPace, ...watch } = useWatchPace(game, settings.watch.speed)
  useCpuTurn(
    services.cpu,
    session,
    clock.limits,
    gameSettings.timeControl.counting,
    dispatch,
    isWatch(cpu) ? watch : undefined,
    guard && {
      seed: guard.ticket.seed,
      onAnswer: (ply, how) => guard.notes.set(ply, how)
    }
  )

  const lastGameRef = useRef(game)
  useEffect(() => {
    const kind = soundForChange(lastGameRef.current, game)
    lastGameRef.current = game
    if (!kind) return
    if (cpuMove && animatesMoves && !prefersReducedMotion()) {
      setTimeout(() => playSound(kind), ARRIVAL_MS)
    } else playSound(kind)
  }, [game, cpuMove, animatesMoves, playSound])

  /** この先の相手との対局は、もう勝った相手でも、いつもサーバーで確かめる */
  const prepareBeyond = async (
    person: CpuCharacter,
    settled: GameSettings,
    { begin, beyonds: latest }: StoryReferee
  ): Promise<PreparedStory> => {
    const cpu = createBeyondOpponent(person, settled, services.random)
    const { story, id } = person
    const { challenge } = cpu
    const ticket = await begin({
      story,
      character: id,
      cpuSide: cpu.side,
      ...(challenge && { challenge })
    })
    reloadProgress()
    // 始めるときに名乗る相手がいるので、届いたばかりの名前と文を使う
    const character = findBeyond(latest()[story], id) ?? person
    return {
      cpu: { ...cpu, character, side: ticket.cpuSide ?? cpu.side, style: ticket.style },
      ticket
    }
  }

  /**
   * サーバーで勝ちを確かめる対局なら、始める前に相手を決めて、券をもらう。要らなければ null。
   * もらえなければ、StoryError で失敗する
   */
  const prepareStory = (chosen: GameSettings): Promise<PreparedStory> | null => {
    const settled = settleCharacters(chosen, wins, badges, cast.stories, beyonds)
    if (!referee || settled.opponent !== 'cpu' || settled.mode !== 'story') return null
    const person = findBeyond(beyonds[settled.story], settled.cpu.character)
    if (person) return prepareBeyond(person, settled, referee)
    const story = openStory(settled.story, wins, cast.stories)
    const cpu = createStoryOpponent(story, settled, services.random)
    const { character, challenge } = cpu
    const done = challenge ? badges[settled.story]?.[challenge] : wins[settled.story]
    if (!character || done?.includes(character.id)) {
      return Promise.resolve({ cpu, ticket: null })
    }
    return referee
      .begin({
        story: settled.story,
        character: character.id,
        cpuSide: cpu.side,
        ...(challenge && { challenge })
      })
      .then((ticket) => ({ cpu: { ...cpu, style: ticket.style }, ticket }))
  }

  const start = useCallback(
    (chosen: GameSettings, prepared: PreparedStory | null = null) => {
      const character = prepared?.cpu.character
      setGuard(
        prepared?.ticket && character
          ? {
              character,
              challenge: prepared.cpu.challenge,
              ticket: prepared.ticket,
              notes: new Map()
            }
          : null
      )
      const started = startGame(
        services,
        settleCharacters(chosen, wins, badges, cast.stories, beyonds)
      )
      setSettings(started.settings)
      const storyCpu =
        started.settings.opponent === 'cpu' && started.settings.mode === 'story'
          ? (prepared?.cpu ??
            createStoryOpponent(
              openStory(started.settings.story, wins, cast.stories),
              started.settings,
              services.random
            ))
          : null
      const inPlay = settingsInPlay(started.settings, storyCpu?.level)
      setGameSettings(inPlay)
      startedAtRef.current = started.startedAt
      resetPace()
      const { opponent, handicap, cpu: cpuSettings } = inPlay
      const reportStart = (chosenCpu: SessionCpu) =>
        services.usage.report({ name: 'game_start', params: gameUsage(inPlay, chosenCpu) })
      if (opponent === 'watch') {
        const pair = createCpuWatch(
          beatenStory(inPlay.story, wins, cast.stories),
          inPlay.watch,
          services.random
        )
        reportStart(pair)
        dispatch({ type: 'START', cpu: pair })
        return
      }
      if (opponent !== 'cpu') {
        reportStart(null)
        dispatch({ type: 'START', handicap })
        return
      }
      const chosenCpu =
        storyCpu ??
        createCpuOpponent(
          beatenStory(inPlay.story, wins, cast.stories),
          { ...cpuSettings, character: cpuSettings.practice },
          services.random,
          handicap
        )
      reportStart(chosenCpu)
      setIntro(chosenCpu)
      dispatch({
        type: 'START',
        handicap,
        cpu: chosenCpu,
        furigoma:
          handicap === null &&
          (cpuSettings.side === 'random' ||
            chosenCpu.challenge !== undefined ||
            chosenCpu.character?.guest !== undefined)
      })
    },
    [services, wins, badges, beyonds, cast, resetPace]
  )

  /** オンラインの対局を始める。選んである設定は変えない */
  const startOnline = ({ terms, you }: { terms: RoomTerms; you: Player }) => {
    const inPlay: GameSettings = {
      ...settings,
      ...terms,
      opponent: 'human',
      players: { sente: '相手', gote: '相手', [you]: 'あなた' }
    }
    setGuard(null)
    setGameSettings(inPlay)
    startedAtRef.current = services.clock.now()
    services.usage.report({ name: 'game_start', params: gameUsage(inPlay, null, you) })
  }

  /** 終局の前に対局をやめるときに呼ぶ。対局中でなければ何もしない */
  const reportLeave = () => {
    if (status !== 'playing') return
    services.usage.report({
      name: 'game_leave',
      params: { ...gameUsage(gameSettings, cpu, you), moves: game.kifu.length }
    })
  }

  const resetStory = (story: StoryId) => {
    setWins(resetStoryWins(services.storyProgress, wins, story))
    setBadges(services.storyProgress.loadBadges())
    setBeyonds(referee?.beyonds() ?? {})
  }

  const changeSpeed = (speed: WatchSpeed) => {
    const changed = { ...settings, watch: { ...settings.watch, speed } }
    setSettings(changed)
    services.settings.save(changed)
  }

  const gameKif = (): KifFile =>
    exportGameKif({ game, startedAt: startedAtRef.current, players }, services.clock.now())
  const recordKif = (record: GameRecord): KifFile => exportRecordKif(record, services.clock.now())
  const copyKif = async ({ text }: KifFile) => services.clipboard.write(text)
  const saveKif = ({ fileName, text }: KifFile) => services.fileSaver.save(fileName, text)

  return {
    session,
    /** 画面に出す対局の状態。観戦を打ち切った後は、終局と同じに扱う */
    status,
    /** 始めの名乗りを出す相手。その対局が進行中でなければ null */
    intro: intro && intro === session.cpu && status === 'playing' ? intro : null,
    /** 観戦の操作（WatchControls に渡す）。観戦でなければ null */
    watch: isWatch(cpu)
      ? {
          paused: watch.paused,
          stepping: watch.stepping,
          onTogglePause: watch.togglePause,
          onStep: watch.step,
          speed: settings.watch.speed,
          onChangeSpeed: changeSpeed
        }
      : null,
    dispatch,
    prepareStory,
    start,
    startOnline,
    reportLeave,
    settings,
    /** ストーリーごとの、勝った人物 */
    wins,
    /** ストーリーごとの、縛りで勝った人物 */
    badges,
    beyonds,
    /** 1 つのストーリーの進行を消す */
    resetStory,
    players,
    clock,
    history,
    /** いまの対局が終わって得た達成と、次の相手 */
    reward: reward?.game === game ? reward : null,
    sound,
    playSound,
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
