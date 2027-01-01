/**
 * docs/releases のリリースノートを、アプリの画面で使う形（src/presentation/releases.json）に書き出す。
 * リリースノートを整え終わったら実行する: npm run docs:releases
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Release } from '../../src/presentation/releaseNotes'

export const NOTES_FOLDER = join(import.meta.dirname, '../../../docs/releases')
const OUTPUT = join(import.meta.dirname, '../../src/presentation/releases.json')
const MINOR = 'そのほかの軽微な修正'

interface Section {
  title: string | null
  texts: string[]
  items: string[]
}

export function parseRelease(markdown: string): Release {
  const [heading, ...lines] = markdown.replaceAll('\r', '').split('\n')
  const head = /^# v(\d+\.\d+\.\d+)（(\d{4}-\d{2}-\d{2})）$/.exec(heading)
  if (!head) throw new Error(`見出しが「# vX.Y.Z（年-月-日）」ではない: ${heading}`)
  const sections: Section[] = []
  const open = (title: string | null) => {
    const section: Section = { title, texts: [], items: [] }
    sections.push(section)
    return section
  }
  for (const line of lines.map((each) => each.trim()).filter(Boolean)) {
    // 画面は文字だけを出すので、記号がそのまま見えてしまう書き方を止める
    if (/^#{3,}|\]\(|\*\*|`/.test(line)) throw new Error(`画面に出せない書き方: ${line}`)
    if (line.startsWith('## ')) open(line.slice(3))
    else if (line.startsWith('- ')) (sections.at(-1) ?? open(null)).items.push(line.slice(2))
    else if (line.startsWith(`${MINOR}: `)) open(MINOR).texts.push(line.slice(MINOR.length + 2))
    else (sections.at(-1) ?? open(null)).texts.push(line)
  }
  return { version: head[1], date: head[2], sections }
}

/** 新しい版から順に読む */
export function readReleases(): readonly Release[] {
  return readdirSync(NOTES_FOLDER)
    .filter((file) => /^v[\d.]+\.md$/.test(file))
    .map((file) => parseRelease(readFileSync(join(NOTES_FOLDER, file), 'utf8')))
    .sort((a, b) => b.version.localeCompare(a.version, 'en', { numeric: true }))
}

if (process.argv[1] === import.meta.filename) {
  writeFileSync(OUTPUT, `${JSON.stringify(readReleases(), null, 2)}\n`)
  console.log(`${OUTPUT} を書いた`)
}
