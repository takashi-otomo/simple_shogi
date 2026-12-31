---
name: check-character
description: CPU の人物を足すとき、または名前・性別・姿・年齢・関係・クセ・絵を変えたときに、設定と絵のチェックを決まった順で行う。「人物を追加したい」「キャラクターをチェックして」「設定に矛盾がないか見て」と依頼されたときに使う。
---

# 人物のチェック

正は `docs/character-sheets/adding.md`。最初に読み、変えたものに合う段だけを行う。

1. **機械の検査**: `docker compose --profile guide run --rm --no-deps guide npm run docs:characters` と `npm run docs:stories`（同じ形で実行する）。直す所が 0 件になるまで進まない
2. **設定の担当**: `character-setting-reviewer` に、変えた人物の id と変えた内容を渡す。前に見つかった指摘や、書いた側の考えは渡さない
3. **名前の確認**: 足した・改名した人物は、`adding.md` の「名前の確認」の 3 か所を調べ、`frontend/scripts/design/name-checks.json` に記録する。重なりがあれば、ほかの質問に混ぜずに利用者に聞き、返事があるまで次へ進まない
4. 必須の指摘を直す。利用者が決めることは、案を付けて聞き、決まるまで待つ。直したら 1 に戻る
5. **姿の設計**: `character-designer`。「作図に進める」と判定された人物だけ、シートの「見た目」に入れる
6. **絵**: `docs/character-sheets/README.md` のとおりに Codex で 3 枚作る
7. **つり合いの検査**（`docs/stories/README.md` の 5 章の表で「する」のストーリーだけ）: `docs/character-sheets/review.md` の「つり合いの検査」で、三面図と写真を測る。「直す」が残るうちは、レビューへ進まない
8. **絵のレビュー**: `docs/character-sheets/review.md` のとおり、5 人の担当を同時に、別々に動かし、最後に `character-chief` がまとめる
9. 結果をその人物の Issue にコメントし、利用者に絵と判断の材料を見せる。似ている既存の作品名は、公開の場所に書かず、利用者にだけ伝える

採用を決めるのは利用者。担当の「問題なし」を、利用者の決定として扱わない。
