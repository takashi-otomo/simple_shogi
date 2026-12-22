import { useEffect, useId, useState } from 'react'
import {
  BYOYOMI_OPTIONS,
  MAIN_TIME_OPTIONS,
  MAX_NAME_LENGTH,
  normalizeSettings
} from '../domain/settings/settings'
import { formatByoyomi, formatMainTime } from '../presentation/format'
import type { GameSettings } from '../domain/settings/types'
import type { TimeControl } from '../domain/clock/types'
import { Button } from './Button'
import { Dialog } from './Dialog'
import './GameStartDialog.css'

export interface GameStartDialogProps {
  open: boolean
  /** 開いたときに入力欄へ入れる設定（保存は呼び出し側が行う） */
  settings: GameSettings
  onStart: (settings: GameSettings) => void
  onCancel: () => void
}

/** 選んだ持ち時間に合わせた「時間」の説明 */
function timeGuide({ mainSeconds, byoyomiSeconds }: TimeControl): string {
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

function GameStartContent({ open, settings, onStart, onCancel }: GameStartDialogProps) {
  const [draft, setDraft] = useState<GameSettings>(() => normalizeSettings(settings))
  const id = useId()

  const start = () => onStart(normalizeSettings(draft))

  useEffect(() => {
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
  }, [draft, onStart])

  const setName = (player: 'sente' | 'gote', value: string) =>
    setDraft((d) => ({ ...d, players: { ...d.players, [player]: value } }))
  const setTime = (key: keyof TimeControl, value: number) =>
    setDraft((d) => ({ ...d, timeControl: { ...d.timeControl, [key]: value } }))

  const guide = [
    ['▲ 先手', '手前側。最初に指します'],
    ['△ 後手', '奥側']
  ]

  return (
    <Dialog
      open={open}
      title="対局を始めますか？"
      message="先手（手前側）から指します。「対局を始める」を押すと時計が動き出します。"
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
      <div className="game-start-settings">
        <fieldset className="game-start-settings__group">
          <legend>対局者</legend>
          <div className="game-start-settings__row">
            <label className="game-start-settings__field" htmlFor={`${id}-sente`}>
              <span>先手の名前</span>
              <input
                id={`${id}-sente`}
                type="text"
                maxLength={MAX_NAME_LENGTH}
                placeholder="先手"
                value={draft.players.sente}
                onChange={(e) => setName('sente', e.target.value)}
              />
            </label>
            <label className="game-start-settings__field" htmlFor={`${id}-gote`}>
              <span>後手の名前</span>
              <input
                id={`${id}-gote`}
                type="text"
                maxLength={MAX_NAME_LENGTH}
                placeholder="後手"
                value={draft.players.gote}
                onChange={(e) => setName('gote', e.target.value)}
              />
            </label>
          </div>
        </fieldset>
        <fieldset className="game-start-settings__group">
          <legend>持ち時間</legend>
          <div className="game-start-settings__row">
            <label className="game-start-settings__field" htmlFor={`${id}-main`}>
              <span>持ち時間</span>
              <select
                id={`${id}-main`}
                value={draft.timeControl.mainSeconds}
                onChange={(e) => setTime('mainSeconds', Number(e.target.value))}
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
                onChange={(e) => setTime('byoyomiSeconds', Number(e.target.value))}
              >
                {BYOYOMI_OPTIONS.map((s) => (
                  <option key={s} value={s}>
                    {formatByoyomi(s)}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </fieldset>
      </div>
      <dl className="game-start-guide">
        {guide.map(([term, description]) => (
          <div key={term} className="game-start-guide__row">
            <dt>{term}</dt>
            <dd>{description}</dd>
          </div>
        ))}
      </dl>
      <p className="game-start-time-rule">{timeGuide(draft.timeControl)}</p>
    </Dialog>
  )
}
