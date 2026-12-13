/** 字幕（WebVTT）・チャプター・FFMETADATA・videoTimeline.json を作る純粋関数 */
import type { GuideVideo } from '../../src/guide/types'
import type { Manifest } from './video-manifest'

type Timeline = Manifest['timeline']

export interface ChapterTime {
  title: string
  /** 秒 */
  start: number
  end: number
}

export interface SubtitleCue {
  start: number
  end: number
  text: string
}

/** 失敗したときに示す場所の文（番号は 0 始まりで受け取り、1 始まりで表示する） */
export function stepLabel(chapterIndex: number, chapterTitle: string, stepIndex: number): string {
  return `チャプター ${chapterIndex + 1}「${chapterTitle}」の手順 ${stepIndex + 1}`
}

/** 秒を WebVTT の時刻（HH:MM:SS.mmm）にする */
export function formatVttTime(seconds: number): string {
  const total = Math.max(0, Math.round(seconds * 1000))
  const ms = total % 1000
  const s = Math.floor(total / 1000) % 60
  const m = Math.floor(total / 60_000) % 60
  const h = Math.floor(total / 3_600_000)
  const pad = (n: number, width = 2) => String(n).padStart(width, '0')
  return `${pad(h)}:${pad(m)}:${pad(s)}.${pad(ms, 3)}`
}

function startMsOf(timeline: Timeline, chapter: number, index: number, video: GuideVideo): number {
  const found = timeline.steps.find((s) => s.chapter === chapter && s.index === index)
  if (!found) {
    const title = video.chapters[chapter]?.title ?? ''
    throw new Error(`タイムラインに ${stepLabel(chapter, title, index)} がありません`)
  }
  return found.startMs
}

export function chapterTimes(
  video: GuideVideo,
  timeline: Timeline,
  durationSeconds: number
): ChapterTime[] {
  const starts = video.chapters.map((_, i) =>
    i === 0 ? 0 : startMsOf(timeline, i, 0, video) / 1000
  )
  return video.chapters.map((chapter, i) => ({
    title: chapter.title,
    start: starts[i],
    end: i + 1 < starts.length ? starts[i + 1] : durationSeconds
  }))
}

export function subtitleCues(
  video: GuideVideo,
  timeline: Timeline,
  durationSeconds: number
): SubtitleCue[] {
  const flat = video.chapters.flatMap((chapter, c) =>
    chapter.steps.map((step, i) => ({
      narration: step.narration,
      start: startMsOf(timeline, c, i, video) / 1000
    }))
  )
  return flat.flatMap((step, i) =>
    step.narration
      ? [
          {
            start: step.start,
            end: i + 1 < flat.length ? flat[i + 1].start : durationSeconds,
            text: step.narration
          }
        ]
      : []
  )
}

const cueBlock = (start: number, end: number, text: string) =>
  `${formatVttTime(start)} --> ${formatVttTime(end)}\n${text}\n`

export function buildSubtitlesVtt(
  video: GuideVideo,
  timeline: Timeline,
  durationSeconds: number
): string {
  const cues = subtitleCues(video, timeline, durationSeconds)
  return `WEBVTT\n\n${cues.map((c) => cueBlock(c.start, c.end, c.text)).join('\n')}`
}

export function buildChaptersVtt(
  video: GuideVideo,
  timeline: Timeline,
  durationSeconds: number
): string {
  const chapters = chapterTimes(video, timeline, durationSeconds)
  return `WEBVTT\n\n${chapters.map((c) => cueBlock(c.start, c.end, c.title)).join('\n')}`
}

/** FFMETADATA の値のエスケープ（= ; # \ と改行の前にバックスラッシュ） */
const escapeFfmetadata = (text: string) => text.replace(/[=;#\\\n]/g, (ch) => `\\${ch}`)

export function buildFfmetadata(
  video: GuideVideo,
  timeline: Timeline,
  durationSeconds: number
): string {
  const blocks = chapterTimes(video, timeline, durationSeconds).map((c) =>
    [
      '[CHAPTER]',
      'TIMEBASE=1/1000',
      `START=${Math.round(c.start * 1000)}`,
      `END=${Math.round(c.end * 1000)}`,
      `title=${escapeFfmetadata(c.title)}`
    ].join('\n')
  )
  return `;FFMETADATA1\n${blocks.join('\n')}\n`
}

export interface TimelineEntry {
  id: string
  durationSeconds: number
  chapters: { title: string; start: number }[]
}

const round3 = (n: number) => Math.round(n * 1000) / 1000

/** src/guide/videoTimeline.json の中身。動画の id の昇順 */
export function buildTimelineJson(entries: TimelineEntry[]): string {
  const sorted = [...entries].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  const obj = Object.fromEntries(
    sorted.map((e) => [
      e.id,
      {
        durationSeconds: round3(e.durationSeconds),
        chapters: e.chapters.map((c) => ({ title: c.title, startSeconds: round3(c.start) }))
      }
    ])
  )
  return `${JSON.stringify(obj, null, 2)}\n`
}
