# mesh-avatar-studio から書き写したもの

- 取得元: https://github.com/shinshin86/mesh-avatar-studio （コミット be9de086d988acf1010de56479156f150c201e47、2027-01-01 時点の main）
- ライセンス: MIT（`LICENSE`）
- 書き写したのは、待っている間の全身の動きの式と数値だけ（`packages/runtime/src/engine/` の `motion.js`・`legs.js`・`arms.js` から）。`rig/rig.js` の「待っている間の全身の動き」の所にある
  - 体重移動の関数（5 秒で 1 往復、0.9 秒で乗せ替え、1.6 秒とどまる）
  - 腰 → 胸 → 頭と順に遅れるばね、乗せ替えの沈み、肩を水平に保つ割合
  - 重力でぶら下がる腕のばねと、振れの上限
  - 息の形と、周期のゆらぎ
- 絵・見本の人物・道具は使っていない
