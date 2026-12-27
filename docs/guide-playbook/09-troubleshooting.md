# 09 症状から引く索引

うまくいかないとき、症状から原因と対処を探すための索引です。
詳しい経緯（コミット ID、ログ、実測値）は、各行のリンク先の [ハマりどころ](../guide-automation/05-pitfalls.md) にあります。

使い方は次のとおりです。

1. 下の「症状の表」を、困っている場面で探します。
2. 「対処」の欄の指示を試します。
3. 詳しく知りたいときは、右端のリンクを開きます。

表の中の `NOISE_PIXELS`、`CHANNEL_TOLERANCE` などの値は、いまのコードで確かめた値です。ハマりどころの本文は、書いた当時の値のままの所があります（末尾の「古くなった記述」を見てください）。

## 先に見る 3 つの確認

![ログの最後の行、報告、手元と CI の違いを見てから、症状の表 A〜E へ進む](../images/guide-playbook/troubleshooting.png)

どの症状でも、次の 3 つを先に確かめると、原因が絞れます。

1. 撮影や録画のログの最後の行を見ます。`撮影: N/M 枚を撮影、全体 K 枚（入力が同じ J 枚は前回のまま…）` や `動画: …` が出ていれば、処理は最後まで動いています。
2. `frontend/scripts/guide/annotation-report.json` と、`npm run guide:capture` の「報告」の出力を見ます（[08 人の確認](08-review.md)）。
3. 「手元では通るのに CI だけ失敗する」ときは、手元と CI の環境の違いを疑います（ビルド時の環境変数、フォント、FFmpeg の有無）。

## 症状の表

### A. 撮影（静止画）がうまくいかない

| 症状 | 原因 | 対処 | ハマりどころ |
| --- | --- | --- | --- |
| 手元の dev サーバーでは通るのに、CI の E2E で `?scenario=` を使うテストがまとめて失敗する | シナリオは開発時と撮影用ビルドだけで有効。`VITE_*` の値はビルド時に埋め込まれる | E2E と撮影のビルドに `VITE_GUIDE_SCENARIOS: 'true'` を付ける。`preview` の起動時に渡しても効かない | [1](../guide-automation/05-pitfalls.md#p1) |
| 画面を変えていないのに、同じ画像が撮るたびに差し替わり、bot のコミットが増える | 文字の輪郭のぼかしが実行ごとにわずかに揺れる | 揺れは自動で捨てる（`compare.ts` の `NOISE_PIXELS`、いまは 100）。ログの「更新」「同じ」で、何も変えていないのに「更新」の画像がないかを見る | [2](../guide-automation/05-pitfalls.md#p2) |
| ダイアログの画像（成り・投了・リセットなど）だけが、画面を変えていないのに撮り直される | ダイアログ背後の半透明の影の色が 1〜2 段階揺れ、違う画素が 3〜4 万になる | 色の差 2 以下を数えない（`compare.ts` の `CHANNEL_TOLERANCE = 2`）。比較に新しい種類の画像を足すときも同じ許容を使う | [29](../guide-automation/05-pitfalls.md#p29) |
| 手元で撮った画像を CI が撮り直すと、多くの画像が差し替わる（違いが 1.5 万〜4 万画素） | 手元は Playwright 公式イメージ、CI は `ubuntu-latest` で、フォントや描画の環境が違う | 既存の画像は CI の撮影を正とし、手元の版はコミットしない（`git checkout -- frontend/public/guide/images docs/manual`） | [4](../guide-automation/05-pitfalls.md#p4) |
| アプリの見た目を変えたのに、撮影の結果が「同じ」ばかりで画像が変わらない | 違いが `NOISE_PIXELS`（100 画素）以下だと、揺れとみなして前の画像を残す | 報告の推奨 `small-change-discarded`（違った画素の数と範囲が出る）を見る。意図した変更なら、該当の画像を消して撮り直す | [34](../guide-automation/05-pitfalls.md#p34) |
| 撮影はエラーなく成功したが、画像に注釈の対象が写っていない（スクロールする欄の下にある要素など） | 対象が画面外、またはスクロールする欄の中で隠れている | `capture.ts` は、まったく見えていない対象だけを `scrollIntoViewIfNeeded()` で出す。成功しても画像は目で確かめる | [9](../guide-automation/05-pitfalls.md#p9) |
| 同じスクロール欄の中で、別の注釈の赤枠が何もない場所を囲む、または欄の外へはみ出す | すべての対象をスクロールで出すと、別の対象が欄の外へ押し出される。赤枠を要素全体の大きさで描いていた | 見えていない対象だけをスクロールする。赤枠は `highlight.ts` の `visibleBox`（欄で切り詰めた矩形）で描く。1 枚に複数の注釈がある画像は目で確かめる | [19](../guide-automation/05-pitfalls.md#p19) |
| 隣り合う要素の赤枠がくっつく、丸数字が隣の枠にかかる | 注釈を、どの要素にも同じ形で描き、重なりを確かめていなかった | `annotation-layout.ts` の `layoutAnnotations` が配置を決める。重なりや置き場所なしは撮影がエラーで止まる。足すときは `annotation-layout.test.ts` に実寸に近い例を足す | [32](../guide-automation/05-pitfalls.md#p32) |
| `tsx` で動かした撮影スクリプトで、`__name is not defined` と出る | `page.evaluate` に関数を渡すと、tsx（esbuild）が足す補助コード `__name` がブラウザで未定義 | 中で関数を定義する処理は、スクリプトを文字列で渡す。値は `JSON.stringify()` で埋め込む | [3](../guide-automation/05-pitfalls.md#p3) |
| 注釈の対象が 1 つに定まらない、`dialog` というセレクタで要素が見つからない | このアプリのダイアログは `<dialog>` ではなく `div[role="dialog"]` | role で指定する（`css('[role="dialog"] ...')`、`getByRole('dialog', …)`）。対象が 1 つに定まることは `targets.test.tsx` が検査する | [16](../guide-automation/05-pitfalls.md#p16) |
| 撮影・録画が、ダイアログの外の同名のボタンを押そうとして止まる（タイムアウト） | 「対局を始める」はヘッダーと開始ダイアログの両方にある。背後のボタンは押せない | 操作の対象は、ダイアログの中の要素に絞って指定する。足したら `--only <id>` で確かめる | [21](../guide-automation/05-pitfalls.md#p21) |

### B. 動画の作成がうまくいかない

| 症状 | 原因 | 対処 | ハマりどころ |
| --- | --- | --- | --- |
| 画面が何も変わっていないのに、動画（MP4）が毎回差分になり、コミットが積み重なる | 動画はバイト列が毎回変わる。出力の比較では「同じ」を判定できない | 動画そのものではなく、手順ごとのキーフレーム（動画が変わったかを判定するための要所の画面）を前回と比べる。前回分は `frontend/scripts/guide/keyframes/<id>/` にコミットする | [20](../guide-automation/05-pitfalls.md#p20) |
| 録画の見た目や変換の設定を変えたのに、動画が撮り直されない | 作り直しの判断に使うハッシュが変わらない | `video-manifest.ts` の `RECORDER_VERSION`（いまは 4）を上げる | [20](../guide-automation/05-pitfalls.md#p20) |
| 手元で録画した動画をコミットすると、CI が「キーフレームが変わった」と判定して作り直す | 半透明の影の色が、手元と CI で 1〜2 段階違う。1 段階でも数える比較だと違う画素が 8,000 を超える | キーフレームの比較でも、色の差 2 以下を数えない（`KEYFRAME_CHANNEL_TOLERANCE`。値は `CHANNEL_TOLERANCE` と共有）。見分けるには、2 枚の差を `ffmpeg … blend=all_mode=difference` で画像にして画素を数える | [25](../guide-automation/05-pitfalls.md#p25) |
| 録画が `録画開始のずれ` の異常な値（数十時間）を出し、`映像がありません` で失敗する | 画面の時計を固定（`page.clock.setFixedTime`）しているため、ページ内の `Date`・`performance` の時刻が実際とずれる | 時刻は Node 側の `Date.now()` で取る。録画中のページ内の時刻は計測に使わない。ずれのログが数百ミリ秒を超えたら基準を疑う | [27](../guide-automation/05-pitfalls.md#p27) |
| `guide:audio` で字幕だけ直したのに、映像に古い画面の文言が残る | `guide:audio` は録画しないので、画面の変化を知らない | 画面を変えたら `guide:video`、画面を変えない微調整だけ `guide:audio` を使う。動画の最初の数秒で、画面の文言と字幕が一致しているかを見る | [28](../guide-automation/05-pitfalls.md#p28) |
| テロップの位置や見た目を変えたのに、動画が「同じ」と判定されて古い見た目が残る | 見た目の決まりが、作り直しのハッシュに入っていなかった | 決まりは `TELOP_DESIGN` にまとめ、テロップを使う動画のハッシュに含める。映像へ加える処理の決まりを変えるときは、ハッシュに入っているかを確かめる | [30](../guide-automation/05-pitfalls.md#p30) |
| カメラの切り抜き方（計算）を変えたのに、動画が作り直されない | 倍率や秒数の値は同じで、計算の方法の変更がハッシュに出ない | `CAMERA_DESIGN` の `version` を上げる。上げ忘れを疑う | [31](../guide-automation/05-pitfalls.md#p31) |
| 動画の字幕が大きく 2 行になってテロップや盤に重なる。チャプターで移ると字幕が 2 つ出る | ブラウザが描く字幕（`<track default>`）の大きさは、アプリから決められない。チャプターの開始時刻が前の字幕の終わりと同じだった | 字幕を動画に焼き込む（位置と大きさは録画の側で決める）。`default` を外し、チャプターの移動先は開始時刻 + 0.01 秒にする。幅の違う複数のプレーヤーで見て確かめる | [33](../guide-automation/05-pitfalls.md#p33) |
| 読み上げの VOICEVOX の初回起動が遅い、Docker の空きが減る。エンジンの更新で動画が作り直される | イメージが約 2GB。`latest` だと版が変わって声や読みが変わる | 版を `cpu-0.26.2` に固定する（`docker-compose.yml`、`update-guide.yml`、`guide-full-capture.yml` の 3 か所）。上げるときは同時に変え、`RECORDER_VERSION` を上げて、読み上げを聞き直す | [26](../guide-automation/05-pitfalls.md#p26) |
| MP4 への変換で `libx264` が見つからない | Playwright 同梱の FFmpeg は WebM（VP8）だけ | apt の `ffmpeg`（`libx264` と `ffprobe` を含む）を別に入れる。確かめは `ffmpeg -encoders \| grep libx264` | [24](../guide-automation/05-pitfalls.md#p24) |

### C. CI がうまくいかない

| 症状 | 原因 | 対処 | ハマりどころ |
| --- | --- | --- | --- |
| Update Guide が画像をコミットすると、CI と Update Guide がもう一度起動する（ジョブのない失敗の実行が残る） | bot の push も PR の更新（`synchronize`）として扱われる | bot のコミットに `[skip ci]` を付け、各ジョブに `if: github.actor != 'github-actions[bot]'` を付ける。ジョブを足したら同じ条件を付ける | [5](../guide-automation/05-pitfalls.md#p5) |
| 人のコミットなのに CI が動かない。push しても実行が 1 件も現れない | コミットの説明文に、CI を省略する指定の文字列が書いてある | `git log -1 --format=%B` で確かめる。空のコミットを足して起動する（`git commit --allow-empty`）。以後は言い換えて書く | [6](../guide-automation/05-pitfalls.md#p6) |
| 新しい画像付きの手順を足した PR で、E2E の「すべての画像が読み込まれる」が失敗したまま | CI は新しい画像が無い時点で動き、bot の後のコミットは `[skip ci]` で CI が動き直さない | 新しく足した画像だけは、手元で撮ったものを PR に含める。既存の画像の差し替えはコミットしない | [7](../guide-automation/05-pitfalls.md#p7) |
| 画像の枚数のテストが `Expected: 16 / Received: 17` で失敗する | 枚数を、内容定義と別の場所に決め打ちしていた | 内容定義 `GUIDE` から数える。直接書かない | [8](../guide-automation/05-pitfalls.md#p8) |
| fork からの PR で、Update Guide が「スキップ」になり画像が付かない | fork の PR では `GITHUB_TOKEN` が読み取り専用 | 仕様どおり。画像はマージ後に別の PR で撮り直す。`pull_request_target` へ変えない | [13](../guide-automation/05-pitfalls.md#p13) |
| PR のチェック欄が「Expected — Waiting for status to be reported」のまま | bot のコミットが最新コミットで、`GITHUB_TOKEN` の push はワークフローを起動しない（`[skip ci]` も付く） | 必須チェックを使わないなら影響なし。使うなら、手元から空でないコミットを足すか、GitHub App のトークンで push する方式にする | [14](../guide-automation/05-pitfalls.md#p14) |
| ブランチ名や PR のタイトルでコマンドが実行される恐れ | `run:` の `${{ … }}` は、シェルの実行前に展開される | 環境変数（`TARGET_BRANCH`）で渡し、シェルでは引用符で囲む | [17](../guide-automation/05-pitfalls.md#p17) |
| E2E が 1 ジョブで 10 分を超える | 3 ブラウザ分を小さなマシンで順に処理している | ブラウザ 3 種 × 3 分割の 9 ジョブにし、結果を `e2e` ジョブでまとめる。分割してもブラウザの準備の時間は減らない | [18](../guide-automation/05-pitfalls.md#p18) |
| CI の録画が `ffmpeg が見つかりません` で失敗する（手元では動く） | `ubuntu-latest` には FFmpeg が入っていない | `update-guide.yml` で apt から入れ、`.deb` をキャッシュする（キー `guide-ffmpeg-<ImageOS>-<ImageVersion>`）。`ImageOS` はシェルで読んでステップの出力に渡す | [23](../guide-automation/05-pitfalls.md#p23) |

### D. 手元の環境がうまくいかない

| 症状 | 原因 | 対処 | ハマりどころ |
| --- | --- | --- | --- |
| `guide` コンテナから `http://frontend:8080` を開くと、ホストが許可されていないというエラーになる | Vite の dev サーバーは、許可していない Host 名を拒否する | `frontend/vite.config.ts` の `allowedHosts: ['frontend']`。サービス名を変えたら `BASE_URL` も変える | [10](../guide-automation/05-pitfalls.md#p10) |
| `docker-compose exec frontend` で生成しても、`docs/manual/` に反映されない | `frontend` サービスは `./frontend` しかマウントしない | `guide` サービス（リポジトリ全体をマウント）で実行する。`docker-compose --profile guide run --rm guide sh -c "npm ci && npm run guide"` | [11](../guide-automation/05-pitfalls.md#p11) |
| PC が重くなる。CPU やメモリが跳ね上がる | ブラウザ数 × ワーカー数 × 同時に走る作業の数で増える | 開発中は `npx playwright test --project=chromium --workers=1`。E2E を動かす担当を 1 つに決める | [12](../guide-automation/05-pitfalls.md#p12) |
| `docker-compose build` の `apt-get update` や `install` が、署名の検証エラーで失敗する | Docker の仮想ディスクが一杯で、apt が一時ファイルを書けない | `docker system df` で空きを確かめ、使われていないイメージを消す（`docker image prune -a`）。ネットワークより先にディスクを疑う | [22](../guide-automation/05-pitfalls.md#p22) |

### E. アプリの画面（遊び方ダイアログ）がおかしい

| 症状 | 原因 | 対処 | ハマりどころ |
| --- | --- | --- | --- |
| 駒を選んだまま「遊び方」を開き、Esc で閉じると、駒の選択まで消える | 盤の Esc の処理は `document` でキーを受ける。フォーカスがダイアログの外にあると、`stopPropagation()` が効かない | ダイアログが画面にある間は、選択解除をしない（`App.tsx` の `document.querySelector('[role="dialog"]')` の判定）。本文や見出しを押した後の Esc も E2E で試す | [15](../guide-automation/05-pitfalls.md#p15) |

## 報告の id から引く

撮影の報告（`annotation-report.json`、ジョブの概要）に出る id から、関連するハマりどころを引きます。
検査の層と id の一覧は [08 人の確認](08-review.md) と [03 静止画の更新](03-still-images.md) にあります。

| 報告の id | 意味 | 見る所 |
| --- | --- | --- |
| `small-change-discarded` | 違いを揺れとみなして前の画像を残した | [34](../guide-automation/05-pitfalls.md#p34) |
| `definition-without-change` | 内容定義が変わったのに、画像が同じ | [34](../guide-automation/05-pitfalls.md#p34)、[2](../guide-automation/05-pitfalls.md#p2) |
| `low-contrast` | 赤枠が背景の赤系に紛れて見分けにくい | 目で確かめる（[08 人の確認](08-review.md)）。ハマりどころには無い |

## ログの文言から引く

| ログの文言 | 見る所 |
| --- | --- |
| `ffmpeg が見つかりません。docker-compose --profile guide で実行するか、ffmpeg を入れてください`（`encode.ts` のメッセージ） | [23](../guide-automation/05-pitfalls.md#p23)、[24](../guide-automation/05-pitfalls.md#p24) |
| `<path> に映像がありません`（`encode.ts` のメッセージ） | [27](../guide-automation/05-pitfalls.md#p27) |
| `更新 <id>（動画の定義が変わりました）` | 動画の定義かハッシュに入る値が変わった。意図した変更か確かめる（[05 動画の作成](05-video.md)、[20](../guide-automation/05-pitfalls.md#p20)） |
| `同じ <id>（入力が同じなので録画しません）` | 入力の指紋が同じ。正常です（[07 CI と自動更新](07-ci.md)） |
| `撮影: … 入力が同じ N 枚は前回のまま` | 指紋が同じ画像は撮らない。正常です。変えたのに N が大きいときは、指紋に入っているかを疑う（[07 CI と自動更新](07-ci.md)） |

## 古くなった記述（ハマりどころの本文と、いまのコードの違い）

ハマりどころは、起きた当時の記録なので、あとで変わった値がそのまま残っています。手順に使うときは、次のとおり読み替えてください。

| ハマりどころ | 本文の記述 | いまのコード |
| --- | --- | --- |
| [2](../guide-automation/05-pitfalls.md#p2) | 揺れのしきい値は 300 画素（2026-12-17 に、100 へ下げた注記を本文に足した） | `compare.ts` の `NOISE_PIXELS` は 100（[34](../guide-automation/05-pitfalls.md#p34) で下げた） |
| [20](../guide-automation/05-pitfalls.md#p20) | 違う画素が 300 個以下なら、動画を書き換えない（2026-12-17 に本文を `NOISE_PIXELS`（100）に直した） | キーフレームの比較も `NOISE_PIXELS`（100）を使う（`video-manifest.ts` が `compare.ts` から読み込む） |
| [25](../guide-automation/05-pitfalls.md#p25) | 閾値の 300 画素 | 同上。色の許容は `KEYFRAME_CHANNEL_TOLERANCE`（`CHANNEL_TOLERANCE` と同じ 2） |
| [11](../guide-automation/05-pitfalls.md#p11) | `guide` サービスは `image: mcr.microsoft.com/playwright:v1.66.0-noble` | `docker-compose.yml` は `build:`（`frontend/Dockerfile.guide`）。同じイメージに FFmpeg を足したもの |
| [31](../guide-automation/05-pitfalls.md#p31) | `CAMERA_DESIGN` に版（`version`）を足した | `camera.ts` で `version: 3`（3 版目まで上げた） |

実際の失敗の画像・動画・音声は [11 失敗例](11-failures.md) にあります。

次の章: [10 経緯](10-history.md)。目次は [README](README.md) です。
