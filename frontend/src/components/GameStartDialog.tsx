import { useEffect, useEffectEvent, useId, useState } from 'react'
import { beyondChallenges, findBeyond, isLastOpponent, type Beyonds } from '../domain/record/beyond'
import { CHALLENGES, type Challenge } from '../domain/cpu/challenge'
import {
  MAX_NAME_LENGTH,
  normalizeSettings,
  normalizeTimeControl,
  switchStory,
  WATCH_SPEEDS
} from '../domain/settings/settings'
import type { RoomTerms } from '../application/online/protocol'
import type { SearchStop } from '../application/online/searchOpponent'
import type { RoomProblem } from '../application/ports/onlineRooms'
import type { StoryProblem } from '../application/ports/storyReferee'
import { WATCH_SPEED_LABELS } from '../presentation/format'
import {
  closedText,
  PROBLEM_TEXTS,
  SEARCH_TEXTS,
  STORY_PROBLEM_TEXTS
} from '../presentation/onlineText'
import { timeGuide } from '../presentation/timeGuide'
import type {
  CpuSelection,
  CpuSettings,
  GameSettings,
  SideChoice,
  WatchSettings
} from '../domain/settings/types'
import type { StoryId } from '../domain/cpu/character'
import {
  challengeMember,
  challengesOpen,
  masterLevels,
  wornBy,
  type StoryBadges,
  type StoryWins
} from '../domain/record/storyProgress'
import type { Cast } from '../domain/cpu/cast'
import {
  HANDICAPS,
  handicapName,
  removedText,
  sideTitle,
  type Handicap
} from '../domain/shogi/handicap'
import { playerMark } from '../domain/shogi/pieces'
import type { Player } from '../domain/shogi/types'
import {
  beatenStory,
  chooseChallenge,
  openStory,
  settleCharacters
} from '../application/storyProgress'
import { settingsInPlay, WATCH_MOVE_LIMIT } from '../application/cpuWatch'
import type { TimeControl } from '../domain/clock/types'
import { Button } from './Button'
import { Dialog } from './Dialog'
import { characterText, profileText, storyText } from '../presentation/cpuCharacters'
import { CHALLENGE_NAMES, termsName } from '../presentation/challengeText'
import { morph } from '../hooks/morph'
import { PLAY_MODE_NAMES } from '../presentation/playModeText'
import { needsWin, playModeOf } from '../domain/settings/playMode'
import { ChallengeBadge } from './ChallengeBadge'
import { CharacterPicker } from './CharacterPicker'
import { BeyondMission, MissionPanel } from './MissionPanel'
import { CpuAvatar } from './CpuAvatar'
import { StoryPicker } from './StoryPicker'
import { ChoiceRow, SelectField } from './GameStartFields'
import { MatchTerms } from './OnlineDialogs'
import { TimeFields } from './TimeFields'
import './GameStartDialog.css'

const WAYS = [
  { value: 'here', label: 'この端末で交代' },
  { value: 'invite', label: 'リンクで招待' },
  { value: 'search', label: '相手を探す' }
] as const

/** 対人戦の指し方 */
export type Way = (typeof WAYS)[number]['value']

/** 招待の持ち時間の、はじめの値 */
const ONLINE_TIME: TimeControl = { mainSeconds: 600, byoyomiSeconds: 30 }

const SPEEDS = WATCH_SPEEDS.map((value) => ({ value, label: WATCH_SPEED_LABELS[value] }))

const PLAYERS: readonly Player[] = ['sente', 'gote']

/** 1 台を 2 人で使うときの、それぞれの側の説明 */
function sideGuide(player: Player, handicap: Handicap | null): string {
  if (!handicap) return player === 'sente' ? '手前側。最初に指します' : '奥側'
  return player === 'sente' ? '手前側' : `奥側。${removedText(handicap)}を落とし、最初に指します`
}

/** CPU と対局するときの、選んだ手番の説明 */
const SIDE_GUIDE: Record<SideChoice, string> = {
  random: '振り駒で先手と後手を決めます。',
  sente: 'あなたが先手で、最初に指します。',
  gote: 'CPU が先手で、最初に指します。'
}

export interface GameStartDialogProps {
  open: boolean
  /** 開いたときに入力欄へ入れる設定（保存は呼び出し側が行う）。遊び方も、ここから決まる */
  settings: GameSettings
  /** ストーリーごとの、勝った人物。開いていない人物は選べない */
  wins: StoryWins
  /** ストーリーごとの、縛りで勝った人物 */
  badges?: StoryBadges
  /** ストーリーごとの、レベル 20 の先の相手 */
  beyonds?: Beyonds
  /** 開いたときに、相手の一覧から始めるか */
  picksOpponent?: boolean
  /** 選べるストーリーと人物。ストーリーが 1 つだけなら、ストーリーの欄を出さない */
  cast: Cast
  onStart: (settings: GameSettings) => void
  /** ストーリーの進行を消す。「対局を始める」を待たずに、すぐ消える */
  onResetStory: (story: StoryId) => void
  /** 遊び方を選ぶ画面へ戻る */
  onBack: () => void
  /** 勝った相手がいないときに、ストーリーの設定へ移る */
  onChooseStory: () => void
  /** ストーリーの対局の券をもらっている間と、もらえなかった理由。サーバーのない版では省く */
  entry?: { busy: boolean; problem: StoryProblem | null }
  /** 対人戦の「リンクで招待」と「相手を探す」。使えない版では省く */
  invite?: {
    /** 運営が閉じている入口 */
    closed: { readonly match: boolean; readonly invite: boolean }
    busy: boolean
    /** 招待を作れなかった理由 */
    problem: RoomProblem | null
    /** 相手を探すのをやめた理由 */
    searchProblem: SearchStop | null
    /** 開いたときに選んでおく指し方 */
    way: Way
    onInvite: (terms: RoomTerms, side: SideChoice) => void
    onSearch: () => void
    onChange: () => void
  }
}

/** CPU と対局するときの、手番の説明 */
function cpuGuide(handicap: Handicap | null, cpu: CpuSettings): string {
  if (!handicap) return SIDE_GUIDE[cpu.side]
  const upper = cpu.handicapSide === 'cpu' ? 'CPU ' : 'あなた'
  return `${upper}が${removedText(handicap)}を落とし、先に指します。`
}

/** 相手の一覧の、選んである人物の絵。一覧の外に隠れているときは null */
function pickedAvatar(): HTMLElement | null {
  const list = document.querySelector('.character-picker__scroll')
  const avatar = list?.querySelector<HTMLElement>('[aria-pressed="true"] .cpu-avatar')
  if (!list || !avatar) return null
  const [outer, inner] = [list.getBoundingClientRect(), avatar.getBoundingClientRect()]
  return inner.top >= outer.top && inner.bottom <= outer.bottom ? avatar : null
}

export function GameStartDialog(props: GameStartDialogProps) {
  // 閉じている間は何も持たない。開くたびに props の settings から始める
  return props.open ? <GameStartContent {...props} /> : null
}

function GameStartContent({
  open,
  settings,
  wins,
  badges: allBadges = {},
  beyonds = {},
  picksOpponent = false,
  cast: { ids: storyIds, stories },
  onStart,
  onResetStory,
  onBack,
  onChooseStory,
  entry,
  invite
}: GameStartDialogProps) {
  const settle = (chosen: GameSettings) =>
    settleCharacters(chosen, wins, allBadges, stories, beyonds)
  const [draft, setDraft] = useState<GameSettings>(() => settle(normalizeSettings(settings)))
  const [picking, setPicking] = useState<'story' | 'character' | null>(
    picksOpponent ? 'character' : null
  )
  const id = useId()
  const [way, setWay] = useState<Way>(invite?.way ?? 'here')
  const [side, setSide] = useState<SideChoice>('random')
  const [onlineTime, setOnlineTime] = useState<TimeControl>(ONLINE_TIME)

  const play = playModeOf(draft)
  /** 勝った相手がいないので、まだ始められないか */
  const locked = needsWin(play) && beatenStory(draft.story, wins, stories).members.length === 0

  const inviting = invite !== undefined && play === 'human' && way === 'invite'
  const searching = invite !== undefined && play === 'human' && way === 'search'

  /** 選んである指し方が、閉じているか */
  const closed = (searching && invite.closed.match) || (inviting && invite.closed.invite)

  const start = () => {
    if (closed || entry?.busy) return
    if (searching) return invite.onSearch()
    if (!inviting) return onStart(normalizeSettings(draft))
    const timeControl = normalizeTimeControl(onlineTime)
    invite.onInvite({ timeControl, handicap: draft.handicap }, side)
  }
  const startByKey = useEffectEvent(start)

  useEffect(() => {
    if (picking || locked) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Enter' || event.repeat) return
      // 名前の変換を確定する Enter では開始しない
      if (event.isComposing) return
      // ボタン上の Enter はそのボタンの click に任せる（二重呼び出しを防ぎ、キャンセルを優先する）
      // select 上の Enter は選択肢の確定に使うことがあるので、開始しない
      if (event.target instanceof HTMLButtonElement) return
      if (event.target instanceof HTMLSelectElement) return
      event.preventDefault()
      startByKey()
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [picking, locked])

  const change = (update: (current: GameSettings) => GameSettings) => setDraft(update(draft))
  const setName = (player: Player, value: string) =>
    change((d) => ({ ...d, players: { ...d.players, [player]: value } }))
  const setTime = (time: Partial<TimeControl>) =>
    change((d) => ({ ...d, timeControl: { ...d.timeControl, ...time } }))
  const setCpu = (cpu: Partial<CpuSettings>) => change((d) => ({ ...d, cpu: { ...d.cpu, ...cpu } }))
  const setWatch = (watch: Partial<WatchSettings>) =>
    change((d) => ({ ...d, watch: { ...d.watch, ...watch } }))
  const setWatchCpu = (player: Player, choice: CpuSelection) => setWatch({ [player]: choice })

  const inStory = play === 'story'
  const vsCpu = inStory || play === 'cpu'
  const watching = play === 'watch'
  // 観戦では手合割と持ち時間を、ストーリーでは手合割を使わない
  const { handicap, timeControl } = settingsInPlay(draft)
  // 選べる人物だけ
  const { members } = (inStory ? openStory : beatenStory)(draft.story, wins, stories)

  // 選んである人物。「おまかせ」では、始まるまで伏せる
  const chosenId = inStory ? draft.cpu.character : draft.cpu.practice
  const beyond = inStory ? beyonds[draft.story] : undefined
  /** レベル 20 の先の相手を選んであれば、その人 */
  const guest = findBeyond(beyond, chosenId)
  const chosen = guest ?? members.find(({ id }) => id === chosenId)

  const townBadges = allBadges[draft.story] ?? {}
  const badges = guest && beyond ? beyond.record.badges : townBadges
  const opensChallenges = guest
    ? !isLastOpponent(guest)
    : inStory && challengesOpen(stories[draft.story], wins[draft.story] ?? [])
  const guestChallenges = guest && beyond ? beyondChallenges(beyond, guest.id) : null
  const challenge = opensChallenges ? draft.challenge : null
  /** 縛りの選択肢。挑める相手がまだいないものは押せない */
  const challengeOptions: readonly {
    value: Challenge | 'normal'
    label: string
    disabled?: boolean
  }[] = [
    { value: 'normal', label: '普通' },
    ...CHALLENGES.map((value) => ({
      value,
      label: CHALLENGE_NAMES[value],
      disabled: guestChallenges
        ? !guestChallenges.includes(value)
        : challengeMember(stories[draft.story], badges, value, '') === null
    }))
  ]

  const handicapField = (
    <SelectField
      id={`${id}-handicap`}
      label="手合割"
      value={handicap ?? ''}
      onChange={(value) =>
        change((d) => ({ ...d, handicap: HANDICAPS.find((other) => other === value) ?? null }))
      }
    >
      <option value="">平手</option>
      {HANDICAPS.map((value) => (
        <option key={value} value={value}>
          {handicapName(value)}
        </option>
      ))}
    </SelectField>
  )

  const { name: storyName, description } = storyText(draft.story)
  const choosesStory = storyIds.length > 1

  /** ストーリーの名前と、変えるボタン（デザイン 02l・02n・M3e） */
  const storyRow = choosesStory && (
    <div className="game-start-story">
      <p>
        <small>ストーリー</small>
        <strong>{storyName}</strong>
        {/* 縛りを選べるようになると欄が増えるので、狭い画面では省く */}
        <span data-optional={opensChallenges || guest !== undefined || undefined}>
          {description}
        </span>
      </p>
      <Button onClick={() => setPicking('story')}>ストーリーを変える</Button>
    </div>
  )

  if (picking === 'story') {
    return (
      <StoryPicker
        ids={storyIds}
        stories={stories}
        selected={draft.story}
        wins={wins}
        onSelect={(story) => {
          change((d) => settle(switchStory(d, story)))
          setPicking(null)
        }}
        onBack={() => setPicking(null)}
      />
    )
  }

  if (picking === 'character') {
    return (
      <CharacterPicker
        selected={chosen?.id ?? 'random'}
        story={stories[draft.story]}
        storyName={choosesStory ? storyName : undefined}
        beaten={wins[draft.story] ?? []}
        onlyBeaten={!inStory}
        challenge={challenge}
        badges={townBadges}
        beyond={beyond}
        onSelect={(character) => {
          change((d) =>
            settle({
              ...d,
              cpu: { ...d.cpu, ...(inStory ? { character } : { practice: character }) }
            })
          )
          setPicking(null)
        }}
        onReset={() => {
          onResetStory(draft.story)
          change((d) => settleCharacters(d, { ...wins, [d.story]: [] }, allBadges, stories))
          setPicking(null)
        }}
        onBack={() => setPicking(null)}
      />
    )
  }

  if (locked) {
    return (
      <Dialog
        open={open}
        title={PLAY_MODE_NAMES[play]}
        className="game-start-dialog"
        message={
          watching
            ? 'ストーリーで 1 人に勝つと、CPU どうしの対局を見られます。'
            : 'ストーリーで 1 人に勝つと、その相手と対局できます。'
        }
        onClose={onBack}
        actions={
          <>
            <Button onClick={onBack}>戻る</Button>
            <Button kind="primary" onClick={onChooseStory}>
              ストーリーへ
            </Button>
          </>
        }
      >
        <div className="game-start-dialog__body">
          {storyRow && <div className="game-start-cpu">{storyRow}</div>}
        </div>
      </Dialog>
    )
  }

  const startLabel = watching
    ? '観戦を始める'
    : inviting
      ? '招待のリンクを作る'
      : searching
        ? '相手を探す'
        : '対局を始める'

  const wayRow = invite && play === 'human' && (
    <div>
      <ChoiceRow
        legend="指し方"
        name={`${id}-way`}
        options={WAYS.map((option) => ({
          ...option,
          disabled:
            (option.value === 'search' && invite.closed.match) ||
            (option.value === 'invite' && invite.closed.invite)
        }))}
        value={way}
        onChange={(chosen) => {
          setWay(chosen)
          invite.onChange()
        }}
      />
      {(invite.closed.match || invite.closed.invite) && (
        <p className="game-start-settings__closed">{closedText(invite.closed)}</p>
      )}
    </div>
  )

  return (
    <Dialog
      open={open}
      title={PLAY_MODE_NAMES[play]}
      className="game-start-dialog"
      message={
        searching
          ? 'いま相手を探している人と、離れた所から指します。登録は要りません。'
          : inviting
            ? 'リンクを送った相手と、離れた所から指します。登録は要りません。'
            : watching
              ? '先手（手前側）から指します。「観戦を始める」を押すと対局が始まります。'
              : `${vsCpu ? '' : handicap ? '上手（奥側）から指します。' : '先手（手前側）から指します。'}「対局を始める」を押すと時計が動き出します。`
      }
      onClose={onBack}
      actions={
        <>
          <Button onClick={onBack}>戻る</Button>
          <Button
            kind="primary"
            disabled={closed || entry?.busy || (inviting && invite.busy)}
            onClick={start}
          >
            {startLabel}
          </Button>
        </>
      }
    >
      {/* スマホでは、ここだけを動かして、見出しとボタンを固定する（#213） */}
      <div className="game-start-dialog__body">
        <div className="game-start-settings">
          {wayRow}
          {searching ? (
            <MatchTerms />
          ) : inviting ? (
            <div className="game-start-settings__row">
              {handicapField}
              <SelectField
                id={`${id}-online-side`}
                label="あなたの手番"
                value={side}
                onChange={(value) => setSide(value as SideChoice)}
              >
                <option value="random">振り駒</option>
                {PLAYERS.map((player) => (
                  <option key={player} value={player}>
                    {sideTitle(player, handicap)}
                  </option>
                ))}
              </SelectField>
            </div>
          ) : watching ? (
            <>
              {storyRow && <div className="game-start-cpu">{storyRow}</div>}
              {PLAYERS.map((player) => {
                const side = sideTitle(player, null)
                const choice = draft.watch[player]
                return (
                  <fieldset key={player} className="game-start-settings__group">
                    <legend>{`${playerMark(player)} ${side}の CPU`}</legend>
                    <SelectField
                      id={`${id}-${player}-character`}
                      label={`${side}の相手`}
                      value={choice.character}
                      onChange={(character) => setWatchCpu(player, { character })}
                    >
                      <option value="random">おまかせ</option>
                      {members.map((member) => (
                        <option key={member.id} value={member.id}>
                          {`${characterText(member).name}（${profileText(member)}）`}
                        </option>
                      ))}
                    </SelectField>
                  </fieldset>
                )
              })}
              <ChoiceRow
                legend="速さ（1 手ごとの間）"
                name={`${id}-speed`}
                options={SPEEDS}
                value={draft.watch.speed}
                onChange={(speed) => setWatch({ speed })}
              />
            </>
          ) : vsCpu ? (
            <>
              <div className="game-start-cpu">
                {storyRow}
                <div className="game-start-cpu-profile" data-testid="cpu-profile">
                  {chosen ? (
                    <span className="game-start-cpu-profile__face">
                      <CpuAvatar character={chosen} kind="full" />
                      {opensChallenges && (
                        <span className="game-start-cpu-profile__badges">
                          {wornBy(badges, chosen.id).map((worn) => (
                            <ChallengeBadge key={worn} challenge={worn} />
                          ))}
                        </span>
                      )}
                    </span>
                  ) : (
                    <span className="character-card__unknown" aria-hidden="true">
                      ？
                    </span>
                  )}
                  <p>
                    <strong>{chosen ? characterText(chosen).name : 'おまかせ'}</strong>
                    <small>
                      {chosen
                        ? `${profileText(chosen)}${inStory ? `・${termsName(challenge, chosen.level)}` : ''}`
                        : inStory
                          ? '平手'
                          : ''}
                    </small>
                    <span>
                      {chosen
                        ? characterText(chosen).choice
                        : `${inStory ? '開いた' : '勝った'}相手から。だれが来るかは、始まってからのお楽しみ`}
                    </span>
                  </p>
                  <Button
                    onClick={({ currentTarget }) =>
                      morph(
                        currentTarget.parentElement!.querySelector<HTMLElement>('.cpu-avatar'),
                        () => setPicking('character'),
                        pickedAvatar
                      )
                    }
                  >
                    相手を変える
                  </Button>
                </div>
              </div>
              {opensChallenges && (
                <ChoiceRow
                  legend="縛り"
                  name={`${id}-challenge`}
                  options={challengeOptions}
                  value={challenge ?? 'normal'}
                  onChange={(value) =>
                    change((d) => {
                      const challenge = value === 'normal' ? null : value
                      return guest
                        ? { ...d, challenge }
                        : chooseChallenge(d, challenge, allBadges, stories)
                    })
                  }
                />
              )}
              <div
                className={`game-start-settings__row game-start-settings__cpu${inStory ? '' : ' game-start-settings__row--three'}`}
              >
                {!inStory && handicapField}
                {challenge || guest ? null : handicap ? (
                  <SelectField
                    id={`${id}-handicap-side`}
                    label="駒を落とす側"
                    value={draft.cpu.handicapSide}
                    onChange={(value) =>
                      setCpu({ handicapSide: value as CpuSettings['handicapSide'] })
                    }
                  >
                    <option value="cpu">CPU</option>
                    <option value="human">あなた</option>
                  </SelectField>
                ) : (
                  <SelectField
                    id={`${id}-side`}
                    label="あなたの手番"
                    value={draft.cpu.side}
                    onChange={(value) => setCpu({ side: value as SideChoice })}
                  >
                    <option value="random">振り駒</option>
                    <option value="sente">先手</option>
                    <option value="gote">後手</option>
                  </SelectField>
                )}
                <label className="game-start-settings__field" htmlFor={`${id}-human`}>
                  <span>あなたの名前</span>
                  <input
                    id={`${id}-human`}
                    type="text"
                    maxLength={MAX_NAME_LENGTH}
                    placeholder="あなた"
                    value={draft.cpu.humanName}
                    onChange={(e) => setCpu({ humanName: e.target.value })}
                  />
                </label>
              </div>
            </>
          ) : (
            <fieldset className="game-start-settings__group">
              <legend>対局者</legend>
              <div className="game-start-settings__row game-start-settings__row--three">
                {PLAYERS.map((player) => (
                  <label
                    key={player}
                    className="game-start-settings__field"
                    htmlFor={`${id}-${player}`}
                  >
                    <span>{sideTitle(player, handicap)}の名前</span>
                    <input
                      id={`${id}-${player}`}
                      type="text"
                      maxLength={MAX_NAME_LENGTH}
                      placeholder={sideTitle(player, handicap)}
                      value={draft.players[player]}
                      onChange={(e) => setName(player, e.target.value)}
                    />
                  </label>
                ))}
                {handicapField}
              </div>
            </fieldset>
          )}
          {guest && beyond && (
            <BeyondMission beyond={beyond} person={guest} challenge={challenge} />
          )}
          {inStory && !guest && (
            <MissionPanel
              hasBeyond={beyond !== undefined}
              challenge={challenge}
              level={chosen?.level ?? null}
              open={opensChallenges}
              masterOpen={!challengeOptions.some(({ disabled }) => disabled)}
              levels={masterLevels(stories[draft.story], badges)}
              count={
                challenge
                  ? stories[draft.story].members.filter(({ id }) => badges[challenge]?.includes(id))
                      .length
                  : 0
              }
              total={stories[draft.story].members.length}
            />
          )}
          {!watching && !searching && !inStory && (
            <TimeFields
              // 選べる値が違うので、入れ替えたら欄を作り直す
              key={inviting ? 'online' : 'here'}
              id={id}
              value={inviting ? onlineTime : timeControl}
              onChange={inviting ? (time) => setOnlineTime({ ...onlineTime, ...time }) : setTime}
              limited={inviting}
            />
          )}
        </div>
        {inviting || searching ? null : watching ? (
          <p className="game-start-guide">
            {`先手を手前に置きます。観戦は平手・持ち時間なしで、対局履歴には残りません。${WATCH_MOVE_LIMIT}手に達したら終えます。`}
          </p>
        ) : vsCpu ? (
          challenge || guest ? null : (
            <p className="game-start-guide">
              {cpuGuide(handicap, draft.cpu)}自分の駒は、いつも手前に置きます。
            </p>
          )
        ) : (
          <dl className="game-start-guide">
            {PLAYERS.map((player) => (
              <div key={player} className="game-start-guide__row">
                <dt>{`${playerMark(player)} ${sideTitle(player, handicap)}`}</dt>
                <dd>{sideGuide(player, handicap)}</dd>
              </div>
            ))}
          </dl>
        )}
        {!watching && !searching && !inStory && (
          <p className="game-start-time-rule">
            {inviting
              ? `${timeGuide(normalizeTimeControl(onlineTime))}。時間制限なしは選べません。`
              : timeGuide(timeControl)}
          </p>
        )}
        {inStory && entry?.problem && (
          <p className="game-start-problem" role="alert">
            {STORY_PROBLEM_TEXTS[entry.problem]}
          </p>
        )}
        {searching && invite.searchProblem && (
          <p className="game-start-problem" role="alert">
            {SEARCH_TEXTS[invite.searchProblem]}
          </p>
        )}
        {inviting && invite.problem && (
          <p className="game-start-problem" role="alert">
            {PROBLEM_TEXTS[invite.problem]}
          </p>
        )}
      </div>
    </Dialog>
  )
}
