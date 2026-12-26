# CPU どうしの対局を Google Colab で測る

難易度の段階の差（[cpu-player.md](cpu-player.md)）を、手元の PC に負荷をかけずに測るための手順。

- ノートブック: [`notebooks/cpu-match.ipynb`](../notebooks/cpu-match.ipynb)
- 対局を並列に動かすプログラム: `frontend/scripts/cpu/match-parallel.ts`

強さは読む局面の数で区切っているので、どのコンピューターで動かしても勝率の意味は変わらない。**1 手にかかる時間は変わる**ので、`docs/cpu-player.md` に書く時間は手元で測る（`scripts/cpu/speed.ts`）。

## ブラウザで動かす
1. Colab の「ノートブックを開く」→ GitHub で `takashi-otomo/simple_shogi` の `notebooks/cpu-match.ipynb` を開く
2. ランタイムのタイプは CPU にする。GPU は使わない
3. 最初のセルで組み合わせと局数を決め、上から順に実行する
4. 勝率の表が出たら、「ランタイムを接続解除して削除」で止める。止めるまでコンピュートユニットを使う

長い測定では `SAVE_TO_DRIVE` を選ぶ。ランタイムが消えても結果が Google ドライブに残り、もう一度動かすと続きから進む。

## CLI で動かす
公式の [google-colab-cli](https://github.com/googlecolab/google-colab-cli) を使う。`SAVE_TO_DRIVE` は人の操作が要るので使えない。

```sh
colab new -s shogi-cpu
colab exec -s shogi-cpu -f notebooks/cpu-match.ipynb --timeout 36000
colab download -s shogi-cpu /content/cpu-match/<コミット>/summary-s1.json summary.json
colab stop -s shogi-cpu   # 必ず止める
```

## 結果の見方
- 誤差は 95% の幅。隣の段階に 60% 以上勝つことを目安にしている
- 結果はコミットごとに分けて保存する。段階の設定が変わった結果は使い回さない
- 局数を増やすときは、`SEED` をそのままにして `PAIRS` を増やす。前の対局を含めて足りない分だけ指す。別の対局で確かめ直すときは `SEED` を変える

## 速さの目安（2026-12-26、標準の CPU ランタイムで各 4 局）
コア数は 2（AMD EPYC 7B12）。1 局にかかった時間を、手元の Mac（M3 Pro、1 コア）と比べた。

| 組 | Mac | Colab |
|---|---|---|
| 8 対 7 | 6.7 秒 | 34 秒 |
| 9 対 8 | 20 秒 | 59 秒 |
| 10 対 9 | 78 秒 | 約 96 秒 |

4 局だけなので、対局の長さによるばらつきが大きい。2 局を同時に進められるので、段階の高い組なら全体の時間は Mac の 1 コアと同じくらいになる見込み。
