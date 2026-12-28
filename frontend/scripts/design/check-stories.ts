/**
 * ストーリーごとに、設定シート・一覧・関係の一覧・相関図・名簿の食い違いを調べる。
 * 読んで判断する点は、エージェントが見る（docs/stories/README.md の「整合性の検査」）
 */
import { readdir, readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import type { CpuCharacter, StoryId } from '../../src/domain/cpu/character'
import { CPU_LEVELS, type CpuLevel } from '../../src/domain/cpu/levels'
import { styleName } from '../../src/domain/cpu/opponent'
import { STORIES as APP_STORIES } from '../../src/domain/cpu/story'
import { characterText } from '../../src/presentation/cpuCharacters'
import type { CharacterText } from '../../src/presentation/stories/types'

export interface Member {
  id: string
  /** 相関図と名簿で使う短い名前（「先生」は付けない） */
  name: string
  surname: string
  /** 「名字 名前（読み）」 */
  fullName: string
  level: number
  /** 相関図に出さない人物は null */
  age: number | null
  /** 「つながり」の節 */
  links: string
  text: string
}

export interface Relation {
  label: string
  pairs: [string, string][]
}

export interface Story {
  members: Member[]
  doc: string
  diagram: string
  /** 一覧の形が違うストーリー（こもれび町）は、一覧を別の検査で見る */
  ownList?: boolean
}

/** レベルごとの人数（docs/stories/roster.md の決定） */
const COUNTS = Array.from({ length: 20 }, (_, i) => (i < 3 ? 3 : i < 14 ? 2 : 1))
/** 線の名前に、このどれかが入っていれば、関係の種類が分かる */
const KIND_WORDS = [
  ...['親子', '親と子', '姉', '兄', '弟', '妹', '夫婦', '祖母', '祖父', 'いとこ', '家族'],
  ...['師弟', '師匠', '弟子', '先生', '教え子', '担任', '顧問', '部長', '部員', '先輩', '同級生'],
  ...['ライバル', '仲間', '仲良し', '友だち', '親友', '幼なじみ', '相棒', '相手', '仕事', '編集者'],
  ...['大家', '店主', '客', '同僚', 'なぞ']
]
const MAX_LABEL = 12

const bare = (name: string) => name.replace(/先生$/, '')
const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const cellsOf = (line: string) =>
  line
    .split('|')
    .slice(1, -1)
    .map((cell) => cell.trim())

/** 見出しに「つながり」を含む節。下の階層の見出しは含める */
function linksOf(text: string) {
  const lines = text.split('\n')
  const start = lines.findIndex((line) => /^#{2,3} .*つながり/.test(line))
  if (start < 0) return ''
  const depth = /^#+/.exec(lines[start])![0].length
  const end = lines.findIndex(
    (line, i) => i > start && /^#{2,} /.test(line) && /^#+/.exec(line)![0].length <= depth
  )
  return lines.slice(start, end < 0 ? undefined : end).join('\n')
}

export function parseMember(id: string, text: string): Member {
  const field = (key: string) => new RegExp(`^\\| ${key} \\| (.+) \\|$`, 'm').exec(text)?.[1] ?? ''
  const number = (value: string) => Number(/\d+/.exec(value)?.[0] ?? NaN)
  const heading = /^# (.+?)（/.exec(text)?.[1] ?? ''
  const names = field('名前・読み') || field('名前')
  // 読みは「名前（読み）」の中か、「読み」の欄にある。原語のつづりが並ぶときは、ひらがなのほうを取る
  const reading = /[ぁ-ゖー][ぁ-ゖー ]+(?=[）（]|$)/.exec(
    field('読み') || names.slice(heading.length).replace(/^（/, '')
  )?.[0]
  const parts = heading.split(/[ ・]/)
  // 名前が先の国の人は、シートに「アヌが名前、コルホネンが名字」と書いてある
  const given = /([^（）。、\s]+)が名前、/.exec(names)?.[1]
  const name = given ?? parts.at(-1)!
  const age = field('性別・年齢') || field('年齢') || field('年齢（人間換算）')
  return {
    id,
    name: bare(name),
    surname: parts.length > 1 ? (given ? parts.at(-1)! : parts[0]) : '',
    fullName: `${heading}（${reading}）`,
    level: number(field('レベル') || field('レベル・クセ') || field('本来のレベル')),
    age: age.includes('ひみつ') ? null : number(age),
    links: linksOf(text),
    text
  }
}

export function parseRelations(doc: string): Relation[] {
  const table = doc.split(/^### 関係の一覧$/m)[1]?.split(/^#/m)[0] ?? ''
  const rows = table.split('\n').filter((line) => line.startsWith('| '))
  return rows.slice(1).map((line) => {
    const [label, people] = cellsOf(line)
    const names = (value: string) => value.split('・').map((name) => bare(name.trim()))
    const [from, to] = people.split('→')
    const all = names(from)
    const pairs = to
      ? all.flatMap((a) => names(to).map((b): [string, string] => [a, b]))
      : all.flatMap((a, i) => all.slice(i + 1).map((b): [string, string] => [a, b]))
    return { label, pairs }
  })
}

function checkList({ members, doc }: Story) {
  return members.flatMap((member) => {
    const row = doc.split('\n').find((line) => line.includes(`/${member.id}.md) |`))
    if (!row) return [`${member.id}: 一覧に行がない`]
    const [level, link] = cellsOf(row)
    const name = /\[(.+?)\]/.exec(link)?.[1]
    return [
      ...(Number(level) === member.level
        ? []
        : [`${member.id}: 一覧のレベルが違う（一覧 ${level}、シート ${member.level}）`]),
      ...(name === member.fullName
        ? []
        : [`${member.id}: 一覧の名前と読みが違う（一覧 ${name}、シート ${member.fullName}）`])
    ]
  })
}

function checkRelations(members: Member[], relations: Relation[]) {
  const errors: string[] = []
  const find = (name: string) => members.find((member) => member.name === name)
  const known = new Set<string>()
  for (const { label, pairs } of relations) {
    if (!KIND_WORDS.some((word) => label.includes(word)))
      errors.push(`関係: 「${label}」に、関係の種類が分かる言葉がない`)
    if (label.replace(/（.*）/, '').length > MAX_LABEL)
      errors.push(`関係: 「${label}」が長い（かっこの外は ${MAX_LABEL} 字まで）`)
    for (const [a, b] of [...pairs, ...pairs.map(([x, y]): [string, string] => [y, x])]) {
      known.add(`${a}/${b}`)
      const member = find(a)
      if (!member) errors.push(`関係: 「${label}」の${a}のシートがない`)
      else if (!member.links.includes(b))
        errors.push(`${member.id}: 「${label}」の相手（${b}）が「つながり」にない`)
    }
  }
  for (const member of members)
    for (const other of members)
      if (
        other !== member &&
        other.surname &&
        other.surname !== member.surname &&
        member.links.includes(other.surname) &&
        !known.has(`${member.name}/${other.name}`)
      )
        errors.push(`${member.id}: 「つながり」の${other.name}が、関係の一覧にない`)
  return errors
}

function checkDiagram(members: Member[], relations: Relation[], svg: string) {
  const texts = [...svg.matchAll(/<text([^>]*)>(.*?)<\/text>/gs)].map(([, attributes, value]) => ({
    size: Number(/font-size="(\d+)"/.exec(attributes)?.[1]),
    bold: attributes.includes('font-weight="700"'),
    value
  }))
  const withLevel = texts.some(({ value }) => /レベル \d/.test(value))
  const errors = members.flatMap((member) => {
    const at = texts.findIndex(({ bold, value }) => bold && bare(value) === member.name)
    if (at < 0) return [`${member.id}: 相関図にいない`]
    const next = texts.findIndex(({ bold }, i) => i > at && bold)
    const notes = texts
      .slice(at + 1, next < 0 ? undefined : next)
      .map(({ value }) => value)
      .join('・')
    const level = Number(/レベル (\d+)/.exec(notes)?.[1])
    return [
      ...(member.age === null || notes.includes(`${member.age} 歳`)
        ? []
        : [`${member.id}: 相関図の年齢が違う（シート ${member.age}）`]),
      ...(!withLevel || level === member.level
        ? []
        : [`${member.id}: 相関図のレベルが違う（シート ${member.level}）`])
    ]
  })
  const labels = new Set(relations.map(({ label }) => label))
  const names = new Set(members.map(({ name }) => name))
  const drawn = texts
    .filter(({ size, bold, value }) => bold && size >= 16 && size <= 19 && !names.has(bare(value)))
    .map(({ value }) => value)
  for (const label of labels)
    if (!drawn.includes(label)) errors.push(`相関図: 「${label}」の線がない`)
  for (const label of new Set(drawn))
    if (!labels.has(label)) errors.push(`相関図: 「${label}」が、関係の一覧にない`)
  return errors
}

/** 文の中の「名前（レベル N）」が、いまのレベルと合うか */
function checkMentions(members: Member[], doc: string) {
  const places = [...members.map(({ id, text }) => ({ id, text })), { id: '一覧の文書', text: doc }]
  return places.flatMap(({ id, text }) =>
    members.flatMap(({ name, level }) =>
      [...text.matchAll(new RegExp(`${escape(name)}(?:先生)?（レベル (\\d+)）`, 'g'))]
        .filter(([, written]) => Number(written) !== level)
        .map(
          ([, written]) => `${id}: ${name}のレベルが ${written} と書いてある（正しくは ${level}）`
        )
    )
  )
}

/** 一覧にいるのに、シートを人物として読めなかった人（性別の欄がないなど） */
function checkUnread({ members, doc }: Story) {
  const listed = [...doc.matchAll(/^\|.*\]\([^)]*\/([\w-]+)\.md\)/gm)].map(([, id]) => id)
  return [...new Set(listed)]
    .filter((id) => !members.some((member) => member.id === id))
    .map((id) => `${id}: 一覧にいるのに、シートがないか、「性別」の欄がない`)
}

export function checkStory(story: Story) {
  const relations = parseRelations(story.doc)
  return [
    ...(story.ownList ? [] : [...checkList(story), ...checkUnread(story)]),
    ...checkRelations(story.members, relations),
    ...checkDiagram(story.members, relations, story.diagram),
    ...checkMentions(story.members, story.doc)
  ]
}

/** moved は、決まったがアプリにまだ入っていないレベル（名前 → 新しいレベル） */
export function checkRoster(
  members: Member[],
  roster: string,
  column: string,
  counts: number[] = COUNTS,
  moved = new Map<string, number>()
) {
  const lines = roster.split('\n')
  const start = lines.findIndex((line) => /^\| Lv \|/.test(line))
  const at = cellsOf(lines[start] ?? '').indexOf(column)
  if (at < 0) return [`名簿: 「${column}」の列がない`]
  const errors: string[] = []
  const entries = lines.slice(start + 2, start + 2 + counts.length).flatMap((line, i) => {
    const people = cellsOf(line)[at].split('、')
    if (people.length !== counts[i])
      errors.push(`名簿: レベル ${i + 1} が ${people.length} 人（決まりは ${counts[i]} 人）`)
    return people.map((person) => ({
      name: bare(person.replaceAll('*', '').split(/[ ・]/).at(-1)!),
      isNew: person.startsWith('**'),
      level: i + 1
    }))
  })
  const names = entries.map(({ name }) => name)
  for (const name of new Set(names.filter((value, i) => names.indexOf(value) !== i)))
    errors.push(`名簿: 「${name}」が 2 人いる`)
  for (const { id, name, level } of members) {
    const same = entries.filter((entry) => entry.name === name)
    const entry = same.find(({ isNew }) => !isNew) ?? same[0]
    const want = moved.get(name) ?? level
    if (!entry) errors.push(`${id}: 名簿にいない`)
    else if (entry.isNew) errors.push(`${id}: シートがあるのに、名簿で新しい人物（太字）のまま`)
    else if (entry.level !== want)
      errors.push(`${id}: 名簿のレベルが違う（名簿 ${entry.level}、シート ${want}）`)
  }
  return errors
}

/** 空白の幅の違いは、食い違いに数えない */
const squeeze = (value: string) => value.replace(/\s+/g, ' ')

/** アプリの人物が、設定シートと同じレベル・クセ・口上になっているか。「まだアプリにいない」と書いたシートは、いなくてよい */
export function checkApp(
  members: Member[],
  characters: readonly CpuCharacter[],
  textOf: (character: CpuCharacter) => CharacterText = characterText
) {
  const errors = members
    .filter(
      ({ id, text }) =>
        !text.includes('まだアプリにいない') && !characters.some((character) => character.id === id)
    )
    .map(({ id }) => `${id}: シートがあるのに、アプリにいない`)
  for (const character of characters) {
    const { id, level, style } = character
    const sheet = members.find((member) => member.id === id)
    if (!sheet) {
      errors.push(`${id}: アプリにいるのに、シートがない`)
      continue
    }
    const text = squeeze(sheet.text)
    if (sheet.level !== level)
      errors.push(`${id}: アプリのレベルが違う（アプリ ${level}、シート ${sheet.level}）`)
    if (style && !text.includes(styleName(style)))
      errors.push(`${id}: アプリの戦法「${styleName(style)}」がシートにない`)
    const { choice, greeting, win, lose, draw } = textOf(character)
    for (const line of [choice, greeting, win, lose, draw])
      if (!text.includes(squeeze(line))) errors.push(`${id}: アプリの口上がシートと違う「${line}」`)
  }
  return errors
}

/** アプリにあるレベルのうち、人物がいないもの。順番を詰めて遊べるので、直す所には数えない */
export const emptyLevels = (characters: readonly Pick<CpuCharacter, 'level'>[]): CpuLevel[] =>
  CPU_LEVELS.filter((level) => !characters.some((character) => character.level === level))

const STORIES: readonly {
  id: StoryId
  title: string
  dir: string
  doc: string
  diagram: string
  ownList?: boolean
}[] = [
  {
    id: 'komorebi',
    title: 'こもれび町',
    dir: 'characters',
    doc: 'cpu-characters.md',
    diagram: 'relations',
    ownList: true
  },
  {
    id: 'girls-school',
    title: '女子高校の文化祭',
    dir: 'stories/girls-school',
    doc: 'stories/girls-school.md',
    diagram: 'festival-relations'
  },
  {
    id: 'apartment',
    title: '古いアパートの将棋大会',
    dir: 'stories/apartment',
    doc: 'stories/apartment.md',
    diagram: 'apartment-relations'
  }
]

async function main() {
  const docs = fileURLToPath(new URL('../../../docs/', import.meta.url))
  const read = (path: string) => readFile(docs + path, 'utf8')
  const roster = await read('stories/roster.md')
  const moves = /^## こもれび町で、レベルが変わる.*?(?=^## )/ms.exec(roster)?.[0] ?? ''
  const moved = new Map(
    [...moves.matchAll(/^\| ([^|]+?) \| \d+ \| (\d+) \|/gm)].map(([, name, level]) => [
      bare(name),
      Number(level)
    ])
  )
  let total = 0
  for (const { id: storyId, title, dir, doc, diagram, ownList } of STORIES) {
    const files = (await readdir(docs + dir)).filter((file) => file.endsWith('.md')).sort()
    const sheets = await Promise.all(
      files.map(async (file) => ({ id: file.slice(0, -3), text: await read(`${dir}/${file}`) }))
    )
    // 人物のシートでない資料（写真の撮り方など）は除く
    const members = sheets
      .filter(({ text }) => /^\| 性別/m.test(text))
      .map(({ id, text }) => parseMember(id, text))
    const errors = [
      ...checkStory({
        members,
        doc: await read(doc),
        diagram: await read(`images/characters/${diagram}.svg`),
        ownList
      }),
      ...checkRoster(members, roster, title, COUNTS, ownList ? moved : undefined),
      ...checkApp(members, APP_STORIES[storyId].members)
    ]
    const empty = emptyLevels(APP_STORIES[storyId].members)
    if (empty.length) console.log(`注意 ${title}: レベル ${empty.join('・')} に人物がいない`)
    for (const error of errors) console.error(`直す ${title} ${error}`)
    console.log(`${title}: ${members.length} 人を調べた。直す所は ${errors.length} 件`)
    total += errors.length
  }
  if (total) process.exitCode = 1
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await main()
