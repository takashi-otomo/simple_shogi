import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { allGuideShots } from '../../src/guide/shots'
import type { GuideShot } from '../../src/guide/types'
import {
  appFingerprint,
  appFingerprintFiles,
  planCapture,
  scenarioStateHash,
  shotInputFingerprint
} from './fingerprint'

const ROOT = join(__dirname, '..', '..')

describe('appFingerprintFiles（全画像に効くファイル）', () => {
  const files = appFingerprintFiles(ROOT)

  it('画面を作るソース・設定・依存関係・撮影の処理を含む', () => {
    for (const f of [
      'src/components/Board.tsx',
      'src/App.tsx',
      'src/App.css',
      'src/domain/game/game.ts',
      'src/application/gameSession.ts',
      'src/composition/browserServices.ts',
      'src/guide/prepareScenario.ts',
      'src/guide/scenarios.ts',
      'src/guide/scenarioFromUrl.ts',
      'index.html',
      'package-lock.json',
      'vite.config.ts',
      'public/favicon.svg',
      'scripts/guide/capture.ts',
      'scripts/guide/highlight.ts'
    ]) {
      expect(files, f).toContain(f)
    }
  })

  it('テスト・ガイドの内容と表示・撮影の結果・Markdown の生成は含まない', () => {
    for (const f of files) {
      expect(f).not.toMatch(/\.test\.tsx?$/)
      expect(f).not.toMatch(/^src\/test\//)
      expect(f).not.toMatch(/^public\/guide\//)
      expect(f).not.toMatch(/^scripts\/guide\/candidates\//)
    }
    for (const f of [
      'src/guide/content.ts',
      'src/guide/tactics/content.ts',
      'src/guide/GuideDialog.tsx',
      'src/guide/markdown.ts',
      'scripts/guide/annotation-report.json',
      'scripts/guide/annotation-adjust.lock.json',
      'scripts/guide/generate-markdown.ts',
      'scripts/guide/summary.ts',
      'scripts/guide/README.md'
    ]) {
      expect(files, f).not.toContain(f)
    }
  })

  it('撮影の処理は、入口（capture.ts）からたどれるファイルだけ。動画や計画のファイルは含まない', () => {
    expect(files).toContain('scripts/guide/annotation-layout.ts')
    for (const f of [
      'scripts/guide/capture-video.ts',
      'scripts/guide/telop.ts',
      'scripts/guide/plan.ts',
      'scripts/guide/fingerprint.ts'
    ]) {
      expect(files, f).not.toContain(f)
    }
  })

  it('動画の指紋は、入口（capture-video.ts）からたどれるファイルを使う', () => {
    const video = appFingerprintFiles(ROOT, 'video')
    expect(video).toContain('scripts/guide/capture-video.ts')
    expect(video).toContain('scripts/guide/telop.ts')
    expect(video).not.toContain('scripts/guide/capture.ts')
    expect(video).toContain('src/components/Board.tsx')
    expect(appFingerprint(ROOT, 'video')).not.toBe(appFingerprint(ROOT, 'image'))
  })

  it('並びが決まっている（同じ中身なら同じ指紋）', () => {
    expect(files).toEqual([...files].sort())
    expect(appFingerprint(ROOT)).toBe(appFingerprint(ROOT))
    expect(appFingerprint(ROOT)).toMatch(/^[0-9a-f]{64}$/)
  })
})

describe('scenarioStateHash（シナリオから作った局面）', () => {
  it('同じシナリオは同じ、違う局面は違う', () => {
    expect(scenarioStateHash('tactic:bougin:7')).toBe(scenarioStateHash('tactic:bougin:7'))
    expect(scenarioStateHash('tactic:bougin:7')).not.toBe(scenarioStateHash('tactic:bougin:8'))
  })
})

describe('shotInputFingerprint（画像ごとの入力の指紋）', () => {
  const shots = allGuideShots()
  const shot = shots.find((s) => s.scenario.startsWith('tactic:'))!
  const app = 'a'.repeat(64)

  it('画面の指紋が変われば変わる', () => {
    expect(shotInputFingerprint(shot, app)).not.toBe(shotInputFingerprint(shot, 'b'.repeat(64)))
  })

  it('注釈（画像に写る定義）が変われば変わり、説明文だけなら変わらない', () => {
    const moved: GuideShot = {
      ...shot,
      highlights: shot.highlights.map((h, i) => (i === 0 ? { ...h, label: 99 } : h))
    }
    expect(shotInputFingerprint(moved, app)).not.toBe(shotInputFingerprint(shot, app))
    const captionOnly: GuideShot = {
      ...shot,
      highlights: shot.highlights.map((h) => ({ ...h, caption: h.caption + '（直した）' }))
    }
    expect(shotInputFingerprint(captionOnly, app)).toBe(shotInputFingerprint(shot, app))
  })

  it('同じ定義でも、局面（シナリオ）が違えば変わる', () => {
    const other: GuideShot = { ...shot, scenario: 'tactic:bougin:1' }
    const other2: GuideShot = { ...shot, scenario: 'tactic:bougin:2' }
    expect(shotInputFingerprint(other, app)).not.toBe(shotInputFingerprint(other2, app))
  })
})

describe('planCapture（撮る画像を決める）', () => {
  const shots = allGuideShots().slice(0, 4)
  const fp = Object.fromEntries(shots.map((s) => [s.id, `fp-${s.id}`]))
  const sameAll = Object.fromEntries(shots.map((s) => [s.id, { inputFingerprint: `fp-${s.id}` }]))
  const images = new Set(shots.map((s) => s.id))

  it('指紋が前回と同じで画像もあるものは撮らない', () => {
    const plan = planCapture(shots, fp, sameAll, images, false)
    expect(plan.capture).toEqual([])
    expect(plan.skip.map((s) => s.id)).toEqual(shots.map((s) => s.id))
  })

  it('指紋が変わった・前回の記録が無い・画像が無いものは撮る', () => {
    const previous = { ...sameAll, [shots[0].id]: { inputFingerprint: 'old' } }
    delete (previous as Record<string, unknown>)[shots[1].id]
    const noImage = new Set([...images].filter((id) => id !== shots[2].id))
    const plan = planCapture(shots, fp, previous, noImage, false)
    expect(plan.capture.map((s) => s.id)).toEqual([shots[0].id, shots[1].id, shots[2].id])
    expect(plan.skip.map((s) => s.id)).toEqual([shots[3].id])
  })

  it('all のときは全部撮る', () => {
    const plan = planCapture(shots, fp, sameAll, images, true)
    expect(plan.capture.map((s) => s.id)).toEqual(shots.map((s) => s.id))
    expect(plan.skip).toEqual([])
  })
})
