# 05 動画の作成

この章では、遊び方ガイドの操作動画（MP4）を足す・直す手順を説明します。
動画は、画面を録画し、読み上げ（音声）・字幕・テロップ・カメラワーク・効果音を重ねて作ります。
すべて 1 つの動画の定義（TypeScript のデータ）から作られるので、定義を直して録画し直せば、ほかの人も同じ動画を作れます。

- 前提: Docker 環境の準備は [02 環境の準備](02-setup.md) を先に済ませてください。
- 静止画の更新は [03 静止画の更新](03-still-images.md)、戦法の場面の書き方は [04 戦法ガイドの追加](04-tactics.md) を見てください。
- 読み上げの読みを直すときは [06 読みの修正](06-readings.md)、CI での自動更新は [07 CI と自動更新](07-ci.md) を見てください。
- 症状から調べるときは [09 トラブルシューティング](09-troubleshooting.md) を見てください。
- 動画を入れたときの経緯と調査は `docs/guide-video/` に残してあります（手順書ではありません）。テロップとカメラは [docs/guide-video/07-telop-and-camera.md](../guide-video/07-telop-and-camera.md) にあります。

## 目次

- [いまある動画と完成基準](#spec)
- [動画の定義の型](#types)
- 作る手順
  - [手順 1. 動画の定義の置き場所を決める](#step1)
  - [手順 2. 操作（steps）を書く](#step2)
  - [手順 3. 字幕と読み上げの文を書く](#step3)
  - [手順 4. テロップを付ける](#step4)
  - [手順 5. カメラワークを付ける](#step5)
  - [手順 6. 効果音と間を決める](#step6)
  - [手順 7. テストを書いて実行する](#step7)
  - [手順 8. 録画して動画を作る](#step8)
  - [録画のルール](#録画のルール)
  - [手順 9. 出力を確かめる](#step9)
- [音声だけ作り直す（guide:audio）](#audio)
- [撮る計画を見る（guide:plan）](#plan)
- [戦法の動画を足す](#tactic)
- [仕組みの要点](#how)
  - [録画と変換の流れ](#flow)
  - [キーフレームと「同じ」の判定](#keyframe)
  - [読み上げ（VOICEVOX）](#voice)
  - [チャプターと字幕のファイル（vtt）](#vtt)
- [うまくいかないとき](#trouble)

<a id="spec"></a>

## いまある動画と完成基準

動画は 23 本あります（遊び方 3 本、戦法 20 本。2026-12-26 時点）。`frontend/public/guide/videos/<id>.mp4` に置かれます。次の表はそのうちの例です（長さとサイズは 2026-12-17 時点の実ファイル）。

| id | 置き場所 | 長さ（`frontend/src/guide/videoTimeline.json`） | サイズ |
| --- | --- | --- | --- |
| `start-and-move` | 遊び方のセクション `start` | 29.92 秒 | 738,507 バイト |
| `drop-piece` | 遊び方のセクション `drop` | 13.8 秒 | 262,363 バイト |
| `promotion-choice` | 遊び方のセクション `promotion` | 11.12 秒 | 237,537 バイト |
| `tactic-bougin` | 戦法 `bougin`（棒銀） | 137.44 秒 | 4,199,274 バイト |

1 本につき、MP4 のほかに字幕 `<id>.ja.vtt`（字幕のある動画だけ）とチャプター `<id>.chapters.vtt` が同じ場所に作られます。

完成基準は `frontend/scripts/guide/encode.ts` の `checkVideoSpec` が、録画のたびに自動で検査します。外れると録画は失敗し、MP4 は書き出されません。

| 項目 | 遊び方の動画（operation） | 戦法の動画（tactic） | コード |
| --- | --- | --- | --- |
| 長さ | 3〜40 秒 | 3〜180 秒 | `MIN_SECONDS`=3、`MAX_SECONDS`=40、`TACTIC_MAX_SECONDS`=180 |
| サイズ | 2,000,000 バイト以下 | 6,000,000 バイト以下 | `MAX_BYTES`、`TACTIC_MAX_BYTES` |
| 映像 | h264・yuv420p・1280×800 | 同左 | `GUIDE_VIDEO_SIZE`（`types.ts`） |
| 音声 | AAC | 同左 | |
| 音量 | -16 LUFS（±1.5） | 同左 | `TARGET_LUFS`、`LUFS_TOLERANCE`（LUFS は音の大きさの単位） |
| チャプター数 | 定義のチャプター数と同じ | 同左 | |

種類は動画の id で決まります。id が `tactic-` で始まれば戦法の動画です（`videoKindOf`）。

このほか、次の決まりがテストで守られます（`frontend/src/guide/content.test.ts`）。

- 遊び方の動画の字幕は、すべての手順にあり、40 文字以下で、「。」で終わる。
- 遊び方の動画の「間の合計の目安」は 40 秒未満（各手順の `stepPauseSeconds` の合計 ＋ 手順数 × 0.65 秒）。
- テロップは 1 本に 3 つまで、1 つ 13 文字まで。

<a id="types"></a>

## 動画の定義の型

![画面の録画に、カメラ・テロップ・字幕・読み上げ・効果音を重ねる](../images/guide-playbook/video-layers.png)

型は `frontend/src/guide/types.ts` にあります。

| 型 | 中身 |
| --- | --- |
| `GuideVideo` | `id`（ファイル名。拡張子なし）・`title`・`scenario`（開始の局面）・`poster`（サムネイルにする静止画の `shot.id`）・`chapters` |
| `GuideVideoChapter` | `title`・`steps`（チャプター = 動画の見出しと頭出しの単位） |
| `GuideVideoStep` | `action`（操作）・`narration`（字幕と読み上げ）・`pauseAfter`（操作のあとの待ち秒）・`sfx`（効果音）・`telop`・`camera` |
| `GuideVideoAction` | `{ type: 'click', target }`、`{ type: 'press', key }`、`{ type: 'wait', seconds }` のどれか |
| `GuideVoiceSettings` | 読み上げの話者と話し方（`GUIDE.voice`。動画全体で 1 か所） |

主な定数（すべて `types.ts`）は次のとおりです。

| 定数 | 値 | 意味 |
| --- | --- | --- |
| `GUIDE_VIEWPORT` | 1440×900 | 録画する画面の大きさ |
| `GUIDE_VIDEO_SIZE` | 1280×800 | 動画の大きさ（録画をこの大きさに縮める） |
| `GUIDE_VIDEO_STEP_PAUSE` | 1.2 秒 | 操作のあとの待ちの既定 |
| `NARRATION_CHARS_PER_SECOND` | 6 | 字幕を読む速さの目安（1 秒あたりの文字数） |
| `NARRATION_GAP_SECONDS` | 0.3 秒 | 読み上げが終わってから次へ進むまでの最小の間 |
| `GUIDE_TELOP_MAX_CHARS` | 13 | テロップの最大文字数 |
| `GUIDE_TELOP_MAX_PER_VIDEO` | 3 | 1 本あたりのテロップの最大数 |
| `GUIDE_TELOP_FADE_SECONDS` | 0.3 秒 | テロップのフェード |
| `GUIDE_CAMERA_MOVE_SECONDS` | 1.2 秒 | カメラが動くのにかける時間 |
| `GUIDE_CAMERA_MAX_ZOOM` | 2 | 倍率の上限 |
| `GUIDE_CAMERA_FILL` | 0.6 | `zoom` を省いたとき、対象が画面に占める割合 |

読み上げの話者と話し方は `frontend/src/guide/content.ts` の `GUIDE.voice` です（現在: VOICEVOX の冥鳴ひまり・ノーマル、`styleId` 14、`speedScale` 1.0、`intonationScale` 1.3、`pitchScale` 0、`volumeScale` 1.0、効果音の音量 `sfxVolume` 0.35）。
値を変えると定義のハッシュが変わり、すべての動画が作り直されます。

<a id="step1"></a>

## 手順 1. 動画の定義の置き場所を決める

動画の定義は、動画の種類によって置き場所が違います。

| 種類 | 置き場所 | 書き方 |
| --- | --- | --- |
| 遊び方の動画 | `frontend/src/guide/content.ts` の `GUIDE.sections[].video` | 手で書く |
| 戦法の動画 | `frontend/src/guide/tactics/video.ts` の `tacticVideo` | 戦法の定義から自動で作る（[戦法の動画を足す](#tactic)） |

録画・計画・タイムラインは、`frontend/src/guide/videos.ts` の `allGuideVideos()` を使います。遊び方の動画のあとに、戦法の動画が並びます。

遊び方の動画を足すときは、次を決めます。

1. `id`: 動画のファイル名（拡張子なし）です。静止画の `shot.id` と重なってはいけません（テストで検査されます）。
2. `scenario`: 録画を始める局面です。`frontend/src/guide/scenarios.ts` の `SCENARIOS` にある名前を使います（例: `start`）。
3. `poster`: サムネイルにする既存の静止画の `shot.id` です（例: `start-dialog`）。
4. セクションに `video: { ... }` を足します。動画はセクションの先頭に表示されます（アプリ内のダイアログと Markdown の両方）。

アプリ内の表示は `frontend/src/guide/GuideDialog.tsx` の `Video` が行い、`<id>.ja.vtt`（字幕）と `<id>.chapters.vtt`（チャプター）を `<track>` として読み込みます。

うまくいかないとき:

- `id` が静止画と重なる、`poster` が存在しない、`scenario` が無い、のどれかなら、手順 7 のテストが落ちます。

<a id="step2"></a>

## 手順 2. 操作（steps）を書く

チャプターごとに `steps` を並べます。1 つの手順（step）が 1 つの操作です。

```ts
{
  title: '駒を動かす',
  steps: [
    {
      action: { type: 'click', target: css('[aria-label^="７七 "]') },
      narration: '先手から指します。動かしたい駒を押すと、動かせるマスに点が付きます。'
    },
    { action: { type: 'click', target: css('[aria-label="７六"]') }, narration: '…。' }
  ]
}
```

（`frontend/src/guide/content.ts` の `start-and-move` より）

- `click`: 仮想カーソルが 0.6 秒（`video-overlay.ts` の `CURSOR_MOVE_MS`）かけて対象へ動き、赤い波紋が出てクリックします。
- `press`: キーを押します（例: `{ type: 'press', key: 'Enter' }`）。
- `wait`: 何もせず `seconds` 秒待ちます。読み上げだけを聞かせたいときに使います（戦法の動画で使われています）。
- 対象（`target`）は、CSS セレクタ `css('...')`、またはロールと名前で書きます。静止画の `marks` と同じ書き方です。盤のマスや持ち駒は `frontend/src/guide/targets.ts` の `cell('７六')`・`hand('先手', '角')` で書けます。
- 手順は、チャプターをまたいで通しで数えます（検査のメッセージは「チャプター 2「駒を動かす」の手順 1」の形で場所を示します）。

うまくいかないとき:

- 録画中に「チャプター ○「…」の手順 ○で失敗しました: 対象の位置が分かりません」と出たら、セレクタが画面の要素に当たっていません。静止画の注釈と同じ要素の探し方なので、[03 静止画の更新](03-still-images.md) の `target` の確かめ方を使ってください。

<a id="step3"></a>

## 手順 3. 字幕と読み上げの文を書く

手順の `narration` に書いた文が、字幕と読み上げの両方になります。

1. 字幕は、その手順の開始から次の手順の開始まで、盤のすぐ上に焼き込まれます。
2. 読み上げは、`frontend/scripts/guide/tts.ts` が VOICEVOX で作ります。読みは `applyPronunciation`（`frontend/src/guide/pronunciation.ts`）で直してから渡します。読みを直す手順は [06 読みの修正](06-readings.md) にあります。
3. 手順の待ち時間は、字幕を読み終わるまでの時間（文字数 ÷ 6 を 0.1 秒単位で切り上げ）より短くなりません（`stepPauseSeconds`）。さらに録画では、読み上げが終わって 0.3 秒たつまで次へ進みません（`narration.ts` の `stepEndMs`）。

書き方の決まり:

- 遊び方の動画: 1 文 40 文字以下で、「。」で終わる（テスト `content.test.ts`）。
- 字幕は 2 行まで（`CAPTION_MAX_LINES`）。字幕は盤のすぐ上に重ね、上端がヘッダーの下（57px、`CAPTION_TOP_LIMIT_PX`）より上に出てもいけません（2026-12-19 の盤まわりのリデザイン #99 で、盤の下から移しました。それまでは下端を 730px までにしていました）。
- 長いときは、文を短くするか、2 つの手順に分けます（戦法の動画は、本文を「。」で 1 文ずつ手順に分けています）。
- 読み上げは前の読み上げが終わってから次が始まる必要があります。重なると録画が失敗します（`checkNarrationOverlap`）。

うまくいかないとき:

- 「字幕「…」が 3 行になります（2 行まで）。文を短くするか、2 つの手順に分けてください」: 文を短くします（`caption.ts`）。
- 「読み上げが重なっています: …」: 前の手順の `pauseAfter` を延ばすか、文を短くします。
- 読みがおかしい: [06 読みの修正](06-readings.md)。

<a id="step4"></a>

## 手順 4. テロップを付ける

テロップは、映像に焼き込む強調の文字です。読み上げはしません。

```ts
telop: { text: '歩は 1 マス前に進めます', steps: 2 }
```

- `text`: 1 行、空白を含めて 13 文字以内。読み上げの言い換えではなく、要点を短く言い切ります。
- `position`: `'top-left'`（既定。画面の左上）か `'middle'`（縦中央）。盤のすぐ上は字幕の場所です（左上のテロップと字幕が同じ時間に重なると、録画が止まります）。
- `steps`: 表示する手順の数（既定 1）。付けた手順の開始から、`steps` 個あとの手順の開始まで出ます。フェードの長さは 0.3 秒です。
- 1 本に 3 つまで。表示する区間が重なってはいけません。`text` は `narration` と同じにしてはいけません（どちらもテストで検査されます）。
- 見た目は `frontend/scripts/guide/telop.ts` の `TELOP_STYLE`（左に札「▶ ガイド」、右に本文）。見た目や配置を変えたら `TELOP_DESIGN.version` を上げます（テロップのある動画だけが作り直されます）。

うまくいかないとき:

- 「テロップ「…」（幅 …px）が手番の表示（…）と重なるか、8px より近づきます。文を短くしてください」: 文を短くします。
- 「テロップ「…」の下端が字幕の上端より下にかかります。位置を変えてください」: `position: 'middle'` のとき。文を短くするか `'top-left'` にします。

<a id="step5"></a>

## 手順 5. カメラワークを付ける

録画のあとに映像を切り抜いて拡大し、操作の対象に寄ります（`frontend/scripts/guide/camera.ts`。FFmpeg の `zoompan`）。

```ts
camera: { target: css('[aria-label^="７七 "]'), zoom: 2 }   // 寄る
camera: 'reset'                                              // 全体へ戻る
```

- `zoom` を省くと、対象が画面の 60%（`GUIDE_CAMERA_FILL`）に収まる倍率になります（1〜2）。
- カメラが動く 1.2 秒のあいだは、カーソルを動かさずに待ちます。
- 動きの開始の間隔は 1.2 秒以上あけます。
- 寄ったら、動画の最後までに必ず `'reset'` で全体に戻します。全体のまま `'reset'` してもいけません（テスト `checkCameras`）。
- 寄ったあとも、対象が画面からはみ出さず、字幕の上端より下にかからず、表示中のテロップと重ならない必要があります（`checkCameraFraming`。録画の最後に検査します）。
- 計算を変えたら `CAMERA_DESIGN.version`（現在 3）を上げます。

うまくいかないとき:

- 「動画 … のカメラの動きに問題があります: … 対象が画面からはみ出します / 字幕の上端…より下にかかります / 表示中のテロップと重なります / 動画の最後でカメラが全体に戻っていません」: `zoom` を下げる、対象を変える、テロップの位置を変える、最後に `'reset'` を足す、のどれかで直します。

<a id="step6"></a>

## 手順 6. 効果音と間を決める

- 効果音（`sfx`）は、`'click'`・`'success'`・`'none'` から選びます。省くと、`click` の操作なら `'click'`、それ以外は `'none'` です（`stepSfx`）。効果音は外部の素材を使わず、FFmpeg で作ります（`frontend/scripts/guide/sfx.ts`）。音量は `GUIDE.voice.sfxVolume`（読み上げを 1.0 とした比）です。
- 間（`pauseAfter`）は、操作のあとに待つ秒数です。省くと 1.2 秒です。字幕があれば、読み終わる時間より短くはなりません。
- 録画では、どの動画にも読み上げか効果音が 1 つ以上必要です（なければ「動画 … に読み上げも効果音もありません」で失敗します）。

<a id="step7"></a>

## 手順 7. テストを書いて実行する

プロジェクトの決まり（TDD）に従い、定義を書く前に失敗するテストを足します。

1. `frontend/src/guide/content.test.ts` の `describe('動画', …)` に、新しい動画の確かめたいことを足します（例: 字幕が 40 文字以下）。動画の一覧から自動で回るテストは、新しい動画にも自動で当たります。
2. テストを実行して、失敗することを確かめます。
3. 定義を書いて、通ることを確かめます。

```sh
docker-compose exec frontend npm run test
```

期待する出力: `vitest run` の最後の要約に、失敗が 0 件と出ます。

うまくいかないとき:

- `videoTimeline.json のチャプターの数と題名が一致する` のテストが落ちたら、録画（手順 8）で `frontend/src/guide/videoTimeline.json` を作り直します。手で編集してはいけません。
- 戦法の動画のテストは `frontend/src/guide/tactics/video.test.ts` にあります。

<a id="step8"></a>

## 手順 8. 録画して動画を作る

録画には Playwright・FFmpeg・VOICEVOX エンジンが要るので、`guide` プロファイルで動かします。

1. 1 本だけ録画する。

```sh
docker-compose --profile guide run --rm guide sh -c "npm ci && npm run guide:video -- --only start-and-move"
```

期待する出力の例（`docs/guide-automation/verification/records/logs/2026-12-16-tactic-video-bougin-5.log`。この例は戦法の動画）:

```text
> simple-shogi-frontend@1.0.0 guide:video
> tsx scripts/guide/capture-video.ts --only tactic-bougin

VOICEVOX エンジン 0.26.2（http://voicevox:50021）
録画開始のずれ tactic-bougin: -351ms
更新 tactic-bougin（前回のマニフェストがありません）
更新 /app/frontend/src/guide/videoTimeline.json
動画: 1/1 本を録画、全体 1 本（入力が同じ 0 本は前回のまま。同時 1 本、出力先 /app/frontend/public/guide/videos/）
```

2. 全部録画する（`--only` を付けない）。入力の指紋が前回と同じ動画は録画しません。全部を必ず録画し直すときは `-- --all` を付けます。

```sh
docker-compose --profile guide run --rm guide sh -c "npm ci && npm run guide:video"
```

期待する出力の例（`2026-12-17-king-gyoku-revideo.log`。静止画と同じ実行で 4 本とも作り直した）:

```text
VOICEVOX エンジン 0.26.2（http://voicevox:50021）
録画開始のずれ start-and-move: -49ms
更新 start-and-move（キーフレーム 1 枚目の画面が変わりました）
…
更新 /app/frontend/src/guide/videoTimeline.json
動画: 4/4 本を録画、全体 4 本（入力が同じ 0 本は前回のまま。同時 1 本、出力先 /app/frontend/public/guide/videos/）
```

入力が同じで録画しなかった動画は、次のように出ます（`2026-12-16-issue72-regenerate.log`）。

```text
同じ start-and-move（入力が同じなので録画しません）
```

3. 静止画・Markdown も含めて一度に更新するなら `npm run guide`（静止画 → 動画 → Markdown の順。`frontend/package.json` の `guide`）を使います。画面を変えたあとの流れは [03 静止画の更新](03-still-images.md) と Skill `generate-manual` に従ってください。

オプション（`frontend/scripts/guide/capture-video.ts`）:

| オプション | 意味 |
| --- | --- |
| `--only <id>` | その動画だけ。必ず録画します（指紋が同じでも録画する） |
| `--all` | 全部録画します |
| `--concurrency <本数>` | 同時に録画する本数。環境変数 `GUIDE_VIDEO_CONCURRENCY` でも指定できます。既定は 1 |
| `--audio-only` | 録画せず、音声だけ作り直す（[音声だけ作り直す](#audio)） |

録画は実時間で進むため、CPU が混むとこま落ちや長さの揺れが出ます。本数を増やすときは、増やしたあとに全動画が「同じ」と判定されることを確かめてください（`frontend/scripts/guide/README.md` の「並列の撮影と録画」）。

所要時間の目安: 静止画（253 枚）と動画 4 本と Markdown を 1 回で作り直した実行は 288 秒でした（`2026-12-17-king-gyoku-revideo.log` の末尾「exit=0 所要=288秒」。動画だけの時間は分けて測っていません（未確認））。

環境変数:

- `BASE_URL`: アプリの接続先。既定 `http://localhost:8080`（`guide` サービスでは `docker-compose.yml` が `http://frontend:8080` を設定します）。
- `VOICEVOX_URL`: エンジンの接続先。既定 `http://127.0.0.1:50021`（`guide` サービスでは `http://voicevox:50021`）。

うまくいかないとき:

- 「VOICEVOX エンジン（…）に接続できません。docker-compose --profile guide で起動しているか確かめてください」: `--profile guide` を付けて起動し直します（`tts.ts`。待つ時間は 120 秒）。
- 「動画 … が基準を満たしません: …」: [完成基準](#spec) のどれかを外れています。メッセージの項目（長さ・サイズ・音量・チャプター数）を直します。
- 「キーフレームの枚数が合いません」: 録画の途中で手順が飛んでいます。手順のエラー（「…で失敗しました」）を先に直します。
- 失敗した動画があると、終了コードは 1 で、`videoTimeline.json` は書き換わりません。末尾に「録画に失敗した動画: - <id>: …」と出ます。
- エラー「録画にマーカーが写っていないため、…」: 録画の開始のずれ（マゼンタの四角で測る）が測れていません。映像と音声・字幕がずれるので、その動画は保存しません。PC の負荷を下げて録画し直します。

<a id="step9"></a>

## 録画のルール

録画は 1 本に約 5 分かかります。原因を直さずにやり直しを繰り返さないよう、次の決まりを `recording-guard.ts` と録画の処理が守らせます（2026-12-26、#196）。

### 録画の前

| 決まり | 守らせ方 |
| --- | --- |
| 手元では 1 本ずつ、CI では 2 本まで | 超える `--concurrency` はエラー |
| CPU は 3 個分まで | `docker-compose.yml` の `guide` サービスの `cpus` |
| 録画中に画面のコード（`src/` など）を変えない | 録画の始めと終わりで画面の指紋を比べ、違えば中止 |
| 見た目の決まりを変えたら、まず 1 本だけ録画し、利用者が見て決めてから残りを録る | 人が守る |
| 録画中に、全テストや E2E を重ねて動かさない | 人が守る |

### 録画のあと（1 つでも外れたら、その動画は保存しない）

- 長さと容量が基準の中にある（戦法は 3 分・6MB、遊び方は 40 秒・2MB）。上限を上げるときは、利用者に確認する。
- 開始のマーカーが写っている（写っていないと、映像と音声・字幕のずれを直せない）。
- 読み上げどうしが重ならず、字幕とテロップも重ならない。
- カメラが止まったとき、説明している範囲の全体が、画面の中で字幕より下に映っている。
- 赤枠の対象が画面にある。
- 音量が -16 LUFS の許容範囲にある。

保存できた動画は、文ごとに 1 枚ずつ画像を抜き出し、寄る場所・赤枠・字幕を目で確かめてからコミットします。

### 失敗したとき

![録画が基準に合わなければ保存せず、失敗が続いたら中止してアラートを出す](../images/guide-playbook/recording-guard.png)

自動のやり直しはしません。次のどれかになると**残りの録画を中止し、🚨 のアラートを出して終了コード 1 で終わります**。CI では、実行結果の画面の上にもエラーとして出ます。

| 中止する条件 | 値 |
| --- | --- |
| 続けて失敗した本数 | 2 本 |
| 1 本の時間の上限（固まったとみなす） | 15 分 |
| 同じ動画の失敗の回数（実行をまたいで数える） | 3 回。次からは録画を始めない |
| 録画中に画面のコードが変わった | 1 回 |

- 回数は `scripts/guide/.recording-failures.json` に残ります（コミットしません。CI では毎回 0 から）。成功すると消えます。
- 3 回失敗した動画は、原因を直してから `--only <id> --reset-failures` で解除します。
- AI が録画するときも同じです。アラートが出たら、解除や再実行をせずに、理由と調べた結果を利用者に伝えて判断を待ちます。

## 手順 9. 出力を確かめる

1. 次のファイルができているか見ます。

| ファイル | 中身 |
| --- | --- |
| `frontend/public/guide/videos/<id>.mp4` | 動画（映像・音声・チャプター入り） |
| `frontend/public/guide/videos/<id>.ja.vtt` | 字幕（字幕のある動画だけ） |
| `frontend/public/guide/videos/<id>.chapters.vtt` | チャプター |
| `frontend/src/guide/videoTimeline.json` | 全動画の長さとチャプターの時刻（アプリが読む。自動生成。手で編集しない） |
| `frontend/scripts/guide/keyframes/<id>/` | キーフレームの PNG（`01.png`〜）と `manifest.json`（コミットする） |

2. 実際に動画を再生して、目と耳で確かめます。確認のしかたと記録の残し方は [08 人の確認](08-review.md) を見てください。見る点は、字幕と読み上げが合っているか、テロップが盤や手番の表示に重なっていないか、カメラが対象を外していないか、音量が小さすぎないか、です。
3. `docs/manual/README.md`（動画へのリンクの文）は `npm run guide:markdown` で作り直されます。
4. ここまでを `npm run lint` と `npm run test` で確かめてからコミットします（プロジェクトの決まり）。

<a id="audio"></a>

## 音声だけ作り直す（guide:audio）

読み上げの設定（話者・速さ）や読みの辞書を変えただけのときは、録画し直さずに、読み上げと合成だけやり直せます。映像は今の MP4 をそのまま使い、音声とチャプターだけを入れ替えます（`frontend/scripts/guide/audio-only.ts`）。

1. 実行するコマンド（`frontend/package.json` の `guide:audio` は `capture-video.ts --audio-only` です）。

```sh
docker-compose --profile guide run --rm guide sh -c "npm ci && npm run guide:audio -- --only start-and-move"
```

2. 成功すると、次の行が出ます（コードの文言。手元の実行ログは残っていません（未確認））。

```text
読み上げを作り直した動画: 1/1 本（出力先 …/public/guide/videos/）
注意: 映像は録画し直していません。画面（文言・配置・操作）を変えたときは guide:video で録画してください …
```

できる条件（満たさないと、何も書き換えずに終了コード 1 で止まり、「`npm run guide:video -- --only <id>` で録画からやり直してください」と案内します）:

- 操作・間・テロップ・カメラ・字幕の文（`narration`）が、前回の録画から変わっていない（`structureHash` が同じ）。チャプターの題名だけの変更や、読み上げの設定の変更は構造に入らないので、できます。
- 新しい読み上げが、それぞれの手順の枠に収まる。収まらないと「…: ○.○○ 秒足りません（読み上げ ○.○○ 秒→○.○○ 秒）」と出ます。
- 前回のマニフェスト（`keyframes/<id>/manifest.json`）がある。

注意（大事）: 字幕の文は映像に焼き込まれています。字幕の文を変えると構造のハッシュが変わるので、`guide:audio` では直せず、`guide:video` が必要です。これは、字幕を変えたのに映像が古いままになった失敗（`docs/guide-video/06-h4-trial.md`）を受けた決まりです。

<a id="plan"></a>

## 撮る計画を見る（guide:plan）

撮影も録画もせずに、撮り直す画像と録画し直す動画の数だけを出します。

```sh
docker-compose --profile guide run --rm guide sh -c "npm ci && npm run guide:plan"
```

期待する出力の例（`2026-12-16-tactic-video-full.log`）:

```text
計画: 画像 255/255 枚・動画 3/4 本を撮る
```

どちらも 0 のときは、行の末尾に「（撮影の準備を省く）」が付きます。読み上げのエンジンの版を指紋に使うので、VOICEVOX が動いている必要があります。CI の `Update Guide` がこの結果で準備を省きます（[07 CI と自動更新](07-ci.md)）。

<a id="tactic"></a>

## 戦法の動画を足す

戦法の動画は手で書かず、戦法の定義（指し手の列と場面）から `tacticVideo`（`frontend/src/guide/tactics/video.ts`）が作ります。

1. 先に、戦法のガイド（指し手と場面）を作ります。[04 戦法ガイドの追加](04-tactics.md) に従ってください。
2. 足した戦法は、自動で録画の対象になります（`allGuideVideos()` が全部の戦法から作ります）。`npm run guide:video -- --kind tactic` で、まだ動画のない戦法だけを録画します。
3. 動画の id は `tactic-<戦法の id>`、題名は「<戦法の題>の流れ」、開始の局面は `tactic:<戦法の id>:0`、サムネイルは最初の場面の画像になります。
4. 動画の作り方（自動）:
   - 場面ごとに 1 チャプター（題名は場面の題）。
   - 前の場面から、その場面までの指し手を、盤のクリックで指す（移動元 → 移動先。成るなら「成る」「成らない」のボタン。打つなら駒台の駒 → マス）。
   - 場面の本文を、「。」で 1 文ずつ字幕と読み上げにする。
   - カメラと赤枠: 場面の赤枠ではなく、文ごとに「説明しているマス」を中心にした 5×5 マスへ 2 倍で寄り、カメラが止まってからそのマスを赤枠で囲う（`marks`）。文にマスの名前がなければ、文に出てくる印付きの駒、それもなければ前の文のまま。先手の持ち駒の話は全体を映して囲う。場面の最後の手は、移動元と移動先が範囲に入り、成りの選択でも駒打ちでもなければ、寄ってから指す。ほかの手は全体で指し、動画の最後も全体に戻す（#196）。
5. 戦法の動画のキーフレームは、各チャプターの最後の手順（場面の局面）だけ撮ります（`isKeyframeStep`）。遊び方の動画は全手順です。
6. 場面や指し手を直すと、動画の定義も追従して変わるので、録画し直します（手順 8）。
7. 完成基準は戦法の動画用です（3 分・6MB まで）。超えそうなときは、場面の本文を短くします。

うまくいかないとき:

- 長さやサイズが基準を超えると、手順 8 で失敗します（`TACTIC_MAX_SECONDS`、`TACTIC_MAX_BYTES`）。
- 読み上げの読みがおかしいときは [06 読みの修正](06-readings.md)。

<a id="how"></a>

## 仕組みの要点

ここは、困ったときに原因をたどるための説明です。

<a id="flow"></a>

### 録画と変換の流れ

`processVideo`（`frontend/scripts/guide/capture-video.ts`）が 1 本ごとに次の順で行います。

1. 読み上げをすべて合成し、WAV の長さを測る（録画の待ち時間を決めるため、録画の前）。
2. Chromium で、`/?scenario=<scenario>` を開いて録画する（画面 1440×900、日時は 2026-12-10 21:00 に固定）。マゼンタの四角を 200 ミリ秒出して録画開始のずれを測り、消してから始める。前後に 800 ミリ秒の余白を置く。
3. 手順を順に実行し、各手順の開始・操作・読み上げ・効果音・カメラの時刻を記録する（タイムライン）。
4. キーフレーム（動画が変わったかを判定するための要所の画面）を撮る。
5. 前回のキーフレームと比べて「同じか」を決める（次の節）。同じなら動画を作り直さない。
6. WebM を MP4 に変換する。映像は カメラ → 字幕 → テロップ の順に重ねる（`encode.ts` の `buildEncodeArgs`）。音声は読み上げと効果音を混ぜ、2 回に分けて測る loudnorm で -16 LUFS にそろえる。
7. `checkVideoSpec` で完成基準を検査し、通ったときだけ MP4・キーフレーム・マニフェスト・vtt を書く。最後に `videoTimeline.json` を書く。

<a id="keyframe"></a>

### キーフレームと「同じ」の判定

録画のたびに、映像の見た目がわずかに揺れます。そこで、動画ファイルを毎回比べる代わりに、キーフレームの静止画を前回と比べます。

- キーフレームは、最初の画面（最初の手順の前）に 1 枚と、各手順のあとに 1 枚ずつ（戦法の動画は各チャプターの最後だけ）です。`keyframes/<id>/01.png` から順に置かれます。
- 次のどれかなら「更新」（動画を作り直す）、どれでもなければ「同じ」（`decideUpdate`）です。
  - 前回のマニフェストがない
  - 動画ファイルがない
  - 動画の定義が変わった（`definitionHash` が違う。読み上げの設定・読みの辞書・VOICEVOX エンジンの版を含む）
  - キーフレームの枚数が変わった
  - どれかのキーフレームで、違う画素が 100 個（`frontend/scripts/guide/compare.ts` の `NOISE_PIXELS`）を超えた。このとき、R・G・B のどれも差が 2 以下（`CHANNEL_TOLERANCE`）の画素は数えない。
- 録画の前に、入力の指紋（画面の指紋 ＋ 動画の定義のハッシュ。`videoInputFingerprint`）が前回と同じで MP4 もあれば、録画自体を省きます（`canSkipRecording`。`--only` と `--all` のときは省かない）。仕組みは [07 CI と自動更新](07-ci.md) と `frontend/scripts/guide/README.md` を見てください。
- 録画の見た目や変換の設定を変えたら、`RECORDER_VERSION`（`video-manifest.ts`。現在 4）を上げます。すべての動画が作り直されます。

**戦法の動画は扱いが違います**（#150）。画面が変わっても、動画の定義（指し手、場面の本文、読み上げや字幕の設定）が同じなら録画しません。盤や駒の見た目を変えたときは、`npm run guide:video -- --all --kind tactic` でまとめて録り直します。

ログの理由と原因の対応:

| ログ | 意味 |
| --- | --- |
| `更新 <id>（前回のマニフェストがありません）` | 初めて作る |
| `更新 <id>（動画の定義が変わりました）` | 定義・読み上げの設定・辞書・エンジンの版のどれかが変わった |
| `更新 <id>（キーフレーム N 枚目の画面が変わりました）` | アプリの画面が変わった |
| `同じ <id>` | 画面も定義も変わっていない（録画はしたが、動画は作り直さない） |
| `同じ <id>（入力が同じなので録画しません）` | 入力の指紋が同じで、録画自体を省いた |

<a id="voice"></a>

### 読み上げ（VOICEVOX）

- エンジンは `docker-compose.yml` の `voicevox` サービスで、イメージは `voicevox/voicevox_engine:cpu-0.26.2` です。版を固定しているので、`latest` に変えてはいけません（版が変わると声が変わり、全動画が作り直されます）。イメージは約 2GB あります。
- 合成は `frontend/scripts/guide/tts.ts` の `synthesize`: `audio_query` で読みを作り、マスの読みなどのアクセントを決まりで直し（`accentOf`）、速さ・抑揚・高さ・音量を `GUIDE.voice` の値にして `synthesis` で WAV を作ります。
- クレジット（`voiceCredit` が返す「VOICEVOX:冥鳴ひまり」）は、「遊び方」とマニュアルの末尾に出ます。話者を変えたら、これも変わります。

<a id="vtt"></a>

### チャプターと字幕のファイル（vtt）

- `frontend/scripts/guide/vtt.ts` が、チャプターの時刻（各チャプターの最初の手順の開始）を計算し、`<id>.chapters.vtt`・`<id>.ja.vtt`・MP4 に埋め込む FFMETADATA・`videoTimeline.json` を作ります。時刻は動画の長さに合わせて、小数 3 桁です。
- 字幕の vtt と焼き込みの字幕は、同じタイムラインから作ります。
- 字幕の焼き込み（`caption.ts`）の見た目は `CAPTION_STYLE`、配置の決まりは `CAPTION_DESIGN`（現在 `version` 4）にあります。変えたら `version` を上げます。字幕のある動画だけが作り直されます。

<a id="trouble"></a>

## うまくいかないとき

動画に関する症状の早見表です。ハマりどころの番号は、[05-pitfalls.md](../guide-automation/05-pitfalls.md) のものです。全体の索引は [09 トラブルシューティング](09-troubleshooting.md) を見てください。

| 症状 | 原因 | 対処 |
| --- | --- | --- |
| 「VOICEVOX エンジン（…）に接続できません」 | `--profile guide` なしで起動した、エンジンがまだ起動中 | `docker-compose --profile guide run --rm guide …` で起動する |
| 「字幕「…」が 3 行になります」 | 字幕の文が長い | 文を短くする、2 つの手順に分ける |
| 「読み上げが重なっています」 | 手順の間が短い | `pauseAfter` を延ばす、文を短くする |
| 「テロップ「…」が手番の表示と重なる」 | テロップの文が長い | 13 文字以内にして短くする |
| 「カメラの動きに問題があります」 | 対象がはみ出す・字幕やテロップと重なる・最後に全体へ戻っていない | `zoom` を下げる・`'reset'` を足す |
| 「動画 … が基準を満たしません」 | 長さ・サイズ・音量・チャプター数が基準外 | [完成基準](#spec) の値に収める |
| 録画のたびに「更新」になる | 揺れが大きい、同時録画で CPU が混んでいる。半透明の影の色の差 | `--concurrency` を 1 に戻す。[ハマりどころ 20](../guide-automation/05-pitfalls.md#p20)・[25](../guide-automation/05-pitfalls.md#p25)・[34](../guide-automation/05-pitfalls.md#p34) |
| `guide:audio` が止まる | 構造が変わった、新しい読み上げが枠に収まらない | `guide:video -- --only <id>` で録画し直す |
| 字幕を変えたのに映像が古い | `guide:audio` で字幕の焼き込みは直せない | `guide:video` で録画する。[ハマりどころ 28](../guide-automation/05-pitfalls.md#p28) |
| 録画が「対局を始める」ボタンで止まる | ダイアログの背後に同名のボタンがある | 対象をダイアログの中に絞る。[ハマりどころ 21](../guide-automation/05-pitfalls.md#p21) |
| 「録画開始のずれ」が数万〜数十万ミリ秒と出る | ページ内の時刻を計測に使っている | Node 側の時刻を使う。[ハマりどころ 27](../guide-automation/05-pitfalls.md#p27) |
| `ffmpeg が見つかりません` | CI や Playwright 同梱の FFmpeg には `libx264` がない | FFmpeg を別に入れる。[ハマりどころ 23](../guide-automation/05-pitfalls.md#p23)・[24](../guide-automation/05-pitfalls.md#p24) |
| VOICEVOX のイメージが重い、声が変わって全部作り直される | イメージは約 2GB。版を変えると声が変わる | 版を固定する。[ハマりどころ 26](../guide-automation/05-pitfalls.md#p26) |
| テロップや字幕の見た目を変えても作り直されない | 見た目の版を上げていない | `TELOP_DESIGN.version`・`CAPTION_DESIGN.version` を上げる。[ハマりどころ 30](../guide-automation/05-pitfalls.md#p30) |
| カメラの計算を変えても作り直されない | `CAMERA_DESIGN.version` を上げていない | 上げる。[ハマりどころ 31](../guide-automation/05-pitfalls.md#p31) |
| ブラウザが描く字幕が、焼き込んだテロップに重なる | 字幕トラックをブラウザが描いている（字幕は焼き込み済み。トラックは `default` なしで残す） | [ハマりどころ 33](../guide-automation/05-pitfalls.md#p33) |

---

## この章で「（未確認）」としたこと

- `guide:audio` の実行ログは `docs/guide-automation/verification/records/logs/` にありません。成功時の出力はコードの文言です。
- 動画だけの所要時間は、ログに分けて残っていません。
