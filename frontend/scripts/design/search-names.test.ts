import { describe, expect, it } from 'vitest'
import { searchNames } from './search-names'

/** 事典の代わり。Wikipedia は語の完全一致、もう 1 つは項目の有無を返す */
const fake =
  (pages: Record<string, string>, entries: string[] = []) =>
  async (url: string) => {
    const { hostname, pathname, searchParams } = new URL(url)
    if (hostname !== 'ja.wikipedia.org')
      return new Response('', {
        status: entries.includes(decodeURIComponent(pathname.split('/').at(-1)!)) ? 200 : 404
      })
    const words = [...searchParams.get('srsearch')!.matchAll(/"(.+?)"/g)].map(([, word]) => word)
    const search = Object.entries(pages)
      .filter(([, text]) => words.some((word) => text.replace(/<.*?>/g, '').includes(word)))
      .map(([title, snippet]) => ({ title, snippet }))
    return Response.json({ query: { search } })
  }
const options = (request: ReturnType<typeof fake>) => ({ request, wait: 0 })

describe('searchNames', () => {
  it('作品の登場人物の欄にだけ出る、同姓同名を見つける', async () => {
    const request = fake({ ある作品: '友人の<span>青木</span> <span>あお</span>。' })
    expect(await searchNames(['青木 あお', '赤井 べに'], options(request))).toEqual([
      { name: '青木 あお', pages: ['ある作品'] }
    ])
  })

  it('空白のない書き方と、事典の項目も見つける', async () => {
    const request = fake({ 別の作品: '青木あお' }, ['べに'])
    expect(await searchNames(['青木 あお', 'べに'], options(request))).toEqual([
      { name: '青木 あお', pages: ['別の作品'] },
      { name: 'べに', pages: ['「べに」の項目'] }
    ])
  })

  it('調べられなかったときは、「なし」にせずに止める', async () => {
    const request = async () => new Response('Too many requests', { status: 429 })
    await expect(searchNames(['青木 あお'], options(request))).rejects.toThrow('調べられなかった')
  })
})
