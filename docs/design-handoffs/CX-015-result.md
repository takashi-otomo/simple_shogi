ready_for_implementation

## 1. 照合した URI と SHA-256、変更前の値の照合の結果

Pencil で開いていた対象 URI は `file:///Users/takashi/claude/simple_shogi/design/shogi.pen` です。変更前の SHA-256 は依頼書の基準版 `7c32a0db7d90e8329eaa673cc1a791293824b44ff8b88bb81d6d5d4184829bcf` と一致しました。

`q8Oykl` は `$surface-2`、余白16、間隔10で、子要素は `S4bGl5`、`ppoc5`、`OjPwL`、`udghT` の順でした。統計13枠はすべて幅266で、「75手」「18分」の右端は枠内座標266でした。実装の開始ダイアログと統計の CSS も照合しました。

## 2. 変更 1・2 の、変えた要素の id・変更前・変更後（新しい要素の id も）

**変更1**　02 の本文 `q8Oykl` を、塗りなし、余白0、間隔16の縦配置に変更しました。幅いっぱいの入力欄 `S4bGl5` の次に、幅いっぱいの灰色の枠 `B6JiU` を新設し、`ppoc5` と `OjPwL` を移しました。`B6JiU` は塗り `$surface-2`、上下余白12、左右余白16、間隔8、角丸 `$r-control` です。`BCur1` を本文直下の3番目に移し、幅いっぱいの1行にしました。文言と13px、`$ink-2` は保持しました。見出し `A5Z9s` と旧行 `udghT` を削除しました。ダイアログ `V16H8S` は既存の中央揃えと幅440のまま、高さ504から505になりました。

**変更2**　下表のテキストの横位置のみを移動しました。1列目は `10／69／76 → 6／65／72`、2列目は `100／160 → 95／155`、3列目は `184／239 → 178／233` です。

| 画面・枠 ID | 1列目のテキスト ID | 2列目のテキスト ID | 3列目のテキスト ID |
|---|---|---|---|
| 08 `z7gArf` | BhrOL, sj3cd, kt5s8, R7RuCB, L5yGr6, qrl7y, g11kyV | zw8aQ, lNXS9, o2P1CL, XqEXG, qyJkQ, tLi2I, dNtaR, Jo3wq, f9Fvi | Abmjo, u2NKM, akY0D, LqnnW, rUMs3 |
| 02 `vPAdF` | qy3MP, e4W8xF, tFKAV, BY0yl, u9Xdx, YeDI1, j8Wnx | OmyIy, fBHt4, E6T9zB, iu689, CJOqw, NINeW, LnnVw, fFFQU, XyhDi | wSM2X, HybtI, pvm4l, X3e1MN, KN2bX |
| 02b `R6Krj` | utbvp, joHsX, OF4sa, x8OpH0, nni6C, t9ylHO, hPJXb | KWhmZ, aCoMJ, B7iCwV, c6zjx, EJXkQ, gTsoD, fFQD8, i4SeVN, yBKID | z6wruq, HX3iD, prW0N, G6y0mi, l1ybZ |
| 10 `dDT0S` | UJKt2, Afy80, Fzmpp, Ups6G, Q5Rouw, q6vBq, riN8r | WRDEA, i5CZrg, G4aAP, B7ry6, iZGsh, r7f5MW, ZL3Fc, xQ8DI, omLuH | Z3u8aX, AU2tN, BKxFH, SUj87, n5zTaS |
| 07 `wszqs` | foA2k, pDASh, j1FhP, FEg19, bOhkn, R87Re, b56Sl | dEc7X, E9YZp1, uZia0, vz7pk, bmloy, otD6O, Sonul, EfmQC, uIbJO | EkkP0, RXPd7, LeKfQ, lIoLE, w3pRVr |
| 07b `utAhO` | SBeD2, J6tAr, tCzkZ, V2Sdr, EV5K7, x24NFt, dfmmr | PH5Kw, fdEGD, FG1Nb, boIaU, ge5Wn, m6Znme, u3xG79, L0V2NZ, jR5Ee | kDiZM, g6Y8rV, Ijm5J, E8beBW, Yf7Oc |
| 12 `sJljL` | lQqCe, RwwDN, z3ldB, fEdNH, ijGa2, d2mcqA, BXcot | ydDJV, AEAJ9, zekZL, Ermfy, j5UkA5, ESMLk, D0oeIy, YQx2J, Zsra5 | WWP4j, xfhNW, PV2r1, NqDMP, BPPZX |
| 13 `iw24N` | kcm7X, UCOPs, JUeeo, YIPhg, k5SVN, JHFPV, EkWTd | YRCQb, Nvl86, O6NbZO, y6swo, rFmmm, UP5lC, IUA4O, Mrt06, mciyR | vSau1, g8S7c, t0r7k, Lftiv, X4GXHs |
| 17 `E9cEX` | uWDL1, ZLUus, c2MVa, APW78, dRQCw, EzeoD, NEOiO | J6dNOS, Tyo5T, oFPtg, hlo5h, lr8Cc, BphWH, i0Cjdw, iggID, PF1uT | XVckZ, pJBpE, tliVz, EdgJa, LCoWa |
| 14 `AJDgK` | rRqLs, s9DjE, uLf8U, Zbws1, wYFVg, H7DWlb, LoSYC | zsVmt, wPEwH, aj96F, e7BknV, Tom4T, m1TC3, Q9wNb, Xjm1L, Kjj9s | s7nG1J, wTCQb, N2MWqC, SxtET, KvWak |
| 15 `Vu65E` | rdziV, TOmge, phQ3R, irMVE, Rz3rp, zuedr, l6kF8U | k2IiB, jcqya, a54EoN, M27aVH, rGlua, EXU8q, Erxw8, o6rJud, JSBJk | cIcWE, yhcMw, PPpi1, Vg8iy, V2I0T |
| 21 `bcTqW` | XRXAi, fBtTK, dHADH, NNlWX, SmxIo, O71Gdx, ktu5f | G5t3Z, GVrTZ, xo1PO, vgQep, rw9R8, pmMBa, YH1z0, hKUC3, Sv6ro | sPWRR, xDVEk, yS6k7, k7CKX2, Jkftc |
| 21c `gHNoo` | UKcFt, k2GGL4, Kiizr, Liscd, RM9eL, M9iIVW, KgukR | rGPJw, PMjXE, ANvh5, T2OOnZ, N93KPG, FylQ0, n5nxwy, BdACt, E58t8m | GB0Rq, a3kHsH, vuqL6, z9tZyl, tdX7Y |

## 3. 変えなかったものと理由

ダイアログの幅440とボタン、削除指定の「時間」を除く文言、統計の数値と枠の寸法を保持しました。02b では、変更2に明記された `R6Krj` 内の文字位置だけを編集し、手本のダイアログ `Zjo15` は参照に使いました。直書きの色は利用者の判断待ちのため保持しました。部品定義、変数、その他の画面・要素・ファイルは編集範囲外です。

## 4. 保存の結果と、保存の後に読み直した値

Pencil は保存成功を返しました。同じ URI から、`q8Oykl` の並びが `S4bGl5` → `B6JiU`（`ppoc5` → `OjPwL`）→ `BCur1` で、本文は塗りなし、余白0、間隔16と確認しました。新しい枠は `$surface-2`、余白 `[12,16]`、間隔8です。13枠すべてで「75手」「18分」の右端はともに260で、右余白は6pxでした。

変更後の SHA-256 は `bceccb9955fc9ac71b0e1c293d19abeb08154ba57893a084aa2ce1c7f4e31ea3` です。

## 5. 画像で見て確かめた画面の一覧と、重なり・はみ出しの有無

02 の全画面（1440×900、ライト）で、ダイアログが中央にあり、設定欄、灰色の枠、時間の説明、ボタンが順に収まることを確認しました。08・02・02b・10・07・07b・12・13・17・14・15・21・21c は統計枠の個別画像を確認しました。画像上、変更箇所の文字に重なりやはみ出しは見られませんでした。

## 6. 呼んだツール（ツール名・URI・目的）

| ツール | URI または参照先 | 目的 |
|---|---|---|
| `exec_command` | ワークフロー、依頼書、CX-014 報告、実装3ファイル、`design/shogi.pen` | 参照資料の読み取りと前後の SHA-256 の照合 |
| Pencil `get_app_state` | URI 引数なし | 開いている対象文書の照合 |
| Pencil `read_skill` | `execute.md` | 操作仕様の確認 |
| Pencil `execute` | `file:///Users/takashi/claude/simple_shogi/design/shogi.pen` | 変更前の照合、編集、画像取得、保存後の再取得 |
| Pencil `save` | `file:///Users/takashi/claude/simple_shogi/design/shogi.pen` | 対象文書の保存 |

## 7. うまくいかなかった点・決められなかったこと

編集時に削除済みの `udghT` についてサイズ警告が出ました。再取得した本文ツリーに `udghT` はありません。Pencil の境界情報は `S4bGl5` と `B6JiU` を一部クリップと判定しましたが、02 の画像では両方とも全体が表示されており、境界情報と描画結果に差が残りました。依頼された値は保存後の再取得で確認できました。