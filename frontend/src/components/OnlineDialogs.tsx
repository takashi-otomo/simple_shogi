/** オンラインの対局が始まる前の画面（デザイン 02x・02y） */
import { useEffect, useState } from 'react'
import type { LinkState } from '../application/online/keepLine'
import type { StopReason } from '../application/online/roomConnection'
import { MATCH_TERMS, type RoomTerms } from '../application/online/protocol'
import type { Invitation } from '../hooks/useOnlineGame'
import type { SideChoice } from '../domain/settings/types'
import {
  PROBLEM_TEXTS,
  sideText,
  STOP_TEXTS,
  termsRows,
  wishedSide
} from '../presentation/onlineText'
import { formatClock } from '../presentation/format'
import { Button } from './Button'
import { Dialog } from './Dialog'
import { LinkMark } from './LinkMark'
import './OnlineDialogs.css'

export function Terms({ rows }: { rows: ReturnType<typeof termsRows> }) {
  return (
    <dl className="online-terms">
      {rows.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  )
}

/** 条件が届く前に、同じ大きさで先に出しておく骨組み */
function TermsSkeleton() {
  return (
    <div className="online-terms" data-testid="terms-skeleton" aria-hidden="true">
      {['3em', '9em', '7em'].map((width) => (
        <div key={width}>
          <span className="skeleton" style={{ width: '4em' }} />
          <span className="skeleton" style={{ width }} />
        </div>
      ))}
    </div>
  )
}

export interface WaitingDialogProps {
  /** 自分が招待したときの条件。招待を受けた側では null */
  invites: { terms: RoomTerms; side: SideChoice } | null
  invitationLink: string
  link: LinkState
  stopped: StopReason | null
  /** 端末の共有の画面を開く。使わないなら null */
  share: ((link: string) => Promise<void>) | null
  onCopy: (text: string) => Promise<unknown>
  onCancel: () => void
}

/** 相手が来るのを待つ */
export function WaitingDialog({
  invites,
  invitationLink,
  link,
  stopped,
  share,
  onCopy,
  onCancel
}: WaitingDialogProps) {
  const [copied, setCopied] = useState<boolean | null>(null)
  const copy = () =>
    onCopy(invitationLink).then(
      () => setCopied(true),
      () => setCopied(false)
    )

  if (stopped) {
    return (
      <Dialog
        open
        title="対局を始められません"
        message={STOP_TEXTS[stopped]}
        onClose={onCancel}
        actions={<Button onClick={onCancel}>閉じる</Button>}
      />
    )
  }

  const copyButton = (
    <Button kind={share ? 'secondary' : 'primary'} onClick={copy}>
      {copied ? 'コピーしました' : 'リンクをコピー'}
    </Button>
  )
  return (
    <Dialog
      open
      title="相手を待っています"
      className="online-dialog"
      message={
        invites
          ? 'このリンクを相手に送ってください。相手が開くと、対局が始まります。'
          : '相手の画面がつながると、対局が始まります。'
      }
      initialFocus="content"
      actions={<Button onClick={onCancel}>{invites ? '招待をやめる' : 'やめる'}</Button>}
    >
      {invites && (
        <>
          <div className="online-link">
            <input
              type="text"
              readOnly
              aria-label="招待のリンク"
              value={invitationLink}
              onFocus={(event) => event.target.select()}
            />
            {share && (
              <Button kind="primary" onClick={() => void share(invitationLink)}>
                共有する
              </Button>
            )}
            {copyButton}
          </div>
          {copied === false && (
            <p className="online-problem" role="alert">
              コピーできませんでした。リンクを選んで、コピーしてください。
            </p>
          )}
          <Terms
            rows={termsRows(invites.terms, {
              label: '手番',
              value: wishedSide(invites.side, invites.terms.handicap !== null)
            })}
          />
        </>
      )}
      <div className="online-note">
        <p>
          {invites
            ? 'この画面を開いたまま待ってください。リンクは 24 時間使えます。'
            : 'この画面を開いたまま待ってください。'}
        </p>
        <LinkMark state={link} />
      </div>
    </Dialog>
  )
}

/** 相手を探すときの条件 */
export function MatchTerms() {
  return <Terms rows={termsRows(MATCH_TERMS, { label: '手番', value: '振り駒' })} />
}

/** これだけ見つからなければ、ほかの遊び方もすすめる */
const LONG_SEARCH_MS = 60_000

export interface SearchDialogProps {
  /** 探し始めた時刻（ミリ秒） */
  since: number
  link: LinkState
  onCancel: () => void
  onPlayCpu: () => void
  onInvite: () => void
}

/** 相手を探している */
export function SearchDialog({ since, link, onCancel, onPlayCpu, onInvite }: SearchDialogProps) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  const waited = Math.max(0, now - since)
  const long = waited >= LONG_SEARCH_MS
  return (
    <Dialog
      open
      title="相手を探しています"
      className="online-dialog"
      message={
        long
          ? 'まだ見つかっていません。このまま待つこともできます。'
          : '見つかると、すぐに対局が始まります。'
      }
      initialFocus="content"
      actions={
        <>
          <Button onClick={onCancel}>やめる</Button>
          {long && (
            <>
              <Button onClick={onPlayCpu}>CPU と指す</Button>
              <Button onClick={onInvite}>友だちを招待</Button>
            </>
          )}
        </>
      }
    >
      <MatchTerms />
      <div className="online-note">
        <p>{`探し始めてから ${formatClock(Math.floor(waited / 1000))}`}</p>
        <LinkMark state={link} />
      </div>
    </Dialog>
  )
}

export interface InvitationDialogProps {
  invitation: Invitation
  busy: boolean
  onAccept: () => void
  onRetry: () => void
  onDecline: () => void
}

/** 招待のリンクを開いた */
export function InvitationDialog({
  invitation: { terms, free, problem },
  busy,
  onAccept,
  onRetry,
  onDecline
}: InvitationDialogProps) {
  const over = problem === 'full' || problem === 'gone'
  const known = terms && free && !over
  return (
    <Dialog
      open
      title="対局に招待されています"
      className="online-dialog"
      message={known || problem ? undefined : '招待を確かめています…'}
      onClose={onDecline}
      actions={
        <>
          <Button onClick={onDecline}>{over ? '閉じる' : 'やめる'}</Button>
          {!over && (
            <Button
              kind="primary"
              disabled={busy || (!known && !problem)}
              onClick={known ? onAccept : onRetry}
            >
              {known ? '対局を始める' : 'もう一度確かめる'}
            </Button>
          )}
        </>
      }
    >
      {!known && !problem && <TermsSkeleton />}
      {known && (
        <>
          <Terms
            rows={termsRows(terms, {
              label: 'あなたの手番',
              value: sideText(free, terms.handicap !== null)
            })}
          />
          <p className="online-hint">始めると、すぐに時計が動きます。</p>
        </>
      )}
      {problem && (
        <p className="online-problem" role="alert">
          {PROBLEM_TEXTS[problem]}
        </p>
      )}
    </Dialog>
  )
}
