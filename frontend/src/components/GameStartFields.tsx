/** 対局の開始のダイアログで使う欄 */
import type { ReactNode } from 'react'
import type { CpuSelection } from '../domain/settings/types'
import { styleName } from '../domain/cpu/opponent'
import { STYLE_MIN_LEVEL, type CpuStyle } from '../domain/cpu/style'

export interface SelectFieldProps {
  id: string
  label: string
  value: string | number
  disabled?: boolean
  onChange: (value: string) => void
  children: ReactNode
}

export function SelectField({ id, label, value, disabled, onChange, children }: SelectFieldProps) {
  return (
    <label className="game-start-settings__field" htmlFor={id}>
      <span>{label}</span>
      <select
        id={id}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
      >
        {children}
      </select>
    </label>
  )
}

export interface ChoiceRowProps<T extends string> {
  legend: string
  name: string
  options: readonly { readonly value: T; readonly label: string }[]
  value: T
  onChange: (value: T) => void
}

/** 横に並べたボタンから 1 つを選ぶ欄 */
export function ChoiceRow<T extends string>({
  legend,
  name,
  options,
  value,
  onChange
}: ChoiceRowProps<T>) {
  const columns = options.length === 2 ? 'two' : 'three'
  return (
    <fieldset className="game-start-settings__group">
      <legend>{legend}</legend>
      <div className={`game-start-settings__row game-start-settings__row--${columns}`}>
        {options.map((option) => (
          <label key={option.value} className="game-start-settings__choice">
            <input
              type="radio"
              name={name}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
            />
            <span>{option.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

export interface StyleFieldProps {
  id: string
  label: string
  choice: Pick<CpuSelection, 'level' | 'style'>
  /** この強さと手合割で選べる戦法 */
  styles: readonly CpuStyle[]
  onChange: (style: CpuSelection['style']) => void
}

/** 自由対戦の戦法。選べないときは、理由を欄の中に示す */
export function StyleField({ id, label, choice, styles, onChange }: StyleFieldProps) {
  const unavailable = choice.level < STYLE_MIN_LEVEL ? `レベル ${STYLE_MIN_LEVEL} から` : 'なし'
  return (
    <SelectField
      id={id}
      label={label}
      value={choice.style}
      disabled={styles.length === 0}
      onChange={(value) => onChange(value as CpuSelection['style'])}
    >
      <option value="random">{styles.length === 0 ? unavailable : 'おまかせ'}</option>
      {styles.map((style) => (
        <option key={style} value={style}>
          {styleName(style)}
        </option>
      ))}
    </SelectField>
  )
}
