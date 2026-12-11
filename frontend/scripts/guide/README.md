# 遊び方ガイドの自動生成

1 つの内容定義から、次の 3 つを作ります。

1. アプリ内の「遊び方」ダイアログ
2. `docs/manual/README.md`
3. 赤枠と丸数字の付いたスクリーンショット（`frontend/public/guide/images/<id>.png`）

## 仕組み

| ファイル                             | 役割                                                        |
| ------------------------------------ | ----------------------------------------------------------- |
| `src/guide/types.ts`                 | 内容の型                                                    |
| `src/guide/content.ts`               | ガイドの内容（`GUIDE`）。文章、撮影シナリオ、操作、注釈対象 |
| `src/guide/scenarios.ts`             | `?scenario=<名前>` で再現する画面の状態                     |
| `src/guide/markdown.ts`              | Markdown への変換                                           |
| `scripts/guide/capture.ts`           | Playwright で撮影する                                       |
| `scripts/guide/highlight.ts`         | 赤枠と丸数字を重ねて撮影する（赤枠は要素の見えている範囲だけ） |
| `scripts/guide/generate-markdown.ts` | `docs/manual/README.md` を書き出す                          |

撮影の条件は固定しています。画面サイズは `GUIDE_VIEWPORT`、時刻は 2026-12-10 21:00（日本時間）、
ロケールは `ja-JP`、動きは `reducedMotion: 'reduce'` です。

## 使い方（Docker）

リポジトリ直下で実行します。

```bash
docker-compose up -d
docker-compose --profile guide run --rm guide sh -c "npm ci && npm run guide"
```

1 枚だけ撮り直す場合:

```bash
docker-compose --profile guide run --rm guide sh -c "npm ci && npm run guide:capture -- --only <id>"
```

`guide` サービスは Playwright 公式イメージを使い、`node_modules` は専用のボリュームに入れます。
接続先は環境変数 `BASE_URL`（`guide` サービスでは `http://frontend:8080`）です。
Vite の dev サーバーが `frontend` というホスト名を受け付けるように、
`vite.config.ts` の `server.allowedHosts` に `frontend` が必要です。

Playwright のバージョンを上げるときは、`package.json` の `playwright` と
`docker-compose.yml` のイメージのタグを同じ値にそろえます。

## CI

`.github/workflows/update-guide.yml` は、`frontend/src/` か `frontend/scripts/guide/` を変更した
プルリクエストで撮影し、差分があれば PR のブランチにコミットします。

- fork からのプルリクエストでは実行しません。
- `GITHUB_TOKEN` で push したコミットでも、PR のワークフローの実行が承認待ちとして作られることがあります。
  そのため bot のコミットには `[skip ci]` を付け、各ジョブで `github-actions[bot]` を除外しています。
  bot のコミットにはチェックの結果が付かないので、必須チェックが待機のままになる場合は、手元から空でないコミットを追加してください。
- 画像はフォントの描画に影響されるため、手元（Docker）と CI で差分が出ることがあります。
  既存の画像は CI に撮り直しを任せ、手元で撮った版はコミットしません。新しく足した画像だけは、
  PR を作った直後の CI（ガイドの E2E）が通るように、手元で撮った版をコミットします。

## スクロールする欄の中の要素

- 注釈の対象が一部でも見えていれば、撮影前にスクロールしない。見えていない対象だけを画面に出す。
  長い一覧を出そうとしてスクロールすると、同じ欄の上にある別の対象（統計など）が画面の外に出てしまうため。
- 赤枠は、スクロールする欄と画面からはみ出した部分を除いた、実際に見えている範囲に付ける。
