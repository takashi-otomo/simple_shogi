/** リリースノートの下書きを、PR の「リリースノート」の欄から作る */

const HEADINGS = { 新機能: '新しい機能', 改善: '改善', 修正: '直したこと' }
const LINE = /^- (新機能|改善|修正|軽微|載せない)(?:[:：]\s*(.+))?$/

/** マージのコミットの題から、PR の番号を取り出す。同じ番号は 1 度だけ */
export function mergedPulls(subjects) {
  const numbers = subjects.map((subject) => /^Merge pull request #(\d+) /.exec(subject)?.[1])
  return [...new Set(numbers.filter(Boolean).map(Number))]
}

/** PR の本文から、区分と文を読む。書いていないか、文が抜けていれば null */
export function readNotes(body) {
  const text = body.replace(/\r/g, '').replace(/<!--[\s\S]*?-->/g, '')
  const section = /^## リリースノート\n([\s\S]*?)(?=^## |$(?![\s\S]))/m.exec(text)?.[1] ?? ''
  const notes = []
  for (const line of section.split('\n')) {
    const match = LINE.exec(line.trim())
    if (!match) continue
    const [, kind, words = ''] = match
    if (kind !== '載せない' && words.trim() === '') return null
    notes.push({ kind, text: words.trim().replace(/。$/, '') })
  }
  return notes.length > 0 ? notes : null
}

/** 本文を組み立てる。軽微な修正は 1 行にまとめ、「載せない」は出さない */
export function buildNotes(version, date, notes) {
  const texts = (kind) => notes.filter((note) => note.kind === kind).map(({ text }) => text)
  const blocks = [`# ${version}（${date}）`]
  for (const [kind, heading] of Object.entries(HEADINGS)) {
    const list = texts(kind)
    if (list.length > 0) blocks.push(`## ${heading}`, list.map((text) => `- ${text}`).join('\n'))
  }
  const minor = [...new Set(texts('軽微'))]
  if (minor.length > 0) blocks.push(`そのほかの軽微な修正: ${minor.join('、')}。`)
  if (blocks.length === 1) blocks.push('使う人に見える変更はありません。')
  return `${blocks.join('\n\n')}\n`
}

/** 公開してはいけない語が入っている行。語の一覧は 1 行に 1 つで、# から始まる行は読み飛ばす */
export function forbiddenLines(text, list) {
  const words = list
    .split('\n')
    .map((word) => word.trim().toLowerCase())
    .filter((word) => word !== '' && !word.startsWith('#'))
  if (words.length === 0) throw new Error('公開してはいけない語の一覧が空')
  return text.split('\n').filter((line) => words.some((word) => line.toLowerCase().includes(word)))
}
