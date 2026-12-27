# 人物の絵のレビュー

Codex で作った人物の絵（[指示書](README.md)）を、アプリに使う前に確かめる手順。5 人の専門の担当が別々に見て、チーフがまとめて判断する。

## 担当

| 担当 | 見ること | 定義 |
|---|---|---|
| 権利 | 既存のキャラクターとの重なり、侵害のおそれ | [`character-rights-reviewer`](../../.claude/agents/character-rights-reviewer.md) |
| 設計 | 設定と指示書のとおりの姿か | [`character-concept-reviewer`](../../.claude/agents/character-concept-reviewer.md) |
| 画面 | ライトとダークの配色、実際の大きさで見えるか | [`character-ui-reviewer`](../../.claude/agents/character-ui-reviewer.md) |
| 作画 | 顔・体・衣装・小物の破綻、絵どうしの食い違い | [`character-anatomy-reviewer`](../../.claude/agents/character-anatomy-reviewer.md) |
| 親しみ | 親しみやすさ、覚えやすさ | [`character-appeal-reviewer`](../../.claude/agents/character-appeal-reviewer.md) |
| チーフ | 指摘を確かめてまとめ、対立を調停し、最終判断をする | [`character-chief`](../../.claude/agents/character-chief.md) |

## 流れ

1. **材料をそろえる。** 絵 3 枚のほかに、部位の拡大と、アプリの画面・配色（ライトとダーク）にはめ込んだ画像を作る
2. **5 人が同時に、別々に見る。** ほかの担当の結果や、作った側の自己確認の結果は渡さない。先に読むと、同じ見落としをするため
3. **チーフがまとめる。** 「必須」は、チーフも自分の目で確かめる
4. **直す。** チーフの指示で作り直し、必須を出した担当だけがもう一度見る。2 回直しても必須が残るときは、利用者に相談する
5. **利用者が決める。** 画風と採用は利用者が決める。レビューは、その材料

結果は、その人物の Issue（1 人 1 件。設定シートにリンクがある）にコメントで残す。1 回のレビューで 1 件にし、チーフの全文を書く。似ている相手として挙がった既存の作品の名前は、公開の記録には書かず、利用者に直接伝える。

権利の確認は、調べた範囲で似た相手が見つかるかどうかであり、侵害がないことの保証ではない。
