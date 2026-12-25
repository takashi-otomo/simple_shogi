/**
 * 遊び方ガイドの内容から docs/manual/README.md を書き出す。
 * 使い方: npm run guide:markdown
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { GUIDE } from '../../src/guide/content'
import { renderGuideMarkdown, renderTacticMarkdown, tacticFile } from '../../src/guide/markdown'
import { GUIDE_TACTICS } from '../../src/guide/tactics/content'
import { tacticVideo } from '../../src/guide/tactics/video'
import timelineJson from '../../src/guide/videoTimeline.json'
import type { GuideVideoTimeline } from '../../src/guide/types'

/** docs/manual から見た画像の相対パス */
const IMAGE_BASE = '../../frontend/public/guide/images'
/** docs/manual から見た動画の相対パス */
const VIDEO_BASE = '../../frontend/public/guide/videos'
const OUT_DIR = new URL('../../../docs/manual/', import.meta.url)
const OUT_FILE = new URL('README.md', OUT_DIR)
/** docs/manual/tactics から見た画像の相対パス */
const TACTIC_IMAGE_BASE = '../../../frontend/public/guide/images'
/** docs/manual/tactics から見た動画の相対パス */
const TACTIC_VIDEO_BASE = '../../../frontend/public/guide/videos'
const timeline = timelineJson as Record<string, GuideVideoTimeline>

await mkdir(OUT_DIR, { recursive: true })
await writeFile(
  OUT_FILE,
  renderGuideMarkdown(GUIDE, IMAGE_BASE, VIDEO_BASE, undefined, GUIDE_TACTICS),
  'utf8'
)
await mkdir(new URL('tactics/', OUT_DIR), { recursive: true })
for (const tactic of GUIDE_TACTICS) {
  await writeFile(
    new URL(tacticFile(tactic), OUT_DIR),
    renderTacticMarkdown(tactic, TACTIC_IMAGE_BASE, {
      video: tacticVideo(tactic),
      videoBase: TACTIC_VIDEO_BASE,
      timeline
    }),
    'utf8'
  )
}
console.log(`生成: ${fileURLToPath(OUT_FILE)}`)
