/** --audio-only: 録画せずに、読み上げと合成だけやり直す（判定と更新は純粋関数、実行は runAudioOnly） */
import { mkdir, mkdtemp, readFile, rm, writeFile, copyFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { applyPronunciation } from '../../src/guide/pronunciation'
import { GUIDE } from '../../src/guide/content'
import { NARRATION_GAP_SECONDS } from '../../src/guide/config'
import type { GuideVideo } from '../../src/guide/types'
import {
  buildMixInputs,
  checkVideoSpec,
  videoKindOf,
  measureLoudness,
  mixAndNormalize,
  probeVideo,
  remuxWithAudio
} from './encode'
import { createSfx, SFX_KINDS, type SfxKind } from './sfx'
import { synthesize, wavDurationSeconds } from './tts'
import { buildChaptersVtt, buildFfmetadata, buildSubtitlesVtt, stepLabel } from './vtt'
import {
  definitionHash,
  structureHash,
  type HashEnvironment,
  type Manifest
} from './video-manifest'

/** 合成し直した読み上げの長さ（ミリ秒）。キーは「チャプター:手順」（0 始まり） */
export type NewDurations = Map<string, number>

export const narrationKey = (chapter: number, index: number) => `${chapter}:${index}`

export type AudioOnlyCheck = { ok: true } | { ok: false; problems: string[] }

const seconds = (ms: number) => (ms / 1000).toFixed(2)

/** 録画からやり直す案内 */
export const redoHint = (id: string) =>
  `npm run guide:video -- --only ${id} で録画からやり直してください`

/** 合成と録画のやり直しなしで、いまの定義と新しい読み上げの長さを反映できるかを調べる */
export function checkAudioOnly(input: {
  video: GuideVideo
  manifest: Manifest
  structureHash: string
  durations: NewDurations
}): AudioOnlyCheck {
  const { video, manifest, durations } = input
  if (manifest.structureHash === undefined) {
    return {
      ok: false,
      problems: [`マニフェストに構造のハッシュがありません。${redoHint(video.id)}`]
    }
  }
  if (manifest.structureHash !== input.structureHash) {
    return {
      ok: false,
      problems: [`操作・間・テロップ・カメラ・字幕の文が変わりました。${redoHint(video.id)}`]
    }
  }
  const steps = [...manifest.timeline.steps].sort(
    (a, b) => a.chapter - b.chapter || a.index - b.index
  )
  const durationMs = manifest.durationSeconds * 1000
  const problems: string[] = []
  for (const [c, chapter] of video.chapters.entries()) {
    for (const [i, step] of chapter.steps.entries()) {
      const label = stepLabel(c, chapter.title, i)
      const position = steps.findIndex((s) => s.chapter === c && s.index === i)
      if (position < 0) {
        problems.push(`${label}がタイムラインにありません`)
        continue
      }
      const recorded = steps[position].voice
      if (!step.narration) {
        if (recorded) problems.push(`${label}は字幕の文がないのに読み上げの記録があります`)
        continue
      }
      const newMs = durations.get(narrationKey(c, i))
      if (!recorded || newMs === undefined) {
        problems.push(`${label}は字幕の文があるのに読み上げの記録がありません`)
        continue
      }
      const limit = steps[position + 1]?.startMs ?? durationMs
      const shortMs = recorded.startMs + newMs + NARRATION_GAP_SECONDS * 1000 - limit
      if (shortMs > 0) {
        problems.push(
          `${label}: ${seconds(shortMs)} 秒足りません` +
            `（読み上げ ${seconds(recorded.durationMs)} 秒→${seconds(newMs)} 秒）`
        )
      }
    }
  }
  if (problems.length > 0) {
    return { ok: false, problems: [...problems] }
  }
  return { ok: true }
}

/** 成功したときのマニフェスト。definitionHash と voice.durationMs だけを変える */
export function applyAudioOnly(
  manifest: Manifest,
  update: { definitionHash: string; durations: NewDurations }
): Manifest {
  return {
    ...manifest,
    definitionHash: update.definitionHash,
    timeline: {
      ...manifest.timeline,
      steps: manifest.timeline.steps.map((step) => {
        const ms = update.durations.get(narrationKey(step.chapter, step.index))
        return step.voice && ms !== undefined
          ? { ...step, voice: { ...step.voice, durationMs: Math.round(ms) } }
          : step
      })
    }
  }
}

export interface AudioOnlyPaths {
  videoDir: string
  keyframeDir: string
}

interface Prepared {
  video: GuideVideo
  manifest: Manifest
  tmp: string
  encoded: string
  probeSeconds: number
}

/** 全動画を作り直せるか調べて合成し、すべて通ったときだけ書き込む。更新したマニフェストを返す */
export async function runAudioOnly(
  videos: GuideVideo[],
  environment: HashEnvironment,
  voiceUrl: string,
  paths: AudioOnlyPaths
): Promise<Map<string, Manifest>> {
  const prepared: Prepared[] = []
  const problems: string[] = []
  const results = new Map<string, Manifest>()
  const tmps: string[] = []
  try {
    for (const video of videos) {
      const manifestPath = join(paths.keyframeDir, video.id, 'manifest.json')
      const manifest = await readFile(manifestPath, 'utf8').then(
        (text) => JSON.parse(text) as Manifest,
        () => null
      )
      if (manifest === null) {
        problems.push(`${video.id}: マニフェストがありません。${redoHint(video.id)}`)
        continue
      }
      const mp4Path = join(paths.videoDir, `${video.id}.mp4`)
      const tmp = await mkdtemp(join(tmpdir(), `guide-audio-${video.id}-`))
      tmps.push(tmp)

      // 構造が違うなら合成するまでもない
      const early = checkAudioOnly({
        video,
        manifest,
        structureHash: structureHash(video),
        durations: new Map()
      })
      if (!early.ok && early.problems.some((p) => !p.includes('読み上げの記録がありません'))) {
        problems.push(...early.problems.map((p) => `${video.id}: ${p}`))
        continue
      }

      const durations: NewDurations = new Map()
      const wavs = new Map<string, string>()
      for (const [c, chapter] of video.chapters.entries()) {
        for (const [i, step] of chapter.steps.entries()) {
          if (!step.narration) continue
          const wav = await synthesize(voiceUrl, applyPronunciation(step.narration), GUIDE.voice)
          const path = join(tmp, `voice-${c}-${i}.wav`)
          await writeFile(path, wav)
          wavs.set(narrationKey(c, i), path)
          durations.set(narrationKey(c, i), wavDurationSeconds(wav) * 1000)
        }
      }
      const check = checkAudioOnly({
        video,
        manifest,
        structureHash: structureHash(video),
        durations
      })
      if (!check.ok) {
        problems.push(...check.problems.map((p) => `${video.id}: ${p}`))
        if (!check.problems.some((p) => p.includes('guide:video'))) {
          problems.push(`${video.id}: ${redoHint(video.id)}`)
        }
        continue
      }

      const next = applyAudioOnly(manifest, {
        definitionHash: definitionHash(video, environment),
        durations
      })
      const probeIn = await probeVideo(mp4Path)
      const sfxPaths = {} as Record<SfxKind, string>
      for (const kind of SFX_KINDS) {
        sfxPaths[kind] = join(tmp, `sfx-${kind}.wav`)
        await createSfx(kind, sfxPaths[kind])
      }
      const inputs = buildMixInputs(next.timeline.steps, {
        voicePath: (c, i) => wavs.get(narrationKey(c, i)) ?? '',
        sfxPaths,
        sfxVolume: GUIDE.voice.sfxVolume
      })
      if (inputs.length === 0) {
        problems.push(`${video.id}: 読み上げも効果音もありません`)
        continue
      }
      const audio = join(tmp, `${video.id}-audio.wav`)
      await mixAndNormalize({
        inputs,
        durationSeconds: probeIn.durationSeconds,
        mixPath: join(tmp, `${video.id}-mix.wav`),
        output: audio
      })
      const metadata = join(tmp, `${video.id}.ffmetadata`)
      await writeFile(metadata, buildFfmetadata(video, next.timeline, manifest.durationSeconds))
      const encoded = join(tmp, `${video.id}.mp4`)
      await remuxWithAudio({ video: mp4Path, audio, metadata, output: encoded })
      const probe = await probeVideo(encoded)
      probe.loudnessLufs = await measureLoudness(encoded)
      const spec = checkVideoSpec(probe, {
        chapters: video.chapters.length,
        kind: videoKindOf(video.id)
      })
      if (spec.length > 0) {
        problems.push(`${video.id}: 動画が基準を満たしません: ${spec.join(' / ')}`)
        continue
      }
      prepared.push({ video, manifest: next, tmp, encoded, probeSeconds: manifest.durationSeconds })
    }

    if (problems.length > 0) {
      throw new Error(
        `録画せずにやり直せません（何も書き換えていません）:\n${problems.map((p) => `  - ${p}`).join('\n')}`
      )
    }

    await mkdir(paths.videoDir, { recursive: true })
    for (const { video, manifest, encoded, probeSeconds } of prepared) {
      await copyFile(encoded, join(paths.videoDir, `${video.id}.mp4`))
      await writeFile(
        join(paths.keyframeDir, video.id, 'manifest.json'),
        `${JSON.stringify(manifest, null, 2)}\n`
      )
      const hasNarration = video.chapters.some((c) => c.steps.some((s) => s.narration))
      const subtitles = join(paths.videoDir, `${video.id}.ja.vtt`)
      if (hasNarration) {
        await writeFile(subtitles, buildSubtitlesVtt(video, manifest.timeline, probeSeconds))
      } else {
        await rm(subtitles, { force: true })
      }
      await writeFile(
        join(paths.videoDir, `${video.id}.chapters.vtt`),
        buildChaptersVtt(video, manifest.timeline, probeSeconds)
      )
      results.set(video.id, manifest)
      console.log(`読み上げを作り直し ${video.id}`)
    }
    return results
  } finally {
    await Promise.all(tmps.map((t) => rm(t, { recursive: true, force: true })))
  }
}
