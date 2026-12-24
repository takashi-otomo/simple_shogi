# 詰将棋の問題の検証（図解）

詰将棋の 210 問（#168）を、Rust と C++ のプログラムとアプリのテストで、どう確かめたかの説明です。
作り方と条件の一覧は [`tsume-composition.md`](tsume-composition.md)、プログラムの使い方は [`scripts/tsume-gen/README.md`](../scripts/tsume-gen/README.md) にあります。

![検証の 3 つの層。Rust は手数・正解が 1 つ・駒余り・2 通りの余詰・不要な駒、C++ は手数・正解が 1 つ・駒余り・手数の制限なしの余詰、アプリは手順・別解・3 手詰の余詰・似た問題を調べる](images/tsume-verification/overview.svg)

- 「ほかの王手」は、正解の手順で攻方の番になるすべての局面の、正解以外の王手の合計。
- **C++ の再検査は、Rust の検査の一部だけ。** 全幅の探索による余詰と、不要な駒は、C++ では調べていない。
- リポジトリにあるのは Rust 版だけ。C++ 版のソースは [#168 のコメント](https://github.com/takashi-otomo/simple_shogi/issues/168#issuecomment-8011797111)にある。

## 1. 問題ができるまで

```mermaid
flowchart LR
  subgraph G["探す（gen）"]
    A["図を少し変える"] --> B["速い検査"]
    B -- "通る" --> C["不要な駒を外す"]
    C -- "次の出発点" --> A
    B -- "通らない" --> A
  end
  subgraph S["選ぶ（select）"]
    D["点数の順に並べる"] --> E["同じ・似た問題を除く"]
    E --> F["厳密な検査"]
  end
  subgraph V["載せる"]
    H["C++ 版で再検査"] --> I["export で書き出す"]
    I --> J["アプリのテスト"]
  end
  G -- "候補" --> S -- "210 問" --> V
```

はじめの出発点は、既存の問題と無作為な局面です。候補探しでは、速さのために調べる量を小さくしています。そのため、選ぶときに量を増やして、はじめから検査し直します。

## 2. 詰みを調べ切る

詰将棋の探索では、攻方の番と玉方の番で確かめることが違います。3 手詰の `three-move-02` で見ると、次のようになります。

![three-move-02 の探索の木。攻方の王手 9 通りのうち詰むのは２一銀打だけ。玉方の応手 3 通りのどれにも、詰ます手が 1 つだけある](images/tsume-verification/proof-tree.svg)

13 手詰でも考え方は同じで、枝が増えるだけです。

## 3. 厳密な検査の流れ

`src/lib.rs` の `strict` が、1 問ごとに次の順で調べます。

```mermaid
flowchart TD
  S["問題の図"] --> A
  subgraph Q["7 つの検査"]
    A["正しい図か（二歩・行き所のない駒・初めから王手がない）"]
    A --> B["15 手以内に詰むか（1 手、3 手、5 手…と延ばす）"]
    B --> C["手順のどの局面でも、その手数で詰ます手は 1 つだけか"]
    C --> D["最後に攻方の駒が余らないか"]
    D --> E["ほかの王手では詰まないか ① df-pn、手数の制限なし"]
    E --> F["ほかの王手では詰まないか ② 全幅、残り + 4 手まで"]
    F --> G["どの駒を外しても、同じ手順の問題にはならないか"]
  end
  G -- "すべて「はい」" --> OK(["合格"])
  Q -. "1 つでも「いいえ」か「分からない」" .-> NG(["捨てる"])
```

1 問にかかった時間は、いまの 210 問では次のとおりです（Apple M3 Pro、1 スレッド）。

| 手数 | 1 | 3 | 5 | 7 | 9 | 11 | 13 |
|---|---|---|---|---|---|---|---|
| ほかの王手（1 問の平均） | 4.3 | 11.2 | 15.6 | 21.0 | 22.1 | 24.3 | 26.7 |
| 時間の中央値（ミリ秒） | 4 | 12 | 41 | 46 | 43 | 79 | 98 |
| 時間の最大（ミリ秒） | 42 | 287 | 370 | 781 | 298 | 691 | 2,447 |

## 4. 余詰を 2 通りで探す

余詰は、正解と違う攻め方でも詰んでしまうことです。1 つの方法では弱みが残るので、2 通りで調べます。

![df-pn は手数の制限なしで有望な枝から深く調べ、全幅の探索は残りの手数 + 4 手までのすべての枝を調べる](images/tsume-verification/two-searches.svg)

図の木は考え方を示すもので、実際の枝の数ではありません。

2 通りとも通っても、**「残り + 4 手」より長い余詰を df-pn が見落としている可能性は、理屈の上では残ります**。

## 5. 同じ問題・似た問題を除く

![左右の反転と平行移動は同じ問題、駒を 1 枚替えただけの 1 手詰は似た問題として除く](images/tsume-verification/same-problem.svg)

持ち駒は省いています。

## 6. Rust と C++

![C++ は約 1.3 倍速い。800 局面のうち 797 件が一致し、3 件は片方の打ち切り、食い違いは 0 件。安全性は Rust が上](images/tsume-verification/rust-vs-cpp.svg)

測った環境と条件は [#168 の比較のコメント](https://github.com/takashi-otomo/simple_shogi/issues/168#issuecomment-7997559040)にあります。

### 役割の分担

```mermaid
sequenceDiagram
  participant R as Rust
  participant C as C++
  participant T as アプリ（TypeScript）
  R->>R: 210 問を選び、厳密に検査
  R->>C: 210 問の図
  C->>C: 手数・正解・駒余り・余詰（df-pn）を調べ直す
  C-->>R: 合格 210、手順もすべて一致
  R->>T: 5,730 局面の指し手の一覧
  T->>T: 対局と同じルールで一覧を作り、比べる
  T-->>R: 23,885 手で違い 0 件
```

C++ 版は同じ考え方の探索なので、**考え方そのものの誤りは見つけられません**。将棋のルールの誤りは、別に作られたアプリとの照合で確かめました。

## 7. 実際に見つかった誤り

いちばん危なかったのは、言語の違いではなく、**調べ切れなかったときの扱い**でした。調べる量には上限があり、届くと探索を打ち切ります。

```mermaid
flowchart LR
  Q["駒を 1 枚外して検査"] --> T["前の問題の記憶が残り、<br/>上限に届いて打ち切り"]
  T --> O["直す前:<br/>同じ問題にならなかった、とみなす"] --> P["不要な駒のある問題が合格"]
  T --> N["直した後:<br/>分からない、とみなす"] --> R["捨てる"]
```

直したことは 2 つです。

1. 問題ごとに、探索の記憶を空にする。
2. 打ち切ったときは「分からない」とし、条件を満たさないとみなして捨てる。

C++ 版でも、同じ記憶の使い回しで 2 問を誤って不合格にしていました。記憶を空にすると、210 問すべてが合格しました。

## 8. コードの場所

| 調べること | Rust（`scripts/tsume-gen/src/lib.rs`） | アプリ（`frontend/src/`） |
|---|---|---|
| 王手と応手の一覧 | `checks`・`evasions` | `domain/shogi/rules.ts` |
| 手数を区切った全幅の探索 | `Solver::att`・`Solver::def` | `domain/tsume/threeMoveProblems.test.ts`（3 手詰だけ） |
| 手数の制限なしの探索（df-pn） | `Solver::prove` | なし |
| 正解が 1 つ・駒余り | `line`・`validate` | `domain/tsume/composedProblems.test.ts` |
| すべての条件 | `strict` | なし |
| 同じ問題・似た問題 | `canonical`・`families` | `domain/tsume/composedProblems.test.ts` |

## 9. 検証で分からないこと

- 既存の作品と同じ図がないか（照合していない）。
- 問題が面白いか（人が解いて確かめていない）。
- 「残り + 4 手」より長い余詰が、絶対にないこと（4 を参照）。

## 10. 出典

プログラムは、よく知られた手法を使って新しく書いたもので、ほかのプログラムのコードは写していません。ただし、**書いた時点では手法の一般的な知識をもとにし、原典は後から確認しました**（2026-12-24。確認したのは書誌と要旨までで、論文と細部まで同じ作りかは照合していない）。

### 出典のある手法

| 使った所 | 手法 | 出典 |
|---|---|---|
| 余詰の検査 ① | 証明数と反証数を使い、有望な枝から調べる（証明数探索） | Allis ほか、1994 年 [A] |
| 余詰の検査 ① | それを深さ優先で行う df-pn。詰将棋を解くために使われた | 長井・今井、2002 年 [B] |
| ① の弱み | 同じ局面でも、そこまでの手順によって答えが変わりうる問題（GHI 問題）。[C] は解決法も示すが、**このプログラムには入れていない**。代わりに ② でも調べる | 岸本・Müller、2004 年 [C] |
| 局面の記憶 | 駒とマスごとの乱数を組み合わせて、局面の鍵を作る | Zobrist、1970 年 [D] |
| 乱数 | SplitMix と呼ばれる乱数の作り方 | Steele ほか、2014 年 [E] |
| 候補の探し方 | 無作為な配置から駒を減らす（野下）、詰み上がりから手を戻す（広瀬ら） | [`tsume-composition.md`](tsume-composition.md#出典) の [9]・[6] |
| 詰将棋の条件 | 余詰・不詰・駒余り・不要な駒 | 同じ文書の [1]〜[5] |

### この開発で決めたこと（出典なし）

- 余詰の検査 ② の「残り + 4 手」。広瀬らは n 手詰を n + 2 手まで調べたうえで、さらに深く調べると余詰が見つかったと報告している（`tsume-composition.md` の [6]）。それより深くしたが、4 という数に根拠となる研究はない。
- 調べ切れなかった問題を捨てること、調べる量の上限。
- 「似た問題」の基準（5 手の動き、駒 1 枚分の違い）。
- 候補に付ける点数と、図を少しずつ変えて長い問題を探す進め方の細部。

### 文献

- [A] [L. V. Allis, M. van der Meulen, H. J. van den Herik, "Proof-Number Search", Artificial Intelligence 66(1), pp. 91–124, 1994](https://dblp.org/rec/journals/ai/AllisMH94)
- [B] [長井歩・今井浩「df-pn アルゴリズムの詰将棋を解くプログラムへの応用」情報処理学会論文誌 43 巻 6 号、1769〜1777 ページ、2002 年](https://ipsj.ixsq.nii.ac.jp/records/11597)
- [C] [A. Kishimoto, M. Müller, "A General Solution to the Graph History Interaction Problem", AAAI 2004, pp. 644–649](https://cdn.aaai.org/AAAI/2004/AAAI04-102.pdf)
- [D] [A. L. Zobrist, "A New Hashing Method With Application for Game Playing", ウィスコンシン大学 Technical Report 88, 1970](https://research.cs.wisc.edu/techreports/viewreport.php?report=88)
- [E] [G. L. Steele Jr., D. Lea, C. H. Flood, "Fast Splittable Pseudorandom Number Generators", OOPSLA 2014, pp. 453–472](https://2014.splashcon.org/details/oopsla2014/48/Fast-Splittable-Pseudorandom-Number-Generators)
