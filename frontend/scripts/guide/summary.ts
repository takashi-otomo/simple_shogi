/**
 * 注釈の品質の報告から、PR で人が確かめる画像の一覧（Markdown）を標準出力に書く。
 * Update Guide がジョブの概要（GITHUB_STEP_SUMMARY）に出す。読むだけで、撮影やコミットはしない。
 *
 * 使い方: npm run guide:summary -- --base <PR の向き先の報告> --base-name <ブランチ名> --changed <撮り直した画像の一覧>
 *   --base: PR の向き先の annotation-report.json（なければ比べない）
 *   --changed: 撮り直した画像のパスを 1 行に 1 つ書いたファイル（git diff --name-only の出力）
 *   --image-base: 画像の置き場所の URL（<URL>/<id>.png をサムネイルにする。なければ id だけ）
 *   --seed: 警告のない画像から抜き出すときの種（同じ種なら同じ画像。ワークフローではコミットの SHA）
 */
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { buildSummary, normalizeReport } from './annotation-report'

const REPORT_PATH = fileURLToPath(new URL('./annotation-report.json', import.meta.url))

const readText = (path: string | undefined): Promise<string> =>
  path ? readFile(path, 'utf8').catch(() => '') : Promise.resolve('')

const parseJson = (text: string): unknown => {
  try {
    return JSON.parse(text)
  } catch {
    return {}
  }
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      base: { type: 'string' },
      'base-name': { type: 'string', default: 'main' },
      changed: { type: 'string' },
      'image-base': { type: 'string' },
      seed: { type: 'string', default: '' }
    }
  })
  const report = normalizeReport(parseJson(await readText(REPORT_PATH)))
  const baseReport = normalizeReport(parseJson(await readText(values.base)))
  const changedImages = (await readText(values.changed))
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
  process.stdout.write(
    buildSummary({
      report,
      baseReport,
      baseName: values['base-name'],
      changedImages,
      imageBase: values['image-base'],
      seed: values.seed
    })
  )
}

main().catch((error: unknown) => {
  console.error(error)
  process.exit(1)
})
