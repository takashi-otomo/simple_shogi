/**
 * 遊び方ガイドの内容から docs/manual/README.md を書き出す。
 * 使い方: npm run guide:markdown
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { GUIDE } from '../../src/guide/content'
import { renderGuideMarkdown } from '../../src/guide/markdown'

/** docs/manual から見た画像の相対パス */
const IMAGE_BASE = '../../frontend/public/guide/images'
/** docs/manual から見た動画の相対パス */
const VIDEO_BASE = '../../frontend/public/guide/videos'
const OUT_DIR = new URL('../../../docs/manual/', import.meta.url)
const OUT_FILE = new URL('README.md', OUT_DIR)

await mkdir(OUT_DIR, { recursive: true })
await writeFile(OUT_FILE, renderGuideMarkdown(GUIDE, IMAGE_BASE, VIDEO_BASE), 'utf8')
console.log(`生成: ${fileURLToPath(OUT_FILE)}`)
