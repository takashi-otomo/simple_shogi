/**
 * お知らせの本文に使える Markdown を読む。太字・リンク・箇条書き・改行だけ。
 * HTML のタグは読まず、文字のまま出す。管理画面の下見でも同じものを使う
 */
export type NoticePart =
  | { readonly kind: 'text'; readonly text: string }
  | { readonly kind: 'bold'; readonly text: string }
  | { readonly kind: 'link'; readonly text: string; readonly href: string }

export interface NoticeBlock {
  /** list の lines は 1 行が 1 項目。text の lines は改行でつなぐ */
  readonly kind: 'text' | 'list'
  readonly lines: readonly (readonly NoticePart[])[]
}

/** リンクは https だけ。ほかの書き方（javascript: など）は、リンクにせず文字のまま出す */
const INLINE = /\*\*(?<bold>[^*]+)\*\*|\[(?<label>[^[\]]+)\]\((?<href>https:\/\/[^\s()]+)\)/g
const ITEM = /^\s*[-*]\s+(?=\S)/

function readLine(line: string): NoticePart[] {
  const parts: NoticePart[] = []
  let at = 0
  for (const match of line.matchAll(INLINE)) {
    if (match.index > at) parts.push({ kind: 'text', text: line.slice(at, match.index) })
    const { bold, label, href } = match.groups!
    parts.push(bold ? { kind: 'bold', text: bold } : { kind: 'link', text: label, href })
    at = match.index + match[0].length
  }
  if (at < line.length) parts.push({ kind: 'text', text: line.slice(at) })
  return parts
}

export function readNoticeText(text: string): NoticeBlock[] {
  const blocks: { kind: NoticeBlock['kind']; lines: NoticePart[][] }[] = []
  let kind: NoticeBlock['kind'] | null = null
  for (const line of text.split(/\r?\n/)) {
    if (line.trim() === '') {
      kind = null
      continue
    }
    const next = ITEM.test(line) ? 'list' : 'text'
    if (next !== kind) blocks.push({ kind: next, lines: [] })
    kind = next
    blocks.at(-1)!.lines.push(readLine(line.replace(ITEM, '').trim()))
  }
  return blocks
}
