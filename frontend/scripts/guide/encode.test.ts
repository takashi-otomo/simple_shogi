import { describe, expect, it } from 'vitest'
import {
  buildEncodeArgs,
  buildLoudnormApplyArgs,
  buildLoudnormMeasureArgs,
  buildMixArgs,
  buildMixInputs,
  checkVideoSpec,
  parseLoudnormJson,
  retryCrf,
  TACTIC_MAX_BYTES,
  type VideoProbe
} from './encode'
import { buildCameraFilter, type TimelineCamera } from './camera'

describe('buildEncodeArgs', () => {
  it('音声もチャプターもなければ、切り出し位置を小数 3 桁にして音声なしの引数を作る', () => {
    expect(buildEncodeArgs({ input: 'in.webm', output: 'out.mp4', startSeconds: 0.8 })).toEqual([
      '-y',
      '-v',
      'error',
      '-ss',
      '0.800',
      '-i',
      'in.webm',
      '-an',
      '-c:v',
      'libx264',
      '-preset',
      'medium',
      '-crf',
      '28',
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
      'out.mp4'
    ])
  })

  it('metadata だけなら、入力 1 のチャプターを引き継ぐ', () => {
    const args = buildEncodeArgs({
      input: 'in.webm',
      output: 'out.mp4',
      startSeconds: 0.8,
      metadata: 'meta.txt'
    })
    expect(args.slice(3, 15)).toEqual([
      '-ss',
      '0.800',
      '-i',
      'in.webm',
      '-i',
      'meta.txt',
      '-map',
      '0:v',
      '-map_metadata',
      '1',
      '-map_chapters',
      '1'
    ])
    expect(args).toContain('-an')
  })

  it('音声と metadata があれば、入力は 動画・音声・metadata の順で map がずれない', () => {
    const args = buildEncodeArgs({
      input: 'in.webm',
      output: 'out.mp4',
      startSeconds: 0.8,
      audio: 'mix.wav',
      metadata: 'meta.txt'
    })
    expect(args.slice(3, 19)).toEqual([
      '-ss',
      '0.800',
      '-i',
      'in.webm',
      '-i',
      'mix.wav',
      '-i',
      'meta.txt',
      '-map',
      '0:v',
      '-map',
      '1:a',
      '-map_metadata',
      '2',
      '-map_chapters',
      '2'
    ])
    // 音声は AAC 96kbps・48kHz・モノラル。映像は今までどおり
    const at = (flag: string) => args[args.indexOf(flag) + 1]
    expect(at('-c:a')).toBe('aac')
    expect(at('-b:a')).toBe('96k')
    expect(at('-ar')).toBe('48000')
    expect(at('-ac')).toBe('1')
    expect(at('-c:v')).toBe('libx264')
    expect(at('-crf')).toBe('28')
    expect(at('-pix_fmt')).toBe('yuv420p')
    expect(args).toContain('+faststart')
    expect(args).not.toContain('-an')
    expect(args.at(-1)).toBe('out.mp4')
  })

  it('音声だけなら入力 1 の音声を map する', () => {
    const args = buildEncodeArgs({ input: 'a', output: 'b', startSeconds: 0, audio: 'mix.wav' })
    expect(args.slice(3, 11)).toEqual(['-ss', '0.000', '-i', 'a', '-i', 'mix.wav', '-map', '0:v'])
    expect(args.slice(11, 13)).toEqual(['-map', '1:a'])
    expect(args).not.toContain('-map_metadata')
  })

  describe('テロップ', () => {
    const telops = [
      { path: 't0.png', x: 290, y: 48, startSeconds: 3.9, endSeconds: 8.3 },
      { path: 't1.png', x: 300, y: 362, startSeconds: 10, endSeconds: 12.5 }
    ]

    it('テロップがなければ（空でも）引数は変わらない', () => {
      const base = { input: 'in.webm', output: 'out.mp4', startSeconds: 0.8 }
      expect(buildEncodeArgs({ ...base, telops: [] })).toEqual(buildEncodeArgs(base))
    })

    it('-ss は録画（入力 0）だけにかかり、PNG は -loop 1 -t 長さ で入力する', () => {
      const args = buildEncodeArgs({
        input: 'in.webm',
        output: 'out.mp4',
        startSeconds: 0.8,
        telops
      })
      expect(args.slice(3, 18)).toEqual([
        '-ss',
        '0.800',
        '-i',
        'in.webm',
        '-loop',
        '1',
        '-t',
        '4.400',
        '-i',
        't0.png',
        '-loop',
        '1',
        '-t',
        '2.500',
        '-i'
      ])
      expect(args.filter((a) => a === '-ss')).toHaveLength(1)
    })

    it('フェードと setpts をかけ、映像に順に overlay して [v] を map する', () => {
      const args = buildEncodeArgs({
        input: 'in.webm',
        output: 'out.mp4',
        startSeconds: 0.8,
        telops
      })
      const graph = args[args.indexOf('-filter_complex') + 1]
      expect(graph).toBe(
        '[1:v]format=rgba,fade=in:st=0:d=0.3:alpha=1,fade=out:st=4.100:d=0.3:alpha=1,setpts=PTS+3.900/TB[t0];' +
          '[2:v]format=rgba,fade=in:st=0:d=0.3:alpha=1,fade=out:st=2.200:d=0.3:alpha=1,setpts=PTS+10.000/TB[t1];' +
          '[0:v][t0]overlay=x=290:y=48:eof_action=pass[o0];' +
          '[o0][t1]overlay=x=300:y=362:eof_action=pass[v]'
      )
      expect(args.slice(args.indexOf('-map'), args.indexOf('-map') + 2)).toEqual(['-map', '[v]'])
      expect(args).not.toContain('0:v')
      expect(args).toContain('-an')
    })

    it('音声と metadata の入力番号・map をテロップの数だけずらす', () => {
      const args = buildEncodeArgs({
        input: 'in.webm',
        output: 'out.mp4',
        startSeconds: 0.8,
        audio: 'mix.wav',
        metadata: 'meta.txt',
        telops
      })
      const inputs = args.flatMap((a, n) => (a === '-i' ? [args[n + 1]] : []))
      expect(inputs).toEqual(['in.webm', 't0.png', 't1.png', 'mix.wav', 'meta.txt'])
      const maps = args.flatMap((a, n) => (a === '-map' ? [args[n + 1]] : []))
      expect(maps).toEqual(['[v]', '3:a'])
      expect(args[args.indexOf('-map_metadata') + 1]).toBe('4')
      expect(args[args.indexOf('-map_chapters') + 1]).toBe('4')
      expect(args).not.toContain('-an')
    })
  })

  describe('カメラ', () => {
    const cameras: TimelineCamera[] = [
      { startMs: 1000, target: { x: 540, y: 250, width: 200, height: 100 }, zoom: 2 },
      { startMs: 5000, zoom: 1 }
    ]
    const filter = buildCameraFilter(cameras)
    const telops = [{ path: 't0.png', x: 290, y: 48, startSeconds: 3.9, endSeconds: 8.3 }]
    const base = { input: 'in.webm', output: 'out.mp4', startSeconds: 0.8 }
    const graphOf = (args: string[]) => args[args.indexOf('-filter_complex') + 1]
    const mapsOf = (args: string[]) => args.flatMap((a, n) => (a === '-map' ? [args[n + 1]] : []))
    const inputsOf = (args: string[]) => args.flatMap((a, n) => (a === '-i' ? [args[n + 1]] : []))

    it('カメラが空・省略なら、引数は今と同じ', () => {
      expect(buildEncodeArgs({ ...base, cameras: [] })).toEqual(buildEncodeArgs(base))
      expect(buildEncodeArgs({ ...base, cameras: [], telops })).toEqual(
        buildEncodeArgs({ ...base, telops })
      )
    })

    it('カメラだけなら、[0:v] にフィルターをかけて [v] を map する', () => {
      const args = buildEncodeArgs({ ...base, cameras })
      expect(graphOf(args)).toBe(`[0:v]${filter}[v]`)
      expect(mapsOf(args)).toEqual(['[v]'])
      expect(args).toContain('-an')
    })

    it('カメラとテロップなら、ズームのあとにテロップを重ねる（入力は [z]）', () => {
      const args = buildEncodeArgs({ ...base, cameras, telops })
      expect(graphOf(args)).toBe(
        `[0:v]${filter}[z];` +
          '[1:v]format=rgba,fade=in:st=0:d=0.3:alpha=1,fade=out:st=4.100:d=0.3:alpha=1,setpts=PTS+3.900/TB[t0];' +
          '[z][t0]overlay=x=290:y=48:eof_action=pass[v]'
      )
      expect(mapsOf(args)).toEqual(['[v]'])
    })

    it('カメラ・テロップ 2 つ・音声・metadata なら、入力番号をそろえてずらす', () => {
      const two = [
        ...telops,
        { path: 't1.png', x: 300, y: 362, startSeconds: 10, endSeconds: 12.5 }
      ]
      const args = buildEncodeArgs({
        ...base,
        cameras,
        telops: two,
        audio: 'mix.wav',
        metadata: 'meta.txt'
      })
      expect(inputsOf(args)).toEqual(['in.webm', 't0.png', 't1.png', 'mix.wav', 'meta.txt'])
      expect(mapsOf(args)).toEqual(['[v]', '3:a'])
      const graph = graphOf(args)
      expect(graph.startsWith(`[0:v]${filter}[z];`)).toBe(true)
      expect(graph).toContain('[z][t0]overlay=x=290:y=48:eof_action=pass[o0]')
      expect(graph).toContain('[o0][t1]overlay=x=300:y=362:eof_action=pass[v]')
      expect(graph).not.toContain('[0:v][t0]')
      expect(args[args.indexOf('-map_metadata') + 1]).toBe('4')
      expect(args[args.indexOf('-map_chapters') + 1]).toBe('4')
    })

    it('カメラと音声だけなら、音声の入力は 1 番', () => {
      const args = buildEncodeArgs({ ...base, cameras, audio: 'mix.wav' })
      expect(mapsOf(args)).toEqual(['[v]', '1:a'])
    })
  })

  describe('字幕の焼き込み', () => {
    const captions = [
      { path: 'c0.png', x: 340, y: 612, startSeconds: 1, endSeconds: 3.5 },
      { path: 'c1.png', x: 350, y: 612, startSeconds: 3.5, endSeconds: 9 }
    ]
    const telops = [{ path: 't0.png', x: -12, y: -20, startSeconds: 3.9, endSeconds: 8.3 }]
    const cameras: TimelineCamera[] = [
      { startMs: 1000, target: { x: 540, y: 250, width: 200, height: 100 }, zoom: 2 },
      { startMs: 5000, zoom: 1 }
    ]
    const base = { input: 'in.webm', output: 'out.mp4', startSeconds: 0.8 }
    const graphOf = (args: string[]) => args[args.indexOf('-filter_complex') + 1]
    const mapsOf = (args: string[]) => args.flatMap((a, n) => (a === '-map' ? [args[n + 1]] : []))
    const inputsOf = (args: string[]) => args.flatMap((a, n) => (a === '-i' ? [args[n + 1]] : []))
    const telopChain =
      '[3:v]format=rgba,fade=in:st=0:d=0.3:alpha=1,fade=out:st=4.100:d=0.3:alpha=1,setpts=PTS+3.900/TB[t0]'

    it('字幕が空・省略なら、引数は今と同じ', () => {
      expect(buildEncodeArgs({ ...base, captions: [] })).toEqual(buildEncodeArgs(base))
    })

    it('字幕だけなら、-loop 1 -t 終わり で PNG を入れ、enable の時刻で overlay する（フェードなし）', () => {
      const args = buildEncodeArgs({ ...base, captions })
      expect(args.slice(3, 18)).toEqual([
        '-ss',
        '0.800',
        '-i',
        'in.webm',
        '-loop',
        '1',
        '-t',
        '3.500',
        '-i',
        'c0.png',
        '-loop',
        '1',
        '-t',
        '9.000',
        '-i'
      ])
      expect(graphOf(args)).toBe(
        '[1:v]format=rgba[c0];[2:v]format=rgba[c1];' +
          "[0:v][c0]overlay=x=340:y=612:enable='between(t,1.000,3.500)':eof_action=pass[p0];" +
          "[p0][c1]overlay=x=350:y=612:enable='between(t,3.500,9.000)':eof_action=pass[v]"
      )
      expect(graphOf(args)).not.toContain('fade')
      expect(mapsOf(args)).toEqual(['[v]'])
    })

    it('字幕とテロップなら、字幕のあとにテロップを重ねる。テロップの入力番号は字幕の数だけずれる', () => {
      const args = buildEncodeArgs({ ...base, captions, telops })
      expect(graphOf(args)).toBe(
        '[1:v]format=rgba[c0];[2:v]format=rgba[c1];' +
          "[0:v][c0]overlay=x=340:y=612:enable='between(t,1.000,3.500)':eof_action=pass[p0];" +
          "[p0][c1]overlay=x=350:y=612:enable='between(t,3.500,9.000)':eof_action=pass[k];" +
          `${telopChain};` +
          '[k][t0]overlay=x=-12:y=-20:eof_action=pass[v]'
      )
    })

    it('カメラ → 字幕 → テロップの順。音声・metadata の入力番号もずれる', () => {
      const args = buildEncodeArgs({
        ...base,
        cameras,
        captions,
        telops,
        audio: 'mix.wav',
        metadata: 'meta.txt'
      })
      const graph = graphOf(args)
      expect(graph.startsWith(`[0:v]${buildCameraFilter(cameras)}[z];`)).toBe(true)
      expect(graph.indexOf('[z][c0]overlay')).toBeLessThan(graph.indexOf('[k][t0]overlay'))
      expect(graph).toContain('[z][c0]overlay=x=340:y=612')
      expect(graph).not.toContain('[0:v][c0]')
      expect(inputsOf(args)).toEqual([
        'in.webm',
        'c0.png',
        'c1.png',
        't0.png',
        'mix.wav',
        'meta.txt'
      ])
      expect(mapsOf(args)).toEqual(['[v]', '4:a'])
      expect(args[args.indexOf('-map_metadata') + 1]).toBe('5')
    })

    it('カメラと字幕だけなら、字幕の出力が [v]', () => {
      const graph = graphOf(buildEncodeArgs({ ...base, cameras, captions: [captions[0]] }))
      expect(graph).toBe(
        `[0:v]${buildCameraFilter(cameras)}[z];[1:v]format=rgba[c0];` +
          "[z][c0]overlay=x=340:y=612:enable='between(t,1.000,3.500)':eof_action=pass[v]"
      )
    })
  })

  it('小数 3 桁に丸める', () => {
    const args = buildEncodeArgs({ input: 'a', output: 'b', startSeconds: 1.23456 })
    expect(args[args.indexOf('-ss') + 1]).toBe('1.235')
  })
})

describe('buildMixInputs', () => {
  const steps = [
    {
      chapter: 0,
      index: 0,
      startMs: 0,
      actionMs: 600,
      voice: { startMs: 0, durationMs: 2000 },
      sfx: 'click' as const,
      sfxMs: 650
    },
    { chapter: 0, index: 1, startMs: 3000, actionMs: 3000 },
    {
      chapter: 1,
      index: 0,
      startMs: 5000,
      actionMs: 5000,
      voice: { startMs: 5000, durationMs: 1000 },
      sfx: 'success' as const,
      sfxMs: 5000
    }
  ]

  it('読み上げは開始時刻に音量 1、効果音は sfxMs に sfxVolume で置く', () => {
    expect(
      buildMixInputs(steps, {
        voicePath: (c, i) => `voice-${c}-${i}.wav`,
        sfxPaths: { click: 'click.wav', success: 'success.wav' },
        sfxVolume: 0.35
      })
    ).toEqual([
      { path: 'voice-0-0.wav', delayMs: 0, volume: 1 },
      { path: 'click.wav', delayMs: 650, volume: 0.35 },
      { path: 'voice-1-0.wav', delayMs: 5000, volume: 1 },
      { path: 'success.wav', delayMs: 5000, volume: 0.35 }
    ])
  })

  it('音声も効果音もなければ空', () => {
    expect(
      buildMixInputs([{ chapter: 0, index: 0, startMs: 0, actionMs: 0 }], {
        voicePath: () => 'x',
        sfxPaths: { click: 'c', success: 's' },
        sfxVolume: 0.35
      })
    ).toEqual([])
  })
})

describe('buildMixArgs', () => {
  const args = buildMixArgs({
    inputs: [
      { path: 'v.wav', delayMs: 1200, volume: 1 },
      { path: 'c.wav', delayMs: 650.4, volume: 0.35 }
    ],
    durationSeconds: 12.3456,
    output: 'mix.wav'
  })

  it('入力を順に並べ、adelay で置いて amix=normalize=0 で混ぜる', () => {
    expect(args.filter((a) => a === '-i')).toHaveLength(2)
    expect(args[args.indexOf('-i') + 1]).toBe('v.wav')
    const graph = args[args.indexOf('-filter_complex') + 1]
    expect(graph).toContain('[0:a]')
    expect(graph).toContain('adelay=1200:all=1')
    expect(graph).toContain('adelay=650:all=1')
    expect(graph).toContain('volume=0.35')
    expect(graph).toContain('amix=inputs=2:normalize=0:duration=longest')
    expect(graph).toContain('apad')
  })

  it('動画の長さで切り、48kHz モノラルの WAV にする', () => {
    expect(args[args.indexOf('-t') + 1]).toBe('12.346')
    expect(args[args.indexOf('-ar') + 1]).toBe('48000')
    expect(args[args.indexOf('-ac') + 1]).toBe('1')
    expect(args.at(-1)).toBe('mix.wav')
  })

  it('入力が 0 本なら作れない', () => {
    expect(() => buildMixArgs({ inputs: [], durationSeconds: 1, output: 'x' })).toThrow(/入力/)
  })
})

describe('ラウドネスの 2 パス', () => {
  it('1 回目は loudnorm（I=-16、TP=-1.5、LRA=11）で測り JSON を出す', () => {
    const args = buildLoudnormMeasureArgs('mix.wav')
    const af = args[args.indexOf('-af') + 1]
    expect(af).toBe('loudnorm=I=-16:TP=-1.5:LRA=11:print_format=json')
    expect(args).toContain('mix.wav')
    expect(args.slice(-3)).toEqual(['-f', 'null', '-'])
  })

  const measured = {
    input_i: '-23.40',
    input_tp: '-6.10',
    input_lra: '3.20',
    input_thresh: '-33.70',
    target_offset: '0.30'
  }

  it('2 回目は measured_* と linear=true を渡す', () => {
    const args = buildLoudnormApplyArgs('mix.wav', 'norm.wav', measured)
    const af = args[args.indexOf('-af') + 1]
    expect(af).toBe(
      'loudnorm=I=-16:TP=-1.5:LRA=11:measured_I=-23.40:measured_TP=-6.10:measured_LRA=3.20:measured_thresh=-33.70:offset=0.30:linear=true'
    )
    expect(args[args.indexOf('-ar') + 1]).toBe('48000')
    expect(args.at(-1)).toBe('norm.wav')
  })

  it('FFmpeg の出力から、最後の JSON を取り出す', () => {
    const stderr = `[Parsed_loudnorm_0 @ 0x1] \n${JSON.stringify(measured, null, 4)}\n`
    expect(parseLoudnormJson(stderr)).toEqual(measured)
  })

  it('JSON がなければエラー', () => {
    expect(() => parseLoudnormJson('何もありません')).toThrow(/ラウドネス/)
  })

  it('無音（-inf）のときは測れないのでエラー', () => {
    const silent = JSON.stringify({ ...measured, input_i: '-inf' })
    expect(() => parseLoudnormJson(silent)).toThrow(/無音/)
  })
})

describe('checkVideoSpec', () => {
  const ok: VideoProbe = {
    width: 1280,
    height: 800,
    codec: 'h264',
    pixFmt: 'yuv420p',
    durationSeconds: 20,
    sizeBytes: 1_000_000,
    chapters: 2,
    audioCodec: 'aac',
    loudnessLufs: -16
  }

  it('基準を満たせば問題なし', () => {
    expect(checkVideoSpec(ok)).toEqual([])
  })

  it('境界値は合格', () => {
    expect(checkVideoSpec({ ...ok, durationSeconds: 3, sizeBytes: 2_000_000 })).toEqual([])
    expect(checkVideoSpec({ ...ok, durationSeconds: 40 })).toEqual([])
  })

  it('戦法の動画（id が tactic-）は、長さ 3 分・6MB まで（#70、#196）', () => {
    const tactic = { kind: 'tactic' as const }
    expect(checkVideoSpec({ ...ok, durationSeconds: 180, sizeBytes: 6_000_000 }, tactic)).toEqual(
      []
    )
    expect(checkVideoSpec({ ...ok, durationSeconds: 181 }, tactic)).toHaveLength(1)
    expect(checkVideoSpec({ ...ok, sizeBytes: 6_000_001 }, tactic)).toHaveLength(1)
    // 遊び方の動画の基準は今までどおり
    expect(checkVideoSpec({ ...ok, durationSeconds: 137 })).toHaveLength(1)
  })

  it.each([
    ['コーデック', { codec: 'vp9' }],
    ['pix_fmt', { pixFmt: 'yuv444p' }],
    ['幅', { width: 1440 }],
    ['高さ', { height: 900 }],
    ['短すぎる長さ', { durationSeconds: 2.9 }],
    ['長すぎる長さ', { durationSeconds: 40.1 }],
    ['大きすぎるファイル', { sizeBytes: 2_000_001 }],
    ['音声がない', { audioCodec: '' }],
    ['音声が AAC でない', { audioCodec: 'mp3' }],
    ['静かすぎる音', { loudnessLufs: -17.6 }],
    ['大きすぎる音', { loudnessLufs: -14.4 }],
    ['ラウドネスを測れていない', { loudnessLufs: null }]
  ])('%s が外れると 1 件の問題を返す', (_name, patch) => {
    expect(checkVideoSpec({ ...ok, ...patch })).toHaveLength(1)
  })

  it('ラウドネスは -16±1.5 LUFS までは合格', () => {
    expect(checkVideoSpec({ ...ok, loudnessLufs: -17.5 })).toEqual([])
    expect(checkVideoSpec({ ...ok, loudnessLufs: -14.5 })).toEqual([])
  })

  it('チャプターの数が期待と違えば問題にする', () => {
    expect(checkVideoSpec(ok, { chapters: 2 })).toEqual([])
    expect(checkVideoSpec(ok, { chapters: 3 })).toHaveLength(1)
  })

  it('複数外れると複数返す', () => {
    expect(checkVideoSpec({ ...ok, codec: 'vp9', sizeBytes: 3_000_000 })).toHaveLength(2)
  })
})

describe('retryCrf（上限を超えた戦法の動画の、画質を下げた変換のやり直し）', () => {
  it('戦法の動画が上限を超えたときだけ、画質を 1 段階下げる', () => {
    expect(retryCrf('tactic', TACTIC_MAX_BYTES + 1)).toBe(30)
    expect(retryCrf('tactic', TACTIC_MAX_BYTES)).toBeNull()
    expect(retryCrf('operation', TACTIC_MAX_BYTES + 1)).toBeNull()
  })

  it('指定した画質で変換する', () => {
    const args = buildEncodeArgs({ input: 'a', output: 'b', startSeconds: 0, crf: 30 })
    expect(args[args.indexOf('-crf') + 1]).toBe('30')
  })
})
