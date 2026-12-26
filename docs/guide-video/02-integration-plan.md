# 02. いまの仕組みへの組み込み方と順番

> **過去の記録**です。書いた当時の設計と経緯で、本数や値がいまと違うことがあります。いまの手順は [手順書（guide-playbook）](../guide-playbook/README.md) を見てください。

## いまの仕組み（出発点）

| 部品 | 役割 |
|---|---|
| `frontend/src/guide/content.ts`（型は `types.ts`） | ガイドの正本。8 セクション・17 枚の撮影定義（シナリオ、撮影前の操作、注釈） |
| `frontend/src/guide/scenarios.ts` | `?scenario=<名前>` で撮影用の局面を再現する（`VITE_GUIDE_SCENARIOS=true` のビルドだけ） |
| `frontend/scripts/guide/capture.ts` | Playwright（Chromium、1440×900、時刻固定）で撮影する |
| `frontend/scripts/guide/highlight.ts` | 赤枠と丸数字を描く（見えている範囲だけ） |
| `frontend/scripts/guide/compare.ts` | 前の画像との差が 300 画素以下なら前の画像を残す |
| `frontend/scripts/guide/generate-markdown.ts` | `docs/manual/README.md` を作る |
| アプリの「遊び方」ダイアログ | 同じ `GUIDE` を表示する |
| `.github/workflows/update-guide.yml` | PR で画面のコードが変わると撮り直し、差分を PR ブランチにコミットする（bot のコミットでは再起動しない） |
| Docker の `guide` サービス | `mcr.microsoft.com/playwright:v1.66.0-noble` で、手元で撮影する |

## 方針

1. **正本は `content.ts` 1 つのままにする。** PDF の YAML ストーリーボードは採らず、同じ内容を `types.ts` の型として足します。こうすると、字幕・チャプター・アプリ内の表示・Markdown がすべて同じ文から作られ、型チェックも効きます。それでも文言や間の調整は、文字の編集だけで済みます。
2. **静止画を正本にし、動画は補助にする。** 動画を付けるのは流れが大事な手順だけです。最初の候補は次の 3 本です。
   - 対局の始め方と駒の動かし方
   - 成り
   - 持ち駒を打つ
3. **外部サービスは増やさない。** 動画は FFmpeg、読み上げは VOICEVOX（Docker）で作ります。保存先はリポジトリのままで、R2・S3・API キーは使いません。
4. **撮り直しは、変わったものだけにする。** 録画は毎回バイト列が変わるので、「変わったかどうか」は入力とキーフレームで判定します（[後述](#撮り直しの判定)）。

## 型の拡張（案）

`GuideSection` に、省略できる `video` を足します。操作の指定には、いまの `GuideTarget`（`{ role, name }` か `{ css }`）と `GuideAction` を使い回します。PDF の `testId` は使いません。

```ts
export interface GuideVideoStep {
  /** 操作。いまの GuideAction に「待つだけ」を足す */
  action: GuideAction | { type: 'wait' }
  /** 字幕と読み上げに使う文（フェーズ 2 から） */
  narration?: string
  /** 読み上げ後の余白（秒）。既定 0.6 */
  pauseAfter?: number
  /** 効果音（フェーズ 3 から）。既定はクリックなら click、それ以外は none */
  sfx?: 'click' | 'success' | 'none'
}

export interface GuideVideoChapter {
  title: string
  steps: GuideVideoStep[]
}

export interface GuideVideo {
  /** ファイル名（拡張子なし）。frontend/public/guide/videos/<id>.mp4 */
  id: string
  /** 開始の局面（いまのシナリオを使い回す） */
  scenario: ScenarioName
  chapters: GuideVideoChapter[]
  /** サムネイルにする静止画の shot.id（既存の画像を使い回す） */
  poster: string
}
```

読み上げの話者・速さ・音量は、動画全体の設定として `GUIDE` の直下に 1 か所だけ置きます。読みの辞書は `frontend/src/guide/pronunciation.ts` に置きます。

## 撮り直しの判定

静止画では「前の画像と比べて同じなら残す」方法で、不要なコミットを防いでいます（`compare.ts`）。動画は録画のたびに中身のバイト列が変わるので、この方法をそのまま当てはめると、PR のたびに bot が動画をコミットし、リポジトリが膨らみます。

そこで、動画ごとに `frontend/public/guide/videos/<id>.json`（マニフェスト）を置き、次の 2 つが前回と同じなら録画結果を捨てて前の動画を残します。

1. **定義のハッシュ:** その動画の `GuideVideo` と、読み上げ設定と辞書をまとめたハッシュ
2. **キーフレーム:** 録画中に、各手順の直後の画面を PNG で撮っておく。それを前回のキーフレームと `compare.ts` で比べ、すべて 300 画素以下の差

「見た目が少し変わっただけでは作り直さない。手順や画面が変わったら作り直す」という PDF の方針（静止画は毎回、動画は構造の変化があったときだけ）を、パスでの絞り込みではなく、画面の実際の見た目で判定できます。

キーフレームを安定させるため、録画中も時刻は固定のままにします（`page.clock.setFixedTime`）。その結果、動画の中の時計は進みません。マニュアルの用途なら問題ないと考えています。

## 順番

### フェーズ 0: 決めることと下調べ（半日）

- 動画を付ける流れ（上の 3 本でよいか）
- GitHub 上のマニュアルでの見せ方: サムネイルから MP4 へのリンクか、GIF か（GitHub は、リポジトリ内の MP4 を README の中で再生しません）
- 読み上げの声（VOICEVOX の話者）と、クレジット表記の場所
- 下調べ:
  - `guide` コンテナと CI に FFmpeg を入れる方法（どちらも初期状態では入っていません。[04 の #2](04-contradictions.md#c2)）
  - 1440×900 で録画したときのファイルの大きさ

### フェーズ 1: 無音の短い動画（PDF の Lv.1）

1. `types.ts` に `GuideVideo` を足し、`content.ts` に 3 本の定義を書く。先にテストを書く。
2. `frontend/scripts/guide/capture-video.ts` を作る。
   - `recordVideo` で録画する。画面の大きさは静止画と同じ 1440×900、出力は 1280×800（同じ縦横比）。
   - 画面に仮想カーソルを描き、クリックの直前に目標まで動かす。クリックのときは波紋を出す（`highlight.ts` の赤と同じ色）。
   - 手順の間は既定 1.2 秒待つ。`slowMo` は使わず、待ち時間で速さを決める。
   - 手順ごとにキーフレームを撮る。
3. `frontend/scripts/guide/encode.ts` で FFmpeg を呼び、H.264（yuv420p、faststart、CRF 28、無音）の MP4 にする。
4. マニフェストで撮り直しを判定する（上記）。
5. 表示する。
   - アプリの「遊び方」: セクションの先頭に `<video controls preload="none" poster=...>` を置く。
   - `docs/manual/README.md`: サムネイル画像を置き、MP4 へリンクする（フェーズ 0 の決定による）。
6. 環境を整える。
   - Docker: `guide` サービス用の Dockerfile を作り、FFmpeg を入れる。
   - CI: `update-guide.yml` で FFmpeg を入れる。E2E と同じ apt のキャッシュを使う。
7. ドキュメントを更新する: Skill `generate-manual`、`frontend/scripts/guide/README.md`、`docs/guide-automation/`

**ここで一度、使ってもらって効果を確かめます。** 音声がなくても十分か、どの流れに効くかを見て、フェーズ 2 以降の範囲を決めます。

### フェーズ 2: 字幕とチャプター（音声なし）

1. `narration` を字幕として使う。`timeline.json`（チャプターと各手順の開始時刻）から、WebVTT の字幕とチャプターを作る。
2. MP4 にチャプター（FFMETADATA）を埋め込む。
3. 「遊び方」の動画に字幕とチャプターを付ける（`<track kind="subtitles">` と `<track kind="chapters">`）。チャプターの一覧をボタンとして並べ、押すとその位置へ飛ぶようにする（ブラウザ標準のチャプター表示は環境によって違うため）。
4. この段階では手順の間の待ち時間を、字幕の長さ（1 文字あたりの読む速さ）から決める。

音声より先に入れるのは、音を出せない場所でも役に立ち、手間も小さいからです。後で音声を足しても、同じ文と時刻の記録をそのまま使えます。

### フェーズ 3: 読み上げと効果音（PDF の Lv.2）

1. Docker の `voicevox` サービス（`voicevox/voicevox_engine` の CPU 版）を、プロファイル `guide` に足す。CI ではサービスコンテナとして動かす。
2. `frontend/scripts/guide/tts.ts` を作る。辞書で読みを置き換えて音声を作り、長さを測る。
3. 録画中は「音声の長さ＋`pauseAfter`」だけ待つ。音声の開始時刻を `timeline.json` に書く。
4. 効果音は外部の素材を使わず、FFmpeg の音の合成機能で作って `frontend/scripts/guide/sfx/` に置く。こうすると素材のライセンスの心配がない。
5. FFmpeg で合成する（`adelay`、`amix`、`loudnorm`）。
6. クレジット表記（例: 「VOICEVOX:〇〇」）を、「遊び方」とマニュアルの末尾に出す。

### フェーズ 4: 人が調整しやすくする道具

- `npm run guide:video -- --only <id>`: 1 本だけ作り直す
- `--audio-only`: 前回の録画と `timeline.json` を使い、読み上げと合成だけやり直す。ただし、音声の長さが変わると映像の待ち時間と合わなくなる。その場合は差を表示し、録画からやり直すよう知らせる。
- Skill `generate-manual` に、動画の定義を更新する手順と、確認する項目（字幕と音声が合っているか、読み間違いがないか）を足す。

### 採らないもの

| PDF の提案 | 採らない理由 |
|---|---|
| YAML のストーリーボード | 正本が 2 つになる。`content.ts` の型を広げれば同じことができ、型チェックも効く |
| R2・S3・Git LFS への保存 | 4 つのツールで完結させるという前回の結論と合わない。3 本で数 MB に収まる見込みなので、リポジトリに置き、撮り直しの判定でコミットの回数を抑える |
| main へのマージ時に作り直す | bot が main に直接 push することになり、レビューを通らない。いまと同じく PR ブランチで作り直す |
| OpenAI TTS | API キーと外部サービスが要る。今の TTS モデルは 2027-01-06 に提供終了予定 |
| Remotion（Lv.3） | マニュアルに派手な演出は要らないという要件と合わない |
| SaaS（Guidde など） | 自動更新ではないので、陳腐化の防止という目的に合わない |
| PR の差分から影響を AI で検知する | このリポジトリは PR ごとに実際に撮り直しているので、検知だけの仕組みは要らない |

## CI の時間の見込み

録画は待ち時間込みで 1 本 20〜40 秒、3 本で約 2 分です。FFmpeg の変換は 1 本数秒、VOICEVOX（CPU）の読み上げは 1 文 1〜2 秒です。`Update Guide` は今の約 2 分から、4〜6 分程度になる見込みです。フェーズ 1 で実際に測り、目標の範囲（[03](03-acceptance-criteria.md)）に収まるかを確かめます。
