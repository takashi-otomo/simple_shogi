# NatuPy から取得したもの

- 取得元: https://github.com/mino-minomushi/NatuPy （コミット 1a670c3200bfa291daf37f8d082a164c81fd90ea、2026-12-31 時点の main）
- ライセンス: MIT（`LICENSE`）。Copyright (c) 2026 るー (@ru__ru__ru__ru)
- `data/300_bra.json`: 係数（`src/natupy/data/` から、そのまま）。見本で使うもの。ほかの 5 つ（100_sports・200_none・300_none・743.54_bra・984.55_bikini）でも式を検査して合格したが、大きいので、ここには置いていない
- `golden.json`: 同梱のテストの正解の数値（`tests/golden.json` から、そのまま）。`tools/sway_check.js` が、これと突き合わせる
- 式を JS に移したものは `rig/sway.js`
- 作者からのお願い: 大人の体を表すモデル。大人のキャラクターだけに使う
