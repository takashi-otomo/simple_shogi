/**
 * 人物の設定シート（docs/characters）と一覧（docs/cpu-characters.md）の食い違いを調べる。
 * 読んで判断する点は、エージェントが見る（docs/character-sheets/adding.md）
 */
import { readdir, readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

export interface Relation {
  kind: string
  /** 相手の id */
  to: string
  name: string
}

export interface Sheet {
  file: string
  name: string
  form: string
  fields: Record<string, string>
  relations: Relation[]
  /** ほかの人物の名前を探す範囲（将棋・人となり・口上） */
  body: string
  /** 「### 絵」の節 */
  pictures: string[]
}

const REQUIRED = [
  ...['id', 'フルネーム', '読み', '性別', '姿', '出身', '仕事', '話し方'],
  ...['本来のレベル', '得意戦法', '主に指すこと', '弱点', '始めたきっかけ'],
  ...['好きなもの', '苦手なもの', 'くせ', '夢', '秘密'],
  ...['相手に選んだとき', '対局の始め', '勝ったとき', '負けたとき', '引き分け']
]
const MAX_RELATIONS = 3
const ANIMAL_WORDS = ['しっぽ', 'くちばし', '尾羽', '毛づくろい', '前足', '巣穴']
const WOMEN_RATIO = { min: 0.6, max: 0.8 }

/** 年齢の欄の名前。人間には「人間換算」を付けない */
const ageKey = (form: string) => (form === '人間' ? '年齢' : '年齢（人間換算）')

const section = (text: string, title: string) =>
  text.split(/^## /m).find((part) => part.startsWith(`${title}\n`)) ?? ''

export function parseSheet(file: string, text: string): Sheet {
  const heading = /^# (.+?)（(.+?)）/.exec(text)
  const parts = ['基本', '将棋', '人となり', '口上'].map((title) => section(text, title))
  const rows = parts.join('\n').matchAll(/^\| ([^|]+?) \| (.+) \|$/gm)
  const relations = section(text, 'つながり')
    .split('\n')
    .flatMap((line) => {
      const kind = /^- \*\*(.+?)\*\*/.exec(line)?.[1]
      if (!kind) return []
      return [...line.matchAll(/\[([^\]]+)\]\(([\w-]+)\.md\)/g)].map(([, name, to]) => ({
        kind,
        to,
        name
      }))
    })
  return {
    file,
    name: heading?.[1] ?? '',
    form: heading?.[2] ?? '',
    fields: Object.fromEntries([...rows].map(([, key, value]) => [key, value])),
    relations,
    body: parts.slice(1).join('\n'),
    pictures: text.split(/^(?=##)/m).filter((part) => part.startsWith('### 絵'))
  }
}

function checkFields({ file, form, fields, pictures }: Sheet) {
  const errors = [...REQUIRED, ageKey(form)]
    .filter((key) => !fields[key])
    .map((key) => `「${key}」の欄がない`)
  if (fields.id && fields.id !== `\`${file}\``) errors.push(`id がファイル名と違う（${fields.id}）`)
  if (fields['姿'] && fields['姿'] !== form) errors.push('「姿」が見出しと違う')
  if (fields['読み'] && !/^[ぁ-ゖー・ ]+（呼び名は「[ぁ-ゖー]+」）$/.test(fields['読み']))
    errors.push('「読み」が「ひらがな（呼び名は「ひらがな」）」の形でない')
  if (pictures.length > 1) errors.push(`「### 絵」が ${pictures.length} つある`)
  const text = pictures.join('\n')
  if (text.includes('まだない') && text.includes('design/characters/'))
    errors.push('絵があるのに「まだない」と書いてある')
  return errors
}

function checkRelations(sheet: Sheet, sheets: Sheet[]) {
  const errors: string[] = []
  const count = sheet.relations.filter(({ kind }) => kind !== '学校').length
  if (count > MAX_RELATIONS) errors.push(`関係が ${count} つある（${MAX_RELATIONS} つまで）`)
  for (const { kind, to, name } of sheet.relations) {
    const other = sheets.find(({ file }) => file === to)
    if (!other) errors.push(`つながりの相手「${name}」のシートがない`)
    else if (other.name !== name)
      errors.push(`つながりの「${name}」は、いまの名前（${other.name}）と違う`)
    else if (!other.relations.some((back) => back.kind === kind && back.to === sheet.file))
      errors.push(`${name}との「${kind}」が、相手のシートにない`)
  }
  return errors
}

function checkBody(sheet: Sheet, sheets: Sheet[]) {
  const related = new Set([sheet.file, ...sheet.relations.map(({ to }) => to)])
  const errors = sheets
    .filter(
      ({ file, name }) => !related.has(file) && name !== sheet.name && sheet.body.includes(name)
    )
    .map(({ name }) => `関係のない人物「${name}」の名前が、設定か口上にある`)
  if (sheet.form === '人間')
    for (const word of ANIMAL_WORDS)
      if (sheet.body.includes(word)) errors.push(`人間の人物に「${word}」がある`)
  return errors
}

function checkList(sheet: Sheet, list: string) {
  const row = list.split('\n').find((line) => line.includes(`](characters/${sheet.file}.md) |`))
  if (!row) return ['一覧に行がない']
  const cells = row.split('|').map((cell) => cell.trim())
  const { fields } = sheet
  const age = (text = '') => /^\d+/.exec(text)?.[0] ?? ''
  const expected: [string, string, string][] = [
    ['レベル', cells[1], age(fields['本来のレベル'])],
    ['呼び名', /\[(.+?)\]/.exec(cells[2])?.[1] ?? '', sheet.name],
    ['名前と読み', cells[3], `${fields['フルネーム']}<br>${(fields['読み'] ?? '').split('（')[0]}`],
    ['姿', cells[4], sheet.form],
    ['性別', cells[5], fields['性別'] ?? ''],
    ['年齢', cells[6], age(fields[ageKey(sheet.form)] ?? fields['年齢（人間換算）'])]
  ]
  return expected
    .filter(([, actual, want]) => actual !== want)
    .map(
      ([key, actual, want]) => `一覧の「${key}」がシートと違う（一覧 ${actual}、シート ${want}）`
    )
}

export function checkCharacters(sheets: Sheet[], list: string) {
  const errors = sheets.flatMap((sheet) =>
    [
      ...checkFields(sheet),
      ...checkRelations(sheet, sheets),
      ...checkBody(sheet, sheets),
      ...checkList(sheet, list),
      ...(sheets.some((other) => other !== sheet && other.name === sheet.name)
        ? [`同じ呼び名「${sheet.name}」の人物がいる`]
        : [])
    ].map((error) => `${sheet.file}: ${error}`)
  )
  const women = sheets.filter(({ fields }) => fields['性別'] === '女').length
  const ratio = women / sheets.length
  const warnings =
    ratio < WOMEN_RATIO.min || ratio > WOMEN_RATIO.max
      ? [`女性の割合が ${Math.round(ratio * 100)}%（目安は 7 割くらい）`]
      : []
  return { errors, warnings }
}

async function main() {
  const docs = fileURLToPath(new URL('../../../docs/', import.meta.url))
  const files = (await readdir(`${docs}characters`)).filter((file) => file.endsWith('.md')).sort()
  const sheets = await Promise.all(
    files.map(async (file) =>
      parseSheet(file.slice(0, -3), await readFile(`${docs}characters/${file}`, 'utf8'))
    )
  )
  const { errors, warnings } = checkCharacters(
    sheets,
    await readFile(`${docs}cpu-characters.md`, 'utf8')
  )
  for (const warning of warnings) console.log(`注意 ${warning}`)
  for (const error of errors) console.error(`直す ${error}`)
  console.log(`${sheets.length} 人を調べた。直す所は ${errors.length} 件`)
  if (errors.length) process.exitCode = 1
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await main()
