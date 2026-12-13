import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  engineVersion,
  synthesize,
  DEFAULT_VOICEVOX_URL,
  wavDurationSeconds,
  waitForEngine
} from './tts'

/** 16bit モノラルの小さな WAV を作る。data の前に別のチャンク（LIST）を挟めば、探し方を試せる */
function makeWav(options: { sampleRate: number; samples: number; withListChunk?: boolean }) {
  const { sampleRate, samples, withListChunk } = options
  const dataBytes = samples * 2
  const list = withListChunk
    ? Buffer.concat([Buffer.from('LIST'), u32(4), Buffer.from('INFO')])
    : Buffer.alloc(0)
  const fmt = Buffer.concat([
    Buffer.from('fmt '),
    u32(16),
    u16(1),
    u16(1),
    u32(sampleRate),
    u32(sampleRate * 2),
    u16(2),
    u16(16)
  ])
  const data = Buffer.concat([Buffer.from('data'), u32(dataBytes), Buffer.alloc(dataBytes)])
  const body = Buffer.concat([Buffer.from('WAVE'), fmt, list, data])
  return Buffer.concat([Buffer.from('RIFF'), u32(body.length), body])
}
function u32(n: number) {
  const b = Buffer.alloc(4)
  b.writeUInt32LE(n)
  return b
}
function u16(n: number) {
  const b = Buffer.alloc(2)
  b.writeUInt16LE(n)
  return b
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('wavDurationSeconds', () => {
  it('24kHz モノラル 16bit で 1.5 秒分のサンプルなら 1.5 秒', () => {
    expect(wavDurationSeconds(makeWav({ sampleRate: 24000, samples: 36000 }))).toBeCloseTo(1.5, 6)
  })

  it('data の前にほかのチャンクがあっても長さを出せる', () => {
    expect(
      wavDurationSeconds(makeWav({ sampleRate: 48000, samples: 24000, withListChunk: true }))
    ).toBeCloseTo(0.5, 6)
  })

  it('WAV でないバッファは日本語のエラーにする', () => {
    expect(() => wavDurationSeconds(Buffer.from('これは WAV ではありません。'))).toThrow(/WAV/)
  })

  it('data チャンクがなければエラーにする', () => {
    const wav = makeWav({ sampleRate: 24000, samples: 10 })
    expect(() => wavDurationSeconds(wav.subarray(0, 36))).toThrow(/data/)
  })
})

describe('既定の URL', () => {
  it('http://127.0.0.1:50021', () => {
    expect(DEFAULT_VOICEVOX_URL).toBe('http://127.0.0.1:50021')
  })
})

describe('engineVersion', () => {
  it('/version の JSON 文字列を返す', async () => {
    const fetchMock = vi.fn(async () => new Response('"0.26.2"'))
    vi.stubGlobal('fetch', fetchMock)
    expect(await engineVersion('http://engine:50021/')).toBe('0.26.2')
    expect(fetchMock).toHaveBeenCalledWith('http://engine:50021/version', undefined)
  })

  it('エラー応答なら日本語のエラー', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('x', { status: 500 }))
    )
    await expect(engineVersion('http://engine:50021')).rejects.toThrow(/500/)
  })
})

describe('waitForEngine', () => {
  it('つながらないままタイムアウトすると、起動方法を示すエラーにする', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('ECONNREFUSED')
      })
    )
    await expect(waitForEngine('http://engine:50021', 30, 5)).rejects.toThrow(
      'VOICEVOX エンジン（http://engine:50021）に接続できません。docker-compose --profile guide で起動しているか確かめてください'
    )
  })

  it('何度か失敗したあと応答すれば成功する', async () => {
    let calls = 0
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        calls += 1
        if (calls < 3) throw new Error('ECONNREFUSED')
        return new Response('"0.26.2"')
      })
    )
    await expect(waitForEngine('http://engine:50021', 2000, 5)).resolves.toBeUndefined()
    expect(calls).toBe(3)
  })
})

describe('synthesize', () => {
  const voice = {
    styleId: 14,
    speedScale: 1.0,
    intonationScale: 1.3,
    pitchScale: 0,
    volumeScale: 1.0
  }

  it('audio_query の結果に話し方を書き込んで synthesis へ送り、WAV を返す', async () => {
    const wav = makeWav({ sampleRate: 24000, samples: 100 })
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ speedScale: 0.5, intonationScale: 1, other: 'そのまま' }))
      )
      .mockResolvedValueOnce(new Response(wav))
    vi.stubGlobal('fetch', fetchMock)

    const result = await synthesize('http://engine:50021/', 'こんにちは 将棋', voice)

    expect(result.equals(wav)).toBe(true)
    const [queryUrl, queryInit] = fetchMock.mock.calls[0] as [string, RequestInit]
    const parsed = new URL(queryUrl)
    expect(parsed.origin + parsed.pathname).toBe('http://engine:50021/audio_query')
    expect(parsed.searchParams.get('text')).toBe('こんにちは 将棋')
    expect(parsed.searchParams.get('speaker')).toBe('14')
    expect(queryInit.method).toBe('POST')

    const [synthUrl, synthInit] = fetchMock.mock.calls[1] as [string, RequestInit]
    expect(synthUrl).toBe('http://engine:50021/synthesis?speaker=14')
    expect(synthInit.method).toBe('POST')
    expect(synthInit.headers).toEqual({ 'Content-Type': 'application/json' })
    expect(JSON.parse(synthInit.body as string)).toEqual({
      speedScale: 1,
      intonationScale: 1.3,
      pitchScale: 0,
      volumeScale: 1,
      other: 'そのまま'
    })
  })

  it('audio_query が失敗したら、どの文かを示すエラーにする', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('bad', { status: 422 }))
    )
    await expect(synthesize('http://engine:50021', '失敗する文', voice)).rejects.toThrow(
      /422.*失敗する文/
    )
  })
})
