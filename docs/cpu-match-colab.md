# CPU どうしの対局を Google Colab で測る

難易度の段階の差（[cpu-player.md](cpu-player.md)）を、手元の PC に負荷をかけずに測るための手順。

- ノートブック: [`notebooks/cpu-match.ipynb`](../notebooks/cpu-match.ipynb)
- 対局を並列に動かすプログラム: `frontend/scripts/cpu/match-parallel.ts`

強さは読む局面の数で区切っているので、どのコンピューターで動かしても勝率の意味は変わらない。**1 手にかかる時間は変わる**ので、`docs/cpu-player.md` に書く時間は手元で測る（`scripts/cpu/speed.ts`）。

## 動かし方
1. Colab の「ノートブックを開く」→ GitHub で `takashi-otomo/simple_shogi` の `notebooks/cpu-match.ipynb` を開く
2. ランタイムのタイプは CPU にする。GPU は使わない。ハイメモリを選べるなら、コア数が増えるかを 2 番のセルの表示で確かめる
3. 最初のセルで、対局させる組にチェックを付け、局数（偶数）を入れる。「すべてのセルを実行」を押す
4. Google ドライブの使用を許可する。人の操作はここまで

結果・途中の表示（`log-s1.txt`）・勝率のまとめ（`summary-s1.json`）は、Google ドライブの `cpu-match/<プログラムの番号>` に残る。終わるとランタイムを自動で止める。途中で切れたら、もう一度すべてのセルを実行すると続きから進む。失敗して止まったときは、原因を見られるようにランタイムを残すので、自分で止める。

**ブラウザや PC を閉じても続くのは、バックグラウンド実行に対応したプランだけ。** 対応していないプランでは、タブを開いたままにする。

## CLI で短く試す
公式の [google-colab-cli](https://github.com/googlecolab/google-colab-cli) でも動く。ただし **接続を保つ信号を手元の PC から送り続ける**ので、PC を閉じると切れるおそれがあり、放置する測定には使わない。Google ドライブの許可もできないので、`SAVE_TO_DRIVE = False` にした複製を使う。

```sh
colab new -s shogi-cpu
colab exec -s shogi-cpu -f <複製したノートブック> --timeout 3600
colab download -s shogi-cpu /content/cpu-match/<プログラムの番号>/summary-s1.json summary.json
colab stop -s shogi-cpu   # 必ず止める
```

## 結果の見方
- 誤差は 95% の幅。隣の段階に 60% 以上勝つことを目安にしている
- 結果は、思考と対局のプログラムの中身から作った番号ごとに分けて保存する。ノートブックや文書を直しただけでは変わらない。段階の設定が変わった結果は使い回さない
- 局数を増やすときは、`SEED` をそのままにして局数を増やす。前の対局を含めて足りない分だけ指す。別の対局で確かめ直すときは `SEED` を変える

## 速さの目安（2026-12-26、標準の CPU ランタイムで各 4 局）
コア数は 2（AMD EPYC 7B12）。1 局にかかった時間を、手元の Mac（M3 Pro、1 コア）と比べた。

| 組 | Mac | Colab |
|---|---|---|
| 8 対 7 | 6.7 秒 | 34 秒 |
| 9 対 8 | 20 秒 | 59 秒 |
| 10 対 9 | 78 秒 | 約 96 秒 |

4 局だけなので、対局の長さによるばらつきが大きい。2 局を同時に進められるので、段階の高い組なら全体の時間は Mac の 1 コアと同じくらいになる見込み。
