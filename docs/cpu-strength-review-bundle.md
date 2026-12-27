# 依頼

将棋アプリの CPU の思考を検査し、助言をください。前半が説明、後半がコードの全文です。検査してほしいことと答え方は、9 章にあります（8 章は、先入観を避けるために外しています）。説明とコードが食い違うときは、コードを正としてください。

---
# CPU の強さのロジック（外部レビュー用）

このアプリの CPU が**どう考えて手を選ぶか**を言葉にし、コードと 1 つずつ対応させた資料です。ほかの AI や将棋の思考に詳しい人に検査してもらい、助言をもらうために書きました。この文書だけで読めるように、点の数字や条件もすべて載せています。

- **対象の版**: [`e9c0948`](https://github.com/takashi-otomo/simple_shogi/tree/e9c0948b31a19668a8ab84f07945bdb8bd811fd1)（2026-12-27）。コードへのリンクは、この版に固定しています
- **状態**: 段階 1〜10 はアプリにあります。段階 11〜20 は案で、強さを測っている途中です。まだ画面からは選べません
- 遊ぶ人向けの説明は [CPU の思考の仕組み](cpu-player.md)、ルールは[将棋のルール](shogi-rules.md)にあります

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
4. **指した後に、相手の詰みがないかを確かめる。** 詰まされる手なら候補から外し、次の候補を試す。候補がなくなれば、外した手を除いて、**最初の 1/6 の局面数で**読み直す（6 回まで）。どの手でも詰まされるなら、最初に選んだ手を指す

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
| 後ろの手を浅く読む | 残り 3 以上、4 手目からの静かな手。`trunc(0.6 + ln(残り) × ln(順番) / 2)` 手。PV・王手への対応・キラー・history の高い手は 1 減らす | [`REDUCTIONS`](https://github.com/takashi-otomo/simple_shogi/blob/e9c0948b31a19668a8ab84f07945bdb8bd811fd1/frontend/src/domain/cpu/deep/search.ts#L53) |
| 王手の延長 | 王手をかける手は 1 手延ばす。いまの深さの 2 倍まで | [`check`](https://github.com/takashi-otomo/simple_shogi/blob/e9c0948b31a19668a8ab84f07945bdb8bd811fd1/frontend/src/domain/cpu/deep/search.ts#L334) |
| SEE | 取り合いの損得。後ろから利く飛び道具も数える | [`exchangeGain`](https://github.com/takashi-otomo/simple_shogi/blob/e9c0948b31a19668a8ab84f07945bdb8bd811fd1/frontend/src/domain/cpu/deep/search.ts#L67) |

省く工夫は、王手されているとき・王手をかける手・最初の手には使わない。4 手以内の「省く」2 つは、PV の節でも使わない。

**静止探索**（[`quiesce`](https://github.com/takashi-otomo/simple_shogi/blob/e9c0948b31a19668a8ab84f07945bdb8bd811fd1/frontend/src/domain/cpu/deep/search.ts#L198)）: 取る手と、歩・角・飛の成り。`点 + 得 + 150 ≤ alpha` の手と、SEE が負の手は読まない。王手されているときは、逃げる手をすべて読む。王手をかける手は読まない。手数の上限は、全体の 64 手だけ。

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

---

# コードの全文

## `frontend/src/domain/cpu/chooseMove.ts`

```ts
/** CPU の指し手を選ぶ */
import type { MoveCommand } from '../shogi/moveCommand'
import type { Position } from '../shogi/types'
import { applyCommand, sameCommand } from './legalMoves'
import { findMate, type MateLimits } from './mate'
import { findMateDeep } from './deep/mate'
import { searchDeep } from './deep/search'
import { MATE_SCORE, search, type Past, type ScoredMove, type SearchLimits } from './search'
import { plannedMoves, type CpuStyle } from './style'
import { TASTE_NOISE, tasteOf, type CpuTaste } from './taste'

/** 選んだ手について、読んだ内容 */
export interface Reading {
  /** 読み終えた手数 */
  readonly depth: number
  /** 調べた局面の数 */
  readonly nodes: number
  /** 手番側から見た点。詰みは MATE_SCORE から手数を引いた値 */
  readonly score: number
  /** 選んだ手と、分かっていればその後の手順 */
  readonly line: readonly MoveCommand[]
}

/** 考え方の設定 */
export interface Thinking extends Omit<SearchLimits, 'margin' | 'exclude'> {
  /**
   * わざと最善でない手も選ぶ幅。候補の手の点に、0 からこの値までの乱数を足して選ぶ。
   * 最善との差が大きい手ほど選ばれにくく、差がこの値を超える手は選ばない
   */
  readonly noise?: number
  /** 指定すると、候補の手が競っている難しい局面で、この深さと量まで読み直す */
  readonly longer?: Pick<SearchLimits, 'depth' | 'maxNodes'>
  /** 遠くまで読む探索（deep/）を使うか。省略すると、段階 1〜10 の探索を使う */
  readonly deep?: boolean
  /** 指定すると、自分の短い詰みを探し、相手の短い詰みを避ける */
  readonly mate?: MateLimits
  /** 戦法のクセ。省略すると、クセなしで指す */
  readonly style?: CpuStyle
  /** 好きな手のクセ。省略すると、好みなしで指す */
  readonly taste?: CpuTaste
  /** 手を選んだときに、読んだ内容を知らせる */
  readonly onRead?: (reading: Reading) => void
}

/** 戦法の手を指すために、最善の手より損をしてもよい点。歩 1 枚（100 点）より小さくする */
const STYLE_TOLERANCE = 60

/** 好きな手の点に足す量。noise にかける割合と、noise の小さい段階での下限（歩の 4 割） */
const TASTE_SHARE = 0.35
const TASTE_MIN = 40

/** 最善の手との差がこの点に入る手がほかにあれば、難しい局面とする（歩の半分） */
const CLOSE_SCORE = 50

/**
 * 選んだ手の後に相手の詰みがないかを調べる量の合計を、詰み探し 1 回の上限の何倍までにするか。
 * 詰まされそうな局面では何手も調べるので、1 手にかかる時間を抑えるため
 */
const SAFETY_BUDGET = 3
/** 候補がすべて詰まされる手だったときに、残りの手を読み直す回数の上限 */
const MAX_RETRIES = 6
/** 読み直すときに調べる局面の数は、最初のこの分の 1 にする */
const RETRY_SHARE = 6

/** 最善の手と、ほとんど差のない手がほかにあるか。moves は点の高い順 */
const isClose = (moves: readonly ScoredMove[]): boolean =>
  moves.length > 1 && moves[1].score >= moves[0].score - CLOSE_SCORE

/**
 * 先を読んで、いちばん点の高い手を返す。指せる手がなければ null。
 * @param random 0 以上 1 未満の乱数。候補の手から 1 つを選ぶのに使う
 */
export function chooseMove(
  position: Position,
  random: () => number,
  thinking: Thinking,
  past?: Past
): MoveCommand | null {
  const { style, taste, isTimeUp, longer, onRead } = thinking
  const noise = (thinking.noise ?? 0) * ((taste && TASTE_NOISE[taste]) ?? 1)
  const mate = thinking.mate && { ...thinking.mate, isTimeUp }
  const read = thinking.deep ? searchDeep : search
  const solve = thinking.deep ? findMateDeep : findMate
  if (mate) {
    const own = solve(position, mate)
    if (own.kind === 'mate') {
      const { line, nodes } = own
      onRead?.({ depth: line.length, nodes, score: MATE_SCORE - line.length, line })
      return line[0]
    }
  }

  const tasteBonus = taste ? Math.max(noise * TASTE_SHARE, TASTE_MIN) : 0
  const bonusOf = (command: MoveCommand): number =>
    taste ? tasteOf(position, command, taste) * tasteBonus : 0

  /** 点に乱数を足して、いちばん高い手を選ぶ。noise が 0 なら、同じ点の手から等しい割合で選ぶ */
  const pickByScore = (moves: readonly ScoredMove[]): MoveCommand => {
    if (noise === 0 && !taste) return moves[Math.floor(random() * moves.length)].command
    const shaken = moves.map(({ command, score }) => ({
      command,
      score: score + random() * noise + bonusOf(command)
    }))
    return shaken.reduce((best, move) => (move.score > best.score ? move : best)).command
  }

  const planned = style ? plannedMoves(position, past?.kifu ?? [], style) : []
  /** 最善の手との差がこれを超える手は、乱数と好みを足しても選ばない */
  const range = Math.max(noise, tasteBonus)
  const margin = Math.max(range, planned.length > 0 ? STYLE_TOLERANCE : 0, longer ? CLOSE_SCORE : 0)

  /** 戦法の手順のうち、大きな損にならない最初の手。なければ、そうでなければ点で選ぶ。moves は点の高い順 */
  const pick = (moves: readonly ScoredMove[]): ScoredMove => {
    const best = moves[0].score
    const small = moves.filter(({ score }) => score >= best - STYLE_TOLERANCE)
    const inStyle = planned.find((move) => small.some(({ command }) => sameCommand(command, move)))
    const command = inStyle ?? pickByScore(moves.filter(({ score }) => score >= best - range))
    return moves.find((move) => sameCommand(move.command, command))!
  }

  const dangerous: MoveCommand[] = []
  /** 最初に選んだ、詰まされる手の読み */
  let losing: Reading | undefined
  let nodes = 0
  /** 相手の詰まし方の初手。危ない手は、同じ手で詰まされることが多い */
  let threat: MoveCommand | undefined
  let safetyNodes = (mate?.maxNodes ?? 0) * SAFETY_BUDGET
  for (let i = 0; i <= MAX_RETRIES; i += 1) {
    const maxNodes = thinking.maxNodes && Math.ceil(thinking.maxNodes / (i === 0 ? 1 : RETRY_SHARE))
    const limits = { ...thinking, maxNodes, margin, exclude: dangerous }
    let result = read(position, limits, past)
    nodes += result.nodes
    if (i === 0 && longer && isClose(result.candidates) && !isTimeUp?.()) {
      result = read(position, { ...limits, ...longer }, past)
      nodes += result.nodes
    }
    const { depth } = result
    let { candidates } = result
    while (candidates.length > 0) {
      const { command, score } = pick(candidates)
      const decide = () => {
        onRead?.({ depth, nodes, score, line: [command] })
        return command
      }
      if (!mate || safetyNodes <= 0 || isTimeUp?.()) return decide()
      const maxNodes = Math.min(mate.maxNodes, safetyNodes)
      const reply = solve(applyCommand(position, command), { ...mate, maxNodes }, threat)
      if (reply.kind !== 'mate') return decide()
      const line = [command, ...reply.line]
      losing ??= { depth, nodes, score: line.length - MATE_SCORE, line }
      safetyNodes -= reply.nodes
      threat = reply.line[0]
      dangerous.push(command)
      candidates = candidates.filter((candidate) => candidate.command !== command)
    }
  }
  // どの手でも詰まされるなら、読みの点がいちばん高かった手を指す。指せる手がなければ null
  if (losing) onRead?.({ ...losing, nodes })
  return dangerous[0] ?? null
}
```

## `frontend/src/domain/cpu/levels.ts`

```ts
/** CPU の難易度。数字が大きいほど強い。強さの測り方と結果は docs/cpu-player.md */
import type { Thinking } from './chooseMove'

export type CpuLevel = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10

export const CPU_LEVELS: readonly CpuLevel[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]

/** 段階ごとの考え方。隣り合う段階を対局させて決めた */
const THINKING: Readonly<Record<CpuLevel, Thinking>> = {
  // 1 手だけ読み、取り返されることに気づかない
  1: { depth: 1, quiescence: false, noise: 2000 },
  2: { depth: 1, quiescence: false, noise: 700 },
  // 駒の取り合いを読む
  3: { depth: 1, quiescence: true, noise: 1350, maxNodes: 5_000 },
  4: { depth: 1, quiescence: true, noise: 850, maxNodes: 5_000 },
  5: { depth: 1, quiescence: true, noise: 500, maxNodes: 5_000 },
  6: { depth: 1, quiescence: true, noise: 80, maxNodes: 5_000 },
  // 相手の返し手まで読む
  7: { depth: 2, quiescence: true, noise: 150, maxNodes: 10_000 },
  8: {
    depth: 2,
    quiescence: true,
    noise: 20,
    maxNodes: 10_000,
    mate: { plies: 3, maxNodes: 1_000 }
  },
  9: {
    depth: 3,
    quiescence: true,
    noise: 20,
    maxNodes: 20_000,
    mate: { plies: 3, maxNodes: 2_000 }
  },
  10: {
    depth: 5,
    quiescence: true,
    noise: 10,
    maxNodes: 60_000,
    mate: { plies: 5, maxNodes: 4_000 }
  }
}

/** 遠くまで読む考え方（deep/）。強さは、調べる局面の数だけで決める */
export const deepThinking = (maxNodes: number): Thinking => ({
  depth: 40,
  quiescence: true,
  maxNodes,
  deep: true,
  mate: { plies: 7, maxNodes: Math.ceil(maxNodes / 4) }
})

/** 長く考えるときに、読む深さに足す手数と、調べる局面の数にかける倍率 */
const LONGER = { depth: 1, nodes: 8 }

/** 時間に余裕があるときの考え方。難しい局面だけ、もっと深く読む */
export function longThinkingOf(level: CpuLevel): Thinking {
  const thinking = THINKING[level]
  return {
    ...thinking,
    longer: {
      depth: thinking.depth + LONGER.depth,
      maxNodes: thinking.maxNodes && thinking.maxNodes * LONGER.nodes
    }
  }
}

export const thinkingOf = (level: CpuLevel): Thinking => THINKING[level]
```

## `frontend/src/domain/cpu/legalMoves.ts`

```ts
/** CPU が調べる手を並べる。合法かどうかは shogi/rules.ts の判定をそのまま使う */
import { pieceAt } from '../shogi/board'
import { getPseudoMoveTargets } from '../shogi/movement'
import type { MoveCommand } from '../shogi/moveCommand'
import { HAND_ORDER } from '../shogi/pieces'
import { canPromote, mustPromote } from '../shogi/promotion'
import {
  applyBoardMove,
  applyDrop,
  getLegalDropTargets,
  getLegalMoveTargets,
  isInCheck
} from '../shogi/rules'
import { ALL_SQUARES, sameSquare } from '../shogi/square'
import type { Move, Piece, Position, Square } from '../shogi/types'

/** その移動で選べる「成るか」の値。行き所のない駒になるなら、成る手だけ */
function promotionChoices(piece: Piece, from: Square, to: Square): readonly boolean[] {
  if (mustPromote(piece, to)) return [true]
  return canPromote(piece, from, to) ? [true, false] : [false]
}

/** 手番側の合法手をすべて並べる。成る手と成らない手は別の手として数える */
export function listLegalMoves(position: Position): readonly MoveCommand[] {
  const boardMoves = ALL_SQUARES.flatMap((from) => {
    const piece = pieceAt(position.board, from)
    if (piece?.owner !== position.turn) return []
    return getLegalMoveTargets(position, from).flatMap((to) =>
      promotionChoices(piece, from, to).map((promote): MoveCommand => ({
        kind: 'move',
        from,
        to,
        promote
      }))
    )
  })
  const drops = HAND_ORDER.flatMap((pieceType) =>
    getLegalDropTargets(position, pieceType).map((to): MoveCommand => ({
      kind: 'drop',
      pieceType,
      to
    }))
  )
  return [...boardMoves, ...drops]
}

/** 相手の駒を取る合法手だけを並べる。listLegalMoves から選ぶより速い */
export function listCaptures(position: Position): readonly MoveCommand[] {
  const { board, turn } = position
  return ALL_SQUARES.flatMap((from) => {
    const piece = pieceAt(board, from)
    if (piece?.owner !== turn) return []
    return getPseudoMoveTargets(board, from)
      .filter(
        (to) =>
          pieceAt(board, to) !== null &&
          !isInCheck(applyBoardMove(position, from, to, false).position.board, turn)
      )
      .flatMap((to) =>
        promotionChoices(piece, from, to).map((promote): MoveCommand => ({
          kind: 'move',
          from,
          to,
          promote
        }))
      )
  })
}

function play(position: Position, command: MoveCommand) {
  return command.kind === 'drop'
    ? applyDrop(position, command.pieceType, command.to)
    : applyBoardMove(position, command.from, command.to, command.promote === true)
}

/** listLegalMoves が並べた手を指した後の局面。合法かどうかは確かめない */
export function applyCommand(position: Position, command: MoveCommand): Position {
  return play(position, command).position
}

/** listLegalMoves が並べた手を、棋譜に残す形にする */
export function toMove(position: Position, command: MoveCommand): Move {
  return play(position, command).move
}

/** listLegalMoves が並べた手どうしが同じか */
export function sameCommand(a: MoveCommand, b: MoveCommand): boolean {
  if (!sameSquare(a.to, b.to)) return false
  if (a.kind === 'drop' || b.kind === 'drop') {
    return a.kind === 'drop' && b.kind === 'drop' && a.pieceType === b.pieceType
  }
  return sameSquare(a.from, b.from) && a.promote === b.promote
}
```

## `frontend/src/domain/cpu/evaluate.ts`

```ts
/** 局面に点を付ける。いまは駒の損得だけを見る（点の決め方は docs/cpu-player.md） */
import { pieceAt } from '../shogi/board'
import type { MoveCommand } from '../shogi/moveCommand'
import { HAND_ORDER, opponent } from '../shogi/pieces'
import type { HandPieceType, Piece, Player, Position } from '../shogi/types'

/** 駒の点。歩を 100 とする */
interface PieceValue {
  readonly board: number
  readonly promoted: number
  readonly hand: number
}

const PIECE_VALUES: Readonly<Record<HandPieceType, PieceValue>> = {
  pawn: { board: 100, promoted: 500, hand: 110 },
  lance: { board: 300, promoted: 500, hand: 320 },
  knight: { board: 350, promoted: 500, hand: 370 },
  silver: { board: 500, promoted: 550, hand: 530 },
  gold: { board: 550, promoted: 550, hand: 580 },
  bishop: { board: 800, promoted: 1100, hand: 850 },
  rook: { board: 1000, promoted: 1300, hand: 1050 }
}

/** 王は取られる前に終局するので、点を付けない */
function boardValue(piece: Piece): number {
  if (piece.type === 'king') return 0
  const value = PIECE_VALUES[piece.type]
  return piece.promoted ? value.promoted : value.board
}

/** player から見た局面の点。正なら player の駒得 */
export function evaluate(position: Position, player: Player): number {
  let score = 0
  for (const row of position.board) {
    for (const piece of row) {
      if (piece) score += piece.owner === player ? boardValue(piece) : -boardValue(piece)
    }
  }
  const own = position.hands[player]
  const other = position.hands[opponent(player)]
  for (const type of HAND_ORDER) score += (own[type] - other[type]) * PIECE_VALUES[type].hand
  return score
}

/** その手で動く点（取った駒と、成りの得） */
function materialGain(position: Position, command: MoveCommand): number {
  if (command.kind === 'drop') return 0
  const captured = pieceAt(position.board, command.to)
  const moved = pieceAt(position.board, command.from)
  let gain = 0
  if (captured && captured.type !== 'king') {
    gain += boardValue(captured) + PIECE_VALUES[captured.type].hand
  }
  if (command.promote && moved) gain += boardValue({ ...moved, promoted: true }) - boardValue(moved)
  return gain
}

/** 得の大きそうな手から読むと、読まずに済む手が増える */
export function sortByGain(
  position: Position,
  commands: readonly MoveCommand[]
): readonly MoveCommand[] {
  return commands
    .map((command) => ({ command, gain: materialGain(position, command) }))
    .sort((a, b) => b.gain - a.gain)
    .map(({ command }) => command)
}
```

## `frontend/src/domain/cpu/search.ts`

```ts
/** 先を読んで、手番側の手に点を付ける。読み方の説明は docs/cpu-player.md */
import type { MoveCommand } from '../shogi/moveCommand'
import { judgeRepetition, positionKey } from '../shogi/repetition'
import { isInCheck } from '../shogi/rules'
import type { KifuEntry, Position } from '../shogi/types'
import { evaluate, sortByGain } from './evaluate'
import { applyCommand, listCaptures, listLegalMoves, sameCommand, toMove } from './legalMoves'

/** 詰みの点。詰むまでの手数を引くので、短い詰みほど高く、長く逃げるほど負けの点が小さい */
export const MATE_SCORE = 1_000_000

/** 静止探索で読む手数の上限 */
export const QUIESCENCE_PLIES = 6

export interface SearchLimits {
  /** 読む手数。1 なら自分の手だけ */
  readonly depth: number
  /** 読み終わりの局面で、駒の取り合いが終わるまで読むか */
  readonly quiescence: boolean
  /**
   * 調べる局面の数の上限。深さ 1 だけは、上限を超えてもすべての手に点を付ける
   * （超えた後は、駒の取り合いを読まない）
   */
  readonly maxNodes?: number
  /** 最善の手との点の差がこの幅に入る手も、正しい点を付けて返す */
  readonly margin?: number
  /** 時間切れか。深さ 1 だけは、時間切れでもすべての手に点を付ける（駒の取り合いは読まない） */
  readonly isTimeUp?: () => boolean
  /** 調べない手 */
  readonly exclude?: readonly MoveCommand[]
}

/** これまでの対局。千日手になる手を見分けるために使う */
export interface Past {
  readonly positionHistory: readonly string[]
  readonly kifu: readonly KifuEntry[]
}

export interface ScoredMove {
  readonly command: MoveCommand
  /** 手番側から見た点 */
  readonly score: number
}

export interface SearchResult {
  /** 最善の手と、margin に入る手。点の高い順。指せる手がなければ空 */
  readonly candidates: readonly ScoredMove[]
  /** 読み終えた深さ */
  readonly depth: number
  /** 調べた局面の数 */
  readonly nodes: number
}

/** 局面の数の上限に達したか、時間切れになった */
export class LimitReached extends Error {}

/** 時間切れかを、この数の局面ごとに調べる */
export const TIME_CHECK_INTERVAL = 64

/** 指すと千日手で終局する手の点。終局しなければ null */
export function repetitionScore(
  next: Position,
  command: MoveCommand,
  before: Position,
  past: Past
): number | null {
  const positionHistory = [...past.positionHistory, positionKey(next)]
  const entry: KifuEntry = {
    move: toMove(before, command),
    notation: '',
    forcedPromotion: false,
    check: isInCheck(next.board, next.turn)
  }
  const result = judgeRepetition(positionHistory, [...past.kifu, entry])
  if (result.kind === 'none') return null
  if (result.kind === 'draw') return 0
  return result.loser === before.turn ? -(MATE_SCORE - 1) : MATE_SCORE - 1
}

export function search(position: Position, limits: SearchLimits, past?: Past): SearchResult {
  const margin = limits.margin ?? 0
  let nodes = 0
  let maxNodes = Infinity
  let isLate = false
  /** これを超えたら、取り合いを読まずに点を付ける */
  const quietAfter = limits.maxNodes ?? Infinity
  /** 深さ 1 を読み終えたか。終わるまでは、途中でやめない */
  let canStop = false

  function countNode(): void {
    nodes += 1
    if (nodes % TIME_CHECK_INTERVAL === 1 && limits.isTimeUp?.()) isLate = true
    if (nodes > maxNodes || (isLate && canStop)) throw new LimitReached()
  }

  /** 取り合いが終わるまで読む。王手されているときは、逃げる手をすべて読む */
  function quiesce(p: Position, ply: number, rest: number, alpha: number, beta: number): number {
    countNode()
    const inCheck = isInCheck(p.board, p.turn)
    const evasions = inCheck ? listLegalMoves(p) : null
    if (evasions?.length === 0) return -(MATE_SCORE - ply)
    const stand = evaluate(p, p.turn)
    if (rest === 0 || nodes > quietAfter || isLate) return stand
    // 王手されていなければ、駒を取らずに済ませることもできる
    let best = evasions ? -Infinity : stand
    if (best >= beta) return best
    for (const command of sortByGain(p, evasions ?? listCaptures(p))) {
      const next = applyCommand(p, command)
      const score = -quiesce(next, ply + 1, rest - 1, -beta, -Math.max(alpha, best))
      if (score > best) best = score
      if (best >= beta) break
    }
    return best
  }

  /** αβ 探索。点が alpha 以下か beta 以上と分かった時点で、残りの手を読まない */
  function negamax(p: Position, ply: number, depth: number, alpha: number, beta: number): number {
    if (depth === 0) {
      return quiesce(p, ply, limits.quiescence ? QUIESCENCE_PLIES : 0, alpha, beta)
    }
    countNode()
    let best = -Infinity
    for (const command of sortByGain(p, listLegalMoves(p))) {
      const next = applyCommand(p, command)
      const score = -negamax(next, ply + 1, depth - 1, -beta, -Math.max(alpha, best))
      if (score > best) best = score
      if (best >= beta) break
    }
    return best === -Infinity ? -(MATE_SCORE - ply) : best
  }

  const allowed = listLegalMoves(position).filter(
    (command) => !limits.exclude?.some((excluded) => sameCommand(excluded, command))
  )
  const roots = sortByGain(position, allowed).map((command) => {
    const next = applyCommand(position, command)
    return { command, next, fixed: past ? repetitionScore(next, command, position, past) : null }
  })

  /** depth 手まで読み、すべての手を点の高い順に並べる。margin より下の手の点は、上限の値 */
  function readRoots(order: readonly (typeof roots)[number][], depth: number) {
    let best = -Infinity
    return order
      .map((root) => {
        const alpha = best - margin - 1
        const score = root.fixed ?? -negamax(root.next, 1, depth - 1, -Infinity, -alpha)
        best = Math.max(best, score)
        return { ...root, score }
      })
      .sort((a, b) => b.score - a.score)
  }

  if (roots.length === 0) return { candidates: [], depth: 0, nodes }
  let ranked = readRoots(roots, 1)
  let depth = 1
  maxNodes = limits.maxNodes ?? Infinity
  canStop = true
  try {
    // 詰みが見つかったら、それ以上深く読んでも結果は変わらない
    while (!isLate && depth < limits.depth && Math.abs(ranked[0].score) < MATE_SCORE / 2) {
      ranked = readRoots(ranked, depth + 1)
      depth += 1
    }
  } catch (error) {
    if (!(error instanceof LimitReached)) throw error
  }
  const candidates = ranked
    .filter(({ score }) => score >= ranked[0].score - margin)
    .map(({ command, score }) => ({ command, score }))
  return { candidates, depth, nodes }
}
```

## `frontend/src/domain/cpu/mate.ts`

```ts
/** 王手の連続で詰ませられるかを調べる。読み方の説明は docs/cpu-player.md */
import type { MoveCommand } from '../shogi/moveCommand'
import { isInCheck } from '../shogi/rules'
import type { Position } from '../shogi/types'
import { applyCommand, listLegalMoves, sameCommand } from './legalMoves'
import { sortByGain } from './evaluate'
import { TIME_CHECK_INTERVAL } from './search'

export interface MateLimits {
  /** 詰みまでの手数の上限（奇数） */
  readonly plies: number
  /** 調べる局面の数の上限 */
  readonly maxNodes: number
  /** 時間切れか。時間切れなら「分からない」で終わる */
  readonly isTimeUp?: () => boolean
}

export type MateResult = {
  /** 調べた局面の数 */
  readonly nodes: number
} &
  /** 詰む。line は詰みまでの手順で、受ける側は長く逃げる手を選ぶ */
  (
    | { readonly kind: 'mate'; readonly line: readonly MoveCommand[] }
    /** plies 手以内には詰まない */
    | { readonly kind: 'none' }
    /** 上限に達したので分からない。「詰まない」と扱ってはいけない */
    | { readonly kind: 'unknown' }
  )

/**
 * 手番側が、王手の連続で plies 手以内に詰ませられるかを調べる
 * @param hint 詰みになりそうな初手。先に試し、詰めば手順の短さを比べずに返す
 */
export function findMate(
  position: Position,
  { plies, maxNodes, isTimeUp }: MateLimits,
  hint?: MoveCommand
): MateResult {
  let nodes = 0
  let exceeded = false

  /** 攻める側の番で、rest 手以内に詰む手順。なければ null */
  function attack(p: Position, rest: number): readonly MoveCommand[] | null {
    for (const command of sortByGain(p, listLegalMoves(p))) {
      const next = applyCommand(p, command)
      if (!isInCheck(next.board, next.turn)) continue
      const line = defend(next, rest - 1)
      if (exceeded) return null
      if (line) return [command, ...line]
    }
    return null
  }

  /** 王手された側の番で、どう受けても rest 手以内に詰むなら、いちばん長い手順。逃れられれば null */
  function defend(p: Position, rest: number): readonly MoveCommand[] | null {
    nodes += 1
    if (nodes > maxNodes || (nodes % TIME_CHECK_INTERVAL === 1 && isTimeUp?.())) {
      exceeded = true
      return null
    }
    const evasions = listLegalMoves(p)
    if (evasions.length === 0) return []
    if (rest === 0) return null
    let longest: readonly MoveCommand[] = []
    for (const command of sortByGain(p, evasions)) {
      const line = attack(applyCommand(p, command), rest - 1)
      if (!line) return null
      if (line.length + 1 > longest.length) longest = [command, ...line]
    }
    return longest
  }

  if (hint && listLegalMoves(position).some((command) => sameCommand(command, hint))) {
    const next = applyCommand(position, hint)
    const line = isInCheck(next.board, next.turn) ? defend(next, plies - 1) : null
    if (exceeded) return { kind: 'unknown', nodes }
    if (line) return { kind: 'mate', line: [hint, ...line], nodes }
  }

  // 1 手、3 手…と延ばすので、最初に見つかる詰みがいちばん短い
  for (let rest = 1; rest <= plies; rest += 2) {
    const line = attack(position, rest)
    if (exceeded) return { kind: 'unknown', nodes }
    if (line) return { kind: 'mate', line, nodes }
  }
  return { kind: 'none', nodes }
}
```

## `frontend/src/domain/cpu/resign.ts`

```ts
/** CPU の投了。どの手を指しても詰まされるかを確かめる */
import type { MoveCommand } from '../shogi/moveCommand'
import type { Position } from '../shogi/types'
import { applyCommand, listLegalMoves, sameCommand } from './legalMoves'
import type { CpuLevel } from './levels'
import { findMate, type MateLimits } from './mate'

/** 1 回の判定で調べる局面の数の上限を、詰み探し 1 回の上限の何倍までにするか */
const TOTAL_BUDGET = 3

/** 投了を決めるときに読む手数。弱い段階は、勝った理由が見て分かるように、詰む直前まで指す */
export function resignLimitsOf(level: CpuLevel): MateLimits {
  if (level <= 6) return { plies: 1, maxNodes: 1_000 }
  return level <= 8 ? { plies: 3, maxNodes: 1_000 } : { plies: 5, maxNodes: 2_000 }
}

/**
 * 手番側がどの手を指しても、相手の王手の連続で詰まされるか。読み切れなければ false
 * @param chosen 指すつもりの手。先に確かめ、これで詰まされなければすぐに終わる
 */
export function isHopeless(position: Position, chosen: MoveCommand, limits: MateLimits): boolean {
  let nodes = limits.maxNodes * TOTAL_BUDGET
  /** 相手の詰まし方の初手。どの手にも同じ手で詰まされることが多い */
  let threat: MoveCommand | undefined
  const losesAfter = (command: MoveCommand): boolean => {
    const maxNodes = Math.min(limits.maxNodes, nodes)
    if (maxNodes <= 0) return false
    const reply = findMate(applyCommand(position, command), { ...limits, maxNodes }, threat)
    nodes -= reply.nodes
    if (reply.kind !== 'mate') return false
    threat = reply.line[0]
    return true
  }
  return (
    losesAfter(chosen) &&
    listLegalMoves(position).every((command) => sameCommand(command, chosen) || losesAfter(command))
  )
}
```

## `frontend/src/domain/cpu/style.ts`

```ts
/** CPU の戦法のクセ。序盤に、決まった駒組みの手順をたどる。説明は docs/cpu-player.md */
import { cloneBoard, createInitialPosition, pieceAt } from '../shogi/board'
import { handicapPosition, type Handicap } from '../shogi/handicap'
import { parseMoveCode } from '../shogi/moveCode'
import type { MoveCommand } from '../shogi/moveCommand'
import { parseSquare, sameSquare } from '../shogi/square'
import type { KifuEntry, PieceType, Player, Position, Square } from '../shogi/types'
import { listLegalMoves } from './legalMoves'

export type CpuStyle =
  | 'bougin'
  | 'yagura'
  | 'shikenbisha'
  | 'ibisha-anaguma'
  | 'gangi'
  | 'sangenbisha'
  | 'hayakurigin'
  | 'mukaibisha'
  | 'gokigen-nakabisha'
  | 'migishikenbisha'
  | 'kakukoukan-shikenbisha'
  | 'shikenbisha-anaguma'

export const CPU_STYLES: readonly CpuStyle[] = [
  'bougin',
  'yagura',
  'shikenbisha',
  'ibisha-anaguma',
  'gangi',
  'sangenbisha',
  'hayakurigin',
  'mukaibisha',
  'gokigen-nakabisha',
  'migishikenbisha',
  'kakukoukan-shikenbisha',
  'shikenbisha-anaguma'
]

/**
 * 先手から見た、自分の駒組みの手順。相手の指し手は含まない。
 * 遊び方ガイドの戦法の指し手（src/guide/tactics/sequences.ts）の、先手の手と同じ
 */
export const STYLE_MOVES: Readonly<Record<CpuStyle, readonly string[]>> = {
  bougin: ['2726', '2625', '3938', '3827', '2726', '6978', '2615'],
  yagura: [
    '7776',
    '6766',
    '7978',
    '7877',
    '8879',
    '5968',
    '6878',
    '7888',
    '6978',
    '4958',
    '5867',
    '3948',
    '5756'
  ],
  shikenbisha: [
    '7776',
    '6766',
    '2868',
    '5948',
    '4838',
    '3828',
    '3938',
    '6958',
    '4746',
    '3736',
    '5756',
    '1716'
  ],
  'ibisha-anaguma': [
    '7776',
    '8877',
    '9998',
    '5968',
    '6878',
    '7888',
    '8899',
    '7988',
    '6978',
    '4958'
  ],
  gangi: ['7776', '6766', '7968', '6867', '6978', '4746', '3948', '4847', '5968'],
  sangenbisha: [
    '7776',
    '7675',
    '6766',
    '2878',
    '7968',
    '6867',
    '7876',
    '5948',
    '4838',
    '3828',
    '3938',
    '6958'
  ],
  hayakurigin: ['7776', '6978', '3736', '3938', '3837', '3746', '3635', '4635'],
  mukaibisha: [
    '7776',
    '6766',
    '8877',
    '2888',
    '5948',
    '4838',
    '3828',
    '3938',
    '6958',
    '7978',
    '8786',
    '8886'
  ],
  'gokigen-nakabisha': [
    '7776',
    '5756',
    '5655',
    '2858',
    '5948',
    '4838',
    '3828',
    '3938',
    '4746',
    '3736',
    '7968'
  ],
  migishikenbisha: ['7776', '2848', '4746', '3938', '3847', '4645', '4746', '3736', '2937'],
  'kakukoukan-shikenbisha': [
    '7776',
    '8822+',
    '2868',
    '6978',
    '5948',
    '4838',
    '3828',
    '3938',
    '5756',
    '4746'
  ],
  'shikenbisha-anaguma': [
    '7776',
    '6766',
    '2868',
    '1918',
    '5948',
    '4838',
    '3828',
    '2819',
    '3928',
    '4938',
    '6958',
    '5848'
  ]
}

/**
 * 手順どおりに進めないときの、もう 1 つの形。手順の後に試す。
 * 右四間飛車: ４五歩を突けなければ、銀を５六へ出る（腰掛け銀の形）
 */
const ALTERNATIVES: Readonly<Partial<Record<CpuStyle, readonly PlannedMove[]>>> = {
  migishikenbisha: [{ type: 'silver', from: parseSquare('47'), to: parseSquare('56') }]
}

/** この手数を過ぎたら、手順は使わない */
const OPENING_PLIES = 50

interface PlannedMove {
  type: PieceType
  from: Square
  to: Square
}

/** 先手の飛車の初めの位置 */
const ROOK_HOME: Square = { row: 7, col: 7 }

const rotate = ({ row, col }: Square): Square => ({ row: 8 - row, col: 8 - col })

/** 手順の各手に、動かす駒の種類を付ける。同じマスの間を別の駒が動く手を見分けるため */
function buildPlan(codes: readonly string[]): readonly PlannedMove[] {
  const board = cloneBoard(createInitialPosition().board)
  return codes.map((code) => {
    const command = parseMoveCode(code)
    const piece = command.kind === 'move' ? board[command.from.row][command.from.col] : null
    if (command.kind !== 'move' || !piece) throw new Error(`手順の手が正しくありません: ${code}`)
    board[command.to.row][command.to.col] = piece
    board[command.from.row][command.from.col] = null
    return { type: piece.type, from: command.from, to: command.to }
  })
}

const planOf = (style: CpuStyle): readonly PlannedMove[] => [
  ...buildPlan(STYLE_MOVES[style]),
  ...(ALTERNATIVES[style] ?? [])
]

const PLANS = Object.fromEntries(CPU_STYLES.map((style) => [style, planOf(style)])) as Record<
  CpuStyle,
  readonly PlannedMove[]
>

const facing = (plan: readonly PlannedMove[], player: Player) =>
  player === 'sente'
    ? plan
    : plan.map((move) => ({ ...move, from: rotate(move.from), to: rotate(move.to) }))

/** player が使える戦法。駒落ちで、飛車か手順で動かす駒を落としている戦法は除く */
export function availableStyles(handicap: Handicap | null, player: Player): readonly CpuStyle[] {
  const before = createInitialPosition().board
  const { board } = handicapPosition(handicap)
  const isMissing = (square: Square) => pieceAt(before, square) && !pieceAt(board, square)
  const rook = player === 'sente' ? ROOK_HOME : rotate(ROOK_HOME)
  if (isMissing(rook)) return []
  return CPU_STYLES.filter(
    (style) => !facing(PLANS[style], player).some(({ from }) => isMissing(from))
  )
}

/**
 * 手順のうち、まだ指していなくて、いま指せる手。手順の順に並べる。
 * 前の手が損で指せないときに、次の手へ進めるよう、すべて返す
 */
export function plannedMoves(
  position: Position,
  kifu: readonly KifuEntry[],
  style: CpuStyle
): readonly MoveCommand[] {
  if (kifu.length >= OPENING_PLIES) return []
  const { board, turn } = position
  const played = (planned: PlannedMove) =>
    kifu.some(
      ({ move }) =>
        move.kind === 'move' &&
        move.player === turn &&
        move.piece.type === planned.type &&
        sameSquare(move.from, planned.from) &&
        sameSquare(move.to, planned.to)
    )
  const rest = facing(PLANS[style], turn).filter((planned) => !played(planned))
  const legal = listLegalMoves(position)
  return rest.flatMap(({ type, from, to }) => {
    const piece = board[from.row][from.col]
    if (piece?.type !== type || piece.promoted) return []
    const command = legal.find(
      (move) => move.kind === 'move' && sameSquare(move.from, from) && sameSquare(move.to, to)
    )
    return command ? [command] : []
  })
}
```

## `frontend/src/domain/cpu/taste.ts`

```ts
/** CPU の「好きな手」のクセ。決まった手順はなく、似た点の手の中で、好きな手を選びやすくする */
import { pieceAt } from '../shogi/board'
import type { MoveCommand } from '../shogi/moveCommand'
import type { PieceType, Position, Square } from '../shogi/types'

export type CpuTaste = 'pawn' | 'capture' | 'bishop' | 'drop' | 'rook' | 'knight'

export const CPU_TASTES: readonly CpuTaste[] = [
  'pawn',
  'capture',
  'bishop',
  'drop',
  'rook',
  'knight'
]

/** 好きな手に欠かせない駒。駒落ちで落としていると、そのクセは出ない */
export const TASTE_PIECE: Readonly<Partial<Record<CpuTaste, PieceType>>> = {
  bishop: 'bishop',
  rook: 'rook',
  knight: 'knight'
}

/**
 * クセで強くなる分を戻すために、noise にかける倍率。書いていないクセは 1 倍。
 * 同じ段階のクセなしと対局させて決めた（scripts/cpu/tastes.ts）
 */
export const TASTE_NOISE: Readonly<Partial<Record<CpuTaste, number>>> = {
  capture: 1.5,
  bishop: 0.75
}

/** 手番の側の自陣から見た段（0 が一番奥）と、右端からの筋（0〜8） */
function fromOwnSide({ row, col }: Square, turn: Position['turn']): Square {
  return turn === 'sente' ? { row, col: 8 - col } : { row: 8 - row, col }
}

/** 取りに行くと、取り返されて損をしやすい駒 */
const SMALL_PIECES: ReadonlySet<PieceType> = new Set(['pawn', 'lance', 'knight'])

/** 角道を開ける歩（先手なら７七の歩） */
const BISHOP_PAWN: Square = { row: 6, col: 6 }

/** 指す前の局面から見て、その手をどれだけ好むか（0〜1） */
export function tasteOf(position: Position, command: MoveCommand, taste: CpuTaste): number {
  if (command.kind === 'drop') {
    if (taste === 'drop') return 1
    return taste === 'bishop' && command.pieceType === 'bishop' ? 1 : 0
  }
  const { board, turn } = position
  const { from, to } = command
  const piece = pieceAt(board, from)
  if (!piece) return 0
  const target = pieceAt(board, to)
  const own = fromOwnSide(from, turn)
  const isPawn = piece.type === 'pawn' && !piece.promoted
  switch (taste) {
    case 'capture':
      // 大きい駒を取る手は、好みがなくても選ぶ。足すと強くなりすぎるので、小さい駒だけを好む
      return target && !target.promoted && SMALL_PIECES.has(target.type) ? 1 : 0
    case 'drop':
      return 0
    case 'pawn':
      // 端の筋の歩ほど好む。端から順に進んでいくように見せる
      return isPawn ? 1 - own.col / 16 : 0
    case 'knight':
      return piece.type === 'knight' && !piece.promoted ? 1 : 0
    case 'bishop':
      if (piece.type === 'bishop') return target?.type === 'bishop' ? 1 : 0
      return isPawn && own.row === BISHOP_PAWN.row && own.col === BISHOP_PAWN.col ? 1 : 0
    case 'rook': {
      const forward = fromOwnSide(to, turn).row < own.row
      if (piece.type === 'rook') return forward ? 1 : 0
      return isPawn && isAheadOfRook(position, from) ? 1 : 0
    }
  }
}

/** 自分の飛車と同じ筋で、飛車より前にいるか */
function isAheadOfRook({ board, turn }: Position, { row, col }: Square): boolean {
  return board.some((cells, rookRow) => {
    const piece = cells[col]
    if (piece?.type !== 'rook' || piece.owner !== turn) return false
    return turn === 'sente' ? row < rookRow : row > rookRow
  })
}
```

## `frontend/src/domain/cpu/deep/board.ts`

```ts
/**
 * 先を深く読むための盤。局面を写さず、1 つの盤を書き換えて戻す。
 * ルールの正は shogi/rules.ts で、合法手が一致することを board.test.ts で確かめている
 */
import type { MoveCommand } from '../../shogi/moveCommand'
import { HAND_ORDER } from '../../shogi/pieces'
import { BOARD_SIZE } from '../../shogi/square'
import type { HandPieceType, Move, Piece, PieceType, Position } from '../../shogi/types'

/** 駒の番号。成り駒は +8。後手の駒は負の数 */
export const PAWN = 1
export const LANCE = 2
export const KNIGHT = 3
export const SILVER = 4
export const GOLD = 5
export const BISHOP = 6
export const ROOK = 7
export const KING = 8
export const PROMOTED = 8
const WALL = 99

const CODES: Readonly<Record<PieceType, number>> = {
  pawn: PAWN,
  lance: LANCE,
  knight: KNIGHT,
  silver: SILVER,
  gold: GOLD,
  bishop: BISHOP,
  rook: ROOK,
  king: KING
}
const HAND_TYPES = Object.fromEntries(HAND_ORDER.map((type) => [CODES[type], type])) as Readonly<
  Record<number, HandPieceType>
>

/** 桂馬が盤の外へ出ても範囲に収まるよう、上下に 2 段、左右に 1 列の壁を付ける */
const WIDTH = BOARD_SIZE + 2
export const CELLS = WIDTH * (BOARD_SIZE + 4)
export const squareOf = (row: number, col: number): number => (row + 2) * WIDTH + col + 1
export const rowOf = (sq: number): number => Math.trunc(sq / WIDTH) - 2
export const colOf = (sq: number): number => (sq % WIDTH) - 1

export const SQUARES: readonly number[] = Array.from({ length: BOARD_SIZE ** 2 }, (_, i) =>
  squareOf(Math.trunc(i / BOARD_SIZE), i % BOARD_SIZE)
)

/** 8 方向。i の逆は 7 - i。先手の前は 1 */
export const DIRECTIONS = [-12, -11, -10, -1, 1, 10, 11, 12] as const
const mask = (...directions: number[]) => directions.reduce((bits, d) => bits | (1 << d), 0)
const DIAGONAL = mask(0, 2, 5, 7)
const STRAIGHT = mask(1, 3, 4, 6)
const GOLD_STEPS = mask(0, 1, 2, 3, 4, 6)

/** 駒の番号 + 16 で引く、1 マスだけ動ける方向と、どこまでも動ける方向 */
export const STEPS = new Uint8Array(33)
export const SLIDES = new Uint8Array(33)
const mirror = (bits: number) => {
  let result = 0
  for (let d = 0; d < 8; d += 1) if (bits & (1 << d)) result |= 1 << (7 - d)
  return result
}
const setMoves = (code: number, steps: number, slides = 0) => {
  STEPS[16 + code] = steps
  SLIDES[16 + code] = slides
  STEPS[16 - code] = mirror(steps)
  SLIDES[16 - code] = mirror(slides)
}
setMoves(PAWN, mask(1))
setMoves(LANCE, 0, mask(1))
setMoves(SILVER, mask(0, 1, 2, 5, 7))
for (const code of [GOLD, 9, 10, 11, 12]) setMoves(code, GOLD_STEPS)
setMoves(BISHOP, 0, DIAGONAL)
setMoves(ROOK, 0, STRAIGHT)
setMoves(KING, 255)
setMoves(BISHOP + PROMOTED, STRAIGHT, DIAGONAL)
setMoves(ROOK + PROMOTED, DIAGONAL, STRAIGHT)

/** 2 マスが縦・横・斜めに並ぶときの方向 + 1。並ばなければ 0 */
export const LINE = new Uint8Array(CELLS * CELLS)
for (const from of SQUARES) {
  for (let d = 0; d < 8; d += 1) {
    for (let k = 1; k < BOARD_SIZE; k += 1) {
      const [row, col] = [rowOf(from), colOf(from)]
      const step = DIRECTIONS[d]
      const dRow = step < -9 ? -1 : step > 9 ? 1 : 0
      const dCol = step - dRow * WIDTH
      const [r, c] = [row + dRow * k, col + dCol * k]
      if (r < 0 || c < 0 || r >= BOARD_SIZE || c >= BOARD_SIZE) break
      LINE[from * CELLS + squareOf(r, c)] = d + 1
    }
  }
}

/** 手は 1 つの整数で表す: 元のマス | 先のマス << 8 | 成り << 16 | 打つ駒 << 17 */
export const fromOf = (move: number): number => move & 255
export const toOf = (move: number): number => (move >> 8) & 255
export const isPromotion = (move: number): boolean => (move & 65536) !== 0
export const dropOf = (move: number): number => move >> 17
const encode = (from: number, to: number, promote: boolean) =>
  from | (to << 8) | (promote ? 65536 : 0)
const encodeDrop = (type: number, to: number) => (to << 8) | (type << 17)

export function encodeCommand(command: MoveCommand): number {
  const to = squareOf(command.to.row, command.to.col)
  return command.kind === 'drop'
    ? encodeDrop(CODES[command.pieceType], to)
    : encode(squareOf(command.from.row, command.from.col), to, command.promote === true)
}

export function decodeMove(move: number): MoveCommand {
  const to = { row: rowOf(toOf(move)), col: colOf(toOf(move)) }
  const drop = dropOf(move)
  if (drop) return { kind: 'drop', pieceType: HAND_TYPES[drop], to }
  const from = { row: rowOf(fromOf(move)), col: colOf(fromOf(move)) }
  return { kind: 'move', from, to, promote: isPromotion(move) }
}

/** 局面を見分けるための乱数の表（種を決めた mulberry32） */
let seed = 20261227
function randomBits(): number {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), seed | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return t ^ (t >>> 14)
}
const randomTable = (size: number) => Int32Array.from({ length: size }, randomBits)
const PIECE_LOW = randomTable(33 * CELLS)
const PIECE_HIGH = randomTable(33 * CELLS)
/** 側 × 駒 × 枚数 */
const HAND_LOW = randomTable(2 * 8 * 19)
const HAND_HIGH = randomTable(2 * 8 * 19)
const TURN_LOW = randomBits()
const TURN_HIGH = randomBits()

const pieceCode = ({ type, owner, promoted }: Piece): number =>
  (CODES[type] + (promoted ? PROMOTED : 0)) * (owner === 'sente' ? 1 : -1)

const MAX_MADE = 1024

export class DeepBoard {
  readonly cells = new Int8Array(CELLS).fill(WALL)
  /** 側（先手 0・後手 1）* 8 + 駒の番号 */
  readonly hands = new Uint8Array(16)
  /** 玉のマス。いなければ 0 */
  readonly kings = new Uint8Array(2)
  /** 手番。先手 1・後手 -1 */
  turn: 1 | -1 = 1
  low = 0
  high = 0
  private readonly captured = new Int8Array(MAX_MADE)
  private made = 0

  constructor(position: Position) {
    for (const sq of SQUARES) this.cells[sq] = 0
    position.board.forEach((cells, row) =>
      cells.forEach((piece, col) => {
        if (piece) this.put(squareOf(row, col), pieceCode(piece))
      })
    )
    for (const side of [0, 1]) {
      const hand = position.hands[side === 0 ? 'sente' : 'gote']
      for (const type of HAND_ORDER) {
        for (let i = 0; i < hand[type]; i += 1) this.addHand(side, CODES[type], 1)
      }
    }
    if (position.turn === 'gote') this.switchTurn()
  }

  private put(sq: number, code: number): void {
    this.cells[sq] = code
    const key = (code + 16) * CELLS + sq
    this.low ^= PIECE_LOW[key]
    this.high ^= PIECE_HIGH[key]
    if (code === KING) this.kings[0] = sq
    else if (code === -KING) this.kings[1] = sq
  }

  private lift(sq: number): void {
    const key = (this.cells[sq] + 16) * CELLS + sq
    this.low ^= PIECE_LOW[key]
    this.high ^= PIECE_HIGH[key]
    this.cells[sq] = 0
  }

  private addHand(side: number, type: number, count: 1 | -1): void {
    const index = side * 8 + type
    const key = index * 19
    this.low ^= HAND_LOW[key + this.hands[index]]
    this.high ^= HAND_HIGH[key + this.hands[index]]
    this.hands[index] += count
    this.low ^= HAND_LOW[key + this.hands[index]]
    this.high ^= HAND_HIGH[key + this.hands[index]]
  }

  /** 手番だけを替える。何も指さない手を試すのにも使う */
  switchTurn(): void {
    this.turn = this.turn === 1 ? -1 : 1
    this.low ^= TURN_LOW
    this.high ^= TURN_HIGH
  }

  make(move: number): void {
    const to = toOf(move)
    const side = this.turn === 1 ? 0 : 1
    const drop = dropOf(move)
    if (drop) {
      this.addHand(side, drop, -1)
      this.put(to, drop * this.turn)
    } else {
      const from = fromOf(move)
      const code = this.cells[from]
      const captured = this.cells[to]
      this.captured[this.made] = captured
      if (captured) {
        this.lift(to)
        this.addHand(side, Math.abs(captured) & 7, 1)
      }
      this.lift(from)
      this.put(to, isPromotion(move) ? code + PROMOTED * this.turn : code)
    }
    this.made += 1
    this.switchTurn()
  }

  unmake(move: number): void {
    this.switchTurn()
    this.made -= 1
    this.undo(move, this.captured[this.made])
  }

  /** 取った駒を渡して、1 手戻す。手番は先に戻しておく */
  private undo(move: number, captured: number): void {
    const to = toOf(move)
    const side = this.turn === 1 ? 0 : 1
    const drop = dropOf(move)
    const code = this.cells[to]
    this.lift(to)
    if (drop) {
      this.addHand(side, drop, 1)
      return
    }
    this.put(fromOf(move), isPromotion(move) ? code - PROMOTED * this.turn : code)
    if (captured) {
      this.put(to, captured)
      this.addHand(side, Math.abs(captured) & 7, -1)
    }
  }

  /** 対局で指された手を戻す。これまでの局面を見分ける値を作るのに使う */
  takeBack(move: Move): void {
    this.switchTurn()
    if (move.kind === 'drop') {
      this.undo(encodeCommand(move), 0)
    } else {
      this.undo(encodeCommand(move), move.captured ? pieceCode(move.captured) : 0)
    }
  }

  /** by の側（1 か -1）の駒が sq に利いているか */
  isAttacked(sq: number, by: number): boolean {
    const { cells } = this
    for (let d = 0; d < 8; d += 1) {
      const step = DIRECTIONS[d]
      const back = 1 << (7 - d)
      let at = sq + step
      let code = cells[at]
      if (code !== 0) {
        if (code !== WALL && code * by > 0 && (STEPS[code + 16] | SLIDES[code + 16]) & back) {
          return true
        }
        continue
      }
      do {
        at += step
        code = cells[at]
      } while (code === 0)
      if (code !== WALL && code * by > 0 && SLIDES[code + 16] & back) return true
    }
    // 先手の桂馬は、2 段下から利く
    const knight = KNIGHT * by
    const behind = sq + 2 * WIDTH * by
    return cells[behind - 1] === knight || cells[behind + 1] === knight
  }

  /** side の側（1 か -1）の玉に、王手がかかっているか */
  isChecked(side: number): boolean {
    const king = this.kings[side === 1 ? 0 : 1]
    return king !== 0 && this.isAttacked(king, -side)
  }

  /** move を指すと王手になるか。指す前に調べる */
  givesCheck(move: number): boolean {
    const king = this.kings[this.turn === 1 ? 1 : 0]
    if (king === 0) return false
    const to = toOf(move)
    const from = fromOf(move)
    const drop = dropOf(move)
    const code =
      (drop || Math.abs(this.cells[from]) + (isPromotion(move) ? PROMOTED : 0)) * this.turn
    if (code === KNIGHT * this.turn) {
      const ahead = to - 2 * WIDTH * this.turn
      if (ahead - 1 === king || ahead + 1 === king) return true
    }
    const direction = LINE[to * CELLS + king]
    if (direction) {
      const bit = 1 << (direction - 1)
      const step = DIRECTIONS[direction - 1]
      if (to + step === king) {
        if ((STEPS[code + 16] | SLIDES[code + 16]) & bit) return true
      } else if (SLIDES[code + 16] & bit) {
        let at = to + step
        while (this.cells[at] === 0 || at === from) at += step
        if (at === king) return true
      }
    }
    if (drop) return false
    // 動いた駒の後ろから、飛び道具が利く
    const line = LINE[king * CELLS + from]
    if (!line || line === LINE[king * CELLS + to]) return false
    const step = DIRECTIONS[line - 1]
    let at = king + step
    while (at === from || (this.cells[at] === 0 && at !== to)) at += step
    const behind = this.cells[at]
    return (
      at !== to &&
      behind !== WALL &&
      behind * this.turn > 0 &&
      at !== king + step &&
      (SLIDES[behind + 16] & (1 << (8 - line))) !== 0
    )
  }

  /**
   * 手番側の手を out の start から並べ、終わりの位置を返す。自玉が取られる手も混ざるので、指した後に確かめる
   * @param kind all: すべて / useful: 成らない得のない手を省く / captures: 駒を取る手と、歩・角・飛の成り
   */
  generate(out: Int32Array, start: number, kind: 'all' | 'useful' | 'captures'): number {
    const { cells, turn } = this
    let end = start
    for (let i = 0; i < 81; i += 1) {
      const from = SQUARES[i]
      const code = cells[from]
      if (code * turn <= 0) continue
      const type = code * turn
      if (type === KNIGHT) {
        const ahead = from - 2 * WIDTH * turn
        end = this.addMove(out, end, from, ahead - 1, type, kind)
        end = this.addMove(out, end, from, ahead + 1, type, kind)
        continue
      }
      const steps = STEPS[code + 16]
      const slides = SLIDES[code + 16]
      for (let d = 0; d < 8; d += 1) {
        const bit = 1 << d
        const step = DIRECTIONS[d]
        if (slides & bit) {
          let to = from + step
          for (; cells[to] === 0; to += step) {
            end = this.addMove(out, end, from, to, type, kind)
          }
          end = this.addMove(out, end, from, to, type, kind)
        } else if (steps & bit) {
          end = this.addMove(out, end, from, from + step, type, kind)
        }
      }
    }
    return kind === 'captures' ? end : this.addDrops(out, end)
  }

  private addMove(
    out: Int32Array,
    start: number,
    from: number,
    to: number,
    type: number,
    kind: 'all' | 'useful' | 'captures'
  ): number {
    const target = this.cells[to]
    if (target === WALL || target * this.turn > 0) return start
    let end = start
    const last = this.turn === 1 ? rowOf(to) : 8 - rowOf(to)
    const canPromote =
      type < KING &&
      type !== GOLD &&
      (last <= 2 || (this.turn === 1 ? rowOf(from) : 8 - rowOf(from)) <= 2)
    const isMajor = type === PAWN || type === BISHOP || type === ROOK
    if (kind === 'captures' && target === 0 && !(canPromote && isMajor)) return end
    if (canPromote) {
      out[end] = encode(from, to, true)
      end += 1
      if (kind !== 'all' && (isMajor || (type === LANCE && last === 1))) return end
      if (((type === PAWN || type === LANCE) && last === 0) || (type === KNIGHT && last <= 1)) {
        return end
      }
    }
    out[end] = encode(from, to, false)
    return end + 1
  }

  private addDrops(out: Int32Array, start: number): number {
    const { cells, turn, hands } = this
    const hand = turn === 1 ? 0 : 8
    let types = 0
    for (let type = PAWN; type <= ROOK; type += 1) if (hands[hand + type]) types |= 1 << type
    if (types === 0) return start
    const king = this.kings[turn === 1 ? 0 : 1]
    /** 王手されているときは、合駒になるマスだけ。null なら、どこでも打てる */
    const blocks = king === 0 ? null : this.blockingSquares(king)
    if (blocks?.length === 0) return start
    let pawnColumns = 0
    for (const sq of SQUARES) if (cells[sq] === PAWN * turn) pawnColumns |= 1 << colOf(sq)
    let end = start
    for (const to of blocks ?? SQUARES) {
      if (cells[to] !== 0) continue
      const last = turn === 1 ? rowOf(to) : 8 - rowOf(to)
      for (let type = PAWN; type <= ROOK; type += 1) {
        if (!(types & (1 << type))) continue
        if (last === 0 && type <= KNIGHT) continue
        if (last === 1 && type === KNIGHT) continue
        if (type === PAWN && pawnColumns & (1 << colOf(to))) continue
        out[end] = encodeDrop(type, to)
        end += 1
      }
    }
    return end
  }

  /** 王手を合駒で防げるマス。王手されていなければ null、防げなければ空 */
  private blockingSquares(king: number): readonly number[] | null {
    const { cells, turn } = this
    let result: number[] | null = null
    for (let d = 0; d < 8; d += 1) {
      const step = DIRECTIONS[d]
      const back = 1 << (7 - d)
      const between: number[] = []
      let at = king + step
      while (cells[at] === 0) {
        between.push(at)
        at += step
      }
      const code = cells[at]
      if (code === WALL || code * turn > 0) continue
      const reach = between.length === 0 ? STEPS[code + 16] | SLIDES[code + 16] : SLIDES[code + 16]
      if (!(reach & back)) continue
      // 両王手は、合駒では防げない
      if (result) return []
      result = between
    }
    const ahead = king - 2 * WIDTH * turn
    const knight = -KNIGHT * turn
    if (cells[ahead - 1] === knight || cells[ahead + 1] === knight) return []
    return result
  }

  /** 指した直後の局面で、その手が反則だったか（自玉が取られる手と、打ち歩詰め） */
  wasIllegal(move: number, buffer: Int32Array, start: number): boolean {
    if (this.isChecked(-this.turn)) return true
    return dropOf(move) === PAWN && this.isChecked(this.turn) && !this.hasReply(buffer, start)
  }

  private hasReply(buffer: Int32Array, start: number): boolean {
    const end = this.generate(buffer, start, 'useful')
    for (let i = start; i < end; i += 1) {
      this.make(buffer[i])
      const legal = !this.isChecked(-this.turn)
      this.unmake(buffer[i])
      if (legal) return true
    }
    return false
  }
}
```

## `frontend/src/domain/cpu/deep/evaluate.ts`

```ts
/** 深く読むときの点の付け方。駒の損得に、玉の周りの利きと、玉と金銀の位置を足す（説明は docs/cpu-player.md） */
import {
  BISHOP,
  CELLS,
  DIRECTIONS,
  KING,
  KNIGHT,
  SLIDES,
  SQUARES,
  STEPS,
  colOf,
  rowOf,
  type DeepBoard
} from './board'

/** 駒の番号で引く点。歩を 100 とする */
//                       歩   香   桂   銀   金   角   飛   玉  と  成香 成桂 成銀  -   馬    龍
export const BOARD_VALUES = [
  0, 100, 300, 330, 500, 560, 800, 1000, 0, 500, 500, 500, 540, 0, 1150, 1400
]
export const HAND_VALUES = [0, 110, 330, 370, 550, 620, 900, 1120]

/** 玉からの距離（縦と横の大きいほう）で引く、1 つの利きの点 */
const ATTACK_NEAR_KING = [0, 26, 14, 6, 3, 1, 0, 0, 0]
const GUARD_NEAR_KING = [0, 12, 7, 3, 1, 0, 0, 0, 0]
/** 玉の隣のマスで、相手の利きが自分の利き（玉を除く）より多いとき */
const WEAK_SQUARE = 32
/** 相手の利きだけがあり、玉が逃げられないマス */
const OPEN_SQUARE = 14
/** 利きが 1 つ増えるごとの点（駒の働き） */
const MOBILITY = 2
/** 金銀と自玉の距離で引く点 */
const GOLD_NEAR_KING = [0, 28, 20, 8, 0, -6, -10, -14, -16]
/** 手番の点 */
const TEMPO = 30

/** 2 マスの距離 */
const DISTANCE = new Uint8Array(CELLS * CELLS)
for (const a of SQUARES) {
  for (const b of SQUARES) {
    DISTANCE[a * CELLS + b] = Math.max(Math.abs(rowOf(a) - rowOf(b)), Math.abs(colOf(a) - colOf(b)))
  }
}

/** 先手の玉の位置の点。奥の段の端寄りがよく、前に出るほど悪い */
const KING_PLACE = new Int16Array(CELLS)
for (const sq of SQUARES) {
  const fromBack = 8 - rowOf(sq)
  const fromEdge = Math.min(colOf(sq), 8 - colOf(sq))
  KING_PLACE[sq] =
    [0, 6, -20, -60, -90, -110, -110, -110, -110][fromBack] + [10, 30, 30, 8, -20][fromEdge]
}

const attacks = [new Uint8Array(CELLS), new Uint8Array(CELLS)]

/** 手番側から見た点 */
export function evaluateDeep(board: DeepBoard): number {
  const { cells, hands, kings } = board
  const [senteKing, goteKing] = kings
  attacks[0].fill(0)
  attacks[1].fill(0)
  let score = 0
  for (let type = 1; type <= 7; type += 1) {
    score += (hands[type] - hands[8 + type]) * HAND_VALUES[type]
  }
  for (let i = 0; i < 81; i += 1) {
    const from = SQUARES[i]
    const code = cells[from]
    if (code === 0) continue
    const side = code > 0 ? 1 : -1
    const type = code * side
    const own = side === 1 ? senteKing : goteKing
    const other = side === 1 ? goteKing : senteKing
    const map = attacks[side === 1 ? 0 : 1]
    let value = BOARD_VALUES[type]
    if (type === 5 || type === 4 || (type > 8 && type < 13)) {
      if (own) value += GOLD_NEAR_KING[DISTANCE[own * CELLS + from]]
    }
    if (type === KNIGHT) {
      const ahead = from - 22 * side
      for (let to = ahead - 1; to <= ahead + 1; to += 2) {
        if (cells[to] === 99) continue
        map[to] += 1
        value +=
          MOBILITY +
          ATTACK_NEAR_KING[DISTANCE[other * CELLS + to]] +
          GUARD_NEAR_KING[DISTANCE[own * CELLS + to]]
      }
    } else if (type === KING) {
      // 玉の利きは、守りに数えない
      value += KING_PLACE[side === 1 ? from : 142 - from]
    } else {
      const steps = STEPS[code + 16]
      const slides = SLIDES[code + 16]
      for (let d = 0; d < 8; d += 1) {
        const bit = 1 << d
        if (!((steps | slides) & bit)) continue
        const step = DIRECTIONS[d]
        let to = from
        do {
          to += step
          if (cells[to] === 99) break
          map[to] += 1
          value +=
            MOBILITY +
            ATTACK_NEAR_KING[DISTANCE[other * CELLS + to]] +
            GUARD_NEAR_KING[DISTANCE[own * CELLS + to]]
        } while (slides & bit && cells[to] === 0)
      }
    }
    score += value * side
  }
  if (senteKing) score -= danger(cells, senteKing, attacks[0], attacks[1], 1)
  if (goteKing) score += danger(cells, goteKing, attacks[1], attacks[0], -1)
  return score * board.turn + TEMPO
}

/** 玉の隣の 8 マスの危なさ */
function danger(
  cells: Int8Array,
  king: number,
  own: Uint8Array,
  other: Uint8Array,
  side: number
): number {
  let total = 0
  for (let d = 0; d < 8; d += 1) {
    const sq = king + DIRECTIONS[d]
    if (cells[sq] === 99 || other[sq] === 0) continue
    if (other[sq] > own[sq]) total += WEAK_SQUARE
    if (cells[sq] * side <= 0) total += OPEN_SQUARE
  }
  // 危ないマスが重なるほど、急に寄せられやすくなる
  return total + Math.trunc((total * total) / 256)
}

/** 取り合いの計算に使う点。盤から消え、相手の持ち駒になる分 */
export const EXCHANGE = BOARD_VALUES.map((value, type) =>
  type === KING ? 20_000 : value + (HAND_VALUES[type & 7] ?? 0)
)
export const PROMOTION_GAIN = BOARD_VALUES.map((value, type) =>
  type < KING && type !== 5 && type > 0 ? BOARD_VALUES[type + 8] - value : 0
)
export const isMajor = (type: number): boolean => type === BISHOP || type === 7
```

## `frontend/src/domain/cpu/deep/search.ts`

```ts
/**
 * 深く読む探索。同じ局面を 2 度読まない表と、見込みの薄い手を浅く読む工夫で、遠くまで読む。
 * 読み方の説明は docs/cpu-player.md。返す形は ../search.ts の search と同じ
 */
import { applyCommand, listLegalMoves, sameCommand } from '../legalMoves'
import {
  LimitReached,
  MATE_SCORE,
  TIME_CHECK_INTERVAL,
  repetitionScore,
  type Past,
  type SearchLimits,
  type SearchResult
} from '../search'
import type { Position } from '../../shogi/types'
import {
  CELLS,
  DIRECTIONS,
  DeepBoard,
  KNIGHT,
  SLIDES,
  STEPS,
  dropOf,
  encodeCommand,
  fromOf,
  isPromotion,
  toOf
} from './board'
import { EXCHANGE, PROMOTION_GAIN, evaluateDeep } from './evaluate'

const MAX_PLY = 64
/** 1 局面の手の数の上限（593）より大きい数 */
const MOVES_PER_PLY = 600
const moveBuffer = new Int32Array((MAX_PLY + 2) * MOVES_PER_PLY)
const orderBuffer = new Int32Array((MAX_PLY + 2) * MOVES_PER_PLY)

/** 読んだ局面の表 */
const TABLE_SIZE = 1 << 19
const tableHigh = new Int32Array(TABLE_SIZE)
const tableMove = new Int32Array(TABLE_SIZE)
const tableScore = new Int32Array(TABLE_SIZE)
const tableDepth = new Int8Array(TABLE_SIZE)
const tableKind = new Uint8Array(TABLE_SIZE)
const EXACT = 1
const LOWER = 2
const UPPER = 3

/** 王手をかけ続けて千日手になる側の点。詰みとは区別する */
const PERPETUAL = 30_000
/** これまでの対局で、同じ局面を探す手数 */
const MAX_HISTORY = 64

const REDUCTIONS = Array.from({ length: 64 }, (_, depth) =>
  Array.from({ length: 64 }, (_, index) =>
    depth && index ? Math.trunc(0.6 + (Math.log(depth) * Math.log(index)) / 2) : 0
  )
)

/** 静かな手を試す順の点を覚える表。駒と先のマスで引く */
const history = new Int32Array(33 * CELLS)
const HISTORY_LIMIT = 1 << 14

const own: number[] = []
const other: number[] = []

/** move で始まる取り合いの損得。取り返しは、いつやめてもよい */
function exchangeGain(board: DeepBoard, move: number): number {
  const { cells, turn } = board
  const to = toOf(move)
  const from = fromOf(move)
  const drop = dropOf(move)
  const target = Math.abs(cells[to])
  let mover = drop || Math.abs(cells[from])
  let gain = target ? EXCHANGE[target] : 0
  if (isPromotion(move)) {
    gain += PROMOTION_GAIN[mover]
    mover += 8
  }
  collectAttackers(board, to, from)
  const mine = turn === 1 ? own : other
  const theirs = turn === 1 ? other : own
  mine.sort((a, b) => EXCHANGE[a] - EXCHANGE[b])
  theirs.sort((a, b) => EXCHANGE[a] - EXCHANGE[b])
  return gain - recapture(theirs, 0, mine, 0, EXCHANGE[mover])
}

/** 取れば value を得る側の、得の大きさ（取らなければ 0） */
function recapture(
  side: readonly number[],
  i: number,
  rival: readonly number[],
  j: number,
  value: number
): number {
  if (i >= side.length) return 0
  return Math.max(0, value - recapture(rival, j, side, i + 1, EXCHANGE[side[i]]))
}

/** sq に利く駒を、先手は own、後手は other に集める。後ろから利く飛び道具も入れる */
function collectAttackers({ cells }: DeepBoard, sq: number, except: number): void {
  own.length = 0
  other.length = 0
  for (let d = 0; d < 8; d += 1) {
    const step = DIRECTIONS[d]
    const back = 1 << (7 - d)
    let at = sq + step
    let near = true
    while (cells[at] !== 99) {
      const code = cells[at]
      if (code !== 0 && at !== except) {
        const reach = near ? STEPS[code + 16] | SLIDES[code + 16] : SLIDES[code + 16]
        if (!(reach & back)) break
        if (code > 0) own.push(code)
        else other.push(-code)
      }
      near = false
      at += step
    }
  }
  for (const side of [1, -1]) {
    const behind = sq + 22 * side
    for (const at of [behind - 1, behind + 1]) {
      if (at !== except && cells[at] === KNIGHT * side) (side === 1 ? own : other).push(KNIGHT)
    }
  }
}

export function searchDeep(position: Position, limits: SearchLimits, past?: Past): SearchResult {
  const margin = limits.margin ?? 0
  const board = new DeepBoard(position)
  let nodes = 0
  let isLate = false
  let canStop = false
  let maxDepth = 1
  const killers = new Int32Array((MAX_PLY + 2) * 2)
  tableKind.fill(0)
  history.fill(0)

  /** 対局の始めから、いま読んでいる局面までの、見分ける値と王手の有無。偶数番目と奇数番目で手番が違う */
  const lows: number[] = []
  const highs: number[] = []
  const checks: boolean[] = []
  if (past) {
    const replay = new DeepBoard(position)
    for (const entry of past.kifu.slice(-MAX_HISTORY).reverse()) {
      replay.takeBack(entry.move)
      lows.unshift(replay.low)
      highs.unshift(replay.high)
      checks.unshift(replay.isChecked(replay.turn))
    }
  }
  const rootIndex = lows.length

  function countNode(): void {
    nodes += 1
    if (nodes % TIME_CHECK_INTERVAL === 1 && limits.isTimeUp?.()) isLate = true
    if (canStop && (isLate || nodes > (limits.maxNodes ?? Infinity))) throw new LimitReached()
  }

  /** 同じ局面に戻ったときの、手番側の点。戻っていなければ null */
  function cycleScore(index: number, inCheck: boolean): number | null {
    let mine = true
    let theirs = inCheck
    for (let i = index - 2; i >= 0; i -= 2) {
      mine = mine && checks[i + 1]
      if (i + 2 !== index) theirs = theirs && checks[i + 2]
      if (lows[i] !== board.low || highs[i] !== board.high) continue
      if (theirs && !mine) return PERPETUAL
      if (mine && !theirs) return -PERPETUAL
      return 0
    }
    return null
  }

  function remember(ply: number, inCheck: boolean): void {
    lows[rootIndex + ply] = board.low
    highs[rootIndex + ply] = board.high
    checks[rootIndex + ply] = inCheck
  }

  /** 点の高い手を start の位置へ持ってくる */
  function selectBest(start: number, end: number): number {
    let best = start
    for (let i = start + 1; i < end; i += 1) if (orderBuffer[i] > orderBuffer[best]) best = i
    const move = moveBuffer[best]
    moveBuffer[best] = moveBuffer[start]
    moveBuffer[start] = move
    const order = orderBuffer[best]
    orderBuffer[best] = orderBuffer[start]
    orderBuffer[start] = order
    return move
  }

  const historyKey = (move: number): number =>
    ((dropOf(move) || Math.abs(board.cells[fromOf(move)])) * board.turn + 16) * CELLS + toOf(move)

  /** 駒の取り合いが終わるまで読む */
  function quiesce(alphaStart: number, beta: number, ply: number, inCheck: boolean): number {
    countNode()
    if (ply >= MAX_PLY) return evaluateDeep(board)
    let alpha = alphaStart
    let best = -(MATE_SCORE - ply)
    let stand = 0
    if (!inCheck) {
      stand = evaluateDeep(board)
      if (stand >= beta) return stand
      best = stand
      if (stand > alpha) alpha = stand
    }
    const start = ply * MOVES_PER_PLY
    const end = board.generate(moveBuffer, start, inCheck ? 'useful' : 'captures')
    for (let i = start; i < end; i += 1) {
      const move = moveBuffer[i]
      const target = Math.abs(board.cells[toOf(move)])
      const mover = Math.abs(board.cells[fromOf(move)])
      orderBuffer[i] = target
        ? EXCHANGE[target] * 8 - EXCHANGE[mover] / 8
        : isPromotion(move)
          ? PROMOTION_GAIN[mover]
          : inCheck
            ? history[historyKey(move)] - 100_000
            : 0
    }
    for (let i = start; i < end; i += 1) {
      const move = selectBest(i, end)
      if (!inCheck) {
        const gain =
          EXCHANGE[Math.abs(board.cells[toOf(move)])] +
          (isPromotion(move) ? PROMOTION_GAIN[Math.abs(board.cells[fromOf(move)])] : 0)
        // 取っても届かない手と、取り返されて損をする手は読まない
        if (stand + gain + 150 <= alpha) continue
        if (exchangeGain(board, move) < 0) continue
      }
      const check = board.givesCheck(move)
      board.make(move)
      if (board.wasIllegal(move, moveBuffer, (ply + 1) * MOVES_PER_PLY)) {
        board.unmake(move)
        continue
      }
      const score = -quiesce(-beta, -alpha, ply + 1, check)
      board.unmake(move)
      if (score > best) {
        best = score
        if (score > alpha) alpha = score
        if (alpha >= beta) break
      }
    }
    return best
  }

  function negamax(
    depth: number,
    alphaStart: number,
    betaStart: number,
    ply: number,
    inCheck: boolean,
    canPass: boolean
  ): number {
    const cycle = cycleScore(rootIndex + ply, inCheck)
    if (cycle !== null) return cycle
    if (depth <= 0) return quiesce(alphaStart, betaStart, ply, inCheck)
    countNode()
    if (ply >= MAX_PLY) return evaluateDeep(board)
    remember(ply, inCheck)
    // すでに見つけた詰みより短くならないなら、読まない
    let alpha = Math.max(alphaStart, -(MATE_SCORE - ply))
    const beta = Math.min(betaStart, MATE_SCORE - ply - 1)
    if (alpha >= beta) return alpha

    const isPv = beta - alpha > 1
    const slot = board.low & (TABLE_SIZE - 1)
    let tableBest = 0
    if (tableKind[slot] && tableHigh[slot] === board.high) {
      tableBest = tableMove[slot]
      if (!isPv && tableDepth[slot] >= depth) {
        let score = tableScore[slot]
        if (score > MATE_SCORE / 2) score -= ply
        else if (score < -MATE_SCORE / 2) score += ply
        const kind = tableKind[slot]
        if (kind === EXACT || (kind === LOWER ? score >= beta : score <= alpha)) return score
      }
    }

    const stand = inCheck ? -Infinity : evaluateDeep(board)
    if (!isPv && !inCheck && Math.abs(beta) < MATE_SCORE / 2) {
      // 十分に勝っているので、浅い読みでは覆らない
      if (depth <= 4 && stand - 130 * depth >= beta) return stand
      // 1 手パスしても勝っているなら、指せばもっとよい
      if (canPass && depth >= 3 && stand >= beta) {
        board.switchTurn()
        const reduced = depth - 3 - Math.trunc(depth / 4)
        const score = -negamax(reduced, -beta, -beta + 1, ply + 1, false, false)
        board.switchTurn()
        if (score >= beta) return score > MATE_SCORE / 2 ? beta : score
      }
    }

    const start = ply * MOVES_PER_PLY
    const end = board.generate(moveBuffer, start, 'useful')
    for (let i = start; i < end; i += 1) {
      const move = moveBuffer[i]
      const target = Math.abs(board.cells[toOf(move)])
      if (move === tableBest) orderBuffer[i] = 1 << 30
      else if (target || isPromotion(move)) {
        const gain = exchangeGain(board, move)
        orderBuffer[i] = gain >= 0 ? 1_000_000 + gain : gain - 100_000
      } else if (move === killers[ply * 2]) orderBuffer[i] = 900_000
      else if (move === killers[ply * 2 + 1]) orderBuffer[i] = 800_000
      else orderBuffer[i] = history[historyKey(move)]
    }

    let best = -Infinity
    let bestMove = 0
    let searched = 0
    for (let i = start; i < end; i += 1) {
      const move = selectBest(i, end)
      const isQuiet = board.cells[toOf(move)] === 0 && !isPromotion(move)
      const check = board.givesCheck(move)
      const canSkip = searched > 0 && !inCheck && !check && best > -MATE_SCORE / 2
      if (canSkip && isQuiet && !isPv && depth <= 4) {
        if (searched >= 6 + depth * depth * 3) continue
        if (stand + 120 + 130 * depth <= alpha) continue
      }
      if (canSkip && depth <= 3 && orderBuffer[i] < -100_000) continue
      // ただで取られる所へ打つ・動かす手は、浅い読みでは試さない
      if (canSkip && isQuiet && depth <= 3 && exchangeGain(board, move) < 0) continue
      const key = historyKey(move)
      board.make(move)
      if (board.wasIllegal(move, moveBuffer, (ply + 1) * MOVES_PER_PLY)) {
        board.unmake(move)
        continue
      }
      searched += 1
      const next = depth - 1 + (check && ply < maxDepth * 2 ? 1 : 0)
      let score: number
      if (searched === 1) {
        score = -negamax(next, -beta, -alpha, ply + 1, check, true)
      } else {
        let reduction = 0
        if (depth >= 3 && searched > 3 && isQuiet && !check) {
          reduction = REDUCTIONS[Math.min(63, depth)][Math.min(63, searched)]
          if (isPv || inCheck) reduction -= 1
          if (orderBuffer[i] >= 800_000 || history[key] > HISTORY_LIMIT / 4) reduction -= 1
          reduction = Math.max(0, Math.min(reduction, next - 1))
        }
        score = -negamax(next - reduction, -alpha - 1, -alpha, ply + 1, check, true)
        if (score > alpha && reduction > 0) {
          score = -negamax(next, -alpha - 1, -alpha, ply + 1, check, true)
        }
        if (score > alpha && score < beta) {
          score = -negamax(next, -beta, -alpha, ply + 1, check, true)
        }
      }
      board.unmake(move)
      if (score > best) {
        best = score
        bestMove = move
        if (score > alpha) alpha = score
        if (alpha >= beta) {
          if (isQuiet) {
            if (killers[ply * 2] !== move) {
              killers[ply * 2 + 1] = killers[ply * 2]
              killers[ply * 2] = move
            }
            const bonus = Math.min(1200, depth * depth * 16)
            reward(key, bonus)
            for (let j = start; j < i; j += 1) {
              const tried = moveBuffer[j]
              if (board.cells[toOf(tried)] === 0 && !isPromotion(tried)) {
                reward(historyKey(tried), -bonus)
              }
            }
          }
          break
        }
      }
    }
    if (searched === 0) return -(MATE_SCORE - ply)

    tableHigh[slot] = board.high
    tableMove[slot] = bestMove
    tableDepth[slot] = depth
    tableKind[slot] = best >= beta ? LOWER : best > alphaStart ? EXACT : UPPER
    tableScore[slot] =
      best > MATE_SCORE / 2 ? best + ply : best < -MATE_SCORE / 2 ? best - ply : best
    return best
  }

  function reward(key: number, bonus: number): void {
    history[key] += bonus - Math.trunc((history[key] * Math.abs(bonus)) / HISTORY_LIMIT)
  }

  interface Root {
    readonly command: SearchResult['candidates'][number]['command']
    readonly move: number
    readonly check: boolean
    readonly fixed: number | null
    score: number
  }
  const roots: Root[] = listLegalMoves(position)
    .filter((command) => !limits.exclude?.some((excluded) => sameCommand(excluded, command)))
    .map((command) => {
      const move = encodeCommand(command)
      return {
        command,
        move,
        check: board.givesCheck(move),
        fixed: past
          ? repetitionScore(applyCommand(position, command), command, position, past)
          : null,
        score: exchangeGain(board, move)
      }
    })
    .sort((a, b) => b.score - a.score)
  if (roots.length === 0) return { candidates: [], depth: 0, nodes }

  remember(0, board.isChecked(board.turn))
  let finished = 0
  /** 読み終えた手。深さの途中でやめたときも、先頭の手を読み終えていれば使う */
  let ranked: Root[] = roots
  let reading: Root[] = []
  try {
    for (let depth = 1; depth <= Math.min(limits.depth, MAX_PLY - 8); depth += 1) {
      maxDepth = depth
      reading = []
      let best = -Infinity
      for (const [index, root] of ranked.entries()) {
        const alpha = Math.max(-MATE_SCORE, best - margin - 1)
        let score = root.fixed
        if (score === null) {
          board.make(root.move)
          const next = depth - 1
          const read = (d: number, high: number) => -negamax(d, -high, -alpha, 1, root.check, true)
          if (index === 0) score = read(next, MATE_SCORE)
          else {
            const isQuiet = dropOf(root.move) !== 0 || root.score < best - 200
            const reduction = index > 6 && depth >= 4 && isQuiet && !root.check ? 1 : 0
            score = read(next - reduction, alpha + 1)
            if (score > alpha) score = read(next, MATE_SCORE)
          }
          board.unmake(root.move)
        }
        best = Math.max(best, score)
        reading.push({ ...root, score })
      }
      ranked = [...reading].sort((a, b) => b.score - a.score)
      finished = depth
      canStop = true
      // 詰みが見つかったら、それ以上深く読んでも結果は変わらない
      if (isLate || Math.abs(best) > MATE_SCORE / 2) break
    }
  } catch (error) {
    if (!(error instanceof LimitReached)) throw error
    if (reading.length > 0) ranked = [...reading].sort((a, b) => b.score - a.score)
  }
  return {
    candidates: ranked
      .filter(({ score }) => score >= ranked[0].score - margin)
      .map(({ command, score }) => ({ command, score })),
    depth: finished,
    nodes
  }
}
```

## `frontend/src/domain/cpu/deep/mate.ts`

```ts
/** 速い盤で、王手の連続で詰ませられるかを調べる。返す形と意味は ../mate.ts の findMate と同じ */
import type { MoveCommand } from '../../shogi/moveCommand'
import type { Position } from '../../shogi/types'
import type { MateLimits, MateResult } from '../mate'
import { TIME_CHECK_INTERVAL } from '../search'
import { DeepBoard, decodeMove, encodeCommand } from './board'

const MAX_PLY = 32
const MOVES_PER_PLY = 600
const buffer = new Int32Array((MAX_PLY + 2) * MOVES_PER_PLY)

export function findMateDeep(
  position: Position,
  { plies, maxNodes, isTimeUp }: MateLimits,
  hint?: MoveCommand
): MateResult {
  const board = new DeepBoard(position)
  let nodes = 0
  let exceeded = false
  /** rest 手以内には詰まないと分かった、受ける側の局面 */
  const safe = new Map<string, number>()

  /** 攻める側の番で、rest 手以内に詰む手順。なければ null */
  function attack(rest: number, ply: number): number[] | null {
    const start = ply * MOVES_PER_PLY
    const end = board.generate(buffer, start, 'all')
    for (let i = start; i < end; i += 1) {
      const move = buffer[i]
      if (!board.givesCheck(move)) continue
      board.make(move)
      const line = board.wasIllegal(move, buffer, (ply + 1) * MOVES_PER_PLY)
        ? null
        : defend(rest - 1, ply + 1)
      board.unmake(move)
      if (exceeded) return null
      if (line) return [move, ...line]
    }
    return null
  }

  /** 王手された側の番で、どう受けても rest 手以内に詰むなら、いちばん長い手順。逃れられれば null */
  function defend(rest: number, ply: number): number[] | null {
    nodes += 1
    if (nodes > maxNodes || (nodes % TIME_CHECK_INTERVAL === 1 && isTimeUp?.())) {
      exceeded = true
      return null
    }
    const key = `${board.low},${board.high}`
    if ((safe.get(key) ?? -1) >= rest) return null
    const start = ply * MOVES_PER_PLY
    const end = board.generate(buffer, start, 'all')
    let longest: number[] = []
    for (let i = start; i < end; i += 1) {
      const move = buffer[i]
      board.make(move)
      if (board.wasIllegal(move, buffer, (ply + 1) * MOVES_PER_PLY)) {
        board.unmake(move)
        continue
      }
      const line = rest === 0 ? null : attack(rest - 1, ply + 1)
      board.unmake(move)
      if (exceeded) return null
      if (!line) {
        safe.set(key, rest)
        return null
      }
      if (line.length + 1 > longest.length) longest = [move, ...line]
    }
    return longest
  }

  const found = (moves: readonly number[]): MateResult => ({
    kind: 'mate',
    line: moves.map(decodeMove),
    nodes
  })

  if (hint) {
    const move = encodeCommand(hint)
    const end = board.generate(buffer, 0, 'all')
    if (buffer.subarray(0, end).includes(move) && board.givesCheck(move)) {
      board.make(move)
      const line = board.wasIllegal(move, buffer, MOVES_PER_PLY) ? null : defend(plies - 1, 1)
      board.unmake(move)
      if (exceeded) return { kind: 'unknown', nodes }
      if (line) return found([move, ...line])
    }
  }
  // 1 手、3 手…と延ばすので、最初に見つかる詰みがいちばん短い
  for (let rest = 1; rest <= Math.min(plies, MAX_PLY - 1); rest += 2) {
    const line = attack(rest, 0)
    if (exceeded) return { kind: 'unknown', nodes }
    if (line) return found(line)
  }
  return { kind: 'none', nodes }
}
```

## `frontend/src/application/cpuTurnTime.ts`

```ts
/** CPU が 1 手に使う時間の決まり。考え方の説明は docs/cpu-player.md */
import type { PlayerClockLimit, TimeControl } from '../domain/clock/types'
import type { CpuLevel } from '../domain/cpu/levels'

/** CPU がすぐに指すと、どの駒が動いたか分かりにくいので、指すまでに最低これだけ待つ */
export const CPU_MIN_WAIT_MS = 700

/** この段階から上は、時間切れで負けないように、考えるのを途中で切り上げる */
const FIRST_CAREFUL_LEVEL = 7
/** この段階から上は、時間に余裕があれば、難しい局面で長く考える */
const FIRST_LONG_THINKING_LEVEL = 9

/** 残り時間は秒に切り上げた値なので、その 1 秒と、思考の受け渡しや描画の遅れの分 */
const MARGIN_MS = 1500
/** 相手を待たせすぎないための、1 手の上限 */
const MAX_THINK_MS = 10_000
const MIN_THINK_MS = 50
/** 持ち時間は、残りのこの分の 1 ずつ使う。残りが減るほど早く指す */
const MAIN_TIME_SHARE = 20
/** 秒読みがない切れ負けでは、長い対局でも使い切らないように、少しずつ使う */
const SUDDEN_DEATH_SHARE = 50
/** これだけ使えるなら、長く考える */
const LONG_THINKING_MS = 3000

export interface CpuTurnTime {
  /** 指すまでに最低これだけ待つ */
  readonly waitMs: number
  /** 考え始めてからこれだけたったら、読むのをやめて指す。省略すると、最後まで読む */
  readonly stopAfterMs?: number
  /** 難しい局面で長く考えてよいか */
  readonly thinksLonger: boolean
}

/**
 * 手番の始めに、この手に使う時間を決める。
 * @param limit CPU の残り時間。時間制限がなければ null
 */
export function cpuTurnTime(
  level: CpuLevel,
  limit: PlayerClockLimit | null,
  counting?: TimeControl['counting']
): CpuTurnTime {
  if (!limit) return { waitMs: CPU_MIN_WAIT_MS, thinksLonger: false }
  const mainMs = limit.mainLeft * 1000
  // 考慮時間は、遅れたときの備えに残し、使うつもりの時間には入れない
  const byoyomiMs = (limit.byoyomiLeft ?? 0) * 1000
  const usable = mainMs + byoyomiMs - MARGIN_MS
  // 秒読みの中と、1 分未満が減らないストップウォッチ方式では、使っても残りが減らない
  const isFree = mainMs === 0 || counting === 'stopwatch'
  const share = isFree
    ? usable
    : byoyomiMs > 0
      ? mainMs / MAIN_TIME_SHARE + byoyomiMs / 2
      : usable / SUDDEN_DEATH_SHARE
  const budget = Math.max(MIN_THINK_MS, Math.min(MAX_THINK_MS, usable, share))
  return {
    waitMs: Math.min(CPU_MIN_WAIT_MS, budget),
    ...(level >= FIRST_CAREFUL_LEVEL && { stopAfterMs: budget }),
    thinksLonger: level >= FIRST_LONG_THINKING_LEVEL && budget >= LONG_THINKING_MS
  }
}
```
