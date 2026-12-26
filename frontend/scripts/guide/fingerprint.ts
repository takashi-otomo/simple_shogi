/**
 * 画像ごとの「入力の指紋」。入力が前回と同じで画像もあるなら、撮り直さない。
 *
 * 入力 = 画面を作るファイル全体（appFingerprint）＋ 画像に写る定義（shotDefinitionHash）
 *        ＋ シナリオから作った局面（scenarioStateHash）
 */
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, posix } from 'node:path'
import { buildScenario } from '../../src/guide/scenarios'
import type { GuideScenario, GuideShot } from '../../src/guide/types'
import { shotDefinitionHash } from './annotation-report'

const sha256 = (text: string): string => createHash('sha256').update(text).digest('hex')

/** root 以下のファイルを、root からの相対パス（/ 区切り）で返す */
function walk(root: string, dir: string): string[] {
  const base = join(root, dir)
  let names: string[]
  try {
    names = readdirSync(base)
  } catch {
    return []
  }
  const files: string[] = []
  for (const name of names) {
    const rel = `${dir}/${name}`
    if (statSync(join(root, rel)).isDirectory()) files.push(...walk(root, rel))
    else files.push(rel)
  }
  return files
}

const isTest = (f: string): boolean => /\.test\.tsx?$/.test(f)
const SRC_GUIDE_INCLUDED = new Set([
  'src/guide/prepareScenario.ts',
  'src/guide/scenarios.ts',
  'src/guide/scenarioFromUrl.ts'
])

/** 指紋の種類と、撮影の処理の入口 */
export type FingerprintKind = 'image' | 'video'
const ENTRY: Record<FingerprintKind, string> = {
  image: 'scripts/guide/capture.ts',
  video: 'scripts/guide/capture-video.ts'
}
/** 入口から読まれても、画素に効かないファイル（撮るかの判断そのもの） */
const SCRIPTS_EXCLUDED = new Set(['scripts/guide/fingerprint.ts'])
const LOCAL_IMPORT = /(?:from|import)\s+['"](\.{1,2}\/[^'"]+)['"]/g

/**
 * 撮影の処理の入口から、scripts/guide の中の import をたどったファイル。
 * 画像に関係の無い処理（動画・計画・Markdown・概要）を直しても、画像の指紋は変わらない
 */
function scriptDependencies(root: string, entry: string): string[] {
  const seen = new Set<string>()
  const visit = (file: string) => {
    if (seen.has(file) || !file.startsWith('scripts/guide/')) return
    let text: string
    try {
      text = readFileSync(join(root, file), 'utf8')
    } catch {
      return
    }
    seen.add(file)
    for (const [, spec] of text.matchAll(LOCAL_IMPORT)) {
      const target = posix.normalize(posix.join(posix.dirname(file), spec))
      visit(target.endsWith('.ts') ? target : `${target}.ts`)
      visit(`${target}/index.ts`)
    }
  }
  visit(entry)
  return [...seen].filter((f) => !isTest(f) && !SCRIPTS_EXCLUDED.has(f))
}

/** 画像（または動画）全体に効くファイル（frontend 直下からの相対パス、辞書順） */
export function appFingerprintFiles(root: string, kind: FingerprintKind = 'image'): string[] {
  const files: string[] = []
  for (const f of walk(root, 'src')) {
    if (isTest(f) || f.startsWith('src/test/')) continue
    if (f.startsWith('src/guide/') && !SRC_GUIDE_INCLUDED.has(f)) continue
    files.push(f)
  }
  for (const f of ['index.html', 'package-lock.json', 'vite.config.ts']) {
    try {
      if (statSync(join(root, f)).isFile()) files.push(f)
    } catch {
      // ファイルが無ければ入れない
    }
  }
  for (const f of walk(root, 'public')) {
    if (!f.startsWith('public/guide/')) files.push(f)
  }
  files.push(...scriptDependencies(root, ENTRY[kind]))
  return files.sort()
}

/** 画面を作るファイルと、撮影の処理のパスと中身から作る指紋 */
export const appFingerprint = (root: string, kind: FingerprintKind = 'image'): string =>
  filesHash(root, kind, appFingerprintFiles(root, kind))

/** 画面を作るファイルだけの指紋（撮影の処理は含めない）。録画中に画面が変わったかを確かめるのに使う */
export const screenFingerprint = (root: string): string =>
  filesHash(
    root,
    'screen',
    appFingerprintFiles(root).filter((f) => !f.startsWith('scripts/'))
  )

function filesHash(root: string, label: string, files: string[]): string {
  const hash = createHash('sha256')
  hash.update(`${label}\0`)
  for (const f of files) {
    hash.update(`${f}\0`)
    hash.update(readFileSync(join(root, f)))
    hash.update('\0')
  }
  return hash.digest('hex')
}

/** シナリオから作った画面の状態（GameSession）の指紋 */
export function scenarioStateHash(scenario: string): string {
  return sha256(JSON.stringify(buildScenario(scenario as GuideScenario).session))
}

/** 画像ごとの入力の指紋 */
export function shotInputFingerprint(shot: GuideShot, appHash: string): string {
  return sha256(
    JSON.stringify({
      app: appHash,
      definition: shotDefinitionHash(shot),
      state: scenarioStateHash(shot.scenario)
    })
  )
}

export interface CapturePlan<T> {
  capture: T[]
  skip: T[]
}

/** 撮る画像を決める。指紋が同じで画像もあるものは撮らない（all なら全部撮る） */
export function planCapture<T extends { id: string }>(
  shots: readonly T[],
  fingerprints: Record<string, string>,
  previous: Record<string, { inputFingerprint?: string }>,
  existingImages: ReadonlySet<string>,
  all: boolean
): CapturePlan<T> {
  const plan: CapturePlan<T> = { capture: [], skip: [] }
  for (const shot of shots) {
    const same =
      !all &&
      existingImages.has(shot.id) &&
      previous[shot.id]?.inputFingerprint !== undefined &&
      previous[shot.id]?.inputFingerprint === fingerprints[shot.id]
    plan[same ? 'skip' : 'capture'].push(shot)
  }
  return plan
}
