---
name: generate-manual
description: >
  このリポジトリの将棋アプリの遊び方ガイド（アプリ内の「遊び方」ダイアログ、docs/manual/README.md、
  赤枠と丸数字の付いたスクリーンショット、操作動画）を画面の実装に合わせて更新する。
  「マニュアルを更新」「遊び方ガイドを直して」「操作手順書やスクリーンショットを作り直して」と
  依頼されたときや、画面の文言・配置・操作を変更したあとに使う。
---

# 遊び方ガイドの更新

## いつ使うか

- 画面の文言、ボタン、配置、操作の流れを変更した
- 機能を追加・削除した
- ガイドの説明が実際の画面と合っていないと指摘された

## 正とするもの

説明は実装に合わせます。ガイドに合わせてアプリを変えることはしません。

| 確認する場所 | 分かること |
|---|---|
| `frontend/src/App.tsx` | 画面の組み立て、ダイアログを出す条件、キー操作 |
| `frontend/src/components/` | 表示される文言、アクセシブル名（`aria-label`） |
| `frontend/src/domain/` | 将棋のルール（反則、成り、詰み、千日手など） |
| `docs/feature-spec.md` | 機能仕様。実装と食い違う場合は実装を正とし、食い違いを報告する |

## 手順

1. `git diff main...HEAD -- frontend/src` などで、変わった画面を把握する。
2. `frontend/src/guide/content.ts` の `GUIDE` を更新する（型は `frontend/src/guide/types.ts`）。
   - 画面の文言（ボタン名、見出し、メッセージ）は実装と一字一句そろえる。
   - 利用者向けの平易な日本語で書き、「モーダル」「トースト」などの開発用語は使わない。
   - `highlights` の `label` は 1 から順に振り、`caption` と画像の番号を対応させる。1 枚あたり 1〜3 個が目安。
   - 注釈の対象は `{ role, name }` を優先し、指定できないときだけ `{ css }` を使う。
   - `shot.id` は画像のファイル名になる。重複させない。
   - 操作動画を付けるセクションには `video`（`GuideVideo`）を足す。`id`（ファイル名になる。重複させない）、
     `title`（動画のアクセシブル名）、`scenario`（録画を始める状態）、`poster`（サムネイルにする画像の `shot.id`）、
     `chapters`（章。題名と操作の並び）を書く。操作の対象は `shot` と同じ `{ role, name }` を優先する。
     ダイアログと背後で同じ名前のボタンがあるときは、ダイアログの中に絞る（絞らないと背後のボタンを押そうとして止まる）。
   - 動画は 1 本 3〜40 秒に収まるようにする。
   - 手順には字幕 `narration` を付ける。次の決まりを守る。
     - 平易な日本語で、40 文字以下にし、「。」で終える。
     - 画面の文言（ボタン名、メッセージ）と一字一句そろえる。
     - 「モーダル」などの開発用語は使わない。
     - 字幕は読み上げの原稿でもある。声に出して自然な文にする（記号や英字の多用を避ける）。読み間違えた語は `frontend/src/guide/pronunciation.ts` に足す。
     - 字幕は動画に焼き込むので、**字幕の文を変えたら `guide:video` で録画し直す**（`guide:audio` は映像をそのまま使うので、古い字幕が残る。`guide:audio` は構造が変わったと判断して止まる）。画面を変えたときも `guide:video` で録画する。字幕は盤のすぐ上に重ね、盤の幅で 2 行に収める（3 行になると止まる。上端がヘッダーにかかっても止まる）。字幕があると操作のあとの待ちが延びるため、長さが 40 秒を超えないか確かめる。
   - 強調したい要点には、手順に `telop`（映像に焼き込む文字）を付けられる。次の決まりを守る。
     - 読み上げの言い換えではなく、覚えてほしい要点だけにする。1 本の動画で 3 つまで、1 行 13 文字以内（左に「▶ ガイド」の札が付くため）。
     - 大事な情報を入れない。読み上げや字幕で分からない情報を、テロップだけで伝えない（音声読み上げの利用者に届かないため）。
     - 位置は `'top-left'`（既定。画面の左上、ヘッダーのアプリ名の位置）か `'middle'`（盤に重なる）。盤のすぐ下は、焼き込む字幕の場所なので使えない。録画で「手番の表示と重なる」と止まったら、文を短くする。`steps` で表示する手順の数を決める（既定 1）。
     - テロップを変えたら **`guide:video` で録画し直す**（`guide:audio` は映像を使い回すため、テロップを変えられず止まる）。
   - 細かい操作（駒やマスを選ぶ）では、手順に `camera: { target, zoom }` を付けて寄れる。次の決まりを守る。
     - 倍率は 1〜2（省けば対象が画面の 6 割に収まる倍率）。寄ったら、操作が終わった手順で必ず `camera: 'reset'` で戻し、動画の最後は全体で終える。
     - 盤の上のほう（一〜三段目）に寄ると、拡大した盤の下端を元の位置に保つ決まりのため、対象が画面の外に出るか、盤の上に重ねる字幕にかかることがある（「字幕の下端より上にかかります」と止まる）。録画が「画面からはみ出します」と止まったら、倍率を下げるか対象を変える。
     - カメラを変えたら **`guide:video` で録画し直す**。
   - `frontend/src/guide/videoTimeline.json`、`<id>.ja.vtt`、`<id>.chapters.vtt` は録画が書き出す。手で編集しない。
3. 撮影したい状態がなければ、`frontend/src/guide/scenarios.ts` にシナリオを追加し、
   `types.ts` の `ScenarioName` にも名前を足す。実際に指せる手順で到達できる局面にする。
4. 不要になった画像は `git rm frontend/public/guide/images/<id>.png` で削除する（撮影では消えない）。
   ただの `rm` で消すと、手順 6 の `git checkout --` で復活してしまう。
5. 撮影・録画・Markdown の生成を実行する（リポジトリ直下）。

   ```bash
   docker-compose up -d
   docker-compose --profile guide run --rm guide sh -c "npm ci && npm run guide"
   ```

   動画の録画には VOICEVOX のエンジンが必要です。`docker-compose --profile guide run --rm guide ...` なら `voicevox` サービスも一緒に起動します（イメージは約 2GB で、初回は取得に時間がかかります）。
   動画だけなら `npm run guide:video`（1 本だけなら `-- --only <id>`）。
   画面と字幕の文を変えていないときの読み上げ・音量・読みだけの微調整なら、録画せずに `npm run guide:audio`（1 本だけなら `-- --only <id>`）で素早く試せます（下の「動画の調整の早見表」）。
   録画の見た目や変換の設定（カーソル、FFmpeg の引数など）を変えたときは、
   `frontend/scripts/guide/video-manifest.ts` の `RECORDER_VERSION` を上げる（上げないと撮り直されない）。
   1 枚だけ撮り直す場合は `npm run guide:capture -- --only <id>`、文章だけ直した場合は
   `npm run guide:markdown` を、同じ `guide` サービスで実行します。
   frontend サービスは `./frontend` しかマウントしないため、`docs/manual/` へは書き出せません。

6. コミットする画像を選ぶ。

   | 画像 | 扱い |
   |---|---|
   | 新しく足した画像（`git status` で `??` と出るもの） | 手元で撮ったものをコミットする |
   | 新しく足した動画（`frontend/public/guide/videos/<id>.mp4`）と、そのキーフレーム（`frontend/scripts/guide/keyframes/<id>/`） | 手元で録画したものをコミットする |
   | 既存の画像の差し替え・`docs/manual/README.md` | コミットしない（`git checkout -- frontend/public/guide/images docs/manual` で戻す） |

   新しい画像がないと、PR を作った直後の CI でガイドの E2E（画像がすべて読み込まれるか）が失敗します。
   動画も同じで、新しい動画がないと E2E（動画が読み込めて 3〜40 秒か）が失敗します。
   さらに `Update Guide` のコミットには `[skip ci]` が付くため、画像がそろった状態で CI が動き直すこともありません。
   既存の画像は、手元と CI で文字の描画がわずかに違うため、CI の `Update Guide` に撮り直しを任せます。
   新しく足した画像も、CI の環境で撮った版との差が大きければ、`Update Guide` が差し替えます。

7. テストと型チェックを実行する。

   ```bash
   docker-compose exec -T frontend npm run test
   docker-compose exec -T frontend npm run type-check
   ```

## 動画を画面の変更に合わせて直す手順

画面の文言やボタンが変わったときは、次の順に直します。

1. 動画の `target`（`{ role, name }`、`aria-label` など）を、実装の新しい名前に合わせる。
2. 手順の `narration` を、画面の新しい文言に合わせる。
3. `npm run guide:video -- --only <id>` で録画する。
4. 字幕と音声と操作が合っているかを、手順ごとの画面で確かめる。字幕の開始時刻の少しあと（0.5 秒ほど）を `ffmpeg -ss <秒> -i <id>.mp4 -frames:v 1 out.png` で切り出して見る。開始時刻は `<id>.ja.vtt` で分かります。
5. 画面を変えていないときの微調整は `npm run guide:audio` で素早く試す。やり直せない（終了コード 1）と言われたら、録画からやり直す。

### 動画の調整の早見表

コマンドはリポジトリ直下で実行します（例: `docker-compose --profile guide run --rm guide sh -c "npm run guide:audio -- --only start-and-move"`。`voicevox` も一緒に起動します）。

| 変えたいこと | 編集する場所 | 作り直すコマンド |
|---|---|---|
| 字幕と読み上げの文（画面は変えていない） | `content.ts` の `narration` | `guide:video -- --only <id>`（字幕を焼き込むため） |
| 画面の文言・配置・操作の変更に合わせる | `content.ts` | `guide:video -- --only <id>`（`guide:audio` は使わない） |
| テロップ（文・位置・長さ） | `content.ts` の `telop` | `guide:video -- --only <id>`（`guide:audio` では変えられない） |
| 読み間違い | `pronunciation.ts` | `guide:audio` |
| 話す速さ・抑揚・声の高さ・話者 | `GUIDE.voice` | `guide:audio`（速さを下げると収まらないことがある） |
| 効果音の音量（読み上げとの釣り合い） | `GUIDE.voice.sfxVolume` | `guide:audio` |
| 全体の音量 | 調整しない | － |
| 手順の間 | `pauseAfter` | `guide:video -- --only <id>`（録画が必要） |
| 操作・手順の追加・削除・シナリオ | `content.ts` の `chapters`・`steps` | `guide:video -- --only <id>` |
| チャプターの題名 | `content.ts` | `guide:audio` |

- 全体の音量は、2 パスの loudnorm で -16 LUFS に固定しています。`volumeScale` を変えても最終的な大きさはほぼ変わりません。釣り合いは `sfxVolume` で変えます。
- `guide:audio` が何も書き換えずに終了コード 1 で終わるのは、操作・間・テロップ・効果音・シナリオ・手順の数が変わったとき（構造のハッシュが違う）と、新しい読み上げが長くて次の手順までに収まらないとき（手順ごとに「◯秒足りません」と出る）です。
- `guide:audio` が成功するとマニフェストの定義のハッシュを更新します。次の通常の録画（CI の `Update Guide` を含む）で画面が同じなら、作り直されません。

## 戦法ガイドの場面を書くとき

- 場面は `frontend/src/guide/tactics/content.ts` に、`ply`（`tactics/sequences.ts` の指し手の何手目までの局面か）と注釈で書く。
- 盤のマスは `cell('７六', '歩')` で指す。2 つ目の駒の名前は、撮影時の検査（`target-mismatch`）で対象が意図どおりかを確かめるのに使うので、必ず書く。
- 指し手を足したり変えたりしたら、`src/guide/tactics/sequences.test.ts` で指せることを確かめる。

## 注釈を手で直すとき

撮影の最後に「要確認」が出て、自動の配置で直せないときだけ、`content.ts` の `marks(...)` の 3 つ目に
`adjust`（`badge` と `pad`）を書きます。書き方と手順は `frontend/scripts/guide/README.md` の
「注釈の手動調整（adjust）」を参照してください。

- 値は推測で決めず、`npm run guide:capture -- --only <id> --candidates` の画像で選ぶ。
- 「この adjust は不要です」と出たら、その調整は消す。
- 「調整したときと画面が変わった」と出たら、候補の画像で見直し、問題なければ `--only <id> --accept` で記録し直す。
- `annotation-adjust.lock.json` は撮影が書くので、手で編集しない。

## 確認項目

- [ ] 生成した画像を 1 枚ずつ開き、赤枠が意図した要素を囲み、丸数字が重なったり切れたりしていない
- [ ] ダイアログを開いた画面でも注釈が写っている
- [ ] 説明の文言と画像内の文言が一致している
- [ ] `docs/manual/README.md` の画像がすべて表示できる（`docs/manual/README.md` は手で編集しない）
- [ ] アプリの「遊び方」ダイアログで画像が表示される
- [ ] 動画を再生し（またはキーフレームを開き）、カーソルと波紋が操作の目標に重なっている
- [ ] 録画で 🚨 のアラートが出たら、解除（`--reset-failures`）や再実行をせず、理由を利用者に伝えて判断を待つ（`docs/guide-playbook/05-video.md` の「録画のルール」）
- [ ] 動画の長さが 3〜40 秒、大きさが 1280×800 で、ログに `失敗` が出ていない
- [ ] アプリの「遊び方」ダイアログで動画が再生できる
- [ ] 字幕と音声と操作が合っている（字幕はカーソルが動き出すときに出て次の手順の開始まで残る。読み上げは手順の開始から 0.3 秒以内に始まる）
- [ ] 読み間違いがない（あれば `pronunciation.ts` に足して `guide:audio`）
- [ ] 音量がそろっている（-16 LUFS。読み上げが小さすぎたり効果音が大きすぎたりしない）
- [ ] `--audio-only`（`guide:audio`）がやり直し不可と言ったら、`guide:video -- --only <id>` で録画した
- [ ] チャプターの一覧のボタンを押すと、その位置へ移って再生する

仕組みの詳細は `frontend/scripts/guide/README.md` を参照してください。
