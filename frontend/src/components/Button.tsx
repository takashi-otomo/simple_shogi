import type { ComponentPropsWithRef } from 'react'
import './Button.css'

export interface ButtonProps extends ComponentPropsWithRef<'button'> {
  kind?: 'primary' | 'secondary' | 'danger' | 'danger-outline' | 'quiet' | 'danger-quiet'
  /** md: 通常、sm: 履歴タブなどの小さいボタン */
  size?: 'md' | 'sm'
}

export function Button({
  kind = 'secondary',
  size = 'md',
  type = 'button',
  className,
  ...rest
}: ButtonProps) {
  return (
    <button
      {...rest}
      type={type}
      className={className ? `button ${className}` : 'button'}
      data-kind={kind}
      data-size={size}
    />
  )
}
