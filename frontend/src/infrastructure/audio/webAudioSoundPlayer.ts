import type { SoundKind, SoundPlayer } from '../../application/ports/sound'

/** この環境の AudioContext（無ければ null） */
function getAudioContextClass(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as {
    AudioContext?: typeof AudioContext
    webkitAudioContext?: typeof AudioContext
  }
  return w.AudioContext ?? w.webkitAudioContext ?? null
}

/** 木の駒を盤に置く「コッ」: 短いノイズを低めの帯域で素早く減衰させる（約 0.1 秒） */
function synthMove(ctx: AudioContext): void {
  const t = ctx.currentTime
  const length = Math.max(1, Math.floor(ctx.sampleRate * 0.1))
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1
  const source = ctx.createBufferSource()
  source.buffer = buffer
  const filter = ctx.createBiquadFilter()
  filter.type = 'bandpass'
  filter.frequency.value = 900
  filter.Q.value = 1.2
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0.9, t)
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.1)
  source.connect(filter)
  filter.connect(gain)
  gain.connect(ctx.destination)
  source.start(t)
  source.stop(t + 0.1)
}

interface Tone {
  freq: number
  /** 鳴り始め（秒） */
  at: number
  /** 長さ（秒） */
  length: number
  type: OscillatorType
  /** 音の大きさ。省略すると 0.35 */
  volume?: number
}

/** 短い音を順に鳴らす */
function synthTones(ctx: AudioContext, tones: readonly Tone[]): void {
  const t = ctx.currentTime
  tones.forEach(({ freq, at, length, type, volume = 0.35 }) => {
    const osc = ctx.createOscillator()
    osc.type = type
    osc.frequency.value = freq
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0.0001, t + at)
    gain.gain.exponentialRampToValueAtTime(volume, t + at + 0.01)
    gain.gain.exponentialRampToValueAtTime(0.001, t + at + length)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(t + at)
    osc.stop(t + at + length)
  })
}

const TONES: Record<Exclude<SoundKind, 'move'>, readonly Tone[]> = {
  // 王手: 少し高めの短い 2 音（約 0.3 秒）
  check: [
    { freq: 880, at: 0, length: 0.15, type: 'triangle' },
    { freq: 1175, at: 0.15, length: 0.15, type: 'triangle' }
  ],
  // 口上の 1 文字: 続けて鳴るので、ごく短く小さく
  letter: [{ freq: 680, at: 0, length: 0.045, type: 'square', volume: 0.025 }],
  // 残り 10 秒: 同じ高さの「ピッピッ」
  tenSeconds: [
    { freq: 660, at: 0, length: 0.1, type: 'sine' },
    { freq: 660, at: 0.15, length: 0.1, type: 'sine' }
  ],
  // 残り 5 秒から: 1 秒ごとの高い「ピッ」
  countdown: [{ freq: 1320, at: 0, length: 0.08, type: 'sine' }],
  // 考慮時間に入った: 下がる 2 音
  consideration: [
    { freq: 784, at: 0, length: 0.15, type: 'sine' },
    { freq: 523, at: 0.15, length: 0.25, type: 'sine' }
  ]
}

function synthesize(ctx: AudioContext, kind: SoundKind): void {
  if (kind === 'move') synthMove(ctx)
  else synthTones(ctx, TONES[kind])
}

/** 駒音・王手の音・時計の音を Web Audio で合成して鳴らす */
export function createWebAudioSoundPlayer(): SoundPlayer {
  let ctx: AudioContext | null = null
  return {
    play(kind) {
      try {
        if (!ctx) {
          const Ctor = getAudioContextClass()
          if (!Ctor) return
          // ブラウザは利用者の操作の前に音を出させないので、最初の play のときに作る
          ctx = new Ctor()
        }
        if (ctx.state === 'suspended') void ctx.resume().catch(() => {})
        synthesize(ctx, kind)
      } catch {
        // 音が出せなくても対局は続ける
      }
    }
  }
}
