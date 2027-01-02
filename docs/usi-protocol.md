# ほかの将棋ソフトとつなぐ決まり（USI と CSA）

将棋ソフトどうしを対局させるときの通信の決まりと、このリポジトリがどこまで対応しているかの説明です（2026-12-27 時点）。

**まとめ**

- 同じ PC の中でつなぐ標準の決まりが **USI**、ネットワーク越しに対局サーバへつなぐ決まりが **CSA サーバプロトコル** です。
- **このアプリの CPU は、USI のソフトとして動かせます。** 将棋所などに登録して、平手と駒落ちで指せます（#263、[使い方](#将棋所などから-cpu-を呼ぶ)）。
- アプリの画面からほかのソフトと指すことは、どちらの決まりでもできません。
- 強さを測る道具（`frontend/scripts/cpu/versus.ts`、#205）が、USI の画面の側の一部だけに対応しています。CPU と Fairy-Stockfish の対局は、これで動かしています。

## 1. 2 つの決まり

![USI は同じ PC の中で画面と考えるソフトをつなぐ。CSA はネットワーク越しに、サーバをはさんでソフトどうしをつなぐ](images/usi/two-protocols.png)

| | USI | CSA サーバプロトコル |
|---|---|---|
| つなぐもの | 対局の画面（GUI）と、考えるソフト（エンジン） | 対局サーバと、対局するソフト |
| 通信の方法 | 標準入出力。1 行に 1 つの命令 | TCP/IP。1 行に 1 つの命令。標準のポートは 4081 |
| 時間と反則を見る側 | 画面の側 | サーバ |
| 指し手の書き方 | `7g7f` | `+7776FU` |
| 決めたもの | 原案は Tord Romstad 氏。将棋所のページが、命令を足したものを正式な定義としている | コンピュータ将棋協会（CSA） |

このアプリの棋譜の書き出し（KIF 形式）は、対局の記録を保存する書式です。対局中の通信には使いません。

## 2. USI の 1 局の流れ

![準備、対局、終わりの順に、画面の側と考えるソフトが 1 行ずつやり取りする](images/usi/flow.png)

守る決まりは次のとおりです。

- 考えるソフトは、考えている間も命令を受け取れるようにする。
- 命令は半角の英数字で書き、語の間は半角の空白、行の終わりは改行にする。
- `position` では、毎回、始めからの全部の手を送る。このため、待ったや千日手の判定に特別な命令が要らない。
- 詰まされたソフトは、必ず `bestmove resign` を返す。

### 画面の側から送る命令

| 命令 | 意味 |
|---|---|
| `usi` | 最初に送る。`usiok` が返るまで待つ |
| `setoption name <名前> value <値>` | 設定を変える。名前は `option` で知らされたもの |
| `isready` | 準備させる。`readyok` が返るまで待つ |
| `usinewgame` | 対局の始まり |
| `position startpos moves …` | 平手の始めからの手順で、局面を伝える |
| `position sfen <局面> moves …` | 平手でない局面から伝える（駒落ち、詰将棋） |
| `go …` | 考え始めさせる。条件は下の表 |
| `stop` | 考えるのをやめさせ、いまの一番よい手を返させる |
| `ponderhit` | 先読みの予想が当たったと知らせる |
| `gameover win`・`lose`・`draw` | 対局の結果を知らせる（ソフトから見た勝ち負け） |
| `quit` | 終了させる |

### `go` に付ける条件

| 条件 | 意味 |
|---|---|
| `btime <x> wtime <x>` | 先手と後手の残り時間（ミリ秒） |
| `byoyomi <x>` | 秒読み（ミリ秒）。残り時間を使い切った後も、1 手ごとに使える |
| `binc <x> winc <x>` | 1 手ごとに足す時間（フィッシャールール）。`byoyomi` とは同時に使わない |
| `infinite` | `stop` が来るまで考える |
| `ponder` | 相手の番の間に先読みする。`stop` か `ponderhit` が来るまで手を返さない |
| `mate <x>`・`mate infinite` | 詰将棋を解かせる。`<x>` は制限時間（ミリ秒） |
| `nodes`・`depth`・`movetime` | 調べる局面の数・深さ・時間を決める。原案にあるが、将棋所は送らない |

### 考えるソフトから返すもの

| 返事 | 意味 |
|---|---|
| `id name …`・`id author …` | ソフトと作者の名前 |
| `option name <名前> type <種類> …` | 変えられる設定。種類は `check`・`spin`・`combo`・`button`・`string`・`filename` |
| `usiok`・`readyok` | `usi`・`isready` への返事 |
| `info …` | 途中の読み。`depth`（深さ）、`nodes`（局面の数）、`score cp`（形勢。歩 1 枚 = 100、ソフトの側から見た値）、`score mate`（詰みまでの手数）、`pv`（読み筋）など |
| `bestmove <手>` | 指す手。`ponder <手>` を付けると、相手の手の予想も伝える |
| `bestmove resign`・`bestmove win` | 投了・入玉の勝ち宣言 |
| `checkmate <手順>` | `go mate` の答え。ほかに `nomate`（詰まない）、`timeout`（時間切れ）、`notimplemented`（未対応） |

## 3. 指し手と局面の書き方

![筋は 1〜9、段は a〜i。７七から７六への手は 7g7f、成りは末尾に +、打つ手は G*5b のように書く](images/usi/notation.png)

局面の書き方は SFEN といいます。盤は 1 段目の 9 筋から順に書き、段を `/` で区切り、空いたマスは続く数を書きます。

| 局面 | SFEN |
|---|---|
| 平手の始め | `lnsgkgsnl/1r5b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL b - 1` |
| 二枚落ちの始め（後手番から） | `lnsgkgsnl/9/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL w - 1` |

このアプリの中の書き方との違いは次のとおりです。

| | このアプリ | USI |
|---|---|---|
| ７七から７六へ | `7776` | `7g7f` |
| 成る | `8822+` | `8h2b+` |
| 成らない | `8822=` | `8h2b`（何も付けない） |
| 角を５五に打つ | `bishop*55` | `B*5e` |

変換は `frontend/scripts/cpu/usi.ts` が行います。無作為に指した対局の全部の手を USI に書き出して読み直し、同じ局面になることをテストしています（`usi.test.ts`）。

## 4. このリポジトリの対応

![アプリの画面は未対応。CPU は USI のソフトとして動かせる。強さの測定と詰将棋の照合の道具が、画面の側の一部に対応している](images/usi/coverage.png)

ブラウザのアプリは、利用者の PC のソフトを起動して標準入出力でつなぐことができません。そのため、USI をアプリからそのまま使うことはできません。

### 将棋所などから CPU を呼ぶ

CPU を、USI の考えるソフトとして、Mac で動かせます（`frontend/scripts/usi/`）。考え方と時間の使い方は、アプリの CPU と同じコードです。

**用意するもの:** 動かす Mac に [Node.js](https://nodejs.org/ja/download) 22 以上と、将棋所 Mac の **2.7.1 以降**（Apple シリコン版）。2.7.1 より前には、シェルスクリプトの起動ファイルを登録できない問題がありました（[公式のダウンロードのページ](https://shogidokoro2.stars.ne.jp/mac/download.html)の更新履歴）。

1. リポジトリで次のコマンドを動かすと、`frontend/dist-usi/` に 2 つのファイルができます。

   ```bash
   docker compose exec frontend npm run usi:build
   ```

2. `dist-usi` フォルダーを、好きな場所に写します。2 つのファイルは、同じフォルダーに置いたままにします。
3. 将棋所の「対局」→「エンジン管理」→「追加」で、起動用のファイル `shogi-cpu.sh` を選びます。将棋所が起動しないときは[起動の説明](https://shogidokoro2.stars.ne.jp/mac/launch.html)、登録を止められたら[登録の説明](https://shogidokoro2.stars.ne.jp/mac/registerengine.html)のとおりに許可します。
4. エンジンの設定で、強さ `Level`（1〜23。21 からは試しの段階で、1 手に 2〜9 秒ほどかかる）と、戦法のクセ `Style`（`none` はクセなし）を選びます。

**将棋所 Mac 2.7.1（Apple シリコン版）に登録し、人間との平手の 1 局を最後まで指せることを確かめました**（2026-12-29）。自動の確認では、Mac で起動して 1 手を返すところまでを見ています。手元の Mac では、将棋所の代わりの道具から持ち時間と秒読みを渡し、CPU どうしの 3 局を投了まで指せることも確かめました。対応するのは Mac 版の将棋所だけです（2026-12-29 に決定）。

| 項目 | 対応 | 中身 |
|---|---|---|
| 準備と設定 | ○ | `usi`、`isready`、`usinewgame`、`setoption`（`Level` と `Style`） |
| 局面を読む | ○ | `position startpos …` と `position sfen …`（駒落ち・途中の局面）。読めない局面は、理由を標準エラーに書いて投了する |
| 時間 | ○ | `btime`・`wtime`・`byoyomi`・`binc`・`winc`。1 手ごとに足す時間は、秒読みと同じように、その手だけ使える時間として扱う |
| 途中で止める | ○ | `stop` で、その時の手を返す。`go infinite` は `stop` まで返さない |
| 投了 | ○ | アプリの CPU と同じ条件で `bestmove resign` |
| 形勢と読み筋（`info`） | 一部 | 手を返す直前に 1 回だけ、深さ・局面の数・時間・形勢・読み筋を伝える。読み筋は、詰みを見つけたとき（詰まされるときも）だけ最後まで、ほかは選んだ手だけ |
| 戦法のクセ | ○ | `Style` で 12 の戦法から選ぶ。その駒落ちで使えない戦法と、途中の局面から始めた対局では、クセなしで指す |
| 詰将棋・先読み | × | `go mate` には `checkmate notimplemented` を返す |

レベル 7 以上は、時間切れにならないように考えるのを切り上げます。レベル 6 以下は、アプリと同じく切り上げません。

### 強さの測定（`versus.ts`）

| 項目 | 対応 | 中身 |
|---|---|---|
| 起動と準備 | ○ | `usi`、`setoption`、`isready`、`usinewgame`、`quit` |
| 局面を渡す | 一部 | `position startpos moves …` だけ。`sfen` を書かないので、駒落ちは渡せない |
| 考えさせる | 一部 | `go nodes <数>` だけ。時計（`btime`・`byoyomi` など）は使わない |
| 手を受け取る | ○ | 動かす・成る・打つ。受け取った手は、アプリのルールで指せるかを確かめる |
| 投了を受け取る | ○ | `bestmove resign` |
| 入玉の勝ち宣言 | × | `bestmove win` は「指せない手」として数え、CPU の勝ちにしてしまう。いまの測定では、指せない手は 0 件 |
| 途中の読み・先読み | × | `info` と `ponder` は読まずに捨てる |
| 結果を知らせる | × | `gameover` を送らない。次の対局は `usinewgame` で始める |
| 返事がないとき | ○ | 30 秒待って、エラーで止める |

`setoption` で変えるのは `Skill_Level` だけです。これは Fairy-Stockfish の設定で、ほかのソフトにあるとは限りません。

### 詰将棋の照合（`scripts/tsume-gen/compare/`）

問題の局面を SFEN に書き出し（`sfen.test.ts`）、`position sfen …` と `go mate <ミリ秒>` で別のソフトに解かせ、`checkmate` の答えと比べます（`komoring.mjs`）。

### CSA

作っていません。

## 5. Fairy-Stockfish の対応

対局の相手に使っている Fairy-Stockfish 14 に命令を送り、返事を確かめました（2026-12-26、手元で作ったもの）。

| 送ったもの | 結果 |
|---|---|
| `usi`、`isready`、`usinewgame`、`quit` | ○ 仕様のとおり |
| `position startpos …`、`position sfen …`（二枚落ち） | ○ 手を返した |
| `go btime 0 wtime 0 byoyomi 1000` | ○ 約 0.7 秒で手を返した |
| `go … binc 500 winc 500` | ○ 手を返した |
| `go nodes`・`go depth`・`go movetime` | ○ 決めた量で手を返した |
| `go infinite` → `stop`、`go ponder` → `ponderhit` | ○ 合図が来るまで手を返さず、来たらすぐ返した |
| 詰まされた局面で `go` | ○ `bestmove resign` |
| `go mate 3000`、`go mate infinite` | **× 仕様と違う。** 正しい初手は見つけたが、`checkmate` ではなく `bestmove` で返した |
| `gameover lose` | **× 知らない命令として無視する。** その後の対局はできる |

ふつうの対局に要るものはそろっています。詰将棋を解かせる相手には、`checkmate` を返すソフトが要ります。

## 6. つなぐには、何を足せばよいか

![CPU を外の画面で使う、アプリで外のソフトと指す、対局サーバに出る、の 3 つの道と、足すもの](images/usi/next-steps.png)

「CPU を外で使う」は、駒落ちと `info` まで作りました（[使い方](#将棋所などから-cpu-を呼ぶ)）。将棋所の画面で 1 局を指せることも確かめました。これで、対局サーバへの道も近くなりました。将棋所には通信対局の機能があり、USI のソフトと対局サーバの間をつなげるためです。

どの道でも、先に決めることがあります。

- **持ち時間:** 切れ負けと秒読みは `btime`・`wtime`・`byoyomi` で伝えられます。このアプリの考慮時間（1 分 × 回数）とストップウォッチ方式には、USI に決まった言い方がありません。
- **駒落ち:** アプリの側から局面を渡すには、`position sfen …` を書く処理が要ります（読む処理は `frontend/scripts/cpu/sfen.ts`）。
- **投了と終局:** `bestmove resign`・`win` と `gameover` を、アプリの終わり方と対応させます。入玉の勝ち宣言は、このアプリにはありません。

CPU の思考（`domain/cpu`）は画面から独立しています。USI のソフトとアプリは、同じ `application/cpuThinking.ts` を通して考えます。

## 出典

- [将棋所: USI プロトコルとは](https://shogidokoro2.stars.ne.jp/usi.html)
- [CSA サーバプロトコル ver. 1.2.1](http://www2.computer-shogi.org/protocol/tcp_ip_server_121.html)（2014-12-21）
- [やねうら王 Wiki: USI 拡張コマンド](https://github.com/yaneurao/YaneuraOu/wiki/USI%E6%8B%A1%E5%BC%B5%E3%82%B3%E3%83%9E%E3%83%B3%E3%83%89)（ソフトが独自に命令を足す例）
