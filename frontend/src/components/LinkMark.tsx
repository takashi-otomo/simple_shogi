import type { LinkState } from '../application/online/roomConnection'
import { LINK_LABELS } from '../presentation/onlineText'
import './LinkMark.css'

/** 自分の端末が、サーバーにつながっているかの印 */
export function LinkMark({ state }: { state: LinkState }) {
  return (
    <span className="link-mark" role="status" data-state={state}>
      <svg viewBox="0 0 14 14" width="14" height="14" aria-hidden="true">
        <path d="M0 9h3v5H0z" />
        <path d="M5 5h3v9H5z" />
        <path d="M10 1h3v13h-3z" />
        {state === 'lost' && <path className="link-mark__cut" d="M1 1l12 12" />}
      </svg>
      {LINK_LABELS[state]}
    </span>
  )
}
