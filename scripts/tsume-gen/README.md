# 詰将棋の問題を探すプログラム

`frontend/src/domain/tsume/composedProblems.ts` の 210 問（#168）を作った Rust のプログラム。問題を増やすときだけ手元で使う。アプリのビルドと CI では使わない。
条件と考え方は [`docs/tsume-composition.md`](../../docs/tsume-composition.md)、難易度の決まりは [`docs/tsume-difficulty.md`](../../docs/tsume-difficulty.md)。

| プログラム | すること |
|---|---|
| `gen` | 既存の問題と無作為な局面から始め、少しずつ変えて候補を探す |
| `select` | 候補に点数を付け、似た問題を除き、厳密な検査を通ったものを手数・難易度ごとに選ぶ |
| `check` | 問題を厳密に検査し、書いてある手順とも同じかを確かめる |
| `export` | 問題の行を `composedProblems.ts` の形にする |
| `refute` | 正解でない王手のそれぞれに、詰まなくなる受けを 1 つ選び、`refutations.ts` の中身の行を書き出す（#193） |
| `theme-gen` | 手筋を決めて、その手筋が入る 2 手前の図を逆算する（#178 の試作） |
| `theme-select` | 手筋の入った候補から、詰み上がりで玉の周りが空いているものを優先して選ぶ |
| `sfen` | 合駒を打つ問題を、`compare/komoring.mjs` に渡す局面にする（#210 の試作） |
| `futile-sample` | 無駄合の扱いで手数が変わる図を集める（`compare/futile.mjs` で別のソフトと比べる） |
| `measure` | 手数ごとに、手筋の数と指標の平均を出す |
| `legal` | アプリと照合するために、王手と応手の一覧を書き出す |

探索の中核は `src/lib.rs`、図の変え方は `src/search.rs`、点数と似た問題の判定は `src/choose.rs`、無駄合の判定は `src/futile.rs`。依存パッケージはない。確認した版は Rust 1.80。

## 問題を増やす手順

![gen・select・check・export・refute の順に問題を増やす](../../docs/images/development/tsume-gen.png)

`scripts/tsume-gen` で動かす。`work/` と `target/` は git の管理外。

```bash
cargo build --release
mkdir -p work
TS=../../frontend/src/domain/tsume/composedProblems.ts

# 1. いまの問題を取り出す（手で選んだ 10 問は data/hand-picked.txt）
sed -nE "s/^    '([^']+)',?$/\1/p" $TS > work/rows.txt
cat data/hand-picked.txt work/rows.txt > work/existing.txt

# 2. 候補を探す: <秒> <スレッド数> <乱数の種> <出力> [最短の手数]。出力には追記する
nice -n 15 target/release/gen 300 2 1 work/cand.txt < work/existing.txt

# 3. 選ぶ。足りない数は標準エラーに出るので、種を変えて 2 からやり直す
nice -n 15 target/release/select work/existing.txt < work/cand.txt > work/new.txt

# 4. 検査し、いまの問題と合わせて書き出す
target/release/check < work/new.txt
cat work/rows.txt work/new.txt | target/release/export $TS > work/composed.ts && cp work/composed.ts $TS
```

5 番目に、間違った王手への受けを書き出す（問題を足す・外す・並べ替えるたびに行う。忘れると `refutation.test.ts` が失敗する）。全問で約 40 秒。

```bash
sed -nE "s/^    '([^']+)',?$/\1/p" $TS > work/rows.txt
OUT=../../frontend/src/domain/tsume/refutations.ts
{ sed '/^export/q' $OUT; { cat data/hand-picked.txt work/rows.txt | target/release/refute | sed 's/$/,/'; }; echo '}'; } > work/refutations.ts && cp work/refutations.ts $OUT
docker exec shogi-frontend npx prettier --write src/domain/tsume/refutations.ts
```

- 選ぶ数は `src/bin/select.rs` の `quota`（手数ごとの、難易度別の数）で決める。**いまの値は 210 問を作ったときのもの**なので、足したい数に変えてから使う。
- 長い手数の候補は少ない。`gen` の最後に `9` のように最短の手数を付けると、長い問題だけを探す。
- スレッド数を増やすと速いが、PC の負荷も上がる。
- 時間で区切って並行に動かすので、同じ種でも同じ候補になるとは限らない。
- 問題の id は、行の最後の番号で決まる。`export` は、番号のある行をそのまま残し、新しい行に `NEXT_NUMBERS` の続きの番号を付ける。
- 問題を外すときは行を消すだけにする。**番号を付け直したり、外した番号を使い回したりしない**（ブラウザに保存した時間の記録が別の問題に付く）。`NEXT_NUMBERS` も減らさない。
- 手で選んだ 10 問は 1〜5 番（`problems.ts`）。
- 問題の数が変わるので、アプリのテストの問題数と文書も直す。

## 手筋を決めて作る（試作）

結果と限界は [`docs/tsume-composition.md`](../../docs/tsume-composition.md) の「手筋を決めて作る試作」。選んだ 21 問は `data/theme-trial.txt` にあり、アプリには載せていない。

```bash
# 手筋は discovered（開き王手・両王手）、major-lure（大駒捨て）、no-promotion（打ち歩詰を避ける不成）
# <手筋> <秒> <スレッド数> <乱数の種> <出力>。出力は上書きする
nice -n 15 target/release/theme-gen discovered 100 1 1 work/theme.txt < work/existing.txt
target/release/theme-select discovered work/existing.txt 10 < work/theme.txt > work/theme-new.txt
target/release/check < work/theme-new.txt
target/release/measure < work/theme-new.txt
```

別の手筋を続けて選ぶときは、選んだ行を `work/existing.txt` の写しに足してから渡す（足さないと、手筋をまたいで似た問題が残る）。

`no-promotion` は、出発点に `data/theme-trial.txt` を渡さないと、ほとんど見つからない。

## 合駒を打たせる問題を作る（試作）

決まりと結果は [`docs/tsume-composition.md`](../../docs/tsume-composition.md) の「無駄合の決まり」と「合駒を打たせる問題の試作」。選んだ 10 問は `data/interposition-trial.txt` にあり、アプリには載せていない。

```bash
nice -n 15 target/release/theme-gen interposition 55 6 1 work/ip.txt < work/existing.txt
target/release/theme-select interposition work/existing.txt 10 < work/ip.txt > work/ip-new.txt
cut -d';' -f1-5 work/ip-new.txt | target/release/check --interposed

# KomoringHeights との照合（用意のしかたは「別のソフトとの照合」）
target/release/sfen < work/ip-new.txt > work/ip-positions.tsv
node compare/komoring.mjs work/ip-positions.tsv <展開した実行ファイル> work/ip-result.tsv

# 無駄合の除き方の比較
target/release/futile-sample 20 5 > work/futile.tsv
node compare/futile.mjs work/futile.tsv <展開した実行ファイル> work/futile-result.tsv
```

- 1 回で見つかるのは数系統。見つけた問題を `work/existing.txt` の写しに足して渡すと、同じ形を避けて探す。
- `theme-select` は、難易度の後に「無駄合を考えない検査でも同じ手順か」と「同じ長さの別の応手の数」を足して出す。
- `check` に `--interposed` を付けないと、駒を打つ合駒を正解に入れない、いまの問題用の検査になる。

## テスト

```bash
cargo test
cargo clippy --all-targets
target/release/check < work/rows.txt   # 載せている 210 問すべて
```

`src/lib.rs` の指し手の部分を変えたら、アプリとも照合する（Docker の環境を起動しておく）。

```bash
target/release/legal 4 < work/rows.txt | sort -u | awk 'NR%2' > ../../frontend/src/zz-legal.txt
cp compare/legal.test.ts ../../frontend/src/zz-legal.test.ts
docker exec shogi-frontend npx vitest run src/zz-legal.test.ts
rm ../../frontend/src/zz-legal.txt ../../frontend/src/zz-legal.test.ts
```

## 別のソフトとの照合

`check` と同じ考え方の誤りを見つけるため、別の人が作った詰将棋エンジン [KomoringHeights](https://github.com/komori-n/KomoringHeights) に全問を解かせて比べる。問題を足したり差し替えたりしたら、もう一度行う。結果は [`docs/tsume-verification.md`](../../docs/tsume-verification.md) の 7 章。

エンジンは GPLv3 なので、リポジトリには入れない。[配布ページ](https://github.com/komori-n/KomoringHeights/releases)から Linux 用（Apple シリコンの Mac の Docker なら `linux-ARM64`）を取って展開する。確認した版は 2.0.0-rc.4。

```bash
# 1. 全問と、正解以外の王手をした後の局面を、アプリのルールで書き出す
cp compare/sfen.test.ts ../../frontend/src/zz-sfen.test.ts
docker exec shogi-frontend npx vitest run src/zz-sfen.test.ts
mv ../../frontend/zz-sfen.tsv work/positions.tsv && rm ../../frontend/src/zz-sfen.test.ts

# 2. 通信を切ったコンテナで解かせて比べる。違いか時間切れがあれば表示し、終了コード 1
nice -n 10 node compare/komoring.mjs work/positions.tsv <展開した実行ファイル> work/result.tsv
```

正解以外の王手は、アプリが見せる受け（`refutations.ts`）を指した後の局面も詰まないことまで確かめる。全問で約 2 分かかる。

結果の `defense` は、玉方に同じ長さの別の応手があり、そこから先の手順だけが違うもの（誤りではない）。

## 指標を数える

`measure` で、紛れ + 変化・閉塞度・玉の移動・開き王手・捨て駒などを数える。意味・結果・アプリとの照合は [`docs/tsume-metrics.md`](../../docs/tsume-metrics.md)。`--rows` が出す問題ごとの値は、採点が終わるまで採点する人に見せない（#177）。
