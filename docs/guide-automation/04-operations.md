# 日々の運用

> **過去の記録**です。書いた当時の設計と経緯で、本数や値がいまと違うことがあります。いまの手順は [手順書（guide-playbook）](../guide-playbook/README.md) を見てください。

導入後に、画面を変えたときの更新方法、CI で起きること、困ったときの確認場所をまとめます。コマンドは、断りがなければリポジトリ直下で実行します。

## 画面を変えたときの更新手順

### Skill を使う場合

Claude Code で `/generate-manual` を実行するか、「遊び方ガイドを更新して」と依頼します。手順は `.claude/skills/generate-manual/SKILL.md` に書いてあり、次の「手で行う場合」と同じです。

依頼した後も、生成された画像は自分の目で確認してください。

### 手で行う場合

1. 変わった画面を把握します。

   ```bash
   git diff main...HEAD -- frontend/src
   ```

2. `frontend/src/guide/content.ts` の `GUIDE` を更新します。
   - 画面の文言（ボタン名、見出し、メッセージ）は実装と一字一句そろえます。
   - 利用者向けの平易な日本語で書き、「モーダル」「トースト」などの開発用語は使いません。
   - `label` は 1 から順に振ります。1 枚あたり 1〜3 個が目安です。
   - `shot.id` は重複させません。
3. 撮りたい状態がなければ、`frontend/src/guide/scenarios.ts` にシナリオを追加し、`types.ts` の `ScenarioName` にも名前を足します。実際の操作で到達できる状態にします。
4. 不要になった画像は削除します。撮影では消えません。

   ```bash
   git rm frontend/public/guide/images/<id>.png
   ```

   `git rm` を使うと、手順 6 の `git checkout --` で画像が復活しません。ただの `rm` では復活します。

5. 撮影と Markdown の生成を実行します。

   ```bash
   docker-compose up -d
   docker-compose --profile guide run --rm guide sh -c "npm ci && npm run guide"
   ```

   生成した画像を 1 枚ずつ開き、次を確認します。

   - 赤枠が意図した要素を囲み、丸数字が重なったり切れたりしていない
   - ダイアログを開いた画面でも注釈が写っている
   - 説明の文言と画像内の文言が一致している
   - `docs/manual/README.md` の画像がすべて表示できる（このファイルは手で編集しません）
   - アプリの「遊び方」ダイアログで画像が表示される

6. コミットする画像を選びます。

   | 画像・ファイル | 扱い |
   |---|---|
   | 新しく足した画像（`git status` で `??` と出るもの） | 手元で撮ったものを**コミットする** |
   | 既存の画像の差し替え | **コミットしない** |
   | `docs/manual/README.md` | **コミットしない** |

   ```bash
   git checkout -- frontend/public/guide/images docs/manual   # 既存分を戻す
   git status                                                  # ?? の画像が残る
   git add frontend/public/guide/images/<新しい id>.png
   ```

   **理由**
   - 新しい画像がないと、PR を作った直後の CI でガイドの E2E（画像がすべて読み込まれるか）が失敗します。`Update Guide` は、リリースの準備か、ラベル「撮り直し」の付いた PR でしか動きません。
   - 既存の画像は、手元と CI で文字の描画がわずかに違うので、撮り直しは CI に任せます。
   - 新しく足した画像も、CI で撮った版との差が大きければ `Update Guide` が差し替えます。

7. テストと型チェックを実行します。

   ```bash
   docker-compose exec -T frontend npm run test
   docker-compose exec -T frontend npm run type-check
   ```

8. コミットして push し、PR を作ります。

## 部分的なやり直し

### 1 枚だけ撮り直す

```bash
docker-compose --profile guide run --rm guide sh -c "npm ci && npm run guide:capture -- --only <id>"
```

`<id>` は `content.ts` の `shot.id` です。存在しない id を指定すると `--only で指定した id がありません: <id>` と表示されます。このコマンドは Markdown を生成しません。

### 文章だけ直す

```bash
docker-compose --profile guide run --rm guide sh -c "npm ci && npm run guide:markdown"
```

撮影はせず、`docs/manual/README.md` だけを書き出します。出力は確認用で、コミットは CI に任せます。アプリ内の「遊び方」は `content.ts` を直接読むので、生成の操作は不要です。

`frontend` サービスは `./frontend` しかマウントしないため、`docs/manual/` へは書き出せません。必ず `guide` サービスで実行してください。

### 動画だけ録り直す

```bash
docker-compose --profile guide run --rm guide sh -c "npm ci && npm run guide:video -- --only <id>"
```

`<id>` は `content.ts` の `video.id`（`start-and-move`、`drop-piece`、`promotion-choice`）です。
定義のハッシュと、手順ごとのキーフレーム（`frontend/scripts/guide/keyframes/<id>/`）が前回と同じなら、動画は書き換わらず `同じ <id>` と出ます。
カーソルの見た目や FFmpeg の設定を変えたときは、`video-manifest.ts` の `RECORDER_VERSION` を上げると、全動画が撮り直されます。
動画を作り直すたびに、字幕（`<id>.ja.vtt`）、チャプター（`<id>.chapters.vtt`）、MP4 のチャプター、`frontend/src/guide/videoTimeline.json` も書き出されます。字幕やチャプターの文を変えると、通常の録画ではその動画が撮り直されます（録画せずに直すなら、次の「動画の音声と字幕を微調整する」）。`videoTimeline.json` は手で編集しないでください。
録画には VOICEVOX のエンジンが要ります。`docker-compose --profile guide run --rm guide ...` なら `voicevox` サービスも一緒に起動します（イメージは約 2GB で、初回は取得に時間がかかります）。読み間違いは `frontend/src/guide/pronunciation.ts` に足して撮り直します。
新しい動画は、画像と同じ理由で、手元で録画した版をコミットします（ガイドの E2E が動画の読み込みを確かめるため）。

### 動画の音声と字幕を微調整する

字幕や読み上げの文、読み間違い、話す速さ、効果音の音量などの微調整は、録画せずに音声だけ作り直せます。

```bash
docker-compose --profile guide run --rm guide sh -c "npm ci && npm run guide:audio -- --only <id>"
```

1. `content.ts` の `narration`、`pronunciation.ts`、`GUIDE.voice` などを直す。
2. `guide:audio` で作り直し、動画を再生して確かめる。気に入るまで繰り返す。
3. 何も書き換わずに終了コード 1 で終わったら、操作や間が変わった、または読み上げが長くて手順に収まらないということです。`guide:video -- --only <id>` で録画からやり直します。
4. 仕上がった MP4、字幕、`videoTimeline.json`、マニフェストをコミットして PR を作る。

`guide:audio` が成功すると、マニフェストの定義のハッシュも更新されます。そのため、PR の CI（`Update Guide`）の録画では、画面が前回と同じなら動画は作り直されず、手元で調整した音声がそのまま残ります。
どの変更にどのコマンドを使うかは、`frontend/scripts/guide/README.md` の「調整の早見表」にまとめています。

### 画像が「同じ」と判定されて更新されないとき

違う画素が 100 個以下（`compare.ts` の `NOISE_PIXELS`）の変化は、描画の揺れとみなして前の画像を残します。ごく小さな見た目の変更（細いアイコンの差し替えなど）は、これに当たることがあります。そのときは報告に `small-change-discarded`（推奨）が出るので、画像を消して撮り直します。2026-12-17 までは 300 個で、後手の王将の字を「王」から「玉」に変えた変化（188 画素）を全 253 枚で捨てていました（[ハマりどころ 34](05-pitfalls.md#p34)）。

その場合は、該当の画像を消してから撮り直します。前の画像がなければ、必ず新しい画像が保存されます。このときは差し替えが目的なので、例外として手元で撮った版をコミットします。

> この手順は `capture.ts` と `compare.ts` の動きから導いたもので、このリポジトリではまだ試していません。手元の版は、CI で撮った版との差が 300 画素を超えれば、次の `Update Guide` で CI の版に差し替わります。

```bash
rm frontend/public/guide/images/<id>.png
docker-compose --profile guide run --rm guide sh -c "npm ci && npm run guide:capture -- --only <id>"
```

## PR を作ったあとに CI で起きること

PR では `CI` が動きます。`Update Guide` は、ラベル「撮り直し」を付けた PR と、`release/*` への push でだけ動きます。どちらで撮るかは、[ガイドの撮り直しの決まり](../release.md#ガイドの撮り直し)に従います。

ドキュメントだけの PR（変更がすべて `*.md`、`docs/`、`.claude/` のもの）では、どちらも動きません。ドキュメントの変更ではテストする意味がないためです。

`Update Guide` の流れ:

1. 撮るブランチを取得し、`VITE_GUIDE_SCENARIOS=true` でビルドします。
2. プレビューサーバーを起動し、`npm run guide` で全画像を撮影し、動画を録画して、Markdown を生成します。FFmpeg は apt で入れます（`.deb` はキャッシュされ、導入の秒数がログに出ます）。
3. 画像ごとに前の版と比べます。ほぼ同じならログに `同じ <id>` と出て差し替えません。違えば `更新 <id>` と出て置き換えます。
4. `frontend/public/guide/images`、`frontend/public/guide/videos`（字幕を含む）、`frontend/src/guide/videoTimeline.json`、`frontend/scripts/guide/keyframes`、`docs/manual` のどれかに差分があれば、`github-actions[bot]` が `docs: 遊び方ガイドのスクリーンショットと動画を更新 [skip ci]` というコミットを同じブランチに push します（`release/*` では `[skip ci]` を付けません。付けると、このあと作る `main` への PR で CI が動かないためです）。差分がなければ何もしません。

知っておくこと:

- bot のコミットでは `[skip ci]` により CI も Update Guide も再実行されません。PR の最新コミットにチェックが付かないことがありますが、直前の自分のコミットの結果を確認してください。
- **bot がコミットした後は、次の作業の前に `git pull` してください。** pull せずにコミットすると、push が拒否されます。
- fork からの PR では Update Guide は動きません。
- GitHub は、コミットメッセージに `[skip ci]` があると push や PR のワークフローを省略します。squash merge でマージ時のメッセージに bot のコミットメッセージが含まれると、`main` の CI まで省略されるおそれがあります（このリポジトリで起きた事例ではありません。マージコミットを使うか、メッセージから `[skip ci]` を消してください）。

## 実例: PR #4

「待った」ボタンの追加と、「局面リセット」から「初めからやり直す」への改名を行った PR です。

| 順 | 出来事 |
|---|---|
| 1 | 内容定義を更新し、待ったの手順と画像 `undo-done` を追加して PR を作成。画像と `docs/manual/README.md` は含めなかった |
| 2 | Update Guide が 17 枚を撮影。`undo-done` を追加し、既存の 16 枚を差し替え、マニュアルを再生成してコミット（ヘッダーは全画像に写るため、全部が変わった） |
| 3 | 一方、同時に動いた CI は E2E で失敗した。ガイドの画像枚数を `16` と決め打ちしていたため |
| 4 | 枚数を内容定義から数えるように直し、あわせて説明文を 1 か所直して push |
| 5 | Update Guide は 17 枚すべてを `同じ` と判定し、`docs/manual/README.md` の 1 行だけをコミットした |
| 6 | その後、新しい画像は手元の撮影分を先にコミットする手順を Skill に追加した |

この例から分かること:

- 画面の共通部分（ヘッダーなど）を変えると、全画像が差し替わります。
- 説明文だけの修正では、画像は変わらずマニュアルだけが更新されます。
- 画像の枚数のように、内容定義から計算できる値はテストに直接書かないでください。
- 手順 6 の「新しい画像はコミットする」を守ると、1 のような PR でも画像の読み込みの確認が最初の CI から通ります。

## CI の所要時間の目安

PR #4 の最後の実行（2026-12-11）の値です。

| 対象 | 時間 |
|---|---|
| CI 全体 | 約 4 分（237 秒） |
| E2E | 9 ジョブ（3 ブラウザ × 3 分割）、各 54 件 |
| E2E のテスト実行（1 ジョブ） | 20〜98 秒 |
| Update Guide | 約 1 分（58 秒） |

並列化する前は、E2E のテスト実行だけで 5.6〜9.6 分かかっていました。ジョブの開始待ちがあると、全体の時間は延びます。

## 手元で E2E を回すときの注意

ブラウザは CPU を多く使います。全部（3 ブラウザ）は CI に任せ、手元では **Chromium だけ・`--workers=1`** から始めてください。

```bash
docker-compose up -d
docker-compose --profile guide run --rm guide sh -c "npm ci && npm run test:e2e -- --project=chromium --workers=1"
```

ガイドのテストだけを実行する場合:

```bash
docker-compose --profile guide run --rm guide sh -c "npm ci && npm run test:e2e -- guide.spec.ts --project=chromium --workers=1"
```

`playwright.config.ts` の `workers` は、手元では `2`、CI（環境変数 `CI` がある場合）では Playwright の既定値です。`retries` は手元が `0`、CI が `1` です。指定なしで実行すると、3 ブラウザすべてが 2 並列で動きます。

## 困ったときの確認場所

### GitHub Actions

```bash
gh run list --limit 10
gh run view <run-id> --log-failed     # 失敗したステップのログ
gh run view <run-id> --log            # 全ログ（更新・同じ の判定もここ）
```

E2E が失敗すると、レポートがアーティファクト `playwright-report-<browser>-<shard>`（例: `playwright-report-chromium-1`）として 7 日間保存されます。

```bash
gh run download <run-id> -n playwright-report-chromium-1 -D /tmp/report
npx playwright show-report /tmp/report
```

`Update Guide` はアーティファクトを保存しません。ログを確認してください。

### よくある症状

| 症状 | 確認すること |
|---|---|
| `…を開けませんでした（HTTP …）` や接続エラー | `docker-compose up -d` を実行したか。`docker-compose logs -f frontend` で起動を確認する。`vite.config.ts` の `allowedHosts` に `frontend` があるか |
| `失敗 <id>:` のあとにタイムアウト | `content.ts` の `target` の名前が、画面の文言と一致しているか。1 要素に定まるか（`npm run test` の `targets.test.tsx` で分かる） |
| `指せない手です: <手>` | `scenarios.ts` の手順の指定が間違っている |
| ブラウザが起動しない | `package.json` の `playwright` と `docker-compose.yml` のイメージのタグが同じバージョンか |
| 依存を足した後に `Cannot find module` | `docker-compose up -d --build -V` で `frontend` を作り直す。`guide` は毎回の `npm ci` で入る |
| E2E で `?scenario=` のテストだけ失敗する | ビルドに `VITE_GUIDE_SCENARIOS=true` を付けたか |
| Update Guide の push が失敗する | `permissions: contents: write` があるか。実行中に自分が push していないか |
| Update Guide が動かない | PR にラベル「撮り直し」が付いているか（`release/*` では要らない）。fork からの PR ではないか。PR にコンフリクトがないか |

Playwright のバージョンを上げるときは、`package.json` の `playwright` と `@playwright/test`、`docker-compose.yml` のイメージのタグを、同じ値にそろえます。
