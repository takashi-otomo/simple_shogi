import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import pkg from '../../package.json'
import saved from '../../src/presentation/releases.json'
import { NOTES_FOLDER, parseRelease, readReleases } from './app-notes'

const NOTES = `# v1.3.2（2026-12-31）

はじめの文。

## 新しい機能

- 図を足した

## 直したこと

- 直した

そのほかの軽微な修正: 余白、誤字。
`

describe('アプリに載せるリリースノート', () => {
  it('版・日付・区分ごとの文を読む', () => {
    expect(parseRelease(NOTES)).toEqual({
      version: '1.3.2',
      date: '2026-12-31',
      sections: [
        { title: null, texts: ['はじめの文。'], items: [] },
        { title: '新しい機能', texts: [], items: ['図を足した'] },
        { title: '直したこと', texts: [], items: ['直した'] },
        { title: 'そのほかの軽微な修正', texts: ['余白、誤字。'], items: [] }
      ]
    })
  })

  it('見出しの形が違えば、作らずに止まる', () => {
    expect(() => parseRelease('# 1.3.2')).toThrow('見出し')
  })

  it('画面に出せない書き方があれば、作らずに止まる', () => {
    expect(() => parseRelease(`${NOTES}\n### 小見出し\n`)).toThrow('小見出し')
    expect(() => parseRelease(`${NOTES}\n- [リンク](https://example.com)\n`)).toThrow('リンク')
  })

  // 手元の Docker は frontend だけをマウントするので、元の文書が見えない
  it.skipIf(!existsSync(NOTES_FOLDER))('docs/releases と同じ中身（npm run docs:releases）', () => {
    expect(saved).toEqual(readReleases())
  })

  it('いちばん新しい版が、アプリの版と同じ', () => {
    expect(saved[0].version).toBe(pkg.version)
  })
})
