import type { TimeControl } from '../domain/clock/types'
import {
  BYOYOMI_OPTIONS,
  CONSIDERATION_OPTIONS,
  MAIN_TIME_OPTIONS
} from '../domain/settings/settings'
import { formatByoyomi, formatConsideration, formatMainTime } from '../presentation/format'
import { SelectField } from './GameStartFields'

export interface TimeFieldsProps {
  id: string
  value: TimeControl
  onChange: (time: Partial<TimeControl>) => void
  /** 時間制限なしを選べないようにする */
  limited?: boolean
}

/** 持ち時間・秒読み・考慮時間・計り方の 4 欄 */
export function TimeFields({ id, value, onChange, limited = false }: TimeFieldsProps) {
  const { mainSeconds, byoyomiSeconds, considerationCount = 0, counting = 'chess' } = value
  const mains = MAIN_TIME_OPTIONS.filter((s) => !limited || s > 0 || byoyomiSeconds > 0)
  const byoyomis = BYOYOMI_OPTIONS.filter((s) => !limited || s > 0 || mainSeconds > 0)
  return (
    <fieldset className="game-start-settings__group">
      <legend>持ち時間</legend>
      <div className="game-start-settings__row game-start-settings__row--four">
        <SelectField
          id={`${id}-main`}
          label="持ち時間"
          value={mainSeconds}
          onChange={(chosen) => onChange({ mainSeconds: Number(chosen) })}
        >
          {mains.map((s) => (
            <option key={s} value={s}>
              {formatMainTime(s)}
            </option>
          ))}
        </SelectField>
        <SelectField
          id={`${id}-byoyomi`}
          label="秒読み"
          value={byoyomiSeconds}
          onChange={(chosen) => onChange({ byoyomiSeconds: Number(chosen) })}
        >
          {byoyomis.map((s) => (
            <option key={s} value={s}>
              {formatByoyomi(s)}
            </option>
          ))}
        </SelectField>
        <SelectField
          id={`${id}-consideration`}
          label="考慮時間"
          disabled={byoyomiSeconds === 0}
          value={byoyomiSeconds === 0 ? 0 : considerationCount}
          onChange={(chosen) => onChange({ considerationCount: Number(chosen) })}
        >
          {CONSIDERATION_OPTIONS.map((count) => (
            <option key={count} value={count}>
              {formatConsideration(count)}
            </option>
          ))}
        </SelectField>
        <SelectField
          id={`${id}-counting`}
          label="計り方"
          disabled={mainSeconds === 0}
          value={counting}
          onChange={(chosen) =>
            onChange({ counting: chosen === 'stopwatch' ? 'stopwatch' : undefined })
          }
        >
          <option value="chess">チェスクロック</option>
          <option value="stopwatch">ストップウォッチ</option>
        </SelectField>
      </div>
    </fieldset>
  )
}
