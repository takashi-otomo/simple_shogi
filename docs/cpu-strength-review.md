# CPU の強さのロジック（外部レビュー用）

このアプリの CPU が**どう考えて手を選ぶか**を言葉にし、コードと 1 つずつ対応させた資料です。ほかの AI や将棋の思考に詳しい人に検査してもらい、助言をもらうために書きました。この文書だけで読めるように、点の数字や条件もすべて載せています。

- **対象の版**: [`e9c0948`](https://github.com/takashi-otomo/simple_shogi/tree/e9c0948b31a19668a8ab84f07945bdb8bd811fd1)（2026-12-27）。コードへのリンクは、この版に固定しています
- **状態**: 段階 1〜10 はアプリにあります。段階 11〜20 は案で、強さを測っている途中です。まだ画面からは選べません
- **検査の結果**: 3 つのモデルの助言を確かめ、[強くする計画](cpu-strength-plan.md)にまとめました
- ほかのモデルにそのまま渡すときは、コードの全文も入った [cpu-strength-review-bundle.md](cpu-strength-review-bundle.md) を使います。先入観を与えないよう、8 章は外してあります
- 遊ぶ人向けの説明は [CPU の思考の仕組み](cpu-player.md)、ルールは[将棋のルール](shogi-rules.md)にあります

![CPU が1手を決めるまで。自分の詰みを探し、先を読み、候補から選び、詰まされないかを確かめて指す](images/cpu-player/strength-flow.png)

## 1. 前提と制約

| 項目 | 内容 |
|---|---|
| 動く場所 | 利用者のブラウザ（TypeScript、Web Worker 1 つ、1 スレッド）。スマートフォンも含む |
| 目的 | 級位者から上級者までが楽しめる、段階の付いた相手。いまの課題は、段階 10 では物足りないという声 |
| 強さの決め方 | 時間ではなく**調べる局面の数**。端末の速さで強さを変えないため |
| 使わないと決めたもの | 機械学習の評価関数、公開されている将棋エンジンの組み込み。GPLv3 のコードは写さず、考え方だけを参考にする |
| ルールの正 | `domain/shogi/rules.ts`。CPU の手も、対局の側でもう一度判定する。持将棋・入玉宣言・手数の上限は、アプリでは扱わない |

用語: 「手」は 1 人の 1 手（ply）。点は手番側から見た値で、歩 1 枚が 100 点。

## 2. 1 手の決め方（全段階に共通）

[`chooseMove`](https://github.com/takashi-otomo/simple_shogi/blob/e9c0948b31a19668a8ab84f07945bdb8bd811fd1/frontend/src/domain/cpu/chooseMove.ts#L73)

1. **自分の詰みを探す。** 段階 8 以上だけ。王手の連続で決めた手数以内に詰むなら、その初手をすぐ指す
2. **先を読み、候補に点を付ける。** 段階 1〜10 は 3 章、11〜20（案）は 4 章の読み。最善との差が `margin` に入る手を候補として返す
3. **候補から 1 つを選ぶ。**
   - 戦法を持つ人物は、50 手目まで、駒組みの手順のうち損が 60 点以内の最初の手を指す（[`STYLE_TOLERANCE`](https://github.com/takashi-otomo/simple_shogi/blob/e9c0948b31a19668a8ab84f07945bdb8bd811fd1/frontend/src/domain/cpu/chooseMove.ts#L46)）
   - それ以外は「点 + 0〜`noise` の一様乱数 + 好きな手の点」がいちばん高い手（[`pickByScore`](https://github.com/takashi-otomo/simple_shogi/blob/e9c0948b31a19668a8ab84f07945bdb8bd811fd1/frontend/src/domain/cpu/chooseMove.ts#L98)）。最善との差が `noise` を超える手は選ばない
   - `noise` が 0 で好きな手もなければ、最善と同じ点の手から等しい割合で選ぶ
4. **指した後に、相手の詰みがないかを確かめる。** 詰まされる手なら候補から外し、次の候補を試す。候補がなくなれば、外した手を除いて、**最初の 1/6 の局面数で**読み直す（6 回まで）。それでも安全な手が見つからなければ、最初に選んだ手を指す（すべての手を確かめたとは限らない）

確認に使う局面の数は、詰み探し 1 回の上限の 3 倍まで（[`SAFETY_BUDGET`](https://github.com/takashi-otomo/simple_shogi/blob/e9c0948b31a19668a8ab84f07945bdb8bd811fd1/frontend/src/domain/cpu/chooseMove.ts#L59)）。詰み探しの局面は、読みの上限には含めない。段階 11〜20 では、最悪の場合の合計が読みの上限の約 3 倍になる（読み 1 + 自分の詰み 1/4 + 確認 3/4 + 読み直し 6 × 1/6）。

## 3. 段階 1〜10 の読み

### 3.1 局面の点

[`evaluate`](https://github.com/takashi-otomo/simple_shogi/blob/e9c0948b31a19668a8ab84f07945bdb8bd811fd1/frontend/src/domain/cpu/evaluate.ts#L32)。**駒の損得だけ**。玉の守り、駒の働き、位置、手番は見ない。

| | 歩 | 香 | 桂 | 銀 | 金 | 角 | 飛 |
|---|---|---|---|---|---|---|---|
| 盤上 | 100 | 300 | 350 | 500 | 550 | 800 | 1000 |
| 成り | 500 | 500 | 500 | 550 | – | 1100 | 1300 |
| 持ち駒 | 110 | 320 | 370 | 530 | 580 | 850 | 1050 |

数字は手で決めた値で、対局の結果から調整したものではない。

### 3.2 探索

[`search`](https://github.com/takashi-otomo/simple_shogi/blob/e9c0948b31a19668a8ab84f07945bdb8bd811fd1/frontend/src/domain/cpu/search.ts#L80)

- **αβ 探索 + 反復深化**。手の並べ替えは「取る駒の点 + 成りの得」の順だけ。置換表、キラー手、枝刈り、延長はない
- **静止探索**（[`quiesce`](https://github.com/takashi-otomo/simple_shogi/blob/e9c0948b31a19668a8ab84f07945bdb8bd811fd1/frontend/src/domain/cpu/search.ts#L97)）は最大 6 手。駒を取る手だけを読み、王手されているときは逃げる手をすべて読む。取らずに済ませる選択もある
- 局面数の上限に達したら、読み終えた深さの結果を使う。深さ 1 だけは必ず最後まで読む
- 千日手は、自分の 1 手目が 4 回目の同一局面になるかだけを見る。読みの途中の千日手は見ない

### 3.3 詰み探し

[`findMate`](https://github.com/takashi-otomo/simple_shogi/blob/e9c0948b31a19668a8ab84f07945bdb8bd811fd1/frontend/src/domain/cpu/mate.ts#L35)。王手だけを順に調べる深さ優先探索で、1・3・5 手と延ばす。受ける側は合駒を含むすべての手を読む。上限に達したら「分からない」とし、「詰まない」とは扱わない。

### 3.4 段階の設定

[`THINKING`](https://github.com/takashi-otomo/simple_shogi/blob/e9c0948b31a19668a8ab84f07945bdb8bd811fd1/frontend/src/domain/cpu/levels.ts#L9)

| 段階 | 深さ | 静止探索 | ゆらぎ `noise` | 局面数の上限 | 詰み探し（手数 / 局面数） |
|---|---|---|---|---|---|
| 1 | 1 | なし | 2000 | – | – |
| 2 | 1 | なし | 700 | – | – |
| 3 | 1 | あり | 1350 | 5,000 | – |
| 4 | 1 | あり | 850 | 5,000 | – |
| 5 | 1 | あり | 500 | 5,000 | – |
| 6 | 1 | あり | 80 | 5,000 | – |
| 7 | 2 | あり | 150 | 10,000 | – |
| 8 | 2 | あり | 20 | 10,000 | 3 / 1,000 |
| 9 | 3 | あり | 20 | 20,000 | 3 / 2,000 |
| 10 | 5 | あり | 10 | 60,000 | 5 / 4,000 |

## 4. 段階 11〜20（案）の読み

[`deepThinking`](https://github.com/takashi-otomo/simple_shogi/blob/e9c0948b31a19668a8ab84f07945bdb8bd811fd1/frontend/src/domain/cpu/levels.ts#L44)。段階で変わるのは**局面数の上限だけ**: 2千・4千・8千・1.6万・3.2万・6.4万・12.5万・25万・50万・100万。`noise` は 0、詰み探しは 7 手 / 上限の 1/4。

### 4.1 盤

[`DeepBoard`](https://github.com/takashi-otomo/simple_shogi/blob/e9c0948b31a19668a8ab84f07945bdb8bd811fd1/frontend/src/domain/cpu/deep/board.ts#L140)。11 列 × 13 段の 1 次元の盤（外側は壁）。1 つの盤を書き換えて戻す。局面は 64 ビットの Zobrist の値で見分ける（32 ビットの整数 2 つ）。

手の作り方は 3 種類（[`generate`](https://github.com/takashi-otomo/simple_shogi/blob/e9c0948b31a19668a8ab84f07945bdb8bd811fd1/frontend/src/domain/cpu/deep/board.ts#L337)）。

| 種類 | 使う所 | 内容 |
|---|---|---|
| `all` | 詰み探し | すべての手 |
| `useful` | 探索、王手への対応 | 歩・角・飛が成れるのに成らない手と、香の 2 段目での不成を省く |
| `captures` | 静止探索 | 取る手と、歩・角・飛の成り |

ルート（いまの局面）では、対局と同じルールの合法手をすべて使う。

### 4.2 局面の点

[`evaluateDeep`](https://github.com/takashi-otomo/simple_shogi/blob/e9c0948b31a19668a8ab84f07945bdb8bd811fd1/frontend/src/domain/cpu/deep/evaluate.ts#L57)。先手の点から後手の点を引き、手番側から見た値にして、手番の 30 点を足す。

**駒の点**（[`BOARD_VALUES`](https://github.com/takashi-otomo/simple_shogi/blob/e9c0948b31a19668a8ab84f07945bdb8bd811fd1/frontend/src/domain/cpu/deep/evaluate.ts#L18)）

| | 歩 | 香 | 桂 | 銀 | 金 | 角 | 飛 |
|---|---|---|---|---|---|---|---|
| 盤上 | 100 | 300 | 330 | 500 | 560 | 800 | 1000 |
| 成り | 500 | 500 | 500 | 540 | – | 1150 | 1400 |
| 持ち駒 | 110 | 330 | 370 | 550 | 620 | 900 | 1120 |

**位置と利きの点。** 距離は、縦と横の差の大きいほう。

| 要素 | 点 | コード |
|---|---|---|
| 駒の働き | 利き 1 つにつき 2（玉を除く） | [`MOBILITY`](https://github.com/takashi-otomo/simple_shogi/blob/e9c0948b31a19668a8ab84f07945bdb8bd811fd1/frontend/src/domain/cpu/deep/evaluate.ts#L31) |
| 相手玉の近くへの利き | 距離 1 から順に 26, 14, 6, 3, 1, 0… | [`ATTACK_NEAR_KING`](https://github.com/takashi-otomo/simple_shogi/blob/e9c0948b31a19668a8ab84f07945bdb8bd811fd1/frontend/src/domain/cpu/deep/evaluate.ts#L24) |
| 自玉の近くへの利き | 12, 7, 3, 1, 0… | [`GUARD_NEAR_KING`](https://github.com/takashi-otomo/simple_shogi/blob/e9c0948b31a19668a8ab84f07945bdb8bd811fd1/frontend/src/domain/cpu/deep/evaluate.ts#L25) |
| 金・銀・と金などの、自玉との距離 | 28, 20, 8, 0, −6, −10, −14, −16 | [`GOLD_NEAR_KING`](https://github.com/takashi-otomo/simple_shogi/blob/e9c0948b31a19668a8ab84f07945bdb8bd811fd1/frontend/src/domain/cpu/deep/evaluate.ts#L33) |
| 玉の段（奥から） | 0, 6, −20, −60, −90, −110… | [`KING_PLACE`](https://github.com/takashi-otomo/simple_shogi/blob/e9c0948b31a19668a8ab84f07945bdb8bd811fd1/frontend/src/domain/cpu/deep/evaluate.ts#L46) |
| 玉の筋（端から） | 10, 30, 30, 8, −20（中央） | 同上 |
| 玉の隣の危ないマス | 下の式 | [`danger`](https://github.com/takashi-otomo/simple_shogi/blob/e9c0948b31a19668a8ab84f07945bdb8bd811fd1/frontend/src/domain/cpu/deep/evaluate.ts#L119) |

危なさ: 玉の隣の 8 マスのうち、相手の利きがあるマスごとに、相手の利きの数が自分の利き（玉を除く）より多ければ 32、自分の駒がなければ 14 を足して `t` とし、`t + t²/256` を引く。

**入っていないもの**: 序盤・中盤・終盤の区別、持ち駒の数と玉の危なさの掛け合わせ、玉以外の駒の位置の点、歩の形、飛車と自玉の近さ、囲いの形。数字はすべて手で決めた値。

### 4.3 探索

[`searchDeep`](https://github.com/takashi-otomo/simple_shogi/blob/e9c0948b31a19668a8ab84f07945bdb8bd811fd1/frontend/src/domain/cpu/deep/search.ts#L128)。反復深化 + PVS（最初の手だけ広い窓で読み、残りは幅 1 の窓で確かめる）。

| 工夫 | 条件と数字 | コード |
|---|---|---|
| 置換表 | 2¹⁹ 件、常に上書き。**1 回の探索ごとに消す**。PV でない節だけで打ち切りに使う | [`TABLE_SIZE`](https://github.com/takashi-otomo/simple_shogi/blob/e9c0948b31a19668a8ab84f07945bdb8bd811fd1/frontend/src/domain/cpu/deep/search.ts#L38) |
| 静的な点での打ち切り | 残り 4 以下で、`点 − 130 × 残り ≥ beta` | [`stand - 130`](https://github.com/takashi-otomo/simple_shogi/blob/e9c0948b31a19668a8ab84f07945bdb8bd811fd1/frontend/src/domain/cpu/deep/search.ts#L287) |
| null move | 残り 3 以上、点 ≥ beta、直前がパスでない。減らす量は 3 + 残り/4。確認の読みはしない | [`switchTurn`](https://github.com/takashi-otomo/simple_shogi/blob/e9c0948b31a19668a8ab84f07945bdb8bd811fd1/frontend/src/domain/cpu/deep/search.ts#L289) |
| 手の順番 | 置換表の手 → 損をしない取る手・成る手（SEE の順）→ キラー 2 つ → history → 損をする取る手 | [`orderBuffer`](https://github.com/takashi-otomo/simple_shogi/blob/e9c0948b31a19668a8ab84f07945bdb8bd811fd1/frontend/src/domain/cpu/deep/search.ts#L303) |
| 後ろの手を省く | 残り 4 以下の静かな手で、`6 + 3 × 残り²` 手目から | [`LMP`](https://github.com/takashi-otomo/simple_shogi/blob/e9c0948b31a19668a8ab84f07945bdb8bd811fd1/frontend/src/domain/cpu/deep/search.ts#L321) |
| 点の届かない手を省く | 同じ条件で、`点 + 120 + 130 × 残り ≤ alpha` | [`futility`](https://github.com/takashi-otomo/simple_shogi/blob/e9c0948b31a19668a8ab84f07945bdb8bd811fd1/frontend/src/domain/cpu/deep/search.ts#L322) |
| 損をする手を省く | 残り 3 以下で、SEE が負の手（ただで取られる打つ手も） | [`SEE`](https://github.com/takashi-otomo/simple_shogi/blob/e9c0948b31a19668a8ab84f07945bdb8bd811fd1/frontend/src/domain/cpu/deep/search.ts#L326) |
| 後ろの手を浅く読む | 残り 3 以上、4 手目からの静かな手。`trunc(0.6 + ln(残り) × ln(順番) / 2)` 手。PV か王手への対応なら 1、キラーか history の高い手なら 1 減らす（合わせて最大 2） | [`REDUCTIONS`](https://github.com/takashi-otomo/simple_shogi/blob/e9c0948b31a19668a8ab84f07945bdb8bd811fd1/frontend/src/domain/cpu/deep/search.ts#L53) |
| 王手の延長 | 王手をかける手は 1 手延ばす。いまの深さの 2 倍まで | [`check`](https://github.com/takashi-otomo/simple_shogi/blob/e9c0948b31a19668a8ab84f07945bdb8bd811fd1/frontend/src/domain/cpu/deep/search.ts#L334) |
| SEE | 取り合いの損得。後ろから利く飛び道具も数える | [`exchangeGain`](https://github.com/takashi-otomo/simple_shogi/blob/e9c0948b31a19668a8ab84f07945bdb8bd811fd1/frontend/src/domain/cpu/deep/search.ts#L67) |

静的な点での打ち切りと null move は、PV の節・王手されているとき・beta が詰みの点のときには使わない。省く工夫は、王手されているとき・王手をかける手・最初の手には使わない。4 手以内の「省く」2 つは、PV の節でも使わない。

**静止探索**（[`quiesce`](https://github.com/takashi-otomo/simple_shogi/blob/e9c0948b31a19668a8ab84f07945bdb8bd811fd1/frontend/src/domain/cpu/deep/search.ts#L198)）: 取る手と、歩・角・飛の成り。`点 + 得 + 150 ≤ alpha` の手と、SEE が負の手は読まない。王手されているときは、逃げる手をすべて読む。駒を取らない王手は読まない（歩・角・飛の成りを除く）。手数の上限は、全体の 64 手だけ。

**千日手**（[`cycleScore`](https://github.com/takashi-otomo/simple_shogi/blob/e9c0948b31a19668a8ab84f07945bdb8bd811fd1/frontend/src/domain/cpu/deep/search.ts#L161)）: 読みの中では、**1 度同じ局面に戻っただけで**千日手とみなす。実際の対局に出た局面（直近 64 手）も含む。連続王手なら、かけた側を −30,000 点、それ以外は 0 点。いまの局面の 1 手目だけは、対局と同じ「4 回目」で判定する。

### 4.4 詰み探し

[`findMateDeep`](https://github.com/takashi-otomo/simple_shogi/blob/e9c0948b31a19668a8ab84f07945bdb8bd811fd1/frontend/src/domain/cpu/deep/mate.ts#L12)。考え方は 3.3 と同じ深さ優先で、最大 7 手。「この手数では詰まない」と分かった受け側の局面だけを覚える。df-pn ではない。王手の並べ替えはしない。使うのは 2 章の 1 と 4 だけで、探索の途中の局面では呼ばない。

### 4.5 読む深さと速さの見本

手元の Mac（Docker の Node.js）で、下の見本の対局の途中の局面を読んだ値。1 局面 1 回だけの測定。

| 局面 | 2 千 | 1.6 万 | 12.5 万 | 100 万 |
|---|---|---|---|---|
| 初形 | 深さ 4 | 6 | 8 | 11 |
| 24 手目の後 | 4 | 5 | 7 | 13 |
| 48 手目の後 | 4 | 7 | 10 | 12 |
| 72 手目の後 | 3 | 6 | 9 | 12 |
| 時間 | 5〜10 ミリ秒 | 約 0.03 秒 | 0.2〜0.3 秒 | 2.1〜2.6 秒 |

持ち駒の多い終盤では、6.4 万局面で深さ 4〜8 に下がる（下の見本）。

## 5. 強さとは別の仕組み

| 仕組み | 内容 | コード |
|---|---|---|
| 戦法のクセ | 12 種類の自分の駒組みの手順。相手の形は見ない。50 手目まで | [`plannedMoves`](https://github.com/takashi-otomo/simple_shogi/blob/e9c0948b31a19668a8ab84f07945bdb8bd811fd1/frontend/src/domain/cpu/style.ts#L224) |
| 好きな手のクセ | 段階 1〜3 の人物。点に `noise` の 35%（最低 40 点）までを足す | [`tasteOf`](https://github.com/takashi-otomo/simple_shogi/blob/e9c0948b31a19668a8ab84f07945bdb8bd811fd1/frontend/src/domain/cpu/taste.ts#L45) |
| 投了 | どの手でも王手の連続で詰まされると確かめたときだけ。1 手（段階 6 まで）・3 手（7・8）・5 手（9・10） | [`isHopeless`](https://github.com/takashi-otomo/simple_shogi/blob/e9c0948b31a19668a8ab84f07945bdb8bd811fd1/frontend/src/domain/cpu/resign.ts#L21) |
| 時間 | 段階 7 以上は時間で切り上げる。残りの 1/20 + 秒読みの半分、最大 10 秒。段階 9・10 は、余裕があり候補が競っていれば、深さ +1・局面数 8 倍で読み直す | [`cpuTurnTime`](https://github.com/takashi-otomo/simple_shogi/blob/e9c0948b31a19668a8ab84f07945bdb8bd811fd1/frontend/src/application/cpuTurnTime.ts#L38) |

段階 11〜20 の投了・時間・クセは、まだ決めていない。

## 6. 強さの測定

`scripts/cpu/` の道具で CPU どうしを対局させる。同じ出だし（最初の 8 手は弱い読みで無作為）から先手と後手を入れ替え、2 局で 1 組。256 手で引き分け。目安は「隣の段階に 60% 以上」。

**段階 1〜10**（各 100〜200 局、上の段階の勝率）: 2 対 1 が 81%、3 対 2 が 97.5%、4 対 3 が 74.5%、5 対 4 が 65%、6 対 5 が 62.7%、7 対 6 が 81.5%、8 対 7 が 72%、9 対 8 が 81.5%、10 対 9 が 85.5%。

**段階 11〜17（案）の途中の結果**（2026-12-27 18:12、Google Colab。局数が少なく、どの組も判定はまだできない）。

| 組 | 勝率 | 局数 |
|---|---|---|
| 11 対 10 | 87.5% | 16 |
| 12 対 11 | 72.5% | 20 |
| 13 対 12 | 62.5% | 16 |
| 14 対 13 | 84.4% | 16 |
| 15 対 14 | 78.1% | 16 |
| 16 対 15 | 71.9% | 16 |
| 17 対 16 | 50.0% | 12 |

段階 14〜17 は、段階 10 に 59 勝 1 敗。

**外の基準**: Fairy-Stockfish 14（局面数の上限 10 万）に対して、段階 10 は Skill 2 に 62%（100 局）。6 万局面の新しい読みは、Skill 6 に 5 勝 3 敗、Skill 10 に 1 勝 7 敗（各 8 局の目安）。人の段級位との対応は測っていない。

## 7. 見本の対局

6.4 万局面（段階 16 の案）どうし、平手の初形から。手は USI の書き方。かっこの中は**先手から見た点 / 読み終えた深さ**。30 秒で打ち切ったので、終局していない。

```text
1.7g7f(6/7) 2.3a3b(37/6) 3.8h6f(22/6) 4.5c5d(3/8) 5.5i4h(-10/6) 6.6c6d(17/7)
7.6i5h(28/7) 8.2b3a(31/8) 9.3i3h(27/8) 10.6d6e(-1/8) 11.6f7g(7/9) 12.3a5c(6/8)
13.7i7h(0/7) 14.8c8d(5/6) 15.7h6i(0/6) 16.8d8e(1/6) 17.2g2f(17/7) 18.1c1d(7/6)
19.4h3i(6/6) 20.6a5b(47/6) 21.5h4h(40/8) 22.9c9d(39/7) 23.1g1f(16/7) 24.5a6a(39/7)
25.9g9f(-4/6) 26.4c4d(37/6) 27.2f2e(74/8) 28.8b6b(53/8) 29.6i5h(68/9) 30.7c7d(117/8)
31.2h2g(57/9) 32.4a5a(108/8) 33.5g5f(65/9) 34.6b8b(123/8) 35.5f5e(75/8) 36.5d5e(143/9)
37.7g5e(150/10) 38.8b9b(189/11) 39.P*5d(182/9) 40.5c6b(134/9) 41.5e6d(59/8) 42.5a4a(-29/10)
43.8i7g(-66/8) 44.5b4c(-21/9) 45.3g3f(-64/9) 46.4c5d(-42/9) 47.6d3g(-59/9) 48.5d4e(-22/8)
49.2g2f(-6/9) 50.8a7c(-6/9) 51.3g6d(-59/8) 52.P*5e(-13/8) 53.5h5g(-4/8) 54.5e5f(68/9)
55.5g4f(86/9) 56.4e4f(68/9) 57.4g4f(4/8) 58.S*5c(34/7) 59.6d9g(51/8) 60.7a7b(223/9)
61.2e2d(102/7) 62.2c2d(155/9) 63.G*2b(202/9) 64.9d9e(215/8) 65.9f9e(264/9) 66.P*9f(320/9)
67.9g7i(315/9) 68.7d7e(322/8) 69.2b1a(329/7) 70.7e7f(326/9) 71.L*9d(326/9) 72.9b8b(642/9)
73.7g6e(283/7) 74.7c6e(283/8) 75.9d9a+(283/8) 76.7f7g+(283/7) 77.L*7d(13/6) 78.7g6g(212/6)
79.P*5d(-51/6) 80.5c5d(-15/7) 81.P*5h(-57/6) 82.P*7c(-441/6) 83.1a2a(-522/7) 84.3b2a(-556/9)
85.2f2d(-574/7) 86.2a3b(-606/7) 87.9e9d(-519/7) 88.8b8d(-641/6) 89.7d7c+(-765/7) 90.7b7c(-984/7)
91.9d9c+(-984/6) 92.L*2c(-1249/7) 93.2d2c+(-1945/7) 94.3b2c(-1945/6) 95.9i9f(-2179/5) 96.R*7f(-2029/7)
97.9c9d(-2029/7) 98.8d8b(-2212/6) 99.9d9c(-2044/7) 100.7f7i+(-2044/6) 101.9c8b(-2044/6) 102.7c8b(-2079/5)
103.R*2g(-2104/4) 104.6g5h(-2102/5) 105.4h5h(-2229/6) 106.5f5g+(-2240/5) 107.N*7d(-2462/5) 108.7i7d(-2462/5)
109.2g2c+(-2321/7) 110.5g5h(-2321/6) 111.4i5h(-2321/5) 112.7d7i(-2321/4) 113.L*4i(-2357/5) 114.B*6i(-2493/4)
115.P*5i(-2408/5) 116.6b8d(-2428/5) 117.3i2h(-2413/6) 118.6i8g+(-2436/5) 119.9f9b+(-2381/6) 120.8b7a(-2362/5)
121.2c3c(-2357/5) 122.N*2f(-2357/5) 123.3h2g(-2290/6) 124.G*4c(-2315/5) 125.3c3e(-2386/5) 126.N*5g(-2196/5)
127.4i4h(-2365/6) 128.5g4i+(-2443/7) 129.3e2f(-2445/6) 130.4i4h(-2431/6) 131.2f3g(-2445/5) 132.L*4g(-2457/5)
133.S*6h(-2471/6) 134.7i8h(-2618/6) 135.P*8i(-2453/7) 136.8h7h(-2552/6) 137.P*6b(-2838/6) 138.7a6b(-2882/7)
139.P*7i(-2712/7) 140.7h9h(-2712/6) 141.P*9i(-2710/7) 142.9h9i(-2739/7) 143.5h4g(-3017/7) 144.4h4g(-3008/8)
145.3g4g(-3008/7) 146.8g6i(-3005/6) 147.4g6g(-3005/6) 148.P*2f(-3193/6) 149.2g2f(-3193/6) 150.6i3f(-3320/6)
151.P*6c(-3356/5) 152.6b6c(-3513/5) 153.L*2g(-3486/5) 154.8d4h+(-3599/6) 155.P*3i(-3815/5) 156.G*4g(-3815/5)
157.N*7c(-4208/5) 158.6a6b(-4149/5) 159.N*7d(-4700/4) 160.6c7d(-5008/5) 161.2h1h(-6779/4) 162.4h2f(-5631/6)
163.6g4g(-5724/6) 164.3f4g(-5724/5) 165.7c6a+(-6331/6) 166.6b6a(-7380/6) 167.G*7a(-7748/5) 168.6a7a(-999989/6)
169.9b8b(-9434/6) 170.7a8b(-999991/5)
```

168 手目で後手は 11 手の詰みを読みの中で見つけたが、169 手目の先手の読み（−9,434 点）には、その詰みが出ていない。

## 8. 作った側が気になっている所

**先に 9 章の依頼に沿って自分で検査し、その後で読んでください。** 先に読むと、同じ所だけを見てしまうためです。根拠の種類を分けて書いています。

| # | 気になる所 | 根拠 |
|---|---|---|
| 1 | 序盤の知識がない。見本では 3 手目に角が ６六へ出て、５手目に玉が動く | 見本の対局 |
| 2 | 持ち駒と玉の危なさの掛け合わせがなく、終盤の寄せの速さを点にできない | コード |
| 3 | 最善手が「詰まされる手」と分かると、読み直しは 1/6 の量に落ちる。危ない局面ほど読みが浅くなる | コード |
| 4 | 詰み探しがルートの前後だけ。探索の末端では使わず、静止探索は王手も読まない | コード |
| 5 | 置換表を 1 手ごとに消すので、前の手番の読みを使えない。常に上書きなので、深い結果も浅い結果で消える | コード |
| 6 | 1 度の同一局面を 0 点とするため、置換表の点が手順に左右される（GHI 問題）。実戦に 1 度出ただけの局面も 0 点になる | コード |
| 7 | `useful` は、打ち歩詰めを避けるための歩・角・飛の不成を読まない | コード |
| 8 | `noise` が 0 なので、同じ局面ではほぼ同じ手になる。何度も指すと、同じ将棋になるおそれがある | コード |
| 9 | 優勢になってから勝ち切るまでが長い。見本では、2,000 点の差が付いてから 60 手以上かかった | 見本の対局 |
| 10 | 入玉した玉を大きく減点する一方、入玉宣言の決まりがない | コード |
| 11 | 点の数字と枝刈りの数字が、どれも手で決めた値 | コード |
| 12 | 新しい点の付け方（`deep/evaluate.ts`）だけは、専用のテストがない | テストの一覧 |

## 9. 検査をお願いしたいこと

1. **誤り**: 探索・枝刈り・千日手・詰みの点の扱いに、論理の誤りや、将棋に合わない前提はないか
2. **弱点**: この作りの CPU が負けやすい局面の型は何か。それを確かめる局面を、SFEN で挙げられるか
3. **改善の順番**: 1 章の制約の中で、同じ局面数のまま強くする変更を、効果の大きい順に 5 つ。それぞれ、期待する効果・実装の重さ・副作用・測り方
4. **点の付け方**: 足すべき要素と、数字を自己対局で調整する方法
5. **段階の付け方**: 局面数だけで段階 11〜20 を分ける方法は妥当か。人が指して、違いを感じられるか
6. **測り方**: 出だしの作り方、局数、判定の基準に、偏りや不足はないか

**答え方のお願い**: 指摘ごとに、場所（ファイルと関数）、根拠（コードから確かめた・一般論・推測のどれか）、確信度、確かめる方法を書いてください。コードを読まずに推測した点は、そう書いてください。

## 10. 概念とコードの対応表

場所は `frontend/src/domain/cpu/` の下。テストは、同じ名前の `.test.ts`。

| 考え方 | コード | テスト |
|---|---|---|
| 1 手を決める | [`chooseMove.ts`](https://github.com/takashi-otomo/simple_shogi/blob/e9c0948b31a19668a8ab84f07945bdb8bd811fd1/frontend/src/domain/cpu/chooseMove.ts#L73) | `chooseMove.test.ts`、`timeUp.test.ts` |
| 段階の設定 | [`levels.ts`](https://github.com/takashi-otomo/simple_shogi/blob/e9c0948b31a19668a8ab84f07945bdb8bd811fd1/frontend/src/domain/cpu/levels.ts#L9) | `levels.test.ts` |
| 合法手を並べる | [`legalMoves.ts`](https://github.com/takashi-otomo/simple_shogi/blob/e9c0948b31a19668a8ab84f07945bdb8bd811fd1/frontend/src/domain/cpu/legalMoves.ts#L24) | `legalMoves.test.ts` |
| 点（1〜10） | [`evaluate.ts`](https://github.com/takashi-otomo/simple_shogi/blob/e9c0948b31a19668a8ab84f07945bdb8bd811fd1/frontend/src/domain/cpu/evaluate.ts#L32) | `evaluate.test.ts` |
| 探索（1〜10） | [`search.ts`](https://github.com/takashi-otomo/simple_shogi/blob/e9c0948b31a19668a8ab84f07945bdb8bd811fd1/frontend/src/domain/cpu/search.ts#L80) | `search.test.ts` |
| 詰み（1〜10） | [`mate.ts`](https://github.com/takashi-otomo/simple_shogi/blob/e9c0948b31a19668a8ab84f07945bdb8bd811fd1/frontend/src/domain/cpu/mate.ts#L35) | `mate.test.ts` |
| 速い盤 | [`deep/board.ts`](https://github.com/takashi-otomo/simple_shogi/blob/e9c0948b31a19668a8ab84f07945bdb8bd811fd1/frontend/src/domain/cpu/deep/board.ts#L140) | `deep/board.test.ts` |
| 点（11〜20 の案） | [`deep/evaluate.ts`](https://github.com/takashi-otomo/simple_shogi/blob/e9c0948b31a19668a8ab84f07945bdb8bd811fd1/frontend/src/domain/cpu/deep/evaluate.ts#L57) | なし |
| 探索（11〜20 の案） | [`deep/search.ts`](https://github.com/takashi-otomo/simple_shogi/blob/e9c0948b31a19668a8ab84f07945bdb8bd811fd1/frontend/src/domain/cpu/deep/search.ts#L128) | `deep/search.test.ts` |
| 詰み（11〜20 の案） | [`deep/mate.ts`](https://github.com/takashi-otomo/simple_shogi/blob/e9c0948b31a19668a8ab84f07945bdb8bd811fd1/frontend/src/domain/cpu/deep/mate.ts#L12) | `deep/mate.test.ts` |
| 投了 | [`resign.ts`](https://github.com/takashi-otomo/simple_shogi/blob/e9c0948b31a19668a8ab84f07945bdb8bd811fd1/frontend/src/domain/cpu/resign.ts#L21) | `resign.test.ts` |
| 戦法・好きな手 | [`style.ts`](https://github.com/takashi-otomo/simple_shogi/blob/e9c0948b31a19668a8ab84f07945bdb8bd811fd1/frontend/src/domain/cpu/style.ts#L224)、[`taste.ts`](https://github.com/takashi-otomo/simple_shogi/blob/e9c0948b31a19668a8ab84f07945bdb8bd811fd1/frontend/src/domain/cpu/taste.ts#L45) | `style.test.ts`、`taste.test.ts` |
| 時間 | [`cpuTurnTime.ts`](https://github.com/takashi-otomo/simple_shogi/blob/e9c0948b31a19668a8ab84f07945bdb8bd811fd1/frontend/src/application/cpuTurnTime.ts#L38) | `cpuTurnTime.test.ts` |
| 対局させて測る | [`match.ts`](https://github.com/takashi-otomo/simple_shogi/blob/e9c0948b31a19668a8ab84f07945bdb8bd811fd1/frontend/scripts/cpu/match.ts#L50) | `scripts/cpu/` |
