/** 音の種類: 駒を指した音と、王手の音 */
export type SoundKind = 'move' | 'check'

export const SOUND_STORAGE_KEY = 'shogi_sound_v1'

/** 保存した音の設定を読む。無い・読めないときは true（音あり） */
export function loadSoundEnabled(): boolean {
  try {
    return localStorage.getItem(SOUND_STORAGE_KEY) !== 'false'
  } catch {
    return true
  }
}

export function saveSoundEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(SOUND_STORAGE_KEY, String(enabled))
  } catch {
    // 保存できなくても音の切り替え自体は続ける
  }
}

/** この環境の AudioContext（無ければ null） */
export function getAudioContextClass(): typeof AudioContext | null {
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

/** 王手: 少し高めの短い 2 音（約 0.3 秒） */
function synthCheck(ctx: AudioContext): void {
  const t = ctx.currentTime
  ;[
    { freq: 880, at: 0 },
    { freq: 1175, at: 0.15 }
  ].forEach(({ freq, at }) => {
    const osc = ctx.createOscillator()
    osc.type = 'triangle'
    osc.frequency.value = freq
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0.0001, t + at)
    gain.gain.exponentialRampToValueAtTime(0.35, t + at + 0.01)
    gain.gain.exponentialRampToValueAtTime(0.001, t + at + 0.15)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(t + at)
    osc.stop(t + at + 0.15)
  })
}

export function synthesize(ctx: AudioContext, kind: SoundKind): void {
  if (kind === 'move') synthMove(ctx)
  else synthCheck(ctx)
}
