/** 対局の開始のダイアログで使う欄 */
import type { ReactNode } from 'react'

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
  options: readonly { readonly value: T; readonly label: string; readonly disabled?: boolean }[]
  value: T
  onChange: (value: T) => void
  /** 選べるものの後に、同じ並びで置くもの */
  extra?: ReactNode
}

/** 横に並べたボタンから 1 つを選ぶ欄 */
export function ChoiceRow<T extends string>({
  legend,
  name,
  options,
  value,
  onChange,
  extra
}: ChoiceRowProps<T>) {
  const columns = extra ? 'four' : options.length === 2 ? 'two' : 'three'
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
              disabled={option.disabled}
              onChange={() => onChange(option.value)}
            />
            <span>{option.label}</span>
          </label>
        ))}
        {extra}
      </div>
    </fieldset>
  )
}
