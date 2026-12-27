import { useEffect, useId, useState } from 'react'
import {
  BYOYOMI_OPTIONS,
  CONSIDERATION_OPTIONS,
  MAIN_TIME_OPTIONS,
  MAX_NAME_LENGTH,
  normalizeSettings,
  WATCH_SPEEDS
} from '../domain/settings/settings'
import {
  formatByoyomi,
  formatConsideration,
  formatMainTime,
  WATCH_SPEED_LABELS
} from '../presentation/format'
import type { CpuSettings, GameSettings, SideChoice, WatchSettings } from '../domain/settings/types'
import { CPU_LEVELS } from '../domain/cpu/levels'
import { availableCharacters, CPU_PROFILES } from '../domain/cpu/character'
import { styleName } from '../domain/cpu/opponent'
import {
  HANDICAPS,
  handicapName,
  removedText,
  sideTitle,
  type Handicap
} from '../domain/shogi/handicap'
import { playerMark } from '../domain/shogi/pieces'
import type { Player } from '../domain/shogi/types'
import { cpuSideInHandicap } from '../application/cpuOpponent'
import { settingsInPlay, WATCH_MOVE_LIMIT } from '../application/cpuWatch'
import type { TimeControl } from '../domain/clock/types'
import { Button } from './Button'
import { Dialog } from './Dialog'
import { cpuLevelText } from '../presentation/cpuLevelText'
import { CPU_CHARACTERS, profileText } from '../presentation/cpuCharacters'
import { CharacterPicker } from './CharacterPicker'
import { CpuAvatar } from './CpuAvatar'
import './GameStartDialog.css'

const OPPONENTS = [
  { value: 'human', label: '人' },
  { value: 'cpu', label: 'CPU' },
  { value: 'watch', label: 'CPU どうし（観戦）' }
] as const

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
  onStart: (settings: GameSettings) => void
  onCancel: () => void
}

/** CPU と対局するときの、手番の説明 */
function cpuGuide({ handicap, cpu }: GameSettings): string {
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

/** 「おまかせ」のときの、難易度の説明 */
const LEVEL_FOLLOWS_TEXT = '来た相手の段階になります'

/** 人物を選んだときの設定。段階は、その人の本来の段階にする。「おまかせ」では始まるときに決まる */
const strengthOf = (
  character: CpuSettings['character'],
  level: CpuSettings['level']
): Pick<CpuSettings, 'level' | 'character'> => ({
  character,
  level: character === 'random' ? level : CPU_PROFILES[character].level
})

/** 観戦の選択肢。「ギンタ（棒銀）」 */
function characterOption(id: ReturnType<typeof availableCharacters>[number]): string {
  const { style } = CPU_PROFILES[id]
  return `${CPU_CHARACTERS[id].name}${style ? `（${styleName(style)}）` : ''}`
}

function GameStartContent({ open, settings, onStart, onCancel }: GameStartDialogProps) {
  const [draft, setDraft] = useState<GameSettings>(() => normalizeSettings(settings))
  const [picking, setPicking] = useState(false)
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

  const setName = (player: 'sente' | 'gote', value: string) =>
    setDraft((d) => ({ ...d, players: { ...d.players, [player]: value } }))
  const setTime = (change: Partial<TimeControl>) =>
    setDraft((d) => ({ ...d, timeControl: { ...d.timeControl, ...change } }))

  const setCpu = (change: Partial<CpuSettings>) =>
    setDraft((d) => ({ ...d, cpu: { ...d.cpu, ...change } }))
  const setWatch = (change: Partial<WatchSettings>) =>
    setDraft((d) => ({ ...d, watch: { ...d.watch, ...change } }))
  const vsCpu = draft.opponent === 'cpu'
  const watching = draft.opponent === 'watch'
  // 観戦では、選んであった手合割と持ち時間を使わない
  const { handicap, timeControl } = settingsInPlay(draft)
  const characters = availableCharacters(
    handicap,
    handicap ? cpuSideInHandicap(draft.cpu.handicapSide) : 'sente'
  )

  // 選んである人物。「おまかせ」と、この手合割で選べない人物では、始まるまで伏せる
  const chosen = characters.find((character) => character === draft.cpu.character)

  // おまかせの難易度は、来た人物の段階になるので、選べなくする
  const levelFollowsCharacter = !chosen && characters.length > 0

  const handicapField = (
    <label className="game-start-settings__field" htmlFor={`${id}-handicap`}>
      <span>手合割</span>
      <select
        id={`${id}-handicap`}
        value={handicap ?? ''}
        onChange={(e) =>
          setDraft((d) => ({
            ...d,
            handicap: HANDICAPS.find((value) => value === e.target.value) ?? null
          }))
        }
      >
        <option value="">平手</option>
        {HANDICAPS.map((value) => (
          <option key={value} value={value}>
            {handicapName(value)}
          </option>
        ))}
      </select>
    </label>
  )

  if (picking) {
    return (
      <CharacterPicker
        selected={chosen ?? 'random'}
        available={characters}
        onSelect={(character) => {
          setCpu(strengthOf(character, draft.cpu.level))
          setPicking(false)
        }}
        onBack={() => setPicking(false)}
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
          <fieldset className="game-start-settings__group">
            <legend>相手</legend>
            <div className="game-start-settings__row game-start-settings__row--three">
              {OPPONENTS.map(({ value, label }) => (
                <label key={value} className="game-start-settings__choice">
                  <input
                    type="radio"
                    name={`${id}-opponent`}
                    checked={draft.opponent === value}
                    onChange={() => setDraft((d) => ({ ...d, opponent: value }))}
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          </fieldset>
          {watching ? (
            <>
              {PLAYERS.map((player) => (
                <fieldset key={player} className="game-start-settings__group">
                  <legend>{`${playerMark(player)} ${sideTitle(player, null)}の CPU`}</legend>
                  <div className="game-start-settings__row">
                    <label className="game-start-settings__field" htmlFor={`${id}-${player}-level`}>
                      <span>{sideTitle(player, null)}の難易度</span>
                      <select
                        id={`${id}-${player}-level`}
                        disabled={draft.watch[player].character === 'random'}
                        value={
                          draft.watch[player].character === 'random'
                            ? ''
                            : draft.watch[player].level
                        }
                        onChange={(e) => {
                          const level = Number(e.target.value) as CpuSettings['level']
                          setWatch({ [player]: { ...draft.watch[player], level } })
                        }}
                      >
                        {draft.watch[player].character === 'random' && (
                          <option value="">おまかせ</option>
                        )}
                        {CPU_LEVELS.map((level) => (
                          <option key={level} value={level}>
                            段階 {level}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label
                      className="game-start-settings__field"
                      htmlFor={`${id}-${player}-character`}
                    >
                      <span>{sideTitle(player, null)}の相手</span>
                      <select
                        id={`${id}-${player}-character`}
                        value={draft.watch[player].character}
                        onChange={(e) => {
                          const character = e.target.value as CpuSettings['character']
                          setWatch({ [player]: strengthOf(character, draft.watch[player].level) })
                        }}
                      >
                        <option value="random">おまかせ</option>
                        {availableCharacters(null, player).map((character) => (
                          <option key={character} value={character}>
                            {characterOption(character)}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <div className="game-start-settings__scale">
                    <span className="game-start-settings__level-text">
                      {draft.watch[player].character === 'random'
                        ? LEVEL_FOLLOWS_TEXT
                        : cpuLevelText(draft.watch[player].level)}
                    </span>
                  </div>
                </fieldset>
              ))}
              <fieldset className="game-start-settings__group">
                <legend>速さ（1 手ごとの間）</legend>
                <div className="game-start-settings__row game-start-settings__row--three">
                  {WATCH_SPEEDS.map((speed) => (
                    <label key={speed} className="game-start-settings__choice">
                      <input
                        type="radio"
                        name={`${id}-speed`}
                        checked={draft.watch.speed === speed}
                        onChange={() => setWatch({ speed })}
                      />
                      <span>{WATCH_SPEED_LABELS[speed]}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            </>
          ) : vsCpu ? (
            <>
              <div className="game-start-cpu-profile" data-testid="cpu-profile">
                {chosen ? (
                  <CpuAvatar character={chosen} kind="full" />
                ) : (
                  <span className="character-card__unknown" aria-hidden="true">
                    ？
                  </span>
                )}
                <p>
                  <strong>
                    {chosen
                      ? CPU_CHARACTERS[chosen].name
                      : characters.length > 0
                        ? 'おまかせ'
                        : 'CPU'}
                  </strong>
                  {chosen && <small>{profileText(chosen)}</small>}
                  <span>
                    {chosen
                      ? CPU_CHARACTERS[chosen].choice
                      : characters.length > 0
                        ? 'だれが来るかは、始まってからのお楽しみ'
                        : 'この手合割で選べる相手は、まだいません'}
                  </span>
                </p>
                <Button disabled={characters.length === 0} onClick={() => setPicking(true)}>
                  相手を変える
                </Button>
              </div>
              <fieldset className="game-start-settings__group" disabled={levelFollowsCharacter}>
                <legend>難易度</legend>
                <div className="game-start-settings__levels">
                  {CPU_LEVELS.map((level) => (
                    <label key={level} className="game-start-settings__choice">
                      <input
                        type="radio"
                        name={`${id}-level`}
                        aria-label={`段階 ${level}`}
                        checked={!levelFollowsCharacter && draft.cpu.level === level}
                        onChange={() => setCpu({ level })}
                      />
                      <span>{level}</span>
                    </label>
                  ))}
                </div>
                <div className="game-start-settings__scale">
                  <span aria-hidden="true">弱い</span>
                  <span className="game-start-settings__level-text" role="status">
                    {levelFollowsCharacter ? LEVEL_FOLLOWS_TEXT : cpuLevelText(draft.cpu.level)}
                  </span>
                  <span aria-hidden="true">強い</span>
                </div>
              </fieldset>
              <div className="game-start-settings__row game-start-settings__row--three game-start-settings__cpu">
                {handicapField}
                {handicap ? (
                  <label className="game-start-settings__field" htmlFor={`${id}-handicap-side`}>
                    <span>駒を落とす側</span>
                    <select
                      id={`${id}-handicap-side`}
                      value={draft.cpu.handicapSide}
                      onChange={(e) =>
                        setCpu({ handicapSide: e.target.value as CpuSettings['handicapSide'] })
                      }
                    >
                      <option value="cpu">CPU</option>
                      <option value="human">あなた</option>
                    </select>
                  </label>
                ) : (
                  <label className="game-start-settings__field" htmlFor={`${id}-side`}>
                    <span>あなたの手番</span>
                    <select
                      id={`${id}-side`}
                      value={draft.cpu.side}
                      onChange={(e) => setCpu({ side: e.target.value as SideChoice })}
                    >
                      <option value="random">振り駒</option>
                      <option value="sente">先手</option>
                      <option value="gote">後手</option>
                    </select>
                  </label>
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
          <p className="game-start-guide">{cpuGuide(draft)}自分の駒は、いつも手前に置きます。</p>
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
        {!watching && <p className="game-start-time-rule">{timeGuide(timeControl)}</p>}
      </div>
    </Dialog>
  )
}
