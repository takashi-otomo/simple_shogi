import { describe, expect, it } from 'vitest'
import { kifFileName, toKif } from './kif'
import { replayMoveCodes } from '../../domain/game/replay'

const m = (codes: string[]) => replayMoveCodes(codes).entries.map((e) => e.move)
const local = (y: number, mo: number, d: number, h: number, mi: number, s: number) =>
  new Date(y, mo - 1, d, h, mi, s).toISOString()
const tail = (kif: string, n: number) => kif.split('\n').slice(-n)

describe('toKif', () => {
  it('ヘッダーと平手の初手から数手を書き出す', () => {
    const kif = toKif({ moves: m(['7776', '3334', '2726']) })
    expect(kif.split('\n')).toEqual([
      '# ---- シンプル将棋 棋譜ファイル ----',
      '手合割：平手',
      '先手：先手',
      '後手：後手',
      '手数----指手---------消費時間--',
      '   1 ７六歩(77)',
      '   2 ３四歩(33)',
      '   3 ２六歩(27)'
    ])
  })

  it('日時をローカル時刻で整形し、開始・終了の順に書く', () => {
    const kif = toKif({
      moves: [],
      startedAt: local(2026, 12, 19, 10, 0, 0),
      endedAt: local(2026, 1, 2, 3, 4, 5)
    })
    const lines = kif.split('\n')
    expect(lines[1]).toBe('開始日時：2026/12/19 10:00:00')
    expect(lines[2]).toBe('終了日時：2026/01/02 03:04:05')
    expect(lines[3]).toBe('手合割：平手')
  })

  it('名前を指定できる', () => {
    const kif = toKif({ moves: [], players: { sente: 'たろう', gote: 'はなこ' } })
    expect(kif).toContain('先手：たろう\n後手：はなこ\n')
  })

  it('成る手と、直前の手と同じマスへの「同　」', () => {
    const kif = toKif({ moves: m(['7776', '3334', '8822+', '3122']) })
    expect(kif).toContain('   3 ２二角成(88)')
    expect(kif).toContain('   4 同　銀(31)')
  })

  it('駒打ちは「打」を付ける', () => {
    const kif = toKif({ moves: m(['7776', '3334', '8822+', '3122', 'bishop*55']) })
    expect(kif).toContain('   5 ５五角打')
  })

  it('成れるのに成らない手には「不成」を付ける', () => {
    const kif = toKif({ moves: m(['7776', '3334', '8822=']) })
    expect(kif).toContain('   3 ２二角不成(88)')
  })

  it('成り駒の名前（馬）と、王は「玉」', () => {
    const kif = toKif({ moves: m(['7776', '3334', '8833+', '4142', '3322']) })
    expect(kif).toContain('   3 ３三角成(88)')
    expect(kif).toContain('   5 ２二馬(33)')
    const k2 = toKif({ moves: m(['7776', '3334', '5948']) })
    expect(k2).toContain('   3 ４八玉(59)')
  })

  it('手数が 2 桁・3 桁でも右寄せ 4 桁', () => {
    const codes = ['6968', '5152', '6869', '5251', '6968', '5152', '6869', '5251', '6968', '5152']
    const lines = toKif({ moves: m(codes) }).split('\n')
    expect(lines.at(-1)).toBe('  10 ５二玉(51)')
  })

  describe('終局', () => {
    const base = m(['7776', '3334'])
    it('投了', () => {
      const kif = toKif({ moves: base, result: { winner: 'gote', endReason: 'resign' } })
      expect(tail(kif, 2)).toEqual(['   3 投了', 'まで2手で後手の勝ち'])
    })
    it('詰み', () => {
      const kif = toKif({ moves: base, result: { winner: 'gote', endReason: 'checkmate' } })
      expect(tail(kif, 2)).toEqual(['   3 詰み', 'まで2手で後手の勝ち'])
    })
    it('時間切れ: 手番の側の切れ負け', () => {
      const kif = toKif({ moves: [], result: { winner: 'gote', endReason: 'timeout' } })
      expect(kif).toContain('   1 切れ負け')
      expect(kif).toContain('まで0手で後手の勝ち')
    })

    it('通信切れ: 手番の側の切れ負け', () => {
      const kif = toKif({ moves: base, result: { winner: 'gote', endReason: 'abandoned' } })
      expect(tail(kif, 2)).toEqual(['   3 切れ負け', 'まで2手で後手の勝ち'])
    })

    it('運営による終了: 中断', () => {
      const kif = toKif({ moves: base, result: { winner: null, endReason: 'stopped' } })
      expect(tail(kif, 2)).toEqual(['   3 中断', 'まで2手で中断'])
    })

    it('手数の上限: 引き分けの持将棋', () => {
      const kif = toKif({ moves: base, result: { winner: null, endReason: 'moveLimit' } })
      expect(tail(kif, 2)).toEqual(['   3 持将棋', 'まで2手で持将棋'])
    })

    it('指せる手がない負け: 手番の側が負ける「詰み」と書く', () => {
      const kif = toKif({ moves: base, result: { winner: 'gote', endReason: 'noMoves' } })
      expect(tail(kif, 2)).toEqual(['   3 詰み', 'まで2手で後手の勝ち'])
    })

    it('千日手', () => {
      const kif = toKif({ moves: base, result: { winner: null, endReason: 'repetition' } })
      expect(tail(kif, 2)).toEqual(['   3 千日手', 'まで2手で千日手'])
    })
    it('連続王手の千日手: 次に指す側が負けなら反則負け、勝ちなら反則勝ち', () => {
      const lose = toKif({ moves: base, result: { winner: 'gote', endReason: 'perpetualCheck' } })
      expect(tail(lose, 2)).toEqual(['   3 反則負け', 'まで2手で後手の勝ち'])
      const three = m(['7776', '3334', '2726'])
      const win = toKif({ moves: three, result: { winner: 'gote', endReason: 'perpetualCheck' } })
      expect(tail(win, 2)).toEqual(['   4 反則勝ち', 'まで3手で後手の勝ち'])
    })
  })
})

describe('kifFileName', () => {
  const now = new Date(2026, 11, 22, 9, 5, 0)

  it('開始日時（ローカル時刻）から作る', () => {
    expect(kifFileName(local(2026, 12, 19, 10, 0, 0), now)).toBe('shogi_20261219_1000.kifu')
  })

  it('開始日時を読めなければ、渡した時刻から作る', () => {
    expect(kifFileName('壊れた日時', now)).toBe('shogi_20261222_0905.kifu')
  })
})
