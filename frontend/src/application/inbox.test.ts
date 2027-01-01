import { describe, expect, it } from 'vitest'
import { forgetStory, isUnread, markRead, noteArrivals } from './inbox'

const NOW = new Date('2027-01-02T03:04:05.000Z')
const release = 'release:1.4.0'
const master = 'unlock:komorebi:master'
const arrive = (
  memory: Parameters<typeof noteArrivals>[0],
  unlocks: readonly string[] = [],
  newcomer = false
) => noteArrivals(memory, { release, unlocks, newcomer }, NOW)

describe('通知の既読', () => {
  it('この機能が入る前から使っている人には、更新だけを未読にし、前からの解放は読んだことにする', () => {
    const memory = arrive(null, [master])
    expect(isUnread(memory, release)).toBe(true)
    expect(isUnread(memory, master)).toBe(false)
    // いつ開いたかは分からない
    expect(memory[master].at).toBeNull()
  })

  it('はじめて使う人には、更新も未読にしない', () => {
    expect(isUnread(arrive(null, [], true), release)).toBe(false)
  })

  it('後から届いたものは、届いた時刻を覚えて未読にする', () => {
    const memory = arrive(arrive(null), [master])
    expect(memory[master]).toEqual({ at: NOW.toISOString(), read: false })
  })

  it('新しいものがなければ、同じものを返す', () => {
    const memory = arrive(null, [master])
    expect(arrive(memory, [master])).toBe(memory)
  })

  it('id を渡すと、その 1 件だけを読んだことにする', () => {
    const read = markRead(arrive(arrive(null), [master]), master)
    expect(isUnread(read, master)).toBe(false)
    expect(isUnread(read, release)).toBe(true)
    expect(markRead(read, master)).toBe(read)
  })

  it('id を省くと、全部を読んだことにする。もう全部読んであれば、同じものを返す', () => {
    const read = markRead(arrive(null))
    expect(isUnread(read, release)).toBe(false)
    expect(markRead(read)).toBe(read)
  })

  it('ストーリーの進みを消したら、そのストーリーの分だけ忘れ、また解放したときに知らせる', () => {
    const other = 'unlock:girls-school:master'
    const memory = forgetStory(arrive(null, [master, other]), 'komorebi')
    expect(Object.keys(memory)).toEqual([release, other])
    expect(isUnread(arrive(memory, [master, other]), master)).toBe(true)
  })
})
