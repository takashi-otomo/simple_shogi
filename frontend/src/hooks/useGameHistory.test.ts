import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { GameRecord } from '../domain/record/types'
import { createLocalStorageGameRecordRepository as repository } from '../infrastructure/storage/localStorageGameRecordRepository'
import { memoryStorage } from '../test/memoryStorage'
import { useGameHistory } from './useGameHistory'

const KEY = 'shogi_game_history_v2'

function record(id: string): GameRecord {
  return {
    id,
    startedAt: '2026-12-10T12:00:00.000Z',
    endedAt: '2026-12-10T12:10:00.000Z',
    winner: 'sente',
    endReason: 'resign',
    totalMoves: 42,
    elapsedSeconds: 600,
    senteSeconds: 300,
    goteSeconds: 300
  }
}

/** 履歴を入れた、window.localStorage とは独立した Storage */
function storageWith(initial: GameRecord[] = []): Storage {
  const storage = memoryStorage()
  if (initial.length > 0) storage.setItem(KEY, JSON.stringify(initial))
  return storage
}

const stored = (storage: Storage): GameRecord[] => JSON.parse(storage.getItem(KEY) ?? '[]')

describe('useGameHistory', () => {
  it('初回描画で保存済みの履歴を読み込む', () => {
    const storage = storageWith([record('a'), record('b')])
    const { result } = renderHook(() => useGameHistory(repository(storage)))
    expect(result.current.records).toEqual([record('a'), record('b')])
  })

  it('何もなければ []', () => {
    const storage = storageWith()
    const { result } = renderHook(() => useGameHistory(repository(storage)))
    expect(result.current.records).toEqual([])
  })

  it('add は state の先頭に追加し、storage にも保存する', () => {
    const storage = storageWith([record('a')])
    const { result } = renderHook(() => useGameHistory(repository(storage)))

    act(() => result.current.add(record('b')))

    expect(result.current.records).toEqual([record('b'), record('a')])
    expect(stored(storage)).toEqual([record('b'), record('a')])
  })

  it('続けて add しても取りこぼさない', () => {
    const storage = storageWith()
    const { result } = renderHook(() => useGameHistory(repository(storage)))

    act(() => {
      result.current.add(record('a'))
      result.current.add(record('b'))
    })

    expect(result.current.records).toEqual([record('b'), record('a')])
    expect(stored(storage)).toEqual([record('b'), record('a')])
  })

  it('remove は state と storage の両方から削除する', () => {
    const storage = storageWith([record('a'), record('b')])
    const { result } = renderHook(() => useGameHistory(repository(storage)))

    act(() => result.current.remove('a'))

    expect(result.current.records).toEqual([record('b')])
    expect(stored(storage)).toEqual([record('b')])
  })

  it('clear は state と storage の両方を空にする', () => {
    const storage = storageWith([record('a'), record('b')])
    const { result } = renderHook(() => useGameHistory(repository(storage)))

    act(() => result.current.clear())

    expect(result.current.records).toEqual([])
    expect(stored(storage)).toEqual([])
  })

  it('引き分けの記録（winner が null）も保存して読み直せる', () => {
    const storage = storageWith()
    const draw: GameRecord = { ...record('d'), winner: null, endReason: 'repetition' }
    const first = renderHook(() => useGameHistory(repository(storage)))

    act(() => first.result.current.add(draw))

    const second = renderHook(() => useGameHistory(repository(storage)))
    expect(second.result.current.records).toEqual([draw])
  })

  it('localStorage の Repository でも同じに動く', () => {
    localStorage.setItem(KEY, JSON.stringify([record('a')]))
    const { result } = renderHook(() => useGameHistory(repository()))
    expect(result.current.records).toEqual([record('a')])

    act(() => result.current.add(record('b')))
    expect(stored(localStorage)).toEqual([record('b'), record('a')])

    act(() => result.current.clear())
    expect(result.current.records).toEqual([])
    expect(stored(localStorage)).toEqual([])
  })
})
