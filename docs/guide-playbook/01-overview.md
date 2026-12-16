# 01 全体像

この章では、遊び方ガイドの仕組みを、手を動かす前につかみます。手順はありません。実際の作業は [02 環境の準備](02-setup.md) から始めます。

## 1 つの内容定義から作られるもの

内容の元は、次の 2 つの TypeScript ファイルです。ここだけを手で書きます。

- `frontend/src/guide/content.ts`: 遊び方の内容（`GUIDE`。文章、撮影シナリオ、操作、注釈の対象、動画の定義）
- `frontend/src/guide/tactics/content.ts`: 戦法のガイドの内容（`GUIDE_TACTICS`）

この内容から、次の 5 つが作られます。

| 成果物 | 置き場所 | 作るコマンド |
| --- | --- | --- |
| アプリ内の「遊び方」ダイアログ | `frontend/src/guide/GuideDialog.tsx`（内容を読んで表示する） | 作る必要なし（内容を変えれば変わる） |
| 注釈付きの静止画（赤枠と丸数字つき PNG） | `frontend/public/guide/images/<id>.png` | `npm run guide:capture` |
| 操作動画（MP4）と字幕・チャプター（vtt） | `frontend/public/guide/videos/<id>.mp4`、`<id>.ja.vtt`、`<id>.chapters.vtt` | `npm run guide:video` |
| Markdown のマニュアル | `docs/manual/README.md`、`docs/manual/tactics/<戦法>.md` | `npm run guide:markdown` |
| 注釈の品質の報告 | `frontend/scripts/guide/annotation-report.json` | 撮影が書き出す |

3 つを続けて実行するのが `npm run guide`（`guide:capture` → `guide:video` → `guide:markdown`）です。

## 処理の流れ

```text
 手で書く                                   自動で作る
 ─────────                                  ─────────
 src/guide/content.ts ──┐
 src/guide/tactics/     ├─(1) 撮影用シナリオ ─(2) Playwright が画面を操作して撮影
   content.ts           │     scenarios.ts        capture.ts ── highlight.ts（赤枠と丸数字）
   sequences.ts         │     ?scenario=<名前>               └─ checks/（注釈の検査 層 1〜4）
 src/guide/             │                                         │
   pronunciation.ts ────┤                                         ├─→ public/guide/images/*.png
                        │                                         └─→ scripts/guide/annotation-report.json
                        │
                        ├─(3) Playwright で録画 ＋ VOICEVOX で読み上げ ＋ FFmpeg で MP4 に
                        │     capture-video.ts
                        │       ├─→ public/guide/videos/*.mp4、*.ja.vtt、*.chapters.vtt
                        │       ├─→ src/guide/videoTimeline.json
                        │       └─→ scripts/guide/keyframes/<動画 id>/（キーフレームと manifest.json）
                        │
                        └─(4) generate-markdown.ts ─→ docs/manual/README.md、docs/manual/tactics/*.md
```

どの段階も「入力の指紋」（入力が前回と同じかを見分けるための短い目印）を比べ、入力が同じ画像・動画は撮り直しません。指紋の仕組みは [07 CI と自動更新](07-ci.md) で説明します。

画面を変えて PR を出すと、GitHub Actions が同じ処理を行い、変わった画像・動画・Markdown を PR のブランチにコミットします（[07 CI と自動更新](07-ci.md)）。

## ファイルの地図

パスはリポジトリ直下からの相対パスです。

### `frontend/src/guide/`（内容と、アプリ内の表示）

| ファイル | 役割 |
| --- | --- |
| `types.ts` | 内容の型（`GUIDE_VIEWPORT` もここ） |
| `content.ts` | 遊び方の内容 `GUIDE` |
| `scenarios.ts` | `?scenario=<名前>` で再現する画面の状態 |
| `scenarioFromUrl.ts` | URL のシナリオ名を読む（本番のビルドでは無効） |
| `targets.ts`、`adjust.ts` | 戦法の注釈の対象を短く書く関数、手動の調整（adjust）の値の検査 |
| `pronunciation.ts` | 読み上げの読みの辞書 |
| `shots.ts`、`videos.ts` | 全部の静止画・動画の一覧を作る |
| `markdown.ts` | 内容から Markdown を作る |
| `GuideDialog.tsx`、`GuideDialog.css` | アプリ内の「遊び方」ダイアログ |
| `videoTimeline.json` | 動画のチャプターの時刻（録画が書き出す。手で編集しない） |

### `frontend/src/guide/tactics/`（戦法のガイド）

| ファイル | 役割 |
| --- | --- |
| `content.ts` | 戦法ごとの場面と注釈 |
| `sequences.ts` | 戦法ごとの指し手 |
| `textMarks.ts` | 説明文と赤枠の食い違いを見つける検査 |
| `video.ts` | 戦法の動画の定義（`TACTIC_VIDEO_IDS` で動画にする戦法を選ぶ。現在は `bougin` のみ） |

### `frontend/scripts/guide/`（撮影・録画・検査）

| ファイル | 役割 |
| --- | --- |
| `capture.ts` | 静止画の撮影の入口 |
| `highlight.ts`、`annotation-layout.ts` | 赤枠と丸数字を重ねる、配置を決める |
| `compare.ts` | 前の画像との比較（描画の揺れの判定） |
| `annotation-report.ts`、`annotation-adjust.ts` | 注釈の品質の報告、手動の調整 |
| `fingerprint.ts` | 画像の入力の指紋 |
| `capture-video.ts`、`video-manifest.ts` | 動画の録画の入口、動画の入力の指紋とマニフェスト |
| `tts.ts`、`narration.ts`、`caption.ts`、`telop.ts`、`camera.ts`、`sfx.ts`、`encode.ts`、`vtt.ts` | 読み上げ、字幕、テロップ、カメラ、効果音、エンコード、字幕ファイル |
| `readings.ts`、`check-readings.ts` | 読みの検査 |
| `plan.ts`、`summary.ts` | CI が撮る数を決める、PR の要約を作る |
| `generate-markdown.ts` | `docs/manual` の書き出し |
| `annotation-report.json`、`annotation-adjust.lock.json` | 報告と、手動調整の記録（撮影が書く） |
| `keyframes/<動画 id>/` | 動画ごとのキーフレーム（動画が変わったかを判定する要所の画面）と `manifest.json` |
| `candidates/` | `--candidates` が作る確認用の画像 |
| `README.md` | 仕組みの短い説明 |

### `frontend/scripts/guide/checks/`（注釈の検査の部品）

| ファイル | 層 |
| --- | --- |
| `placement.ts` | 層 1 配置 |
| `target.ts` | 層 2 対象 |
| `appearance.ts` | 層 3 見た目 |
| `change.ts` | 層 4 変化 |
| `index.ts`、`sampling.ts`、`types.ts`、`fixtures.ts` | 検査の登録、画像の抜き出し、型、テスト用のデータ |

検査の読み方は [03 静止画の更新](03-still-images.md)、[08 人の確認](08-review.md) にあります。

### 成果物と、その他の場所

| 場所 | 中身 |
| --- | --- |
| `frontend/public/guide/images/` | 静止画 |
| `frontend/public/guide/videos/` | 動画と字幕・チャプターの vtt |
| `docs/manual/` | 生成した Markdown（`README.md` と `tactics/`） |
| `docs/guide-tactics/` | 戦法ごとの構成案（人が書く構成案。[04 戦法のガイドを足す](04-tactics.md)） |
| `frontend/e2e/guide.spec.ts` | 画像・動画が読み込めるかの E2E |
| `.github/workflows/ci.yml` | 型・リント・テスト・ビルド・E2E |
| `.github/workflows/update-guide.yml` | PR ごとに撮り直してコミットする |
| `.github/workflows/guide-full-capture.yml` | 週 1 回の全数の撮り直し（安全網） |
| `.claude/skills/generate-manual/SKILL.md` | Claude Code の Skill。更新の手順を書いてある |
| `docker-compose.yml`、`frontend/Dockerfile.guide` | 撮影用の環境 |

## 決まりごと

1. **自動生成のファイルは手で直さない。** 直すのは元（`content.ts` など）で、直したあとに作り直します。対象は次のとおりです。
   - `frontend/public/guide/images/*.png`、`frontend/public/guide/videos/*`
   - `docs/manual/README.md`、`docs/manual/tactics/*.md`
   - `frontend/src/guide/videoTimeline.json`
   - `frontend/scripts/guide/annotation-report.json`、`annotation-adjust.lock.json`
   - `frontend/scripts/guide/keyframes/`
2. **説明は実装に合わせる。** ガイドに合わせてアプリを変えません。画面の文言は、実装と一字一句そろえます。
3. **撮影・録画は Docker の `guide` サービスで行う。** 手元の Node で直接撮ると、環境が違い画像がずれます（[ハマりどころ 4](../guide-automation/05-pitfalls.md#p4)）。
4. **新しく足した画像・動画は手元のものをコミットする。既存の画像の差し替えは CI に任せる。** 手元と CI で文字の描画がわずかに違うためです。詳しい手順は [03 静止画の更新](03-still-images.md) にあります。
5. **不要になった画像は `git rm` で消す。** 撮影では消えません。
6. **字幕・テロップ・カメラ・画面を変えたら `guide:video` で録画し直す。** `guide:audio` は映像を使い回すので、読みと音量の調整だけに使います（[05 動画の作成](05-video.md)）。
7. **VOICEVOX の版は `cpu-0.26.2` に固定する。** 版が変わると声が変わり、動画が作り直されます（[ハマりどころ 26](../guide-automation/05-pitfalls.md#p26)）。
8. **Playwright の版は、`frontend/package.json` の `playwright` と `frontend/Dockerfile.guide` の `FROM` のタグ（現在は 1.66.0）をそろえる。**
9. **ドキュメントだけの変更では CI は動かない。** `ci.yml` の `paths-ignore` が `**.md`・`docs/**`・`.claude/**` を除いているためです（[07 CI と自動更新](07-ci.md)）。
10. **経緯は記録に残す。** 後で記事にするため、画像と生ログつきで残します（[08 人の確認](08-review.md)）。

## 用語

| 用語 | 意味 |
| --- | --- |
| シナリオ | 撮りたい画面の状態。URL の `?scenario=<名前>` で再現する |
| 注釈 | 画像に重ねる赤枠と丸数字 |
| 指紋 | 入力が前回と同じかを見分ける短い目印（ハッシュ） |
| キーフレーム | 動画が変わったかを判定するための要所の画面 |
| 要確認 | 注釈の検査が人の確認を勧めた画像。報告に一覧が出る |
| VOICEVOX | 読み上げ（音声合成）のエンジン |
