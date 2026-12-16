/**
 * 読み上げの読みの辞書。字幕の文を、読み上げ用の文に置き換える。
 * 置き換えは配列の順に行うので、長い語を先に置く
 */
// カタカナで書く（ひらがなだと「よんろく」を「よんじゅうろく」、「はち」を「わち」と、数や助詞に読まれる）
const DIGIT_READINGS = ['イチ', 'ニ', 'サン', 'ヨン', 'ゴ', 'ロク', 'ナナ', 'ハチ', 'キュウ']
/** 筋（1 字目）の読み。1 音の数字は伸ばす（「ニーゴ」「ゴーゴ」。将棋の読み上げの言い方） */
const FILE_READINGS = DIGIT_READINGS.map((reading) =>
  reading.length === 1 ? `${reading}ー` : reading
)

/**
 * マスの名前（例: ２五）の読み。将棋では筋と段を 1 字ずつ読み、筋の 1 音の数字は伸ばす（「ニーゴ」。「にじゅうご」ではない）。
 * 81 マスを決まりから作る（辞書に入るので、動画の定義のハッシュにも入る）
 */
const SQUARE_READINGS: (readonly [string, string])[] = [...'１２３４５６７８９'].flatMap(
  (file, f) =>
    [...'一二三四五六七八九'].map(
      (rank, r) => [`${file}${rank}`, `${FILE_READINGS[f]}${DIGIT_READINGS[r]}`] as const
    )
)

/** 「N筋」の読み。筋の数字を 1 字で読み、伸ばさない（２筋は「ニスジ」。エンジンは「ふたすじ」と読む） */
const FILE_LINE_READINGS: (readonly [string, string])[] = [...'１２３４５６７８９'].map(
  (file, f) => [`${file}筋`, `${DIGIT_READINGS[f]}スジ`] as const
)

export const PRONUNCIATION: readonly (readonly [string, string])[] = [
  // 手番の記号は読まない
  ['▲', ''],
  ['△', ''],
  ['成ります', 'なります'],
  ['成る', 'なる'],
  // 将棋の駒の「玉」は「ぎょく」（「たま」ではない）
  ['玉', 'ぎょく'],
  // 駒の名前の読み違い（npm run guide:readings でエンジンに読ませて見つけた）。長い語を先に置く。
  // 1 字の成銀「全」は置き換えない（「安全」が崩れる）。ガイドの文では「成銀」と書く
  ['成桂', 'なりけい'],
  ['成香', 'なりきょう'],
  ['桂馬', 'けいま'],
  ['香車', 'きょうしゃ'],
  ['角行', 'かくぎょう'],
  ['歩兵', 'ふひょう'],
  ['龍馬', 'りゅうま'],
  ['竜馬', 'りゅうま'],
  ['桂', 'けい'],
  ['香', 'きょう'],
  ['圭', 'なりけい'],
  ['杏', 'なりきょう'],
  // 数え方の音の変わり（エンジンは「いちて」「いちけん」と読む）。長い語を先に置く
  ['100 件', 'ヒャッケン'],
  ['10 件', 'ジュッケン'],
  ['1 件', 'イッケン'],
  ['1 手', 'イッテ'],
  ...FILE_LINE_READINGS,
  ...SQUARE_READINGS
]

/** 字幕の文を、読み上げ用の文に置き換える */

export function applyPronunciation(text: string): string {
  return PRONUNCIATION.reduce((acc, [from, to]) => acc.split(from).join(to), text)
}

/** エンジンが返す音（カタカナ）での数字の読み。筋の 1 音の数字は伸ばした形（ニイ・ゴオ） */
const KANA_DIGITS = ['イチ', 'ニ', 'サン', 'ヨン', 'ゴ', 'ロク', 'ナナ', 'ハチ', 'キュウ']
const KANA_FILES = KANA_DIGITS.map((reading) =>
  reading === 'ニ' ? 'ニイ' : reading === 'ゴ' ? 'ゴオ' : reading
)

/**
 * アクセントの決まり: この音で始まる句は、最初の音を高くする（マスの読み。「に'ーご」「ご'ーご」）。
 * 動画の定義のハッシュに入る（video-manifest.ts）
 */
export const ACCENT_FIRST_HEADS: readonly string[] = KANA_FILES.flatMap((file) =>
  KANA_DIGITS.map((rank) => `${file}${rank}`)
)

/** 句の音（カタカナを続けたもの）と、エンジンのアクセントの位置から、使うアクセントの位置を決める */
export function accentOf(moras: string, accent: number): number {
  return ACCENT_FIRST_HEADS.some((head) => moras.startsWith(head)) ? 1 : accent
}
