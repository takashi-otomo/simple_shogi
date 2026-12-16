# 11. 失敗例の画像と動画

自動生成の途中で実際に起きた失敗を、直す前と直した後の素材つきで残します。同じ失敗を見分ける手がかりにしてください。素材は [images/failures/](images/failures/) にあります。

- 直す前の画像は、git の履歴（直したコミットの 1 つ前）から取り出したものです。
- 動画（`.mp4`）と音声（`.wav`）は GitHub の Markdown の中では再生できません。リンクを開いてダウンロードして見てください。見比べ用に、動画から切り出したこまも置いています。

| 番号 | 失敗 | 見つけた方法 | ハマりどころ |
| --- | --- | --- | --- |
| [1](#f1) | 隣り合うボタンの丸数字が重なる | 筆者が画像を見て指摘 | [32](../guide-automation/05-pitfalls.md#p32) |
| [2](#f2) | スクロールする欄の赤枠が、切れた行にかかる | 筆者が画像を見て指摘 | [19](../guide-automation/05-pitfalls.md#p19) |
| [3](#f3) | ブラウザが描く字幕が、焼き込んだテロップに重なる | 筆者がアプリで再生して指摘 | [33](../guide-automation/05-pitfalls.md#p33) |
| [4](#f4) | 字幕の 2 行の背景が重なって濃くなる | 筆者が動画を見て指摘 | — |
| [5](#f5) | テロップの位置と見た目の試行錯誤 | 試作を並べて比較 | — |
| [6](#f6) | カメラが寄りすぎて、テロップが盤に重なる | カメラの検査（録画が止まる） | — |
| [7](#f7) | 読み上げの読み違い（２五＝にじゅうご、玉＝たま） | 筆者が動画を聞いて指摘 | — |
| [8](#f8) | 戦法の手順が出典と違う（棒銀の △２三金） | 筆者の疑問から、複数の出典で確認 | — |
| [9](#f9) | 小さな見た目の変更（王→玉）を描画の揺れとして捨てる | git の差分が 0 件だったことに気づいた | [34](../guide-automation/05-pitfalls.md#p34) |
| [10](#f10) | 音声だけ作り直したら、動画に古い画面が残る | 完成基準 H4 の試験 | [28](../guide-automation/05-pitfalls.md#p28) |

<a id="f1"></a>

## 1. 隣り合うボタンの丸数字が重なる

![左: 直す前（②と①がくっつく） / 右: 直した後](images/failures/01-annotation-overlap-compare.png)

- **起きたこと**: 開始ダイアログの「キャンセル」（②）と「対局を始める」（①）の丸数字が、2 つのボタンの境目で重なった。
- **原因**: 注釈を、どの要素にも同じ形（要素の 4px 外側の枠と、枠の左上の角に置く丸数字）で描くだけで、隣の注釈との重なりを確かめていなかった。
- **対処**: 配置を決める関数 `layoutAnnotations`（`frontend/scripts/guide/annotation-layout.ts`）を足し、ほかの注釈と重ならない置き方を選ぶようにした（コミット `b084f95`）。
- **素材**: [直す前](images/failures/01-annotation-overlap-before.png) / [直した後](images/failures/01-annotation-overlap-after.png)

<a id="f2"></a>

## 2. スクロールする欄の赤枠が、切れた行にかかる

![左: 直す前（③の枠の下端が切れた行にかかる） / 右: 直した後](images/failures/02-history-cut-compare.png)

- **起きたこと**: 対局履歴の一覧を囲む赤枠③が、欄の下で途中まで見えている行にかかり、何を囲んでいるか分かりにくかった。
- **原因**: 一覧の要素全体（見えていない部分を含む）の大きさで赤枠を描いていた。
- **対処**: スクロールする欄で下が切れた要素は、最後まで見えている行の下に赤枠の下端をそろえるようにした（コミット `6334047`）。
- **素材**: [直す前](images/failures/02-history-cut-before.png) / [直した後](images/failures/02-history-cut-after.png)

<a id="f3"></a>

## 3. ブラウザが描く字幕が、焼き込んだテロップに重なる

![字幕（白い大きな文字）がテロップと盤に重なる](../guide-video/images/telop-trials/01-current-overlap.jpg)

- **起きたこと**: アプリで動画を再生すると、字幕が大きく 2 行になり、盤のすぐ下のテロップと拡大した盤に重なった。
- **原因**: `<track default>` の字幕はブラウザが既定の大きさで描くため、アプリから位置を保証できない。見本の画像では字幕を小さく描いていたので気づけなかった。
- **対処**: 字幕も動画に焼き込み、テロップは左上へ移した（コミット `555e140`）。

<a id="f4"></a>

## 4. 字幕の 2 行の背景が重なって濃くなる

![上: 直す前（行の間が詰まる） / 下: 直した後（文字を大きく、行の間を空ける）](images/failures/04-caption-double-dark-compare.png)

![直す前の、2 行の背景が重なった部分（拡大。上端の帯が一段濃い）](images/failures/04-caption-double-dark-zoom.png)

- **起きたこと**: YouTube の字幕に寄せて行ごとに半透明の黒い背景を付けたところ、2 行の背景が重なる帯だけ濃くなった。
- **原因**: 半透明の背景を行ごとに重ねて描いたため、重なった部分は 2 回塗られた。
- **対処**: 行の間を空けて背景が重ならないようにし、重なりを検査するテストを足した。あわせて字幕の文字を大きくした（コミット `c3b5a20`）。
- **素材（動画）**: [直す前](images/failures/04-caption-double-dark-before.mp4) / [直した後](images/failures/04-caption-double-dark-after.mp4)

<a id="f5"></a>

## 5. テロップの位置と見た目の試行錯誤

案を画像で並べて選んだ記録が、[../guide-video/images/telop-trials/](../guide-video/images/telop-trials/) に 16 枚あります（位置の案 A・B、見た目の案 1〜3、採用した 2-2 の確かめ）。経緯は [../guide-video/07-telop-and-camera.md](../guide-video/07-telop-and-camera.md) にあります。

<a id="f6"></a>

## 6. カメラが寄りすぎて、テロップが盤に重なる

![左: 寄りすぎた版（テロップが盤の駒に重なる） / 右: 盤の下端を保って寄る版](images/failures/06-camera-compare.png)

- **起きたこと**: ズームインしたとき、盤の下の段がテロップに隠れた。戦法の動画では、赤枠の対象が画面の上へはみ出したこともあった。
- **原因**: 対象だけを見て倍率を決め、テロップや盤の下端との関係を見ていなかった。
- **対処**: 盤の下端を保つ決まりで倍率を抑え、対象の上端も切れないようにした（カメラの計算の版 3）。カメラの検査が録画を止めるので、人が見る前に気づける。経緯は [../guide-automation/verification/records/2026-12-16-tactic-video.md](../guide-automation/verification/records/2026-12-16-tactic-video.md) にある。

<a id="f7"></a>

## 7. 読み上げの読み違い

| 語 | 直す前 | 直した後 |
| --- | --- | --- |
| ２五 | [にじゅうご](images/failures/07-reading-25-nijuugo-before.wav) | [にーご（最初の音を高く）](images/failures/07-reading-25-niigo-after.wav) |
| 玉 | [たま](images/failures/07-reading-gyoku-tama-before.wav) | [ぎょく](images/failures/07-reading-gyoku-after.wav) |

- **起きたこと**: 読み上げのエンジンが、マスの名前を数（にじゅうご）として、駒の名前を普通の言葉（たま・かつら・あんず など）として読んだ。
- **原因**: 将棋の読みはエンジンの辞書に無い。
- **対処**: 読みの辞書とアクセントの決まりを足し、駒・マス・数字の読み 160 件をエンジンで検査するようにした（`npm run guide:readings`）。手順は [06 読み上げの読みを直す](06-readings.md) にある。

<a id="f8"></a>

## 8. 戦法の手順が出典と違う（棒銀）

![左: 旧手順（▲２五銀・△２四歩） / 右: 出典に共通する手順（▲１五銀から仕掛ける）](images/failures/08-bougin-sequence-compare.png)

- **起きたこと**: 棒銀の手順に、後手の不自然な △２三金 と、場面に使われない 22 手目が入っていた。画像の自動検査はすべて通っていた（局面が正しいかは画像の検査では分からない）。
- **原因**: 手順を 1 つの記憶から書き、出典で確かめていなかった。
- **対処**: 出典 6 つに共通する形に組み直し、ほかの 19 戦法も複数の出典で確かめた。「最後の場面の手数＝指し手の数」をテストにした。経緯は [../guide-automation/verification/records/2026-12-16-issue72.md](../guide-automation/verification/records/2026-12-16-issue72.md) にある。
- **素材**: [旧手順](images/failures/08-bougin-old-sequence.png) / [新手順](images/failures/08-bougin-new-sequence.png)

<a id="f9"></a>

## 9. 小さな見た目の変更を、描画の揺れとして捨てる

![５一の後手の王将。左: 前の画像（王） / 右: 撮り直した画像（玉）](images/failures/09-king-compare-zoom.png)

- **起きたこと**: 後手の王将の字を「王」から「玉」に変えて全 253 枚を撮り直したのに、画像が 1 枚も更新されなかった。
- **原因**: 前の画像との違いが 300 画素以下なら描画の揺れとみなす判定で、この違い（188〜209 画素）を捨てた。
- **対処**: 基準を 100 画素に下げ、揺れとみなしたときに推奨 `small-change-discarded` を出すようにした。経緯は [../guide-automation/verification/records/2026-12-17-king-gyoku.md](../guide-automation/verification/records/2026-12-17-king-gyoku.md) にある。
- **素材**: [前の画像](images/failures/09-king-both-ou-before.png) / [撮り直した画像](images/failures/09-king-gyoku-after.png)

<a id="f10"></a>

## 10. 音声だけ作り直したら、動画に古い画面が残る

![① 変更前 / ② 音声だけ作り直した版（字幕は新しく、画面は古い） / ③ 録画し直した版](images/failures/10-h4-comparison.png)

- **起きたこと**: ボタンの名前を「対局を始める」から「対局開始」に変え、`guide:audio`（読み上げと字幕だけ作り直す）で更新したら、字幕は新しい名前なのに画面は古いままの動画になった。
- **原因**: `guide:audio` は映像を録り直さない。画面の文言が変わったときは使えない。
- **対処**: 画面が変わったときは `guide:video` で録り直す。手順は [05 動画の作成](05-video.md) にある。
- **素材（動画）**: [音声だけ作り直した版](images/failures/10-audio-only-stale-screen.mp4)

## ほかの記録の画像

- [../guide-automation/verification/records/images/](../guide-automation/verification/records/images/): 検証の途中の画像（戦法の撮り直し、目次の動き、動画のこま、王と玉の拡大など）
