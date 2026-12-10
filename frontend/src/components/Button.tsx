import type { ComponentPropsWithRef } from 'react'
import './Button.css'

export interface ButtonProps extends ComponentPropsWithRef<'button'> {
  kind?: 'primary' | 'secondary' | 'danger' | 'danger-outline' | 'quiet'
}

export function Button({ kind = 'secondary', type = 'button', className, ...rest }: ButtonProps) {
  return (
    <button
      {...rest}
      type={type}
      className={className ? `button ${className}` : 'button'}
      data-kind={kind}
    />
  )
}
