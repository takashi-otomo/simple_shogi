/** 招待を渡すときの、文・共有先のリンク・QR コード */
import qrcode from 'qrcode-generator'

/** 相手の端末の時間帯は分からないので、日本時間と書いて送る */
const EXPIRY_FORMAT = new Intl.DateTimeFormat('ja-JP', {
  timeZone: 'Asia/Tokyo',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  hourCycle: 'h23'
})

/** 有効期限。前の版で作った招待では分からない */
export function expiryText(expiresAt: number | undefined): string {
  if (expiresAt === undefined) return 'リンクを作ってから 24 時間'
  const parts = Object.fromEntries(
    EXPIRY_FORMAT.formatToParts(expiresAt).map(({ type, value }) => [type, value])
  )
  return `${parts.month}月${parts.day}日 ${Number(parts.hour)}:${parts.minute}（日本時間）`
}

export const INVITATION_TITLE = '将棋の対局への招待'

const messageOf = (expiresAt: number | undefined) =>
  `${INVITATION_TITLE}です。リンクを開くと、登録なしで指せます（先に開いた 1 人だけ）。\n有効期限: ${expiryText(expiresAt)}`

export const invitationText = (link: string, expiresAt: number | undefined): string =>
  `${messageOf(expiresAt)}\n${link}`

export interface SharePage {
  readonly name: string
  readonly href: string
}

/** 共有先の、文を入れた投稿の画面。画像はリンクでは渡せない */
export function sharePages(
  link: string,
  expiresAt: number | undefined,
  onPhone: boolean
): readonly SharePage[] {
  const address = (base: string, values: Record<string, string>) =>
    // 空白を + にすると、そのまま + と出る共有先がある
    `${base}?${new URLSearchParams(values).toString().replaceAll('+', '%20')}`
  const parts = { text: messageOf(expiresAt), url: link }
  return [
    { name: 'X', href: address('https://x.com/intent/tweet', parts) },
    { name: 'Threads', href: address('https://www.threads.com/intent/post', parts) },
    {
      name: 'LINE',
      // line.me のリンクは、スマホの LINE だけが開ける
      href: onPhone
        ? address('https://line.me/R/share', { text: invitationText(link, expiresAt) })
        : address('https://social-plugins.line.me/lineit/share', parts)
    }
  ]
}

/** QR コードの点。true が黒 */
export function qrModules(text: string): readonly (readonly boolean[])[] {
  const code = qrcode(0, 'M')
  code.addData(text)
  code.make()
  const all = Array.from({ length: code.getModuleCount() }, (_, i) => i)
  return all.map((row) => all.map((col) => code.isDark(row, col)))
}
