/**
 * 名前が、事典（日本語版 Wikipedia の本文と、ニコニコ大百科の項目）に出てくるかを調べる。
 *   npm run names:search -- "名字 名前" 呼び名 …
 * 言葉の検索だけでは、作品の登場人物の欄にしか出ない同姓同名を見落とすため、完全一致で調べる
 */
import { fileURLToPath } from 'node:url'

export interface NameHit {
  name: string
  /** 名前が出てくるページ */
  pages: string[]
}

interface Options {
  request?: (url: string, init?: RequestInit) => Promise<Response>
  /** 相手のサーバーに負担をかけないための、問い合わせの間（ミリ秒） */
  wait?: number
}

const WIKIPEDIA = 'https://ja.wikipedia.org/w/api.php'
const DICTIONARY = 'https://dic.nicovideo.jp/a/'
/** Wikipedia は続けて聞くと断られるので、まとめて 1 回で調べる（検索の語は 300 字まで） */
const BATCH = 8
const RETRIES = 3

const join = (text: string) => text.replace(/[\s・]/g, '')
const spellings = (name: string) => [...new Set([name, join(name)])]
/** 呼び名だけ（1 語）は、本文に多く出すぎるので、項目の有無だけを見る */
const isFullName = (name: string) => join(name) !== name

export async function searchNames(
  names: readonly string[],
  { request = fetch, wait = 1500 }: Options = {}
): Promise<NameHit[]> {
  const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

  /** 調べられなかったときを「なし」と区別するため、項目がない（404）以外の失敗では止める */
  const get = async (url: string) => {
    for (let tries = 1; ; tries++) {
      await pause(wait)
      const response = await request(url, { headers: { 'User-Agent': 'name-check/1.0' } })
      if (response.ok || response.status === 404) return response
      if (tries === RETRIES)
        throw new Error(`調べられなかった（${response.status} ${new URL(url).hostname}）`)
      const seconds = Number(response.headers.get('retry-after')) || 10
      await pause(wait && Math.min(seconds, 60) * 1000)
    }
  }

  const pages = new Map<string, string[]>(names.map((name) => [name, []]))

  const wikipedia = async (group: readonly string[]) => {
    const srsearch = group
      .flatMap(spellings)
      .map((word) => `"${word}"`)
      .join(' OR ')
    const params = { action: 'query', list: 'search', format: 'json', srlimit: '50', srsearch }
    const { query } = await (await get(`${WIKIPEDIA}?${new URLSearchParams(params)}`)).json()
    // 混み合っているときは、200 で結果のない返事が来る
    if (!query) throw new Error('調べられなかった（Wikipedia の返事に結果がない）')
    for (const { title, snippet } of query.search as { title: string; snippet: string }[]) {
      const text = join(title + snippet.replace(/<.*?>/g, ''))
      const named = group.filter((name) => text.includes(join(name)))
      // だれのことか抜粋で分からなければ、全員の「読む」に入れる
      for (const name of named.length ? named : group) pages.get(name)!.push(title)
    }
  }

  const inWikipedia = async () => {
    const fullNames = names.filter(isFullName)
    for (let i = 0; i < fullNames.length; i += BATCH) await wikipedia(fullNames.slice(i, i + BATCH))
  }
  const inDictionary = async () => {
    for (const name of names)
      if ((await get(DICTIONARY + encodeURIComponent(join(name)))).ok)
        pages.get(name)!.push(`「${join(name)}」の項目`)
  }
  await Promise.all([inWikipedia(), inDictionary()])
  return names
    .map((name) => ({ name, pages: pages.get(name)! }))
    .filter(({ pages: found }) => found.length)
}

async function main() {
  const names = process.argv.slice(2)
  if (!names.length) throw new Error('調べる名前を渡す（例: npm run names:search -- "名字 名前"）')
  const hits = await searchNames(names)
  for (const { name, pages } of hits) console.log(`読む ${name}: ${pages.join(' / ')}`)
  console.log(`${names.length} 件を調べた。ページを開いて確かめるものは ${hits.length} 件`)
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await main()
