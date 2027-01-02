import { useEffect, useMemo, useRef, useState } from 'react'
import type { AppServices } from './application/appServices'
import { isCpuTurn } from './application/cpuOpponent'
import { cpuOf, isWatch } from './application/cpuWatch'
import { canUndo, type GameSession } from './application/gameSession'
import { AchievementsButton } from './components/AchievementsButton'
import { AppHeader, type AppMode } from './components/AppHeader'
import { AppMenu } from './components/AppMenu'
import { Board } from './components/Board'
import { ConfirmDialog } from './components/ConfirmDialog'
import { BattleCutIn } from './components/BattleCutIn'
import { CpuAvatar } from './components/CpuAvatar'
import { CpuCutIn } from './components/CpuCutIn'
import { OpenedEntrance } from './components/OpenedEntrance'
import { DragPiece } from './components/DragPiece'
import { GameResultDialog } from './components/GameResultDialog'
import { masterLevels, wornBy } from './domain/record/storyProgress'
import { GameResultExtra } from './components/GameResultExtra'
import { GameStartDialog, type Way } from './components/GameStartDialog'
import { HistoryPanel } from './components/HistoryPanel'
import { KifuExport } from './components/KifuExport'
import { ReleaseNotesDialog } from './components/ReleaseNotesDialog'
import { ReplayDialog } from './components/ReplayDialog'
import { RecordPanel } from './components/RecordPanel'
import { InboxDialog } from './components/InboxDialog'
import { Komadai } from './components/Komadai'
import { LinkMark } from './components/LinkMark'
import { ModePicker } from './components/ModePicker'
import { MoveList } from './components/MoveList'
import { NoticeToast } from './components/NoticeToast'
import { InvitationDialog, SearchDialog, WaitingDialog } from './components/OnlineDialogs'
import { LinkLost, PeerLost } from './components/OnlineStatus'
import { PlayerPlate } from './components/PlayerPlate'
import { PromotionDialog } from './components/PromotionDialog'
import { RecordDialog } from './components/RecordDialog'
import { TsumeScreen } from './components/TsumeScreen'
import { TurnIndicator } from './components/TurnIndicator'
import { WatchControls } from './components/WatchControls'
import { pieceAt } from './domain/shogi/board'
import { opponent } from './domain/shogi/pieces'
import type { CpuCharacter, StoryId } from './domain/cpu/character'
import { playModeOf, withPlayMode, type PlayMode } from './domain/settings/playMode'
import { displayName, switchStory } from './domain/settings/settings'
import { findKing } from './domain/shogi/rules'
import type { GameRecord } from './domain/record/types'
import type { GameSettings } from './domain/settings/types'
import type { GameStatus } from './domain/game/types'
import type { HandPieceType, Player, Square } from './domain/shogi/types'
import { GuideDialog } from './guide/GuideDialog'
import { arrivedHelpers } from './guide/helper/rewards'
import { ARRIVAL_MS, useArrival } from './hooks/useArrival'
import { useClockSound } from './hooks/useClockSound'
import { useCompactLayout } from './hooks/useCompactLayout'
import { useFullscreen } from './hooks/useFullscreen'
import { usePieceDrag } from './hooks/usePieceDrag'
import { useFlip, useLatestMove } from './hooks/useFlip'
import { StoryError, type StoryProblem } from './application/ports/storyReferee'
import { useGameController, type PreparedStory } from './hooks/useGameController'
import { useAchieved } from './hooks/useAchieved'
import { useInbox } from './hooks/useInbox'
import { useBulletin } from './hooks/useBulletin'
import { useOnlineGame } from './hooks/useOnlineGame'
import { useResultReveal } from './hooks/useResultReveal'
import { confirmationText, type Confirmation } from './presentation/confirmationText'
import { cpuPlateName } from './presentation/cpuCharacters'
import { noticeMessage } from './presentation/notices'
import { nextGameText, type Outcome } from './presentation/beyondText'
import { unlocksOf } from './domain/record/unlocks'
import { WINS_NEEDED } from './domain/record/beyond'
import { boardDrag, pieceFrom } from './presentation/drag'
import { PLAY_MODE_NAMES } from './presentation/playModeText'
import { turnIndicator } from './presentation/turnIndicator'
import { TermsDialog } from './components/TermsDialog'
import { releaseId, type InboxItem } from './presentation/inboxText'
import { RELEASES } from './presentation/releaseNotes'
import { TERMS_VERSION, termsChangesSince } from './presentation/terms'
import './App.css'
import './App.compact.css'
import './App.compact.tsume.css'

const NO_ENTRY = { busy: false, problem: null }

export interface AppProps {
  services: AppServices
  /** テスト用の開始状態。省略時は対局前の初期局面 */
  initialSession?: GameSession
}

export function App({ services: given, initialSession }: AppProps) {
  const { achieved, achievements } = useAchieved(given.achievements)
  const services = useMemo(() => ({ ...given, achievements }), [given, achievements])
  const [animatesMoves, setAnimatesMoves] = useState(() => services.moveAnimation.load())
  /** 始めるまでの画面。mode は遊び方を選ぶ画面、ほかはその遊び方の設定。null なら閉じている */
  const [startStep, setStartStep] = useState<'mode' | PlayMode | null>(
    initialSession && initialSession.game.status !== 'idle' ? null : 'mode'
  )
  /** 通知の一覧か、リリースノート */
  const [inboxView, setInboxView] = useState<'list' | 'releases' | null>(null)
  const { notices, closed, cast, castKey } = useBulletin(
    services.notices,
    startStep !== null || inboxView === 'list',
    services.stories
  )
  const {
    session,
    status,
    intro,
    watch,
    dispatch,
    prepareStory,
    start,
    startOnline,
    reportLeave,
    settings,
    wins,
    badges,
    beyonds,
    resetStory,
    players,
    clock,
    history,
    reward,
    sound,
    playSound,
    ...kif
  } = useGameController(services, cast, initialSession, animatesMoves)
  const unlocks = useMemo(
    () => unlocksOf(cast, { wins, badges, beyonds }),
    [cast, wins, badges, beyonds]
  )
  const arrived = useMemo(
    () =>
      arrivedHelpers(achieved).map(({ id, name }) => ({ id: `helper:${id}`, name, helper: id })),
    [achieved]
  )
  const arrivals = useMemo(
    () => [...unlocks, ...arrived.map(({ id, name }) => ({ id, name, kind: 'helper' as const }))],
    [unlocks, arrived]
  )
  const inbox = useInbox(services.inbox, services.clock, {
    unlocks: arrivals,
    newcomer:
      history.records.length === 0 && Object.values(wins).every((beaten) => beaten.length === 0)
  })
  const { arrival, areaRef } = useArrival(session.cpuMove, animatesMoves)
  const { game, selection, pendingPromotion } = session
  const { position, inCheck, kifu, handicap } = game
  const latest = useLatestMove(kifu)
  const flip = useFlip(latest, animatesMoves, latest === session.cpuMove ? ARRIVAL_MS : 0)
  const you = session.online?.you ?? null
  // 盤の手前に置く側。CPU とオンラインの対局では自分の側、1 台を 2 人で使う対局と観戦では先手
  const viewer =
    you ?? (session.cpu && !isWatch(session.cpu) ? opponent(session.cpu.side) : 'sente')
  const result = game.status === 'finished' ? game.result : null

  const [resultClosed, setResultClosed] = useState(false)
  /** 設定の画面を、相手の一覧から始めるか */
  const [picksOpponent, setPicksOpponent] = useState(false)
  /** 通知から開いたときの、設定の画面で選んでおくストーリー */
  const [storyToOpen, setStoryToOpen] = useState<StoryId | null>(null)
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null)
  const [guideOpen, setGuideOpen] = useState(false)
  /** 前に読んだ規約の版。いまの版でなければ、先に読んでもらう */
  const [readTerms, setReadTerms] = useState(() =>
    services.terms ? services.terms.load() : TERMS_VERSION
  )
  const agreeToTerms = () => {
    services.terms?.save(TERMS_VERSION)
    setReadTerms(TERMS_VERSION)
  }
  const [showAttacks, setShowAttacks] = useState(() => services.attackDisplay.load())
  const [mode, setMode] = useState<AppMode>('game')
  const [replayRecord, setReplayRecord] = useState<GameRecord | null>(null)
  const [findsKeyMove, setFindsKeyMove] = useState(false)
  // スマホでは、棋譜と対局履歴をページに置かず、「メニュー」から開く（#213）
  const compact = useCompactLayout()
  const fullscreen = useFullscreen()
  const online = useOnlineGame({
    rooms: services.online,
    session,
    dispatch,
    onStart: (begun) => {
      setResultClosed(false)
      setStartStep(null)
      setMode('game')
      startOnline(begun)
    }
  })
  /** オンラインの対局が始まる前の画面を出しているか */
  const entering =
    online.waiting !== null || online.invitation !== null || online.searchSince !== null
  /** 対人戦の設定を開いたときに、選んでおく指し方 */
  const [way, setWay] = useState<Way>('here')
  /** 自分の通信が切れていて、指せない */
  const cutOff = online.playing && (online.link === 'lost' || online.stopped !== null)
  const [sheet, setSheet] = useState<'menu' | 'kifu' | 'history' | null>(null)
  const closeSheet = () => setSheet(null)
  const [headerSlot, setHeaderSlot] = useState<HTMLElement | null>(null)
  useClockSound(session, clock.limits, playSound, replayRecord === null)
  // 対局履歴の開け閉め。対局中は最初は閉じ、対局前と終局後は開く（#102 の決定）。
  // 利用者が選んだ開き方は、その状態のあいだだけ守り、状態が変わると決まりの開き方に戻す
  const [historyChoice, setHistoryChoice] = useState<{ status: GameStatus; open: boolean } | null>(
    null
  )
  const historyOpen = historyChoice?.status === status ? historyChoice.open : status !== 'playing'
  const setHistoryOverride = (open: boolean) => setHistoryChoice({ status, open })

  // 終わったばかりの対局の記録。観戦は残さない。1 手も指していなければ、見返す手がない
  const finishedRecord = result && !watch && kifu.length > 0 ? history.records[0] : undefined
  const resultOpen = useResultReveal(resultClosed ? null : result, arrival !== null, animatesMoves)
  const dialogOpen =
    startStep !== null ||
    resultOpen ||
    confirmation !== null ||
    pendingPromotion !== null ||
    sheet !== null ||
    replayRecord !== null ||
    inboxView !== null ||
    entering

  useEffect(() => {
    if (dialogOpen) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      // 「遊び方」のダイアログが出ているときは、ダイアログを閉じる操作にだけ使う
      if (document.querySelector('[role="dialog"]')) return
      dispatch({ type: 'CLEAR_SELECTION' })
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [dialogOpen, dispatch])

  const beginGame = (chosen: GameSettings, prepared?: PreparedStory) => {
    clearGame()
    setStartStep(null)
    setMode('game')
    start(chosen, prepared)
  }

  /** ストーリーの対局の券をもらっている間と、もらえなかった理由 */
  const [entry, setEntry] = useState<{ busy: boolean; problem: StoryProblem | null }>(NO_ENTRY)
  /** 待っている間にやめたら、後から届いた券で始めないようにする */
  const entryRef = useRef(0)
  const cancelEntry = () => {
    entryRef.current += 1
    setEntry(NO_ENTRY)
  }

  const startGame = (chosen: GameSettings) => {
    if (entry.busy) return
    const preparing = prepareStory(chosen)
    if (!preparing) return beginGame(chosen)
    cancelEntry()
    const turn = entryRef.current
    setEntry({ busy: true, problem: null })
    preparing.then(
      (prepared) => {
        if (turn !== entryRef.current) return
        setEntry(NO_ENTRY)
        beginGame(chosen, prepared)
      },
      (error: unknown) => {
        if (turn !== entryRef.current) return
        setEntry({
          busy: false,
          problem: error instanceof StoryError ? error.problem : 'unreachable'
        })
        // 結果の画面から始めたときは、設定の画面を開いて理由を出す
        setStartStep('story')
      }
    )
  }

  /** 別の対局に移る前に、いまの対局をやめる */
  const quitGame = () => {
    reportLeave()
    online.leave()
  }

  /** 相手を待つ間に、前の対局が裏で進まないようにする */
  const clearGame = () => {
    quitGame()
    dispatch({ type: 'RESET' })
    setResultClosed(false)
  }

  /** 終えた対局と同じ遊び方で、設定から始める */
  const newGame = () => {
    clearGame()
    setStoryToOpen(null)
    setPicksOpponent(false)
    setStartStep(you ? 'human' : playModeOf(settings))
  }

  /** 次の対局の始め方を選ぶ。終えた対局があれば、同じ遊び方から */
  const openStart = () => (status === 'finished' ? newGame() : setStartStep('mode'))

  /** 縛りで勝った後に、同じ縛りで挑む次の相手を選ぶ */
  const chooseNext = () => {
    newGame()
    setPicksOpponent(true)
  }

  /** 開いた相手と、同じ手番の決め方・持ち時間で、すぐに対局を始める */
  const startNext = ({ id }: CpuCharacter) => {
    startGame({ ...settings, challenge: null, cpu: { ...settings.cpu, character: id } })
  }

  const outcome: Outcome =
    !result || result.winner === null ? 'draw' : result.winner === viewer ? 'win' : 'lose'

  /** 負けた CPU の相手。勝ち・引き分け・観戦・人どうしでは無い */
  const lostTo =
    session.cpu && !isWatch(session.cpu) && result?.winner === session.cpu.side
      ? session.cpu.character
      : null

  /** 負けた相手と、同じ条件で、すぐに対局を始める。「おまかせ」で決まった相手も、替えない */
  const rematch = ({ id }: CpuCharacter) => {
    const chosen = settings.mode === 'story' ? { character: id } : { practice: id }
    startGame({ ...settings, cpu: { ...settings.cpu, ...chosen } })
  }

  /** この先の相手が現れたときと、最後の相手と指した後の、主なボタン。next がなければ、対局を振り返る */
  const onwardOf = (): { label: string; next?: CpuCharacter } | undefined => {
    if (reward?.appeared) return { label: 'この先の相手に挑む', next: reward.appeared }
    const streak = reward?.streak ?? null
    const last = session.cpu && !isWatch(session.cpu) ? session.cpu.character : null
    if (streak === null || !last) return undefined
    return outcome === 'win' && streak >= WINS_NEEDED
      ? finishedRecord && { label: '対局を振り返る' }
      : { label: nextGameText(streak, outcome), next: last }
  }
  const onward = onwardOf()
  const goOnward = () => {
    if (onward?.next) return startNext(onward.next)
    setResultClosed(true)
    if (finishedRecord) openReplay(finishedRecord)
  }

  /** 対局中なら、終えてよいかを確かめてから進む */
  const leaveGame = (name: string, next: () => void) => {
    if (status === 'playing' && mode === 'game') {
      setConfirmation({ kind: 'switch', name, start: next })
    } else next()
  }

  /** 遊び方を選んだとき。詰将棋は、設定を選ばずに画面を替える */
  const choosePlay = (play: PlayMode | 'tsume') => {
    setPicksOpponent(false)
    setStoryToOpen(null)
    services.usage.report({ name: 'mode_select', params: { play_mode: play } })
    if (play !== 'tsume') return setStartStep(play)
    if (mode === 'tsume') return setStartStep(null)
    leaveGame(PLAY_MODE_NAMES.tsume, () => {
      clearGame()
      setStartStep(null)
      setMode('tsume')
    })
  }

  const toggleAttacks = () => {
    services.attackDisplay.save(!showAttacks)
    setShowAttacks(!showAttacks)
  }

  const toggleAnimation = () => {
    services.moveAnimation.save(!animatesMoves)
    setAnimatesMoves(!animatesMoves)
  }

  const openGuide = () => {
    services.usage.report({ name: 'guide_open', params: {} })
    setGuideOpen(true)
  }

  const openReleases = () => {
    inbox.read(releaseId(RELEASES[0]))
    setInboxView('releases')
  }

  /** 通知を押したら、その 1 件を読んだことにして、知らせた物を開く */
  const openInboxItem = ({ id, opens }: InboxItem) => {
    if (opens === 'releases') return openReleases()
    inbox.read(id)
    setInboxView(null)
    if (opens === 'guide') {
      // 現れた案内役に、そのまま会えるようにする
      const helper = arrived.find((each) => each.id === id)?.helper
      if (helper) services.guideHelper.save(helper)
      services.guideHelper.saveResting(false)
      setStartStep(null)
      return openGuide()
    }
    setPicksOpponent(false)
    setStoryToOpen(opens.story)
    setStartStep('story')
  }

  const openReplay = (record: GameRecord) => {
    services.usage.report({ name: 'replay_open', params: {} })
    setReplayRecord(record)
  }

  const closeConfirmation = () => setConfirmation(null)

  const confirm = () => {
    if (confirmation?.kind === 'resign') {
      if (you) online.resign()
      else dispatch({ type: 'RESIGN' })
    }
    if (confirmation?.kind === 'reset') newGame()
    if (confirmation?.kind === 'delete') history.remove(confirmation.record.id)
    if (confirmation?.kind === 'clear') history.clear()
    if (confirmation?.kind === 'switch') confirmation.start()
    closeConfirmation()
  }

  // 人に負けた相手。結果の手前で、立ち去る姿を見せる
  const beaten = result && result.winner === viewer ? cpuOf(session.cpu, opponent(viewer)) : null
  const leaving = beaten?.character ?? null
  const challenger = session.cpu && !isWatch(session.cpu) ? session.cpu.character : null
  const earnedBadge =
    reward?.badge && challenger
      ? {
          character: challenger,
          challenge: reward.badge,
          teases: !beyonds[challenger.story],
          ...(challenger.guest
            ? {
                worn: wornBy(beyonds[challenger.story]?.record.badges ?? {}, challenger.id)
              }
            : {
                worn: wornBy(badges[challenger.story] ?? {}, challenger.id),
                levels: masterLevels(cast.stories[challenger.story], badges[challenger.story] ?? {})
              })
        }
      : null
  const showCheck = inCheck && (status === 'playing' || result?.endReason === 'checkmate')
  const promotingPiece = pendingPromotion && pieceAt(position.board, pendingPromotion.from)

  const selectSquare = (square: Square) => {
    if (cutOff) return
    online.noteTap({ square })
    dispatch({ type: 'SELECT_SQUARE', square })
  }

  const selectHand = (pieceType: HandPieceType) => {
    online.noteTap({ hand: pieceType })
    dispatch({ type: 'SELECT_HAND', pieceType })
  }

  /** いま、この画面で指せる */
  const playable =
    status === 'playing' &&
    !pendingPromotion &&
    !isWatch(session.cpu) &&
    !isCpuTurn(session) &&
    !cutOff &&
    (!you || you === position.turn)

  const { drag, areaProps, pieceRef } = usePieceDrag({
    selected: selection,
    targets: session.legalTargets,
    enabled: playable,
    choosing: pendingPromotion !== null,
    animates: animatesMoves,
    onGrab: (source) =>
      source.kind === 'square' ? selectSquare(source.square) : selectHand(source.pieceType),
    onDrop: selectSquare,
    onCancel: () => dispatch({ type: 'CLEAR_SELECTION' })
  })
  const draggedPiece = drag && pieceFrom(position, drag.source)

  const komadai = (owner: Player) => (
    <Komadai
      owner={owner}
      handicap={handicap}
      hand={position.hands[owner]}
      viewer={viewer}
      selectedType={
        position.turn === owner && selection?.kind === 'hand' ? selection.pieceType : null
      }
      selectable={playable && position.turn === owner}
      draggedType={
        position.turn === owner && drag?.source.kind === 'hand' ? drag.source.pieceType : null
      }
      onSelect={selectHand}
    />
  )

  const plate = (owner: Player) => {
    const cpu = cpuOf(session.cpu, owner)
    return (
      <PlayerPlate
        owner={owner}
        active={status === 'playing' && position.turn === owner}
        totalSeconds={clock[owner]}
        thinkSeconds={clock.currentThink}
        name={cpu ? cpuPlateName(cpu) : displayName(players, owner, handicap)}
        avatar={
          cpu?.character && <CpuAvatar character={cpu.character} mood={session.battle.mood} />
        }
        limit={clock.limits?.[owner] ?? null}
        connection={
          online.playing &&
          (owner === you ? (
            <LinkMark state={cutOff ? 'lost' : online.link} />
          ) : (
            online.peerOfflineSince !== null && (
              <span className="player-plate__offline">通信切れ</span>
            )
          ))
        }
      />
    )
  }

  const band = (owner: Player) => (
    <div className={`player-band player-band--${owner}`}>
      {plate(owner)}
      {komadai(owner)}
    </div>
  )

  // オンラインの対局は、ひとりではやり直せない
  const askReset = online.playing ? undefined : () => setConfirmation({ kind: 'reset' })

  const moveList = (
    <MoveList entries={kifu.map((entry) => entry.notation)} status={status} handicap={handicap} />
  )
  const kifuExport = <KifuExport disabled={kifu.length === 0} {...kif.gameKifOutput} />
  const historyPanel = (
    <HistoryPanel
      records={history.records}
      onRequestDelete={(record) => setConfirmation({ kind: 'delete', record })}
      onReplay={openReplay}
      onRequestClearAll={() => setConfirmation({ kind: 'clear' })}
      onStartFirst={
        status === 'playing'
          ? undefined
          : () => {
              setSheet(null)
              openStart()
            }
      }
      extraActions={<AchievementsButton repository={services.achievements} />}
    />
  )

  return (
    <div className="app" data-mode={mode} data-animates={animatesMoves}>
      <AppHeader
        mode={mode}
        modeName={
          PLAY_MODE_NAMES[mode === 'tsume' ? 'tsume' : you ? 'human' : playModeOf(settings)]
        }
        onOpenModes={() => setStartStep('mode')}
        status={status}
        elapsedSeconds={clock.elapsed}
        canUndo={canUndo(session)}
        onStart={openStart}
        onUndo={() => dispatch({ type: 'UNDO' })}
        onResign={() => setConfirmation({ kind: 'resign' })}
        onEndWatch={watch && status === 'playing' ? newGame : undefined}
        onReset={askReset}
        soundEnabled={sound.enabled}
        onToggleSound={() => sound.setEnabled(!sound.enabled)}
        showAttacks={showAttacks}
        onToggleAttacks={toggleAttacks}
        animatesMoves={animatesMoves}
        onToggleAnimation={toggleAnimation}
        onOpenGuide={openGuide}
        onOpenInbox={() => setInboxView('list')}
        unread={inbox.unread}
        onOpenMenu={compact ? () => setSheet('menu') : undefined}
        slotRef={setHeaderSlot}
      />
      <GuideDialog
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        animates={animatesMoves}
        sendsUsage={services.usage.enabled}
        playsOnline={services.online !== null}
        helperSetting={services.guideHelper}
        achieved={achieved}
        people={{
          story: cast.stories[settings.story],
          beaten: wins[settings.story] ?? [],
          beyond: beyonds[settings.story]
        }}
      />

      {mode === 'tsume' ? (
        <TsumeScreen
          clock={services.clock}
          bestTimeRepository={services.tsumeBestTimes}
          achievementRepository={services.achievements}
          usage={services.usage}
          tally={services.tsumeTally}
          showAttacks={showAttacks}
          animatesMoves={animatesMoves}
          compact={compact}
          headerSlot={headerSlot}
        />
      ) : (
        <main className="app__main">
          {/* 中央に対局の列（相手の帯・状態の行・盤・手前の側の帯）、右に記録の列（リデザイン #99、デザイン CX-008） */}
          <div
            className="app__game"
            ref={areaRef}
            data-cut-off={cutOff || undefined}
            {...areaProps}
          >
            {band(opponent(viewer))}
            <div className="app__status">
              {cutOff ? (
                <LinkLost stopped={online.stopped} />
              ) : online.peerOfflineSince !== null && online.peerTurnSince !== null ? (
                <PeerLost
                  since={online.peerOfflineSince}
                  turnSince={online.peerTurnSince}
                  onClaim={online.claim}
                />
              ) : (
                <TurnIndicator {...turnIndicator(game, session.cpu, session.online)} />
              )}
              {watch && status === 'playing' && <WatchControls {...watch} />}
            </div>
            <div className="app__board">
              <Board
                board={position.board}
                selected={selection?.kind === 'square' ? selection.square : null}
                targets={session.legalTargets}
                checkSquare={showCheck ? findKing(position.board, position.turn) : null}
                arrival={arrival}
                flip={flip}
                lastMove={kifu.at(-1)?.move}
                flashesCheck={animatesMoves}
                showAttacks={showAttacks}
                viewer={viewer}
                handicap={handicap}
                grabbable={playable ? position.turn : null}
                drag={drag && boardDrag(drag)}
                onSquareClick={selectSquare}
              />
              {drag && draggedPiece && (
                <DragPiece ref={pieceRef} drag={drag} piece={draggedPiece} viewer={viewer} />
              )}
              <CpuCutIn cpu={intro} enabled={animatesMoves} playSound={playSound} />
              <BattleCutIn
                character={cpuOf(session.cpu, opponent(viewer))?.character}
                cue={session.battle.cue}
                enabled={animatesMoves}
              />
            </div>
            {band(viewer)}
          </div>
          {!compact && (
            <div className="app__records">
              <RecordPanel title="棋譜" meta={`${kifu.length}手`} footer={kifuExport}>
                {moveList}
              </RecordPanel>
              <RecordPanel
                title="対局履歴"
                meta={`${history.records.length}局`}
                collapsible={{
                  open: historyOpen,
                  onToggle: () => setHistoryOverride(!historyOpen)
                }}
              >
                {historyPanel}
              </RecordPanel>
            </div>
          )}
        </main>
      )}

      <NoticeToast
        notice={session.notice && noticeMessage(session.notice)}
        onDismiss={() => dispatch({ type: 'DISMISS_NOTICE' })}
      />

      {/* 対局の終わりや確認のダイアログが、これらより手前に出る順に置く */}
      <AppMenu
        open={sheet === 'menu'}
        mode={mode}
        showAttacks={showAttacks}
        animatesMoves={animatesMoves}
        soundEnabled={sound.enabled}
        fullscreen={fullscreen}
        onClose={closeSheet}
        onReset={askReset}
        onOpenKifu={() => setSheet('kifu')}
        onOpenHistory={() => setSheet('history')}
        onToggleAttacks={toggleAttacks}
        onToggleAnimation={toggleAnimation}
        onToggleSound={() => sound.setEnabled(!sound.enabled)}
        onOpenGuide={openGuide}
        onOpenInbox={() => setInboxView('list')}
        unread={inbox.unread}
      />
      <RecordDialog open={sheet === 'kifu'} title="棋譜" onClose={closeSheet}>
        {moveList}
        {kifuExport}
      </RecordDialog>
      <RecordDialog open={sheet === 'history'} title="対局履歴" onClose={closeSheet}>
        {historyPanel}
      </RecordDialog>

      <ModePicker
        open={startStep === 'mode' && !entering}
        story={cast.stories[settings.story]}
        beaten={wins[settings.story] ?? []}
        playsOnline={services.online !== null}
        notices={notices}
        onOpenInbox={inbox.unread ? () => setInboxView('list') : undefined}
        onSelect={choosePlay}
        onClose={() => setStartStep(null)}
      />
      {startStep !== null && startStep !== 'mode' && !entering && (
        <GameStartDialog
          // 外すものが変わったら、選び直してもらう
          key={startStep + castKey + (storyToOpen ?? '')}
          open
          settings={withPlayMode(
            storyToOpen ? switchStory(settings, storyToOpen) : settings,
            startStep
          )}
          wins={wins}
          badges={badges}
          beyonds={beyonds}
          picksOpponent={picksOpponent}
          cast={cast}
          onStart={(chosen) => leaveGame(PLAY_MODE_NAMES[startStep], () => startGame(chosen))}
          onResetStory={(story) => {
            resetStory(story)
            inbox.forget(story)
          }}
          onBack={() => {
            cancelEntry()
            setStartStep('mode')
          }}
          entry={services.referee ? entry : undefined}
          onChooseStory={() => setStartStep('story')}
          invite={
            online.available
              ? {
                  closed,
                  busy: online.busy,
                  problem: online.problem,
                  searchProblem: online.searchProblem,
                  way,
                  onInvite: (terms, side) =>
                    leaveGame(PLAY_MODE_NAMES.human, () => {
                      clearGame()
                      void online.invite(terms, side)
                    }),
                  onSearch: () =>
                    leaveGame(PLAY_MODE_NAMES.human, () => {
                      clearGame()
                      // やめたときに、同じ指し方を選んだ設定へ戻す
                      setWay('search')
                      online.search()
                    }),
                  onChange: online.clearProblem
                }
              : undefined
          }
        />
      )}
      {online.searchSince !== null && (
        <SearchDialog
          since={online.searchSince}
          link={online.link}
          onCancel={online.stopSearch}
          onPlayCpu={() => {
            online.stopSearch()
            setStartStep('cpu')
          }}
          onInvite={() => {
            online.stopSearch()
            setWay('invite')
          }}
        />
      )}
      {online.waiting && (
        <WaitingDialog
          invites={online.waiting.invites}
          invitationLink={online.waiting.link}
          link={online.link}
          stopped={online.stopped}
          sender={services.invitations}
          onCopy={services.clipboard.write}
          onCancel={online.leave}
        />
      )}
      {online.invitation && (
        <InvitationDialog
          invitation={online.invitation}
          busy={online.busy}
          onAccept={() => {
            clearGame()
            void online.accept()
          }}
          onRetry={online.retry}
          onDecline={online.decline}
        />
      )}

      {pendingPromotion && promotingPiece && (
        <PromotionDialog
          open
          piece={promotingPiece}
          from={pendingPromotion.from}
          to={pendingPromotion.to}
          viewer={viewer}
          onChoose={(promote) => dispatch({ type: 'CHOOSE_PROMOTION', promote })}
        />
      )}

      {result && (
        <GameResultDialog
          open={resultOpen}
          winner={result.winner}
          endReason={result.endReason}
          players={players}
          handicap={handicap}
          cpu={session.cpu}
          you={you}
          typesComment={animatesMoves}
          extra={
            reward && <GameResultExtra {...reward} outcome={outcome} earnedBadge={earnedBadge} />
          }
          onChooseNext={earnedBadge ? chooseNext : undefined}
          next={reward?.opened ?? null}
          onStartNext={startNext}
          onward={onward?.label}
          onOnward={goOnward}
          onRematch={lostTo ? () => rematch(lostTo) : undefined}
          totalMoves={kifu.length}
          elapsedSeconds={clock.elapsed}
          senteSeconds={clock.sente}
          goteSeconds={clock.gote}
          onViewBoard={() => setResultClosed(true)}
          onViewKeyMove={
            finishedRecord &&
            (() => {
              setResultClosed(true)
              setFindsKeyMove(true)
              openReplay(finishedRecord)
            })
          }
          onNewGame={newGame}
        />
      )}

      {resultOpen && reward && (leaving || reward.opened) && (
        <OpenedEntrance
          leaving={leaving}
          opened={reward.opened}
          enabled={animatesMoves}
          random={services.random}
        />
      )}

      {replayRecord && (
        <ReplayDialog
          open
          record={replayRecord}
          viewer={replayRecord.cpu && opponent(replayRecord.cpu.side)}
          animatesMoves={animatesMoves}
          onClose={() => {
            setReplayRecord(null)
            setFindsKeyMove(false)
          }}
          findsKeyMove={findsKeyMove}
          analyst={services.analyst}
          onAnalyzed={(analysis) => {
            const analyzed = { ...replayRecord, analysis }
            history.update(analyzed)
            setReplayRecord(analyzed)
          }}
          extraActions={<KifuExport {...kif.recordKifOutput(replayRecord)} />}
        />
      )}

      <ConfirmDialog
        {...confirmationText(
          confirmation,
          session.cpu ? viewer : position.turn,
          history.records.length,
          handicap,
          online.playing
        )}
        open={confirmation !== null}
        danger
        onConfirm={confirm}
        onCancel={closeConfirmation}
      />

      <InboxDialog
        open={inboxView === 'list'}
        items={inbox.items}
        notices={notices}
        onOpenReleases={openReleases}
        onSelect={openInboxItem}
        onReadAll={() => inbox.read()}
        onClose={() => setInboxView(null)}
      />
      <ReleaseNotesDialog
        open={inboxView === 'releases'}
        onBack={() => setInboxView('list')}
        onClose={() => setInboxView(null)}
      />

      {/* いちばん手前に出す。続きから指しているオンラインの対局は時計が進むので、終わるまで待つ */}
      {readTerms !== TERMS_VERSION && !online.playing && (
        <TermsDialog
          updated={readTerms !== null}
          changes={termsChangesSince(readTerms)}
          sendsUsage={services.usage.enabled}
          playsOnline={services.online !== null}
          onAgree={agreeToTerms}
        />
      )}
    </div>
  )
}
