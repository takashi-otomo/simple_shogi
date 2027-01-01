/** アプリの版と、リリースノート。元は docs/releases で、npm run docs:releases で書き出す */
import saved from './releases.json'

export interface ReleaseSection {
  /** 前書きのように、見出しのない所は null */
  readonly title: string | null
  readonly texts: readonly string[]
  readonly items: readonly string[]
}

export interface Release {
  /** 「1.3.2」の形 */
  readonly version: string
  /** 公開した日。「2026-12-31」の形 */
  readonly date: string
  readonly sections: readonly ReleaseSection[]
}

/** 新しい順 */
export const RELEASES: readonly Release[] = saved

/** いま使っている版。package.json と同じことを、app-notes.test.ts で確かめる */
export const APP_VERSION = RELEASES[0].version
