# 02 環境の準備

この章では、遊び方ガイドを撮影・録画できる環境を作り、最初の 1 回を実行します。コマンドはすべて**リポジトリ直下**で実行します。

この章と次の章以降のログや所要時間の「253 枚・動画 4 本」は、2026-12-17 の実行の値です（2026-12-26 時点は、画像 268 枚、動画 23 本）。

## Docker Compose のサービス

![guide が frontend の画面を撮り、voicevox で読み上げを作り、リポジトリに書き出す](../images/guide-playbook/services.png)

`docker-compose.yml` には、ガイドに関係する 3 つのサービスがあります。

| サービス | 役割 | 起動のしかた |
| --- | --- | --- |
| `frontend` | アプリ本体（Vite の開発サーバー、ポート 8080）。撮影の対象 | `docker-compose up -d` |
| `guide` | 撮影・録画を実行する入れ物。Playwright 公式イメージに FFmpeg（動画への変換）を足したもの（`frontend/Dockerfile.guide`） | `docker-compose --profile guide run --rm guide ...`（`up` では起動しない） |
| `voicevox` | 読み上げ（音声合成）のエンジン。イメージは約 2GB で、版は `cpu-0.26.2` に固定 | `guide` を `run` すると一緒に起動する |

`guide` と `voicevox` は `profiles: ["guide"]` なので、ふだんの `docker-compose up -d` では起動しません。`guide` は `frontend` と `voicevox` に `depends_on` しているため、`run` すれば両方が一緒に起動します。

`guide` サービスの要点は次のとおりです。

- 作業フォルダは `/app/frontend`。リポジトリ全体を `/app` にマウントするので、`docs/manual/` にも書き出せます（`frontend` サービスは `./frontend` だけをマウントするため書き出せません。[ハマりどころ 11](../guide-automation/05-pitfalls.md#p11)）。
- `node_modules` は専用のボリューム `guide_node_modules` に入れ、ホストや `frontend` サービスと共有しません。
- 接続先は環境変数 `BASE_URL=http://frontend:8080`、読み上げのエンジンは `VOICEVOX_URL=http://voicevox:50021`。
- `frontend/vite.config.ts` の `server.allowedHosts` に `frontend` が入っています（[ハマりどころ 10](../guide-automation/05-pitfalls.md#p10)）。
- 起動コマンドの既定は `sh -c "npm ci && npm run guide"` です。

## 手順 1. 前提を確かめる

必要なものは、Docker と Docker Compose（`docker-compose` コマンド）と git です。撮影は `guide` コンテナの中で行うので、手元に Node.js は要りません（コンテナの Node は `frontend/Dockerfile` の `node:26.15.0-alpine`。`package.json` の `engines` は `>=26.15.0`）。

実行するコマンド:

```bash
docker-compose version
docker system df
```

期待する出力: バージョンが表示されます。`docker system df` で、イメージ用の空きが十分にあることを確かめます。VOICEVOX のイメージだけで約 2GB、`guide` のイメージもあるため、数 GB の空きが要ります（必要量の実測は未確認）。

うまくいかないとき:

- 後の手順で `apt-get` が署名の検証エラーになったら、ディスクの空きを疑います。→ [ハマりどころ 22](../guide-automation/05-pitfalls.md#p22)
- イメージの大きさについて → [ハマりどころ 26](../guide-automation/05-pitfalls.md#p26)

## 手順 2. ブランチを作る

`CLAUDE.md` の開発フローに従います。

実行するコマンド:

```bash
git checkout main
git pull origin main
git checkout -b feature/xxx
```

期待する出力: `Switched to a new branch 'feature/xxx'`。

## 手順 3. frontend サービスを起動する

実行するコマンド:

```bash
docker-compose up -d
```

期待する出力（ログの例。`shogi-frontend` が起動します）:

```text
 Container shogi-frontend Running
```

初回は `Building`、`Created`、`Started` と出ます。

確かめるコマンド:

```bash
docker-compose ps
```

`shogi-frontend` が `Up`（実行中）で、ポート 8080 が公開されていれば成功です。ブラウザで `http://localhost:8080` を開くと、アプリが表示されます。

うまくいかないとき:

- ポート 8080 が使用中なら、その作業を止めます。
- `node_modules` が古いときは、`docker-compose up -d --build -V` で作り直します（ボリュームを作り直します）。

## 手順 4. guide サービスのイメージを作る

初回だけ必要です。`guide` サービスのイメージ（`simple_shogi-guide`）を作ります。手順 5 の `run` でも自動で作られますが、ここで先に作ると、失敗の原因を切り分けやすくなります。

実行するコマンド:

```bash
docker-compose --profile guide build guide
```

期待する出力: `frontend/Dockerfile.guide` の `FROM mcr.microsoft.com/playwright:v1.66.0-noble` の取得と、FFmpeg の `apt-get install` が行われ、最後に `simple_shogi-guide` が作られます（ログの全文は未確認。取得時間も未確認）。

うまくいかないとき:

- `apt-get` が署名の検証エラーで失敗する → [ハマりどころ 22](../guide-automation/05-pitfalls.md#p22)（原因はディスクの空き不足です）。
- Playwright のブラウザが見つからないと言われる → `frontend/package.json` の `playwright`（`1.66.0`）と `frontend/Dockerfile.guide` の `FROM` のタグがそろっているか確かめます。

## 手順 5. VOICEVOX のイメージを取得する

動画を作るときだけ使います。静止画だけなら、この手順は飛ばせます（ただし `npm run guide` は動画も録画するので、通しで実行するなら必要です）。

実行するコマンド:

```bash
docker-compose --profile guide pull voicevox
```

期待する出力: `voicevox/voicevox_engine:cpu-0.26.2`（約 2GB）の取得が進みます（取得時間は未確認）。

手順 6 の `run` でも自動で取得されるので、省いても構いません。

うまくいかないとき:

- 空き容量が足りない → `docker system df` で確かめます。→ [ハマりどころ 26](../guide-automation/05-pitfalls.md#p26)
- `latest` に変えないでください。版が変わると声が変わり、動画が作り直されます。

## 手順 6. 初回の npm ci を実行する

`guide` コンテナの `node_modules` は専用のボリュームにあるので、最初に 1 回 `npm ci`（`package-lock.json` のとおりに依存を入れる）を実行します。`npm run guide` の既定のコマンドにも `npm ci` が含まれているので、手順 7 を直接実行しても同じです。

実行するコマンド:

```bash
docker-compose --profile guide run --rm guide sh -c "npm ci"
```

期待する出力: `added ... packages` と出て、終了コード 0 で終わります（パッケージ数と所要時間は未確認）。

確かめるコマンド:

```bash
docker-compose --profile guide run --rm guide sh -c "npx playwright --version"
```

期待する出力: `Version 1.66.0`。

## 手順 7. 読みの検査で、VOICEVOX とのつながりを確かめる

静止画や動画を作る前に、読み上げのエンジンにつながるかを確かめます。録画はしないので軽い確認です。

実行するコマンド:

```bash
docker-compose --profile guide run --rm guide sh -c "npm run guide:readings"
```

期待する出力（`2026-12-16-issue72-regenerate.log` より。件数は読みの辞書の大きさで変わります）:

```text
読み: 160/160 件が期待どおり
```

うまくいかないとき: 1 つでも期待と違えば終了コード 1 になります。読みの直し方は [06 読み上げの読みを直す](06-readings.md) にあります。つながらないときは、`voicevox` の起動を待ってもう一度実行します。

## 手順 8. 最初の 1 回を実行する

静止画の撮影、動画の録画、Markdown の生成を続けて実行します。

実行するコマンド:

```bash
docker-compose --profile guide run --rm guide sh -c "npm ci && npm run guide"
```

期待する出力（`2026-12-17-king-gyoku-recapture.log` と `2026-12-17-king-gyoku-regenerate.log` より）:

静止画の撮影:

```text
> simple-shogi-frontend@1.0.0 guide:capture
> tsx scripts/guide/capture.ts

更新 move-done
同じ checkmate-board
...
計測: 253 枚（失敗 0）・撮影 45.4 秒（1 枚あたり 0.2 秒）・画像 24.7 MB（1 枚あたり 98 KB）・要確認 6 枚（エラー 0・警告 0・推奨 7）・手動調整 0 件
報告: /app/frontend/scripts/guide/annotation-report.json
```

- `更新 <id>` は画像を書き換えた、`同じ <id>` は前回と同じなので残した、という意味です。
- 最後の「計測」の行の `失敗 0` が 0 であることを確かめます。

動画の録画:

```text
VOICEVOX エンジン 0.26.2（http://voicevox:50021）
録画開始のずれ start-and-move: -49ms
更新 start-and-move（キーフレーム 1 枚目の画面が変わりました）
...
動画: 4/4 本を録画、全体 4 本（入力が同じ 0 本は前回のまま。同時 1 本、出力先 /app/frontend/public/guide/videos/）
```

Markdown の生成:

```text
> simple-shogi-frontend@1.0.0 guide:markdown
> tsx scripts/guide/generate-markdown.ts

生成: /app/docs/manual/README.md
```

確かめるコマンド（ホストで実行）:

```bash
git status --short | head -20
```

成功なら、撮り直した画像・動画・`docs/manual/README.md` などの差分が出ます。差分が出ないのは、入力が前回と同じで撮り直さなかったためです（異常ではありません）。

うまくいかないとき:

| 症状 | 見るところ |
| --- | --- |
| ページが開けず、ホストが許可されていないと出る | [ハマりどころ 10](../guide-automation/05-pitfalls.md#p10) |
| `docs/manual/` に書き出されない | `frontend` サービスで実行していないか。[ハマりどころ 11](../guide-automation/05-pitfalls.md#p11) |
| `失敗 <id>:` のあとにタイムアウト | `content.ts` の `target` の名前が画面の文言と合っているか。[09 症状から引く](09-troubleshooting.md) |
| 画像が手元と CI で違う | 既存の画像はコミットしない。[ハマりどころ 4](../guide-automation/05-pitfalls.md#p4)、[03 静止画の更新](03-still-images.md) |
| 動画の録画で字幕・カメラの検査に止められる | [05 動画の作成](05-video.md) |

## 手順 9. 結果をコミットする前に仕分ける

最初の 1 回の結果を、そのままコミットしてはいけません。手元と CI で文字の描画がわずかに違うので、次のように仕分けます（元の手順は `.claude/skills/generate-manual/SKILL.md` の手順 6）。

| 差分 | 扱い |
| --- | --- |
| 新しく足した画像（`git status` で `??`）、新しい動画とそのキーフレーム | コミットする |
| 既存の画像・動画の差し替え、`docs/manual/` | コミットしない（CI の Update Guide に任せる） |

既存分を戻すコマンド:

```bash
git checkout -- frontend/public/guide/images docs/manual
```

詳しい判断は [03 静止画の更新](03-still-images.md) にあります。ただの `rm` で消すと、この `git checkout` で復活します。不要な画像は `git rm` で消します。

## 手順 10. 後片付けをする

実行するコマンド:

```bash
docker-compose down
```

`guide` の `run --rm` で作ったコンテナは、終了時に自動で消えます。`guide_node_modules` のボリュームは残ります（次回の `npm ci` が速くなります）。作り直したいときは `docker volume ls` で名前を探して `docker volume rm` します（実際の名前は Compose のプロジェクト名が付くので、確かめてから消してください）。

## 所要時間の目安

実際のログ（[records/logs](../guide-automation/verification/records/logs/)）の実測です。

| 作業 | 実測 | 出典のログ |
| --- | --- | --- |
| 静止画 253 枚の撮影（`guide:capture`、全数） | 45〜56 秒（1 枚 0.2 秒） | `2026-12-17-king-gyoku-recapture.log`（45.4 秒）、`2026-12-17-king-gyoku-regenerate.log`（49.1 秒） |
| 動画 4 本の録画（すべて録画） | 約 3.5〜4 分（`npm run guide` 全体から静止画を引いた概算） | 同上 |
| `npm run guide` 全体（静止画 253 枚 ＋ 動画 4 本をすべて録画 ＋ Markdown） | 271 秒、288 秒（終了コード 0） | `2026-12-17-king-gyoku-recapture.log`、`2026-12-17-king-gyoku-regenerate.log` |
| `npm run guide` 全体で、入力が同じで何も撮り直さない場合 | 18 秒（読みの検査を含む） | `2026-12-16-issue72-regenerate.log` |
| 1 枚だけの撮影（`--only <id>`） | 約 1 秒 | `2026-12-16-text-marks-capture.log`（計測行に 1 枚で 1.0 秒、0.9 秒） |

初回のイメージの取得（Playwright イメージ、FFmpeg、VOICEVOX 約 2GB）と `npm ci` の時間は、ログに残っていないため（未確認）です。CI の Update Guide は、変わった画像・動画だけを撮るので、全数よりずっと短く済みます（[07 CI と自動更新](07-ci.md)）。

## 次に読む章

- 画面を変えた → [03 静止画の更新](03-still-images.md)
- 戦法を足す → [04 戦法のガイドを足す](04-tactics.md)
- 動画を作る → [05 動画の作成](05-video.md)
