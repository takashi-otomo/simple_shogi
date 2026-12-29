import { useEffect, useState } from 'react'
import { ABANDON_MS } from '../application/online/protocol'
import type { StopReason } from '../application/online/roomConnection'
import { formatClock } from '../presentation/format'
import { STOP_TEXTS } from '../presentation/onlineText'
import { Button } from './Button'
import './OnlineStatus.css'

/** 自分の通信が切れて、指せないこと */
export function LinkLost({ stopped }: { stopped: StopReason | null }) {
  return (
    <p className="online-status" role="alert">
      {stopped ? STOP_TEXTS[stopped] : '通信が切れました。つなぎ直しています…時計は進んでいます。'}
    </p>
  )
}

export interface PeerLostProps {
  /** 相手がつながらなくなった時刻（ミリ秒） */
  since: number
  /** 相手の番が始まった時刻。待つ長さは、遅いほうから数える */
  turnSince: number
  onClaim: () => void
}

/** 手番の相手がつながっていないこと。3 分たったら勝ちにできる */
export function PeerLost({ since, turnSince, onClaim }: PeerLostProps) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  const waited = Math.max(0, now - Math.max(since, turnSince))
  const ready = waited >= ABANDON_MS
  return (
    <div className="online-status">
      <p>
        {`相手の通信が切れています（${formatClock(Math.floor(waited / 1000))}）。${ready ? '勝ちにできます。' : '3 分たつと、勝ちにできます。'}`}
      </p>
      <Button size="sm" disabled={!ready} onClick={onClaim}>
        勝ちにする
      </Button>
    </div>
  )
}
