# 遊び方ガイドの自動生成

1 つの内容定義から、次の 4 つを作ります。

1. アプリ内の「遊び方」ダイアログ
2. `docs/manual/README.md`
3. 赤枠と丸数字の付いたスクリーンショット（`frontend/public/guide/images/<id>.png`）
4. 操作動画（`frontend/public/guide/videos/<id>.mp4`。3 本）

## 仕組み

| ファイル                               | 役割                                                                                                               |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `src/guide/types.ts`                   | 内容の型                                                                                                           |
| `src/guide/content.ts`                 | ガイドの内容（`GUIDE`）。文章、撮影シナリオ、操作、注釈対象                                                        |
| `src/guide/scenarios.ts`               | `?scenario=<名前>` で再現する画面の状態                                                                            |
| `src/guide/markdown.ts`                | Markdown への変換                                                                                                  |
| `scripts/guide/capture.ts`             | Playwright で撮影する                                                                                              |
| `scripts/guide/highlight.ts`           | 赤枠と丸数字を重ねて撮影する（赤枠は要素の見えている範囲だけ）                                                     |
| `scripts/guide/annotation-layout.ts`   | 赤枠と丸数字の配置を決める（隣の注釈と重ならないように詰める）                                                     |
| `scripts/guide/annotation-quality.ts`  | 注釈の見た目を検査する（赤枠・丸数字が画面の外にはみ出す、丸数字や赤枠の線が文字にかかる）。撮影は止めず警告にする |
| `scripts/guide/annotation-report.json` | 撮影が書き出す注釈の品質の報告（警告のある画像だけ）。人が確かめる「要確認」の画像の一覧                           |
| `scripts/guide/generate-markdown.ts`   | `docs/manual/README.md` を書き出す                                                                                 |
| `scripts/guide/capture-video.ts`       | 操作動画を録画して MP4 にする                                                                                      |
| `scripts/guide/video-overlay.ts`       | 動画に写す仮想カーソルとクリックの波紋                                                                             |
| `scripts/guide/video-manifest.ts`      | 撮り直しを判断するマニフェスト（`RECORDER_VERSION` もここ）                                                        |
| `scripts/guide/encode.ts`              | FFmpeg で MP4 に変換し、ffprobe で長さと大きさを検査する                                                           |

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

`guide` サービスのイメージは `frontend/Dockerfile.guide` で作ります。Playwright 公式イメージに、
動画への変換に使う FFmpeg（`ffprobe` を含む）を足したものです。初回は `docker-compose --profile guide build guide`
（または最初の `run`）でビルドされます。

Playwright のバージョンを上げるときは、`package.json` の `playwright` と
`frontend/Dockerfile.guide` の `FROM` のタグを同じ値にそろえます。

## 注釈の品質の検査

撮影のたびに、注釈（赤枠と丸数字）の見た目を検査します（`annotation-quality.ts`）。

| 検査                                                       | 扱い                                           |
| ---------------------------------------------------------- | ---------------------------------------------- |
| 赤枠どうしの重なり・2px 未満の間隔、丸数字の置き場所がない | エラー（撮影を止める。`annotation-layout.ts`） |
| 赤枠・丸数字が画面の外にはみ出す                           | 警告                                           |
| 丸数字が画面の文字にかかる                                 | 警告                                           |
| 赤枠の線（白い縁取りを含む）が画面の文字にかかる           | 警告                                           |

- 文字の位置は、撮影のときに画面の文字（行ごとの矩形）を測って使います。ダイアログ（`<dialog>` か `aria-modal="true"`）が開いているときは、背後の文字は影で隠れているので、ダイアログの中の文字だけを対象にします。
- 丸数字は、枠の四隅と辺の中央のうち、ほかの枠と重ならない場所の中から、文字との重なりがいちばん小さい場所に置きます（同じなら左上 → 右上 → 左下 → 右下 → 上 → 下 → 左 → 右の順で先の場所）。
- スクロールする欄で下が切れた要素（対局履歴の一覧など）は、赤枠の下端を最後まで見えている行の下にそろえます。途中で切れた行の文字を枠の線が横切らないようにするためで、計算は 1 回だけです（警告が消えるまで撮り直すような繰り返しはしません）。
- 警告のある画像は `annotation-report.json` に書き出し、撮影の最後に「要確認」として一覧を表示します。`--only` で撮ったときは、その画像の分だけ差し替えます。警告は撮影を止めないので、人が画像を開いて確かめます。

## 操作動画

「遊び方」の 3 つのセクション（開始・持ち駒・成り）に、操作を見せる動画を付けています。
動画は `GuideSection.video`（`src/guide/types.ts` の `GuideVideo`）で定義します。

| id                 | セクション | 題名                       |
| ------------------ | ---------- | -------------------------- |
| `start-and-move`   | start      | 対局の始め方と駒の動かし方 |
| `drop-piece`       | drop       | 持ち駒の打ち方             |
| `promotion-choice` | promotion  | 成るかどうかの選び方       |

```bash
# 3 本すべて（`npm run guide` にも含まれる。撮影 → 録画 → Markdown の順）
# voicevox サービス（読み上げ用のエンジン）も一緒に起動する
docker-compose --profile guide run --rm guide sh -c "npm ci && npm run guide:video"
# 1 本だけ
docker-compose --profile guide run --rm guide sh -c "npm ci && npm run guide:video -- --only <id>"
```

### 録画の方法

- 画面は `GUIDE_VIEWPORT`（1440×900）で、`recordVideo` が 1280×800（`GUIDE_VIDEO_SIZE`）で書き出します。時刻は固定なので、動画の中の時計は止まったままです。
- 画面に仮想カーソルを出し（`video-overlay.ts`）、0.6 秒かけて目標へ動かしてから、クリックの波紋（赤い円）を出します。手順の間には待ちを置きます（`GUIDE_VIDEO_STEP_PAUSE`）。
- 手順ごとにキーフレーム（静止画）を撮ります。録画の最初には画面全体を一瞬緑にする目印を出し、変換のときに、それより前を切り落とします。
- 録画した WebM は、FFmpeg で H.264（CRF 28、yuv420p、faststart）の MP4 に変換します。Playwright 同梱の FFmpeg は WebM しか作れないため、別に FFmpeg が必要です。
- 変換後に `ffprobe` で、大きさ（1280×800）、コーデック、長さ（3〜40 秒）、ファイルの大きさを検査します。基準を満たさないとエラーで止まります。

### 撮り直しの判定

動画は録画のたびにバイト列が変わります。そのため、出力を比べても「変わったか」は分かりません。
代わりに、次の 2 つで判断します。

1. 定義のハッシュ（動画の定義、`RECORDER_VERSION`、待ち時間、画面の大きさ）。前回のマニフェストと違えば、撮り直します。
2. キーフレームの比較。前回のキーフレーム（`scripts/guide/keyframes/<id>/NN.png`）と比べ、違う画素が 300 個以下（`compare.ts` の `NOISE_PIXELS`）なら同じとみなします。このとき、R・G・B のどれも差が 2 以下の画素は数えません（`video-manifest.ts` の `KEYFRAME_CHANNEL_TOLERANCE`）。ダイアログの背後の半透明の影は、手元と CI で色が 1〜2 段階違って描かれるためです。

どちらも同じなら動画を書き換えず、ログに `同じ <id>` と出ます。撮り直したときは `更新 <id>（理由）` と出ます。
前回のキーフレームとマニフェスト（`manifest.json`）は `scripts/guide/keyframes/<id>/` に置き、動画と一緒にコミットします。

録画の見た目や変換の設定（カーソルの形、待ち時間以外の FFmpeg の引数など）を変えたときは、
`video-manifest.ts` の `RECORDER_VERSION` を上げてください。上げないと、変えた設定で撮り直されません。

### 出力先

- 動画: `frontend/public/guide/videos/<id>.mp4`
- 字幕とチャプター: `frontend/public/guide/videos/<id>.ja.vtt`、`<id>.chapters.vtt`
- 長さとチャプターの開始秒: `frontend/src/guide/videoTimeline.json`
- キーフレームとマニフェスト: `frontend/scripts/guide/keyframes/<id>/`
- アプリの「遊び方」はこの MP4 を再生します。`docs/manual/README.md` ではサムネイル画像から MP4 へリンクします。

### 字幕とチャプター

字幕（`narration`）は、WebVTT のほかに、**動画に焼き込み**ます（`caption.ts`）。位置は盤のすぐ下（盤の下端 + 12px）で、幅は盤（`.board`）の幅より左右 32px ずつ広く、x は盤の中央にそろえます。見た目は YouTube の字幕に近づけ、黒い半透明の背景（`rgba(8, 8, 8, 0.75)`）に白い文字の 26px で、背景は行ごとに文字の幅だけ付けます。背景には上下の余白を付けません（上下の行の背景が重なって濃く見えるため。描いたときに行ごとの背景の位置を測り、重なればエラー）。字幕は 2 行までで、3 行になるとエラーです。日本語は文節で改行します。下端が動画の 730px を超えるとエラーです（ブラウザの操作バーに隠れるため）。重ねる順は カメラ → 字幕 → テロップ。見た目と配置の決まり（`CAPTION_DESIGN`、版 4）は、字幕のある動画のハッシュに含まれます。字幕の文は焼き込むため構造のハッシュに含まれ、**文を変えたら `guide:audio` ではなく `guide:video` で録画し直します**。VTT は、アプリで非表示の字幕トラックとして残します。

各動画の手順（`GuideVideo.chapters[].steps[]`）には、字幕の文 `narration` を付けられます。
チャプターは、動画の章（`chapters`）がそのまま使われます。

- 字幕は、その手順のカーソルが動き出す時点（手順の開始）から出し、次の手順の開始まで表示します。
- 字幕がある手順は、字幕を読み終える時間を確保するため、操作のあとの待ちが自動で延びます（`types.ts` の `stepPauseSeconds`。1 秒あたり 6 文字）。字幕がない手順は、これまでどおりの待ち（`GUIDE_VIDEO_STEP_PAUSE`）です。
- 録画のたびに、次のファイルを書き出します。
  - `frontend/public/guide/videos/<id>.ja.vtt`: 字幕（WebVTT）
  - `frontend/public/guide/videos/<id>.chapters.vtt`: チャプター（WebVTT）
  - MP4 へのチャプターの埋め込み（`ffprobe -show_chapters` で確かめられます）
  - `frontend/src/guide/videoTimeline.json`: 動画ごとの長さと、チャプターの開始秒。アプリのチャプターの一覧が使います。手で編集しないでください。
- 最初のチャプターは 0 秒から始まります。
- 字幕やチャプターを変えると定義のハッシュが変わるため、通常の録画ではその動画が撮り直されます。字幕は焼き込むので、文を変えたら録画し直します。チャプターの題名だけなら、録画せずに `guide:audio` で直せます（下の「調整の早見表」）。
- 字幕とチャプターを足したため `RECORDER_VERSION` を 2 に上げています。そのため、すべての動画が一度撮り直されます。
- アプリの「遊び方」では、`<video>` に字幕（`kind="subtitles"`）とチャプター（`kind="chapters"`）の `<track>` を付け、動画の下にチャプターの一覧を出します。押すとその位置へ移って再生します。

### 読み上げと効果音

動画には、字幕の文を読み上げる音声と効果音が付きます。読み上げは [VOICEVOX](https://voicevox.hiroshiba.jp/) のエンジンで作ります。

- **エンジンの起動**: Docker では `voicevox` サービス（`voicevox/voicevox_engine:cpu-0.26.2`、プロファイル `guide`）です。`docker-compose --profile guide run --rm guide ...` で `guide` と一緒に起動します。イメージは約 2GB で、初回は取得に時間がかかります。版は固定しています（latest にしない。版が変わると声が変わり、動画が撮り直されます）。
- **接続先**: 環境変数 `VOICEVOX_URL`（省略時は `http://127.0.0.1:50021`）。`guide` サービスでは `http://voicevox:50021` です。エンジンが起動するまでは録画スクリプトが待ち、接続できなければエラーで止まります。
- **声**: 冥鳴ひまり（ノーマル、抑揚 1.3 倍）。設定は `src/guide/content.ts` の `GUIDE.voice` です。
- **待ち時間**: 録画の前に、字幕の文をすべて読み上げた音声にします。字幕のある手順の待ちは、字幕の文字数ではなく、音声の長さで決まります。
- **読みの辞書**: `src/guide/pronunciation.ts`。読み間違えた語は、ここに足します。
- **効果音**: クリックなどの効果音は、FFmpeg で合成します（外部の素材は使いません）。音量は `GUIDE.voice` の `0.35` です。
- **音量**: 読み上げと効果音を FFmpeg で混ぜ、loudnorm を 2 パス（1 回目で測り、2 回目でその値を使ってそろえる）で -16 LUFS にします。AAC の音声として MP4 に入れます。
- **録画開始のずれ**: 録画の最初に画面へ一瞬出す目印（緑）の位置を測り、読み上げと効果音の開始をそのぶん補正します。
- **`RECORDER_VERSION`**: 読み上げと効果音を足したため 3 に上げています。そのため、すべての動画が一度撮り直されます。
- **クレジット**: 「音声: VOICEVOX:冥鳴ひまり」を、アプリの「遊び方」の末尾と `docs/manual/README.md` の末尾に出します。

### 調整の早見表

動画を微調整するときは、何を変えたいかで編集する場所と作り直すコマンドが決まります。
コマンドはすべてリポジトリ直下で実行します（`<id>` は `start-and-move`、`drop-piece`、`promotion-choice`）。

| 変えたいこと                             | 編集する場所                        | 作り直すコマンド                                               |
| ---------------------------------------- | ----------------------------------- | -------------------------------------------------------------- |
| 字幕と読み上げの文（画面は変えていない） | `content.ts` の `narration`         | `guide:video -- --only <id>`（字幕を焼き込むため）             |
| 画面の文言・配置・操作の変更に合わせる   | `content.ts`                        | `guide:video -- --only <id>`（`guide:audio` は使わない）       |
| テロップ（文・位置・長さ）               | `content.ts` の `telop`             | `guide:video -- --only <id>`（`guide:audio` では変えられない） |
| カメラワーク（寄る対象・倍率・戻す手順） | `content.ts` の `camera`            | `guide:video -- --only <id>`（`guide:audio` では変えられない） |
| 読み間違い                               | `pronunciation.ts`                  | `guide:audio`                                                  |
| 話す速さ・抑揚・声の高さ・話者           | `content.ts` の `GUIDE.voice`       | `guide:audio`（速さを下げると収まらないことがある）            |
| 効果音の音量（読み上げとの釣り合い）     | `GUIDE.voice.sfxVolume`             | `guide:audio`                                                  |
| 全体の音量                               | 調整しない（下の注を参照）          | －                                                             |
| 手順の間                                 | `pauseAfter`                        | `guide:video -- --only <id>`（録画が必要）                     |
| 操作・手順の追加・削除・シナリオ         | `content.ts` の `chapters`・`steps` | `guide:video -- --only <id>`                                   |
| チャプターの題名                         | `content.ts` の `chapters` の題名   | `guide:audio`                                                  |

```bash
# 音声だけ作り直す（録画しない。1 本だけなら -- --only <id>）
docker-compose --profile guide run --rm guide sh -c "npm ci && npm run guide:audio -- --only start-and-move"
# 録画からやり直す
docker-compose --profile guide run --rm guide sh -c "npm ci && npm run guide:video -- --only start-and-move"
```

どちらも `voicevox` サービスが一緒に起動します。

- 全体の音量は、2 パスの loudnorm で -16 LUFS に固定しています。`volumeScale` を変えても、最終的な大きさはほぼ変わりません。読み上げと効果音の釣り合いは `sfxVolume` で変えます。

### `guide:audio`（音声だけの作り直し）

`npm run guide:audio`（`capture-video.ts --audio-only`）は、録画しません。そのため、**画面（文言・配置・操作）を変えたときは使いません**。字幕だけ直すと、動画に古い画面が残ります。CI の録画では、最初の画面を含むキーフレームで画面の変化を検出して作り直しますが、手元で確かめるときは `guide:video` で録画してください。いまの MP4 の映像とマニフェストに残した手順の時刻を使い、読み上げを合成し直し、効果音と混ぜ、音量をそろえて MP4 を作り直します。
字幕とチャプターの文と題名、`videoTimeline.json` も書き直します。3 本で 60 秒以内が目標です。VOICEVOX が必要です。

次の場合は、何も書き換えずに終了コード 1 で終わります。そのときは `npm run guide:video -- --only <id>` で録画からやり直します。

- 操作、間（`pauseAfter`）、効果音、シナリオ、手順の数が変わった（構造のハッシュが違う）。
- 新しい読み上げが長くて、次の手順の開始までに収まらない。ログに手順ごとに「◯秒足りません」と出ます。

成功すると、マニフェストの定義のハッシュを更新します。そのため、次の通常の録画（CI の `Update Guide` を含む）で画面が同じなら、動画は作り直されません。

### テロップ

手順（`GuideVideoStep`）に `telop` を付けると、強調の文字を**映像に焼き込み**ます（字幕と違い、GitHub で MP4 を直接開いても見えます）。読み上げはしません。

```ts
telop: { text: '歩は 1 マス前に進めます', steps: 1 }
```

- `text`: 1 行、空白を含めて 13 文字以内（`GUIDE_TELOP_MAX_CHARS`）。左に「▶ ガイド」の札が付く分だけ横に長くなるため、全角 13 文字が、盤の左右の列の間（約 536px）に余白付きで収まる長さにしています。
- `position`: `'top-left'`（既定。本体の左上を動画の (12, 4) に置く）か `'middle'`（縦の中央。盤に重なる）。盤の下は字幕の場所です。
- `steps`: 表示する手順の数（既定 1）。開始はその手順の開始、終わりは `steps` 個あとの手順の開始（なければ動画の終わり）。手順はチャプターをまたいで通しで数えます。
- 1 本の動画で 3 つまで（`GUIDE_TELOP_MAX_PER_VIDEO`）。フェードイン・フェードアウトは各 0.3 秒。

書き方の決まり:

- 読み上げの言い換えではなく、覚えてほしい要点だけにする。
- 大事な情報を入れない。読み上げや字幕で分からない情報を、テロップだけで伝えない（音声読み上げの利用者に届かないため）。

仕組み:

- 文字の画像は `telop.ts` が Chromium（録画に使ったブラウザ）で描き、背景が透明な PNG にします。見た目は、字幕（黒地に白文字）や盤の木目と見分けがつくよう、左に紺の帯「▶ ガイド」、右にレモン色（`#FFE14D`）の地に紺の本文、全体を紺の縁で囲んだ形です。値は `TELOP_STYLE` の 1 か所で定義しています。FFmpeg の `drawtext` は日本語が崩れるため使いません。描いた文字が定義の `text` と違えばエラーにします。
- `'top-left'` は、録画中にヘッダー中央の手番の表示（`.turn-indicator`）の位置を測り、8px 以上離れていなければ、文と理由が分かるエラーにします（文を短くしてください）。`'middle'` は、本体の下端が字幕の上端（盤の下端 + 12px）を超えるときエラーにします。
- `encode.ts` が、PNG を FFmpeg の `overlay` で記録した時刻どおりに重ねます。長さを測る下書きの変換には付けません。
- 見た目と配置の決まり（`TELOP_DESIGN`）は、テロップのある動画のハッシュにだけ含まれます。見た目を変えると、テロップのある動画だけが作り直されます。
- `telop` は構造のハッシュに含まれます。**テロップを変えたら `guide:video` で録画し直します**（`guide:audio` は今の MP4 の映像を使い回すため、焼き込み済みのテロップを変えられず、「操作・間・テロップ・カメラが変わりました」と止まります）。

### カメラワーク

手順に `camera` を付けると、その手順の開始で画面の一部に寄り（ズームイン）、`'reset'` で全体に戻ります（ズームアウト）。録画のあとに FFmpeg で映像を切り抜いて拡大します。

```ts
camera: { target: css('[aria-label^="７七 "]'), zoom: 2 }   // 7七に 2 倍で寄る
camera: 'reset'                                              // 全体に戻る
```

- `target`: 寄る対象。注釈と同じ指定方法です。`zoom` を省くと、対象が画面の 6 割に収まる倍率になります（1〜2 倍）。
- 寄る・戻るは 0.8 秒（`GUIDE_CAMERA_MOVE_SECONDS`）で、余弦曲線でなめらかに動きます。録画では、カメラが動くあいだはカーソルを動かさずに待ちます。
- 寄るのは細かい操作（駒やマスを選ぶ）のときだけにします。寄ったら、操作が終わった手順で必ず `'reset'` で戻し、動画の最後は全体で終えます（定義の検査で確かめます）。

仕組み:

- 録画のときに、手順の開始の時点の対象と盤の位置を測り、マニフェストの `timeline.steps[].camera` に記録します。キーフレームは等倍のまま撮るので、カメラを足しても撮り直しの判定は変わりません。
- `camera.ts` が、記録から時刻ごとの倍率と中心を計算し（各カメラの差を余弦曲線で足し合わせる）、同じ値から FFmpeg の `zoompan` の式を作ります。映像を 4 倍に広げてから `zoompan` にかけ、動きのかくつきを抑えます。ズームのあとでテロップを重ねるので、テロップは拡大されません。
- 寄っても、拡大した盤の下端が元の位置より下に出ないよう、切り抜きの上端に下限（盤の下端 ×（1 − 1/倍率））を付けます。盤のすぐ下に焼き込む字幕が、拡大した盤に重ならないためです。
- 組み立ての前に、寄っている対象が画面と字幕の上端（盤の下端 + 12px）より上に映るか、表示中のテロップと重ならないか、動きどうしが重ならないか、最後が全体で終わるかを検査し、問題があれば止めます。
- カメラの決まり（`CAMERA_DESIGN`）は、カメラのある動画のハッシュにだけ含まれます。**位置や倍率の計算を変えたら `CAMERA_DESIGN.version` を上げます**（上げないと、計算を変えても動画が作り直されません）。

## CI

`.github/workflows/update-guide.yml` は、`frontend/src/` か `frontend/scripts/guide/` を変更した
プルリクエストで撮影と録画をし、差分があれば PR のブランチにコミットします
（画像、動画、字幕、`videoTimeline.json`、キーフレーム、`docs/manual`）。

- FFmpeg は apt で入れます。`.deb` は `actions/cache` に保存し、キーは `guide-ffmpeg-<ImageOS>-<ImageVersion>`（ブラウザの E2E のキャッシュとは別）です。導入にかかった秒数はログに出ます。
- ジョブには 20 分の `timeout-minutes` があります。
- 読み上げ用の VOICEVOX エンジンは、ジョブの `services:` で起動します。ジョブは runner の上で直接動くので、録画の手順には `VOICEVOX_URL=http://127.0.0.1:50021` を渡します。

- fork からのプルリクエストでは実行しません。
- `GITHUB_TOKEN` で push したコミットでも、PR のワークフローの実行が承認待ちとして作られることがあります。
  そのため bot のコミットには `[skip ci]` を付け、各ジョブで `github-actions[bot]` を除外しています。
  bot のコミットにはチェックの結果が付かないので、必須チェックが待機のままになる場合は、手元から空でないコミットを追加してください。
- 画像はフォントの描画に影響されるため、手元（Docker）と CI で差分が出ることがあります。
  既存の画像は CI に撮り直しを任せ、手元で撮った版はコミットしません。新しく足した画像だけは、
  PR を作った直後の CI（ガイドの E2E）が通るように、手元で撮った版をコミットします。
  新しい動画も同じです。ガイドの E2E が動画の読み込みと長さを確かめるため、手元で録画した MP4 とキーフレームをコミットします。
  既存の動画は、キーフレームが同じなら CI でも書き換わりません。

## スクロールする欄の中の要素

- 注釈の対象が一部でも見えていれば、撮影前にスクロールしない。見えていない対象だけを画面に出す。
  長い一覧を出そうとしてスクロールすると、同じ欄の上にある別の対象（統計など）が画面の外に出てしまうため。
- 赤枠は、スクロールする欄と画面からはみ出した部分を除いた、実際に見えている範囲に付ける。
