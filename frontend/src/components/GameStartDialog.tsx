import { useEffect, useId, useState } from 'react'
import {
  BYOYOMI_OPTIONS,
  CONSIDERATION_OPTIONS,
  MAIN_TIME_OPTIONS,
  MAX_NAME_LENGTH,
  cpuSideInHandicap,
  normalizeSettings,
  settleStyles,
  switchStory,
  WATCH_SPEEDS
} from '../domain/settings/settings'
import {
  formatByoyomi,
  formatConsideration,
  formatMainTime,
  WATCH_SPEED_LABELS
} from '../presentation/format'
import type {
  CpuSelection,
  CpuSettings,
  GameSettings,
  SideChoice,
  WatchSettings
} from '../domain/settings/types'
import { CPU_LEVELS } from '../domain/cpu/levels'
import type { CpuLevel } from '../domain/cpu/levels'
import type { StoryId } from '../domain/cpu/character'
import type { StoryWins } from '../domain/record/storyProgress'
import { STORIES } from '../domain/cpu/story'
import { styleChoices } from '../domain/cpu/style'
import {
  HANDICAPS,
  handicapName,
  removedText,
  sideTitle,
  type Handicap
} from '../domain/shogi/handicap'
import { playerMark } from '../domain/shogi/pieces'
import type { Player } from '../domain/shogi/types'
import { openStory, settleCharacters } from '../application/storyProgress'
import { settingsInPlay, WATCH_MOVE_LIMIT } from '../application/cpuWatch'
import type { TimeControl } from '../domain/clock/types'
import { Button } from './Button'
import { Dialog } from './Dialog'
import { cpuLevelText } from '../presentation/cpuLevelText'
import { characterText, profileText, storyText } from '../presentation/cpuCharacters'
import { CharacterPicker } from './CharacterPicker'
import { CpuAvatar } from './CpuAvatar'
import { StoryPicker } from './StoryPicker'
import { ChoiceRow, SelectField, StyleField } from './GameStartFields'
import './GameStartDialog.css'

const OPPONENTS = [
  { value: 'human', label: '人' },
  { value: 'cpu', label: 'CPU' },
  { value: 'watch', label: 'CPU どうし（観戦）' }
] as const

const MODES = [
  { value: 'story', label: 'ストーリー' },
  { value: 'free', label: '自由対戦' }
] as const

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
  /** 開いたときに入力欄へ入れる設定（保存は呼び出し側が行う） */
  settings: GameSettings
  /** ストーリーごとの、勝った人物。開いていない人物は選べない */
  wins: StoryWins
  /** 選べるストーリー。1 つだけなら、ストーリーの欄を出さない */
  stories: readonly StoryId[]
  onStart: (settings: GameSettings) => void
  /** ストーリーの進行を消す。「対局を始める」を待たずに、すぐ消える */
  onResetStory: (story: StoryId) => void
  onCancel: () => void
}

/** CPU と対局するときの、手番の説明 */
function cpuGuide(handicap: Handicap | null, cpu: CpuSettings): string {
  if (!handicap) return SIDE_GUIDE[cpu.side]
  const upper = cpu.handicapSide === 'cpu' ? 'CPU ' : 'あなた'
  return `${upper}が${removedText(handicap)}を落とし、先に指します。`
}

/** 選んだ持ち時間に合わせた「時間」の説明 */
function timeGuide({ considerationCount = 0, counting, ...time }: TimeControl): string {
  return [
    baseTimeGuide(time),
    time.byoyomiSeconds > 0 && considerationCount > 0 && `考慮時間 1 分×${considerationCount} 回`,
    time.mainSeconds > 0 && counting === 'stopwatch' && '1 手ごとに 1 分未満は切り捨て'
  ]
    .filter(Boolean)
    .join('。')
}

function baseTimeGuide({ mainSeconds, byoyomiSeconds }: TimeControl): string {
  if (mainSeconds === 0 && byoyomiSeconds === 0) return '持ち時間はなく、使った時間を記録します'
  if (byoyomiSeconds === 0) {
    return `持ち時間 ${formatMainTime(mainSeconds)}。使い切ると負けです（切れ負け）`
  }
  if (mainSeconds === 0) {
    return `持ち時間なし。1 手 ${byoyomiSeconds} 秒以内に指します（秒読み）`
  }
  return `持ち時間 ${formatMainTime(mainSeconds)}、使い切ったら 1 手 ${byoyomiSeconds} 秒以内（秒読み）`
}

export function GameStartDialog(props: GameStartDialogProps) {
  // 閉じている間は何も持たない。開くたびに props の settings から始める
  return props.open ? <GameStartContent {...props} /> : null
}

function GameStartContent({
  open,
  settings,
  wins,
  stories,
  onStart,
  onResetStory,
  onCancel
}: GameStartDialogProps) {
  const [draft, setDraft] = useState<GameSettings>(() =>
    settleCharacters(normalizeSettings(settings), wins)
  )
  const [picking, setPicking] = useState<'story' | 'character' | null>(null)
  /** 直前の操作で、選んだ戦法が使えなくなったか */
  const [styleReset, setStyleReset] = useState(false)
  const id = useId()

  const start = () => onStart(normalizeSettings(draft))

  useEffect(() => {
    if (picking) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Enter' || event.repeat) return
      // 名前の変換を確定する Enter では開始しない
      if (event.isComposing) return
      // ボタン上の Enter はそのボタンの click に任せる（二重呼び出しを防ぎ、キャンセルを優先する）
      // select 上の Enter は選択肢の確定に使うことがあるので、開始しない
      if (event.target instanceof HTMLButtonElement) return
      if (event.target instanceof HTMLSelectElement) return
      event.preventDefault()
      onStart(normalizeSettings(draft))
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [draft, onStart, picking])

  const change = (update: (current: GameSettings) => GameSettings) => {
    const changed = update(draft)
    const settled = settleStyles(changed)
    setDraft(settled)
    setStyleReset(settled !== changed)
  }
  const setName = (player: Player, value: string) =>
    change((d) => ({ ...d, players: { ...d.players, [player]: value } }))
  const setTime = (time: Partial<TimeControl>) =>
    change((d) => ({ ...d, timeControl: { ...d.timeControl, ...time } }))
  const setCpu = (cpu: Partial<CpuSettings>) => change((d) => ({ ...d, cpu: { ...d.cpu, ...cpu } }))
  const setWatch = (watch: Partial<WatchSettings>) =>
    change((d) => ({ ...d, watch: { ...d.watch, ...watch } }))
  const setWatchCpu = (player: Player, choice: Partial<CpuSelection>) =>
    setWatch({ [player]: { ...draft.watch[player], ...choice } })

  const vsCpu = draft.opponent === 'cpu'
  const watching = draft.opponent === 'watch'
  const isFree = draft.mode === 'free'
  // 観戦では手合割と持ち時間を、ストーリーでは手合割を使わない
  const { handicap, timeControl } = settingsInPlay(draft)
  // 開いている人物だけ
  const { members } = openStory(draft.story, wins)

  // 選んである人物。「おまかせ」では、始まるまで伏せる
  const chosen = members.find(({ id }) => id === draft.cpu.character)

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
  const choosesStory = stories.length > 1

  /** ストーリーの名前と、変えるボタン（デザイン 02l・02n・M3e） */
  const storyRow = choosesStory && (
    <div className="game-start-story">
      <p>
        <small>ストーリー</small>
        <strong>{storyName}</strong>
        <span>{description}</span>
      </p>
      <Button onClick={() => setPicking('story')}>ストーリーを変える</Button>
    </div>
  )

  if (picking === 'story') {
    return (
      <StoryPicker
        stories={stories}
        selected={draft.story}
        wins={wins}
        onSelect={(story) => {
          change((d) => settleCharacters(switchStory(d, story), wins))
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
        story={STORIES[draft.story]}
        storyName={choosesStory ? storyName : undefined}
        beaten={wins[draft.story] ?? []}
        onSelect={(character) => {
          setCpu({ character })
          setPicking(null)
        }}
        onReset={() => {
          onResetStory(draft.story)
          change((d) => settleCharacters(d, { ...wins, [d.story]: [] }))
          setPicking(null)
        }}
        onBack={() => setPicking(null)}
      />
    )
  }

  return (
    <Dialog
      open={open}
      title="対局を始めますか？"
      className="game-start-dialog"
      message={
        watching
          ? '先手（手前側）から指します。「対局を始める」を押すと観戦が始まります。'
          : `${vsCpu ? '' : handicap ? '上手（奥側）から指します。' : '先手（手前側）から指します。'}「対局を始める」を押すと時計が動き出します。`
      }
      onClose={onCancel}
      actions={
        <>
          <Button onClick={onCancel}>キャンセル</Button>
          <Button kind="primary" onClick={start}>
            対局を始める
          </Button>
        </>
      }
    >
      {/* スマホでは、ここだけを動かして、見出しとボタンを固定する（#213） */}
      <div className="game-start-dialog__body">
        <div className="game-start-settings">
          <ChoiceRow
            legend="相手"
            name={`${id}-opponent`}
            options={OPPONENTS}
            value={draft.opponent}
            onChange={(opponent) => change((d) => ({ ...d, opponent }))}
          />
          {(vsCpu || watching) && (
            <ChoiceRow
              legend="対局のしかた"
              name={`${id}-mode`}
              options={MODES}
              value={draft.mode}
              onChange={(mode) => change((d) => ({ ...d, mode }))}
            />
          )}
          {watching ? (
            <>
              {!isFree && storyRow && <div className="game-start-cpu">{storyRow}</div>}
              {PLAYERS.map((player) => {
                const side = sideTitle(player, null)
                const choice = draft.watch[player]
                return (
                  <fieldset key={player} className="game-start-settings__group">
                    <legend>{`${playerMark(player)} ${side}の CPU`}</legend>
                    {isFree ? (
                      <>
                        <div className="game-start-settings__row">
                          <SelectField
                            id={`${id}-${player}-level`}
                            label={`${side}の強さ`}
                            value={choice.level}
                            onChange={(value) =>
                              setWatchCpu(player, { level: Number(value) as CpuLevel })
                            }
                          >
                            {CPU_LEVELS.map((level) => (
                              <option key={level} value={level}>
                                レベル {level}
                              </option>
                            ))}
                          </SelectField>
                          <StyleField
                            id={`${id}-${player}-style`}
                            label={`${side}の戦法`}
                            choice={choice}
                            styles={styleChoices(choice.level, null, player)}
                            onChange={(style) => setWatchCpu(player, { style })}
                          />
                        </div>
                        <div className="game-start-settings__scale">
                          <span className="game-start-settings__level-text">
                            {cpuLevelText(choice.level)}
                          </span>
                        </div>
                      </>
                    ) : (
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
                    )}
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
              {isFree ? (
                <fieldset className="game-start-settings__group">
                  <legend>強さ</legend>
                  <div className="game-start-settings__levels">
                    {CPU_LEVELS.map((level) => (
                      <label key={level} className="game-start-settings__choice">
                        <input
                          type="radio"
                          name={`${id}-level`}
                          aria-label={`レベル ${level}`}
                          checked={draft.cpu.level === level}
                          onChange={() => setCpu({ level })}
                        />
                        <span>{level}</span>
                      </label>
                    ))}
                  </div>
                  <div className="game-start-settings__scale">
                    <span aria-hidden="true">弱い</span>
                    <span className="game-start-settings__level-text" role="status">
                      {cpuLevelText(draft.cpu.level)}
                    </span>
                    <span aria-hidden="true">強い</span>
                  </div>
                </fieldset>
              ) : (
                <div className="game-start-cpu">
                  {storyRow}
                  <div className="game-start-cpu-profile" data-testid="cpu-profile">
                    {chosen ? (
                      <CpuAvatar character={chosen} kind="full" />
                    ) : (
                      <span className="character-card__unknown" aria-hidden="true">
                        ？
                      </span>
                    )}
                    <p>
                      <strong>{chosen ? characterText(chosen).name : 'おまかせ'}</strong>
                      <small>{chosen ? `${profileText(chosen)}・平手` : '平手'}</small>
                      <span>
                        {chosen
                          ? characterText(chosen).choice
                          : '開いた相手から。だれが来るかは、始まってからのお楽しみ'}
                      </span>
                    </p>
                    <Button onClick={() => setPicking('character')}>相手を変える</Button>
                  </div>
                </div>
              )}
              <div
                className={`game-start-settings__row game-start-settings__cpu${isFree ? ' game-start-settings__row--four' : ''}`}
              >
                {isFree && (
                  <>
                    <StyleField
                      id={`${id}-style`}
                      label="CPU の戦法"
                      choice={draft.cpu}
                      styles={styleChoices(
                        draft.cpu.level,
                        handicap,
                        cpuSideInHandicap(draft.cpu.handicapSide)
                      )}
                      onChange={(style) => setCpu({ style })}
                    />
                    {handicapField}
                  </>
                )}
                {handicap ? (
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
          {!watching && (
            <fieldset className="game-start-settings__group">
              <legend>持ち時間</legend>
              <div className="game-start-settings__row game-start-settings__row--four">
                <label className="game-start-settings__field" htmlFor={`${id}-main`}>
                  <span>持ち時間</span>
                  <select
                    id={`${id}-main`}
                    value={draft.timeControl.mainSeconds}
                    onChange={(e) => setTime({ mainSeconds: Number(e.target.value) })}
                  >
                    {MAIN_TIME_OPTIONS.map((s) => (
                      <option key={s} value={s}>
                        {formatMainTime(s)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="game-start-settings__field" htmlFor={`${id}-byoyomi`}>
                  <span>秒読み</span>
                  <select
                    id={`${id}-byoyomi`}
                    value={draft.timeControl.byoyomiSeconds}
                    onChange={(e) => setTime({ byoyomiSeconds: Number(e.target.value) })}
                  >
                    {BYOYOMI_OPTIONS.map((s) => (
                      <option key={s} value={s}>
                        {formatByoyomi(s)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="game-start-settings__field" htmlFor={`${id}-consideration`}>
                  <span>考慮時間</span>
                  <select
                    id={`${id}-consideration`}
                    disabled={timeControl.byoyomiSeconds === 0}
                    value={
                      timeControl.byoyomiSeconds === 0 ? 0 : (timeControl.considerationCount ?? 0)
                    }
                    onChange={(e) => setTime({ considerationCount: Number(e.target.value) })}
                  >
                    {CONSIDERATION_OPTIONS.map((count) => (
                      <option key={count} value={count}>
                        {formatConsideration(count)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="game-start-settings__field" htmlFor={`${id}-counting`}>
                  <span>計り方</span>
                  <select
                    id={`${id}-counting`}
                    disabled={timeControl.mainSeconds === 0}
                    value={timeControl.counting ?? 'chess'}
                    onChange={(e) =>
                      setTime({
                        counting: e.target.value === 'stopwatch' ? 'stopwatch' : undefined
                      })
                    }
                  >
                    <option value="chess">チェスクロック</option>
                    <option value="stopwatch">ストップウォッチ</option>
                  </select>
                </label>
              </div>
            </fieldset>
          )}
        </div>
        {watching ? (
          <p className="game-start-guide">
            {`先手を手前に置きます。観戦は平手・持ち時間なしで、対局履歴には残りません。${WATCH_MOVE_LIMIT}手に達したら終えます。`}
          </p>
        ) : vsCpu ? (
          <p className="game-start-guide">
            {cpuGuide(handicap, draft.cpu)}自分の駒は、いつも手前に置きます。
          </p>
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
        <p className="game-start-announce" aria-live="polite">
          {styleReset && 'この設定では使えないため、戦法を「おまかせ」に戻しました'}
        </p>
        {!watching && <p className="game-start-time-rule">{timeGuide(timeControl)}</p>}
      </div>
    </Dialog>
  )
}
