/** ブラウザーで、招待の画像を作り、相手に渡す */
import type { InvitationCard, InvitationSender } from '../../application/ports/invitationSender'
import { saveBlob } from './saveBlob'

const FILE_NAME = 'shogi-invitation.png'
const FONT = '"Zen Kaku Gothic New", "Hiragino Sans", sans-serif'
const WIDTH = 720
const MARGIN = 40
const QR_SIZE = 520
/** 読み取りに要る、まわりの余白（点の数） */
const QUIET = 4

async function draw({ title, modules, lines, link }: InvitationCard): Promise<Blob> {
  const rows = [
    { text: title, size: 40, weight: 700, y: 72 },
    ...lines.map((text, i) => ({ text, size: 28, weight: 700, y: 660 + i * 44 })),
    { text: link, size: 20, weight: 400, y: 660 + lines.length * 44 }
  ]
  const fontOf = ({ weight, size }: (typeof rows)[number]) => `${weight} ${size}px ${FONT}`
  // 書体を読み込めなくても、端末の書体で描ける
  await Promise.all(rows.map((row) => document.fonts.load(fontOf(row), row.text))).catch(() => {})

  const canvas = document.createElement('canvas')
  canvas.width = WIDTH
  canvas.height = rows[rows.length - 1].y + MARGIN
  const context = canvas.getContext('2d')
  if (!context) throw new Error('画像を作れません')
  context.fillStyle = '#ffffff'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.fillStyle = '#000000'
  context.textAlign = 'center'
  for (const row of rows) {
    context.font = fontOf(row)
    context.fillText(row.text, WIDTH / 2, row.y, WIDTH - MARGIN * 2)
  }
  // 点の境目がぼやけないよう、整数の大きさで描く
  const dot = Math.floor(QR_SIZE / (modules.length + QUIET * 2))
  const left = Math.floor((WIDTH - dot * modules.length) / 2)
  const top = 92 + Math.floor((QR_SIZE - dot * modules.length) / 2)
  modules.forEach((row, y) =>
    row.forEach((dark, x) => dark && context.fillRect(left + x * dot, top + y * dot, dot, dot))
  )
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('画像を作れません'))))
  )
}

export function createInvitationSender(): InvitationSender {
  return {
    // iPadOS は Mac と名乗るので、指で触れるかも見る
    onPhone:
      /Android|iPhone|iPad/.test(navigator.userAgent) ||
      (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1),
    draw,
    save: (image) => saveBlob(FILE_NAME, image),
    async copy(image) {
      await navigator.clipboard.write([new ClipboardItem({ [image.type]: image })])
    },
    share:
      typeof navigator.share === 'function'
        ? async (text, image) => {
            const files = image ? [new File([image], FILE_NAME, { type: image.type })] : []
            const withImage = files.length > 0 && navigator.canShare?.({ text, files })
            // 共有の画面を閉じただけのときも失敗になる
            await navigator.share(withImage ? { text, files } : { text }).catch(() => {})
          }
        : null
  }
}
