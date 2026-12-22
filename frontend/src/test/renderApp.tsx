import { render, type RenderOptions } from '@testing-library/react'
import { App, type AppProps } from '../App'
import type { AppServices } from '../application/appServices'
import { createBrowserServices } from '../composition/browserServices'

/** App を描画する。services は、渡したものだけを偽の実装に差し替える（ほかはブラウザの実装） */
export function renderApp(
  { services, ...props }: Omit<AppProps, 'services'> & { services?: Partial<AppServices> } = {},
  options?: RenderOptions
) {
  return render(<App {...props} services={{ ...createBrowserServices(), ...services }} />, options)
}
