/**
 * 遊び方に出す人物の紹介（src/presentation/stories の *Profiles.ts）を、設定シートから書き出す（#472）。
 * シートの基本・将棋・人となりか、関係の一覧を直したら実行し直す（`npm run docs:profiles`）。
 * `--check` を付けると、書き出さずに食い違いだけを調べる。docs を読むので、guide サービスで動かす。
 * 「秘密」と「なぞ」の関係は、画面に出さないので書き出さない
 */
import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { format, resolveConfig } from 'prettier'
import { GIRLS_SCHOOL_MEMBERS } from '../../src/domain/cpu/stories/girlsSchool'
import { KOMOREBI_MEMBERS } from '../../src/domain/cpu/stories/komorebi'
import type {
  CharacterProfile,
  Relation,
  StoryProfiles
} from '../../src/presentation/stories/profile'
import { parseSheet } from './check-characters'

export function profileOf(file: string, text: string): CharacterProfile {
  const { fields } = parseSheet(file, text)
  const age = fields['年齢'] ?? fields['年齢（人間換算）']
  return {
    fullName: fields['フルネーム'],
    reading: fields['読み'].replace(/（呼び名は.*$/, ''),
    age: /アプリでは「(.+?)」と出す/.exec(age)?.[1] ?? age,
    work: fields['仕事'],
    personality: text.split('\n')[2],
    origin: fields['始めたきっかけ'],
    likes: fields['好きなもの'],
    dislikes: fields['苦手なもの']
  }
}

/** 文化祭の設定シート。項目名が何通りかある（docs/stories/girls-school） */
export function festivalProfileOf(file: string, text: string): CharacterProfile {
  const about = text.split(/^#+ .*見た目/m)[0]
  const fields = Object.fromEntries(
    [...about.matchAll(/^\| ([^|]+?) \| (.+) \|$/gm)].map(([, key, value]) => [key, value])
  )
  const need = (what: string, value: string | undefined) => {
    if (!value) throw new Error(`${file}: ${what}が読めない`)
    return value
  }
  const summary = need(
    'ひとこと',
    fields['ひとこと'] ?? /^\*\*ひとことで: (.+)\*\*$/m.exec(about)?.[1]
  )
  return {
    fullName: need('名前', /^# (.+?)（/.exec(text)?.[1]),
    reading: need('読み', fields['読み'] ?? /（(.+?)）/.exec(fields['名前・読み'])?.[1]),
    age: need('年齢', /\d+ 歳/.exec(fields['性別・年齢'])?.[0]),
    work: need('立場', fields['立場']),
    personality: /[。」]$/.test(summary) ? summary : `${summary}。`,
    origin: need('始めたきっかけ', fields['始めたきっかけ']),
    likes: need('好きなもの', fields['好きなもの']),
    dislikes: need('苦手なもの', fields['苦手なもの'])
  }
}

/** 「関係の一覧」の表の行。names は、表の呼び名から id を引く */
export function parseRelations(text: string, names: ReadonlyMap<string, string>): Relation[] {
  const table = text.split('### 関係の一覧')[1]?.split('\n### ')[0] ?? ''
  const idOf = (name: string) => {
    const id = names.get(name)
    if (!id) throw new Error(`関係の一覧に、知らない名前がある: ${name}`)
    return id
  }
  return [...table.matchAll(/^\| ([^|]+?) \| ([^|]+?) \| [^|]+ \|$/gm)]
    .filter(([, label]) => label !== '線の名前' && !label.includes('なぞ'))
    .map(([, label, people]) => {
      const [from, ...to] = people.split(/ → |・/).map(idOf)
      const mutual = !people.includes('→') && to.length > 1
      return { label, from, to, ...(mutual && { mutual }) }
    })
}

/** 「舞台」の節の、はじめの段落 */
const settingOf = (text: string) =>
  (/^## 舞台.*\n\n(.+)$/m.exec(text)?.[1] ?? '').replaceAll('**', '')

interface Target {
  readonly members: readonly { readonly id: string }[]
  /** docs からの場所 */
  readonly overview: string
  readonly sheets: string
  readonly profileOf: (file: string, text: string) => CharacterProfile
  /** 関係の一覧に出る呼び名。設定シートの見出しの名前から作る */
  readonly namesOf: (heading: string) => readonly string[]
  readonly traits: Pick<StoryProfiles, 'workTerm' | 'namesInText'>
  /** 書き出すファイルと、その中の名前 */
  readonly module: 'komorebi' | 'girlsSchool'
  readonly constant: string
  readonly idType: string
}

const TARGETS: readonly Target[] = [
  {
    members: KOMOREBI_MEMBERS,
    overview: 'cpu-characters.md',
    sheets: 'characters',
    profileOf,
    namesOf: (heading) => [heading, heading.replace(/先生$/, '')],
    traits: { workTerm: '仕事', namesInText: true },
    module: 'komorebi',
    constant: 'KOMOREBI',
    idType: 'KomorebiId'
  },
  {
    members: GIRLS_SCHOOL_MEMBERS,
    overview: 'stories/girls-school.md',
    sheets: 'stories/girls-school',
    profileOf: festivalProfileOf,
    namesOf: (heading) => [heading.split(/[ ・]/).at(-1)!],
    traits: { workTerm: '立場', namesInText: false },
    module: 'girlsSchool',
    constant: 'GIRLS_SCHOOL',
    idType: 'GirlsSchoolId'
  }
]

async function render(docs: string, output: string, target: Target): Promise<string> {
  const overview = await readFile(`${docs}${target.overview}`, 'utf8')
  const names = new Map<string, string>()
  const characters: Record<string, CharacterProfile> = {}
  for (const { id } of target.members) {
    const text = await readFile(`${docs}${target.sheets}/${id}.md`, 'utf8')
    for (const name of target.namesOf(parseSheet(id, text).name)) names.set(name, id)
    characters[id] = target.profileOf(id, text)
  }
  const data: StoryProfiles = {
    ...target.traits,
    setting: settingOf(overview),
    characters,
    relations: parseRelations(overview, names)
  }
  const source = `/** 自動生成。直すときは docs の設定シートを直し、\`npm run docs:profiles\` を実行する */
import type { ${target.idType} } from '../../domain/cpu/stories/${target.module}'
import type { StoryProfiles } from './profile'

export const ${target.constant}_PROFILES: StoryProfiles<${target.idType}> = ${JSON.stringify(data)}
`
  return format(source, { ...(await resolveConfig(output)), parser: 'typescript' })
}

async function main(): Promise<void> {
  const docs = fileURLToPath(new URL('../../../docs/', import.meta.url))
  const check = process.argv.includes('--check')
  for (const target of TARGETS) {
    const output = fileURLToPath(
      new URL(`../../src/presentation/stories/${target.module}Profiles.ts`, import.meta.url)
    )
    const source = await render(docs, output, target)
    if (!check) await writeFile(output, source)
    else if ((await readFile(output, 'utf8')) !== source) {
      console.error(
        `人物の紹介（${target.module}）が設定シートと違う。npm run docs:profiles で書き出し直す`
      )
      process.exitCode = 1
    }
  }
  if (!process.exitCode) console.log(`人物の紹介: ${check ? '直す所はない' : '書き出した'}`)
}

if (process.argv[1]?.endsWith('profiles.ts')) await main()
