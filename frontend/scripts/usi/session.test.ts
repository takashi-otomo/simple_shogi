import { describe, expect, it } from 'vitest'
import type { CpuChoice } from '../../src/application/ports/cpuPlayer'
import { parseUsiMove } from '../cpu/usi'
import { createSession, type ThinkReply, type ThinkRequest } from './session'

/** 答えを後から渡せる、偽の思考 */
function setup() {
  const sent: string[] = []
  const notes: string[] = []
  const requests: ThinkRequest[] = []
  const log = { stops: 0 }
  let answer: (reply: ThinkReply) => void = () => {}
  let fail: (error: Error) => void = () => {}
  const receive = createSession({
    send: (line) => sent.push(line),
    note: (line) => notes.push(line),
    think: (request) => {
      requests.push(request)
      const reply = new Promise<ThinkReply>((resolve, reject) => {
        answer = resolve
        fail = reject
      })
      return { reply, stop: () => (log.stops += 1) }
    }
  })
  const say = (...lines: string[]) => lines.forEach(receive)
  const reply = async (choice: CpuChoice | null, reading: ThinkReply['reading'] = null) => {
    answer({ choice, reading })
    await new Promise((resolve) => setTimeout(resolve))
  }
  const crash = async () => {
    fail(new Error('こわれた'))
    await new Promise((resolve) => setTimeout(resolve))
  }
  return { sent, notes, requests, log, say, reply, crash }
}
const move = (text: string) => parseUsiMove(text)!

describe('USI のソフトとしての受け答え', () => {
  it('usi に、名前・設定・usiok を返す', () => {
    const { sent, say } = setup()
    say('usi')
    expect(sent).toContain('option name Level type spin default 5 min 1 max 23')
    expect(sent[0]).toMatch(/^id name /)
    expect(sent.at(-1)).toBe('usiok')
  })

  it('isready に readyok を返す', () => {
    const { sent, say } = setup()
    say('isready')
    expect(sent).toEqual(['readyok'])
  })

  it('手順どおりに進めた局面で考え、手を返す', async () => {
    const { sent, requests, say, reply } = setup()
    say('position startpos moves 7g7f 3c3d', 'go btime 0 wtime 0 byoyomi 10000')
    expect(requests[0].game.kifu).toHaveLength(2)
    expect(sent).toEqual([])
    await reply(move('8h2b+'))
    expect(sent).toEqual(['bestmove 8h2b+'])
  })

  it('打つ手と投了も返す', async () => {
    const { sent, say, reply } = setup()
    say('position startpos', 'go')
    await reply(move('G*5b'))
    say('go')
    await reply('resign')
    expect(sent).toEqual(['bestmove G*5b', 'bestmove resign'])
  })

  it('詰まされた局面では、考えずに投了する', () => {
    const { sent, requests, say } = setup()
    const mated =
      '2h1h 6a5b 6i7h 9a9b 5i4h 8c8d 9i9h 5a6b 3i2h 4c4d 7i6h 8b8c 1g1f 6c6d 4i3i 7a7b 4h5i 6b6c 7g7f 8d8e 8h4d 3c3d 4d2b 4a5a 2b3a+ 5b4b 3a2a 6c5b 2a1a 7c7d 5g5f 5b4c L*4d 4c3b 4d4b 8c7c G*3c 3b3a 1a2b'
    say(`position startpos moves ${mated}`, 'go')
    expect(sent).toEqual(['bestmove resign'])
    expect(requests).toHaveLength(0)
  })

  it('段階を変えられる。範囲の外は変えない', async () => {
    const { requests, notes, say, reply } = setup()
    say('setoption name Level value 8', 'go')
    await reply('resign')
    say('setoption name Level value 24', 'go')
    expect(requests.map(({ level }) => level)).toEqual([8, 8])
    expect(notes).toHaveLength(1)
  })

  it('手番の側の残り時間を渡す', async () => {
    const { requests, say, reply } = setup()
    say('position startpos moves 7g7f', 'go btime 60000 wtime 5500 byoyomi 10000')
    expect(requests[0].limit).toEqual({ mainLeft: 5.5, byoyomiLeft: 10, inByoyomi: false })
    await reply('resign')
    say('go btime 0 wtime 0 byoyomi 3000')
    expect(requests[1].limit).toEqual({ mainLeft: 0, byoyomiLeft: 3, inByoyomi: true })
    await reply('resign')
    say('go btime 60000 wtime 60000')
    expect(requests[2].limit).toEqual({ mainLeft: 60, byoyomiLeft: null, inByoyomi: false })
    await reply('resign')
    say('go btime 0 wtime 0 byoyomi 0')
    expect(requests[3].limit).toBeNull()
  })

  it('stop で考えるのをやめさせ、その時の手を返す', async () => {
    const { sent, log, say, reply } = setup()
    say('go', 'stop')
    expect(log.stops).toBe(1)
    await reply(move('7g7f'))
    expect(sent).toEqual(['bestmove 7g7f'])
    say('stop')
    expect(log.stops).toBe(1)
  })

  it('go infinite では、考え終わっても stop まで返さない', async () => {
    const { sent, say, reply } = setup()
    say('go infinite')
    await reply(move('7g7f'))
    expect(sent).toEqual([])
    say('stop')
    await reply(null)
    expect(sent).toEqual(['bestmove 7g7f'])
  })

  it('対局が終わったら、考えている途中の手は返さない', async () => {
    const { sent, log, say, reply } = setup()
    say('go', 'gameover lose')
    expect(log.stops).toBe(1)
    await reply(move('7g7f'))
    expect(sent).toEqual([])
    say('usinewgame', 'go')
    await reply(move('2g2f'))
    expect(sent).toEqual(['bestmove 2g2f'])
  })

  it('go mate には、できないと返す', () => {
    const { sent, say } = setup()
    say('go mate 1000')
    expect(sent).toEqual(['checkmate notimplemented'])
  })

  it('駒落ちと途中の局面を SFEN で受け取り、続きの手を進める', async () => {
    const { requests, notes, say, reply } = setup()
    say(
      'position sfen lnsgkgsnl/9/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL w - 1 moves 5a5b 7g7f',
      'go'
    )
    expect(requests[0].game).toMatchObject({ handicap: 'two', position: { turn: 'gote' } })
    expect(requests[0].game.kifu).toHaveLength(2)
    await reply('resign')
    say('position sfen 4k4/9/4P4/9/9/9/9/9/4K4 b G 1', 'go')
    expect(requests[1].game).toMatchObject({ handicap: null, status: 'playing' })
    expect(requests[1].game.position.hands.sente.gold).toBe(1)
    expect(notes).toEqual([])
  })

  it('1 手ごとに足す時間を、その手だけ使える時間として渡す', async () => {
    const { requests, say, reply } = setup()
    say('position startpos moves 7g7f', 'go btime 40000 wtime 50000 binc 5000 winc 10000')
    expect(requests[0].limit).toEqual({ mainLeft: 50, byoyomiLeft: 10, inByoyomi: false })
    await reply('resign')
    say('go btime 0 wtime 0 binc 10000 winc 10000')
    expect(requests[1].limit).toEqual({ mainLeft: 0, byoyomiLeft: 10, inByoyomi: true })
  })

  it('戦法を選べる。使えない駒落ちと、途中の局面では使わない', async () => {
    const { sent, requests, notes, say, reply } = setup()
    say('usi')
    expect(sent.find((line) => line.includes('Style'))).toMatch(
      /^option name Style type combo default none var none var bougin /
    )
    const styleAfter = async (position: string) => {
      say(position, 'go')
      await reply('resign')
      return requests.at(-1)!.style
    }
    expect(await styleAfter('position startpos')).toBeNull()
    say('setoption name Style value yagura')
    expect(await styleAfter('position startpos moves 7g7f')).toBe('yagura')
    expect(await styleAfter('position sfen 4k4/9/9/9/9/9/9/9/4K4 b G 1')).toBeNull()
    const ten = 'position sfen 4k4/9/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL w - 1'
    expect(await styleAfter(ten)).toBeNull()
    say('setoption name Style value unknown')
    expect(notes).toHaveLength(1)
    expect(await styleAfter('position startpos')).toBe('yagura')
    say('setoption name Style value none')
    expect(await styleAfter('position startpos')).toBeNull()
  })

  it('手の前に、読みの深さ・局面の数・形勢・読み筋を返す', async () => {
    const { sent, say, reply } = setup()
    const reading = { depth: 3, nodes: 1200, score: -85, line: [move('7g7f')], ms: 240 }
    say('go')
    await reply(move('7g7f'), reading)
    say('go')
    await reply(move('7g7f'), {
      ...reading,
      score: 999_997,
      line: [move('G*5b'), move('5a4a'), move('5b4a')]
    })
    say('go')
    await reply(move('7g7f'), { ...reading, score: -999_998 })
    expect(sent).toEqual([
      'info depth 3 nodes 1200 time 240 score cp -85 pv 7g7f',
      'bestmove 7g7f',
      'info depth 3 nodes 1200 time 240 score mate 3 pv G*5b 5a4a 5b4a',
      'bestmove 7g7f',
      'info depth 3 nodes 1200 time 240 score mate -2 pv 7g7f',
      'bestmove 7g7f'
    ])
  })

  it('読めない局面と、指せない手では、記録を残して投了する', () => {
    const { sent, notes, say } = setup()
    say('position sfen 9/9 b - 1', 'go')
    say('position startpos moves 7g7e', 'go')
    expect(sent).toEqual(['bestmove resign', 'bestmove resign'])
    expect(notes).toHaveLength(2)
  })

  it('考えるのに失敗したら、記録を残して投了する', async () => {
    const { sent, notes, say, crash } = setup()
    say('go')
    await crash()
    expect(sent).toEqual(['bestmove resign'])
    expect(notes).toHaveLength(1)
  })

  it('知らない命令と空の行は無視する', () => {
    const { sent, say } = setup()
    say('', 'ponderhit', 'something else')
    expect(sent).toEqual([])
  })
})
