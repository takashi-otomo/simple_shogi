ready_for_implementation

## 1. 照合した URI と、変更前の値の照合の結果

対象は `file:///Users/takashi/claude/simple_shogi/design/shogi.pen` です。Pencil で開いている URI と、ディスク上の SHA-256 `cf57249f152b6b2d6dade593282a2668d2c90ac7c4953a8a26a3f89b109b70ee` が依頼書と一致しました。8画面すべてで「問題を選ぶ」の直下に「1手詰」「3手詰」の見出しと各5個の番号ボタンがあり、選択欄がないことを確認しました。

## 2. 8画面の追加要素の ID・位置・大きさ・文言と、重なり・はみ出しの有無

座標は右パネル左上を原点とし、単位は px です。ラベル「手数」「難易度」は `y=289`、12 px、`$ink-2` です。両方の選択欄は `y=310`、高さ34、値は「すべて」、右端に「▾」を配置しました。左右の間隔は8です。24g では `x=12 / 133`、各幅113です。他の7画面では `x=12 / 147`、各幅127です。選択欄の色は持ち時間欄と同じ変数を使用しました。

各セルの ID は、フィルター枠／ラベル／選択欄／値／矢印の順です。

| 画面 | 手数 | 難易度 |
|---|---|---|
| 24 `BgL0k` | `NQHEC`／`qiCT4`／`EtuQv`／`cuJMk`／`kbTZg` | `LgaBc`／`prTEP`／`b969UP`／`l9SMHi`／`iNgKQ` |
| 24b `SRuVy` | `M1S3G`／`G4eB1I`／`LNlsJ`／`x09aH`／`o5iU2b` | `w1L5Ct`／`Q6ZOy`／`i9Nqz`／`qcteN`／`ItO7a` |
| 24c `rud1u` | `H6Zcc`／`mNHyL`／`pwuBH`／`p31BRs`／`Ltmzo` | `Gk3Vo`／`rEeuj`／`qrkIY`／`p59r3`／`bEONO` |
| 24d `TjT9P` | `x9kun`／`TSnDY`／`XPYJB`／`N3zunK`／`gN44S` | `o82NSx`／`Nwnh2`／`Q9dlsk`／`jnVzb`／`qyUF5` |
| 24e `d4otXL` | `h3aBg`／`fdoJ2`／`i7AOS`／`Q2NB7`／`sOLk4` | `Tbhzq`／`uknyT`／`xbvKy`／`RNl32`／`M1gJCs` |
| 24f `J8odGT` | `hdsxt`／`A8SJjB`／`l4kcwm`／`a130z6`／`orCqM` | `vqckO`／`rMnO1`／`nUqFe`／`PvmJx`／`W8IMC` |
| 24g `KN2Pm` | `c9d9mN`／`oy1Tx`／`QBSkN`／`pOfg7`／`PcXWL` | `e6ZMJx`／`yQ1Pk`／`EdUTu`／`NqDel`／`XoUk8` |
| 24h `MQUHM` | `tNXiA`／`M341V`／`YGXgm`／`ruvoA`／`ePjE2` | `rWN1b`／`LxW7G`／`K8pYx`／`RaNx0`／`DZ8Qr` |

一覧を60 px 下げました。番号ボタンは44×44、横間隔8のままです。8画面とも最下段の下端は `y=496`、パネル下端は `y=552` で、下の余白は **56 px** です。配置値では追加欄と一覧に重なり・はみ出しはなく、24g（1280×720）では画像でも確認しました。

## 3. 24i の ID・位置と、足した要素・外した要素

「24i 詰将棋 難易度で絞り込み」は `M7deYz`、1440×900、ライトです。24h の右に100 px 空け、キャンバス座標 `(12160, 6640)` に配置しました。

- 手数フィルターは `OWkOa`。ラベル `qgle6`、選択欄 `Pswld`、値「すべて」 `kfslK`、矢印 `BmfVD`。
- 難易度フィルターは `p6CKWY`。ラベル `fj8iz`、選択欄 `p7aQGH`、値「★3 普通」 `b6qTQ`、矢印 `Z5pbE`。
- 「1手詰」の見出しと番号1〜5、および「3手詰」の番号1・5を外しました。「3手詰」の見出しを `y=349` に置き、番号2・3・4を `y=373`、`x=12 / 64 / 116` に並べました。選択色で塗られた番号はありません。

## 4. 盤・帯・パネルの外枠が動いていないこと

既存8画面について、右パネルの子要素を除いた構造を編集前と保存後で比較し、一致を確認しました。「問題を選ぶ」の見出しと、その上にあるパネル内の要素にも編集を加えていません。

## 5. 保存の結果と、保存後に読み直した値、画像で確認した画面

Pencil は保存成功を返しました。保存後の SHA-256 は `d254744db83956d4127ba9a7ac8a0160614a03bf02e2ca1092588ef4c1860593` です。対象 URI を読み直し、8画面の「すべて／すべて」と番号列の座標、24i の「すべて／★3 普通」と番号2・3・4を確認しました。画像では24、24g、24i の選択欄と番号列を確認しました。

## 6. 呼んだツール・URI・目的

| ツール | URI | 目的 |
|---|---|---|
| `exec_command` | URI 引数なし | 依頼書・手順・参照資料の読み取りと、対象ファイルの保存前後の SHA-256 照合 |
| Pencil `get_app_state` | URI 引数なし | 開いている対象文書の照合 |
| Pencil `read_skill` | URI 引数なし | `execute.md` の操作仕様の確認 |
| Pencil `execute` | `file:///Users/takashi/claude/simple_shogi/design/shogi.pen` | 編集前の照合、編集、保存後の読み直し、画像取得 |
| Pencil `save` | `file:///Users/takashi/claude/simple_shogi/design/shogi.pen` | 対象文書の保存 |

## 7. うまくいかなかった点・決められなかったこと

Pencil の座標取得では、24g のフィルター内のラベルと選択欄に、親要素内で50 px 下にずれた座標とクリッピング判定が返りました。保存後の画像では両方のラベル、選択欄、値、矢印が枠内に表示されていました。未決事項はありません。