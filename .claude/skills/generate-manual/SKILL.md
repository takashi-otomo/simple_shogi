---
name: generate-manual
description: >
  このリポジトリの将棋アプリの遊び方ガイド（アプリ内の「遊び方」ダイアログ、docs/manual/README.md、
  赤枠と丸数字の付いたスクリーンショット）を画面の実装に合わせて更新する。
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
3. 撮影したい状態がなければ、`frontend/src/guide/scenarios.ts` にシナリオを追加し、
   `types.ts` の `ScenarioName` にも名前を足す。実際に指せる手順で到達できる局面にする。
4. 不要になった画像は `git rm frontend/public/guide/images/<id>.png` で削除する（撮影では消えない）。
   ただの `rm` で消すと、手順 6 の `git checkout --` で復活してしまう。
5. 撮影と Markdown の生成を実行する（リポジトリ直下）。

   ```bash
   docker-compose up -d
   docker-compose --profile guide run --rm guide sh -c "npm ci && npm run guide"
   ```

   1 枚だけ撮り直す場合は `npm run guide:capture -- --only <id>`、文章だけ直した場合は
   `npm run guide:markdown` を、同じ `guide` サービスで実行します。
   frontend サービスは `./frontend` しかマウントしないため、`docs/manual/` へは書き出せません。

6. コミットする画像を選ぶ。

   | 画像 | 扱い |
   |---|---|
   | 新しく足した画像（`git status` で `??` と出るもの） | 手元で撮ったものをコミットする |
   | 既存の画像の差し替え・`docs/manual/README.md` | コミットしない（`git checkout -- frontend/public/guide/images docs/manual` で戻す） |

   新しい画像がないと、PR を作った直後の CI でガイドの E2E（画像がすべて読み込まれるか）が失敗します。
   さらに `Update Guide` のコミットには `[skip ci]` が付くため、画像がそろった状態で CI が動き直すこともありません。
   既存の画像は、手元と CI で文字の描画がわずかに違うため、CI の `Update Guide` に撮り直しを任せます。
   新しく足した画像も、CI の環境で撮った版との差が大きければ、`Update Guide` が差し替えます。

7. テストと型チェックを実行する。

   ```bash
   docker-compose exec -T frontend npm run test
   docker-compose exec -T frontend npm run type-check
   ```

## 確認項目

- [ ] 生成した画像を 1 枚ずつ開き、赤枠が意図した要素を囲み、丸数字が重なったり切れたりしていない
- [ ] ダイアログを開いた画面でも注釈が写っている
- [ ] 説明の文言と画像内の文言が一致している
- [ ] `docs/manual/README.md` の画像がすべて表示できる（`docs/manual/README.md` は手で編集しない）
- [ ] アプリの「遊び方」ダイアログで画像が表示される

仕組みの詳細は `frontend/scripts/guide/README.md` を参照してください。
