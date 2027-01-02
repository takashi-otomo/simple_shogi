/** 対局テストの定義。目的ごとに、関係する条件だけを選んで総当たりにする */
import type { TimeControl } from '../../../src/domain/clock/types'
import { CPU_LEVELS, type CpuLevel } from '../../../src/domain/cpu/levels'
import type { DeepTrial } from '../../../src/domain/cpu/deep/trials'
import { styleName } from '../../../src/domain/cpu/opponent'
import { CPU_STYLES } from '../../../src/domain/cpu/style'
import { HANDICAPS, handicapName, type Handicap } from '../../../src/domain/shogi/handicap'
import type { Contender, Suite } from './types'

const TIMES: readonly { id: string; label: string; time: TimeControl }[] = [
  { id: 'sudden5', label: '5分切れ負け', time: { mainSeconds: 300, byoyomiSeconds: 0 } },
  { id: 'byoyomi10', label: '秒読み10秒だけ', time: { mainSeconds: 0, byoyomiSeconds: 10 } },
  { id: 'main5-30', label: '5分・秒読み30秒', time: { mainSeconds: 300, byoyomiSeconds: 30 } },
  {
    id: 'consider3',
    label: '秒読み10秒・考慮3回',
    time: { mainSeconds: 0, byoyomiSeconds: 10, considerationCount: 3 }
  },
  {
    id: 'stopwatch5',
    label: '5分切れ負け・ストップウォッチ',
    time: { mainSeconds: 300, byoyomiSeconds: 0, counting: 'stopwatch' }
  }
]
/** この段階から上は、時間切れで負けないようにしている（application/cpuTurnTime.ts） */
const FIRST_CAREFUL_LEVEL = 7

/** 段階 11 からは「単純な強さ」で測るので、ほかの目的は段階 10 までにする */
const BASIC_LEVELS = CPU_LEVELS.slice(0, 10)

/** 上の段階と下の段階の組 */
const pairsOf = (accept: (gap: number) => boolean): { a: CpuLevel; b: CpuLevel }[] =>
  BASIC_LEVELS.flatMap((a) => BASIC_LEVELS.filter((b) => accept(a - b)).map((b) => ({ a, b })))

const handicapCase = (a: CpuLevel, b: CpuLevel, handicap: Handicap) => ({
  id: `${a}-${b}-${handicap}`,
  label: `上手 段階${a} 対 下手 段階${b}・${handicapName(handicap)}`,
  conditions: { a, b, handicap }
})

const HANDICAP_LEVELS: readonly CpuLevel[] = [3, 6, 8]

/**
 * 単純な強さを比べる相手。弱いはずの順。段階 10 と、段階 11 からの案（読む量を約 2 倍ずつ増やす）。
 * 後ろに足せば、段階 21 以上もそのまま総当たりと手分けに入る
 */
const CONTENDERS: readonly Contender[] = [
  10,
  'deep-2000',
  'deep-4000',
  'deep-8000',
  'deep-16000',
  'deep-32000',
  'deep-64000',
  'deep-125000',
  'deep-250000',
  'deep-500000',
  'deep-1000000',
  // ここからは、これから作る段階の案
  'deep-2000000',
  'deep-4000000',
  'deep-8000000'
]
const FIRST_CONTENDER_LEVEL = 10
/** 試している変更を比べるときの、1 手で調べる局面の数 */
const TRIAL_BASE = 'deep-64000'
/** 試している変更と、その組み合わせ（src/domain/cpu/deep/trials.ts） */
const TRIALS: readonly { id: string; label: string; trials: readonly DeepTrial[] }[] = [
  {
    id: 'fixes',
    label: '誤りの修正 3 つ（千日手・減点・取り合い）',
    trials: ['repetition', 'history', 'exchange']
  },
  { id: 'carry', label: '次の手番に読みを引き継ぐ', trials: ['carry'] },
  { id: 'hands', label: '相手の持ち駒で玉の危なさを増やす', trials: ['hands'] },
  { id: 'generals', label: '遠くの銀と成駒を減点しない', trials: ['generals'] },
  { id: 'escape', label: '玉の逃げ道', trials: ['escape'] },
  { id: 'place', label: '駒の位置', trials: ['place'] },
  { id: 'phase', label: '序盤と終盤の重み', trials: ['phase'] }
]
/** 段階 24 だけに使う候補。ほかの段階の読みは変えない（#586） */
const LEVEL24_TRIALS: readonly DeepTrial[] = [
  'repetition',
  'history',
  'exchange',
  'escape',
  'place'
]
/** この段階から上は 1 局が重いので、隣どうしだけを少ない局数で確かめる */
const FIRST_HEAVY_LEVEL = 21
/** 離れた段階どうしは勝敗がほぼ決まっているので、少ない局数で確かめる。0 なら対局しない */
const strengthGames = (level: number, gap: number): number => {
  if (level >= FIRST_HEAVY_LEVEL) return gap === 1 ? 60 : 0
  return gap === 1 ? 200 : gap === 2 ? 60 : 20
}

export const SUITES: readonly Suite[] = [
  {
    id: 'improve',
    title: '強くする変更',
    purpose: '読み方の変更を 1 つずつ入れて、前の読み方より強くなるかを確かめる（#203）',
    premise:
      '平手・時間制限なし・クセなし。どちらも 1 手 6.4 万局面で、変更だけが違う。勝率は変更した側のもの。誤りの修正は弱くなったと言えなければ残し、ほかは 55% 以上で残す',
    cases: TRIALS.map(({ id, label, trials }) => ({
      id,
      label: `${label} 対 いまの読み`,
      conditions: { a: `${TRIAL_BASE}+${trials.join('+')}` as const, b: TRIAL_BASE },
      games: 200,
      expect: [{ kind: 'rate', min: 0.5 }]
    }))
  },
  {
    id: 'level24',
    title: '段階24 の候補',
    purpose: '段階24 だけに使う読み方の候補が、いまの読み方より強いかを確かめる（#586）',
    premise:
      '平手・時間制限なし・クセなし。どちらも 1 手 6.4 万局面で、片方にだけ、誤りの修正 3 つ・玉の逃げ道・駒の位置をまとめて入れる。勝率は変更した側のもの。55% 以上なら進める',
    cases: [
      {
        id: 'combined',
        label: '3 つをまとめた読み 対 いまの読み',
        conditions: { a: `${TRIAL_BASE}+${LEVEL24_TRIALS.join('+')}` as const, b: TRIAL_BASE },
        games: 200,
        expect: [{ kind: 'rate', min: 0.5 }]
      }
    ]
  },
  {
    id: 'strength',
    title: '単純な強さ',
    purpose: '段階10 より強い CPU の候補が、どれだけ強いかを平手だけで確かめる（#203）',
    premise:
      '平手・時間制限なし・クセなしの総当たり。段階11〜20 は案で、1 手で調べる局面の数だけが違う（2千・4千・8千・1.6万・3.2万・6.4万・12.5万・25万・50万・100万）。段階21〜23 は、これから作る段階の案（200万・400万・800万）で、隣どうしだけ。勝率は上の段階のもの',
    cases: CONTENDERS.flatMap((a, high) =>
      CONTENDERS.slice(0, high).map((b, low) => ({
        id: `${a}-${b}`,
        label: `段階${high + FIRST_CONTENDER_LEVEL} 対 段階${low + FIRST_CONTENDER_LEVEL}`,
        conditions: { a, b },
        levels: [low + FIRST_CONTENDER_LEVEL, high + FIRST_CONTENDER_LEVEL] as const,
        games: strengthGames(high + FIRST_CONTENDER_LEVEL, high - low),
        expect: [{ kind: 'rate' as const, min: 0.6 }]
      }))
    ).filter(({ games }) => games > 0)
  },
  {
    id: 'levels',
    title: '段階の差',
    purpose: '隣り合う段階に、はっきりした強さの差があるかを確かめる',
    premise: '平手・時間制限なし。差が足りない段階は、読みの設定を見直す',
    cases: pairsOf((gap) => gap === 1).map(({ a, b }) => ({
      id: `${a}-${b}`,
      label: `段階${a} 対 段階${b}`,
      conditions: { a, b },
      games: 200,
      expect: [{ kind: 'rate', min: 0.6 }]
    }))
  },
  {
    id: 'ranking',
    title: '段階の並び',
    purpose: '離れた段階どうしでも、強さの順番が入れ替わらないかを総当たりで確かめる',
    premise: '平手・時間制限なし。隣り合う組は「段階の差」で測る',
    cases: pairsOf((gap) => gap >= 2).map(({ a, b }) => ({
      id: `${a}-${b}`,
      label: `段階${a} 対 段階${b}`,
      conditions: { a, b },
      games: 40,
      expect: [{ kind: 'rate', min: 0.5 }]
    }))
  },
  {
    id: 'handicap',
    title: '駒落ちの効き目',
    purpose: '駒を多く落とすほど、上手が勝ちにくくなるかを確かめる',
    premise: '両者は同じ段階・時間制限なし。勝率は上手のもの',
    cases: HANDICAP_LEVELS.flatMap((level) =>
      HANDICAPS.map((handicap) => ({
        ...handicapCase(level, level, handicap),
        games: 100,
        // 香落ちは差が小さく、先に指す得もあるので、並びだけを見る
        expect: handicap === 'lance' ? [] : [{ kind: 'rate', max: 0.5 }]
      }))
    ),
    descending: HANDICAP_LEVELS.map((level) =>
      HANDICAPS.map((handicap) => `${level}-${level}-${handicap}`)
    )
  },
  {
    id: 'balance',
    title: '駒落ちのつり合い',
    purpose: '段階の差がいくつのとき、どの駒落ちなら互角に近いかを調べる',
    premise:
      '時間制限なし。勝率は上手のもので、50% に近いほど互角。どの駒落ちをすすめるかの材料にする',
    cases: ([5, 7, 9] as const).flatMap((a) =>
      ([1, 2, 3] as const).flatMap((gap) =>
        (['bishop', 'rook', 'two', 'four', 'six'] as const).map((handicap) => ({
          ...handicapCase(a, (a - gap) as CpuLevel, handicap),
          games: 40,
          expect: []
        }))
      )
    )
  },
  {
    id: 'time',
    title: '持ち時間',
    purpose: `どの時間の設定でも、段階${FIRST_CAREFUL_LEVEL}以上が時間切れにならないかを確かめる`,
    premise:
      '平手で、両者は同じ段階。考えた時間に、画面での受け渡しの見込み 0.1 秒を足して時計から引く。段階6以下は、時間切れがあってもよいので観測だけにする',
    cases: ([1, 4, 7, 8, 9, 10] as const).flatMap((level) =>
      TIMES.map(({ id, label, time }) => ({
        id: `${level}-${id}`,
        label: `段階${level}・${label}`,
        conditions: { a: level, b: level, time },
        games: 20,
        expect: level >= FIRST_CAREFUL_LEVEL ? [{ kind: 'noTimeout' }] : []
      }))
    )
  },
  {
    id: 'long-thinking',
    title: '長く考える効き目',
    purpose: '持ち時間があるときの長考で、かえって弱くならないかを確かめる',
    premise:
      '平手で、同じ段階どうし。片方だけに 10 分・秒読み 30 秒を付ける。勝率は時間を付けた側のもの。効き目はコンピューターの速さで変わる',
    cases: ([9, 10] as const).map((level) => ({
      id: `${level}`,
      label: `段階${level}（時間あり 対 時間なし）`,
      conditions: {
        a: level,
        b: level,
        time: { mainSeconds: 600, byoyomiSeconds: 30 },
        timeFor: 'a'
      },
      games: 60,
      expect: [{ kind: 'rate', min: 0.5 }, { kind: 'noTimeout' }]
    }))
  },
  {
    id: 'style',
    title: '戦法のクセ',
    purpose: '戦法のクセを付けても、段階の強さが大きく変わらないかを確かめる（#204）',
    premise: '平手・時間制限なしで、相手は同じ段階のクセなし。勝率はクセを付けた側のもの',
    cases: HANDICAP_LEVELS.flatMap((level) =>
      CPU_STYLES.map((styleA) => ({
        id: `${level}-${styleA}`,
        label: `段階${level}・${styleName(styleA)}`,
        conditions: { a: level, b: level, styleA },
        games: 400,
        expect: [{ kind: 'rate', min: 0.4, max: 0.6 }]
      }))
    )
  }
]

export function findSuites(ids: readonly string[]): Suite[] {
  return ids.map((id) => {
    const suite = SUITES.find((s) => s.id === id)
    if (!suite) throw new Error(`知らない目的: ${id}（${SUITES.map((s) => s.id).join('・')}）`)
    return suite
  })
}

export type LevelRange = readonly [low: number, high: number]

/** 「11-14, 17-20」のような段階の範囲を読む。空なら null（すべて） */
export function parseLevels(text: string): readonly LevelRange[] | null {
  if (text.trim() === '') return null
  return text.split(',').map((part) => {
    const [, low, high] = /^\s*(\d+)\s*-\s*(\d+)\s*$/.exec(part) ?? []
    if (!(Number(low) < Number(high))) throw new Error(`段階の範囲は 11-14 のように書く: ${part}`)
    return [Number(low), Number(high)] as const
  })
}

/** 両方の段階が、どれか 1 つの範囲に入る組だけを残す。段階を持たないケースは、そのまま残す */
export function withinLevels(
  suites: readonly Suite[],
  ranges: readonly LevelRange[] | null
): readonly Suite[] {
  if (!ranges) return suites
  const known = suites.flatMap((suite) => suite.cases.flatMap(({ levels }) => levels ?? []))
  const outside = ranges.flat().filter((level) => known.length > 0 && !known.includes(level))
  if (outside.length > 0) {
    throw new Error(
      `ない段階: ${outside.join('・')}（使えるのは ${Math.min(...known)}〜${Math.max(...known)}）`
    )
  }
  return suites.map((suite) => ({
    ...suite,
    cases: suite.cases.filter(
      ({ levels }) => !levels || ranges.some(([low, high]) => levels[0] >= low && levels[1] <= high)
    )
  }))
}
