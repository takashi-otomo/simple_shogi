/**
 * 遊び方に出す人物の紹介（src/presentation/stories/komorebiProfiles.ts）を、設定シートから書き出す（#472）。
 * シートの基本・将棋・人となりか、関係の一覧を直したら実行し直す（`npm run docs:profiles`）。
 * `--check` を付けると、書き出さずに食い違いだけを調べる。docs を読むので、guide サービスで動かす。
 * 「秘密」と「なぞ」の関係は、画面に出さないので書き出さない
 */
import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { format, resolveConfig } from 'prettier'
import { KOMOREBI_MEMBERS } from '../../src/domain/cpu/stories/komorebi'
import type { CharacterProfile, Relation } from '../../src/presentation/stories/profile'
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
      return { label, from, to }
    })
}

/** 「舞台」の節の、はじめの段落 */
const settingOf = (text: string) =>
  (/^## 舞台.*\n\n(.+)$/m.exec(text)?.[1] ?? '').replaceAll('**', '')

async function render(docs: string, output: string): Promise<string> {
  const overview = await readFile(`${docs}cpu-characters.md`, 'utf8')
  const names = new Map<string, string>()
  const characters: Record<string, CharacterProfile> = {}
  for (const { id } of KOMOREBI_MEMBERS) {
    const text = await readFile(`${docs}characters/${id}.md`, 'utf8')
    const name = parseSheet(id, text).name
    names.set(name, id).set(name.replace(/先生$/, ''), id)
    characters[id] = profileOf(id, text)
  }
  const data = {
    setting: settingOf(overview),
    characters,
    relations: parseRelations(overview, names)
  }
  const source = `/** 自動生成。直すときは docs の設定シートを直し、\`npm run docs:profiles\` を実行する */
import type { KomorebiId } from '../../domain/cpu/stories/komorebi'
import type { StoryProfiles } from './profile'

export const KOMOREBI_PROFILES: StoryProfiles<KomorebiId> = ${JSON.stringify(data)}
`
  return format(source, { ...(await resolveConfig(output)), parser: 'typescript' })
}

async function main(): Promise<void> {
  const docs = fileURLToPath(new URL('../../../docs/', import.meta.url))
  const output = fileURLToPath(
    new URL('../../src/presentation/stories/komorebiProfiles.ts', import.meta.url)
  )
  const source = await render(docs, output)
  if (!process.argv.includes('--check')) {
    await writeFile(output, source)
    console.log('人物の紹介を書き出した')
  } else if ((await readFile(output, 'utf8')) !== source) {
    console.error('人物の紹介が設定シートと違う。npm run docs:profiles で書き出し直す')
    process.exitCode = 1
  } else {
    console.log('人物の紹介: 直す所はない')
  }
}

if (process.argv[1]?.endsWith('profiles.ts')) await main()
