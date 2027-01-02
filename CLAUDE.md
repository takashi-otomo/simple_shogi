# 将棋アプリ開発ルール

## 開発フロー

### 基本ルール

- 作業は、指定がない限り git worktree で行う（下の「worktree のルール」）。Claude のセッションが並列で動くため、元のフォルダー（`simple_shogi`）ではブランチを切り替えず、ファイルも直さない
- 最新の `origin/develop` からブランチを作成し開発をスタートします
- 1タスクごとに実施してください
- Docker Composeを使用した開発環境で作業します

### worktree のルール

利用者が「元のフォルダーで」などと指定したとき以外は、必ず守る。

1. **始めるとき**: `../simple_shogi-<名前>` に worktree を作り、読み書き・テスト・コミットはすべてその中で行う。1 つの作業に 1 つ。ほかのセッションの worktree は触らない
2. **Pencil を開いたら、必ず閉じる**: 自分が開いた .pen は、使い終わったら保存して `close_document` で閉じ、`get_app_state` の一覧から消えたことを確かめる。Codex に頼んで開いたものも同じ。作業を途中で終えるときも閉じる。ほかのセッションや利用者が開いたものは閉じない
3. **Docker は、自分のものと分かる形で起動する**: Compose は worktree の中で起動する（フォルダー名がまとまりの名前になり、ほかと分かれる）。`docker run` で一時的に使うものは `--rm` を付け、コンテナとボリュームの名前を `shogi-<名前>` で始める
4. **マージしたら、必ず worktree のフォルダーを削除する**: PR のマージを確かめたら、同じ流れの中で次を行う。後回しにしない
   1. その worktree の .pen を開いたままにしていないか確かめ、あれば閉じる。`shogi.pen` の順番札を持っていれば返す（`node scripts/codex/pen-lock.mjs release`）
   2. その worktree で一時的に起動した Docker を、止めるだけでなく削除する。フォルダーを消す前に行う（`docker-compose.yml` が要るため）。サーバーなど、ほかに起動したものも止める
      - Compose: worktree の中で `docker compose --profile '*' down -v --rmi local`。その worktree のコンテナ・ネットワーク・ボリュームと、そこで組み立てたイメージだけが消える
      - `docker run`: 自分が起動したコンテナを `docker rm -f <名前>`、作ったボリュームを `docker volume rm <名前>` で、名前を指定して消す
      - `docker ps -a`・`docker volume ls`・`docker network ls` に、その worktree のものが残っていないことを確かめる
      - 消すのは、自分がその worktree のために作ったものだけ。元のフォルダー（`simple_shogi`）・ほかのセッション・ほかのアプリのものと、共有しているもの（イメージ `simple_shogi-guide`、ボリューム `simple_shogi_guide_node_modules` など）は消さない。`docker system prune` のような、まとめて消すコマンドは使わない
   3. `git -C ../simple_shogi-<名前> status --short` で、コミットしていないものがないか確かめる。残っていれば、消さずに利用者に聞く
   4. 元のフォルダーから `git worktree remove ../simple_shogi-<名前>` で消す。断られても `--force` は使わず、理由を調べる
   5. ブランチを、手元と GitHub の両方から消す（残すものは下の表のとおり）
   6. `git worktree list` に残っていないことを確かめ、消したことを報告する

### ブランチの意味

| ブランチ | 意味 | 扱い |
|---|---|---|
| `main` | 本番。公開しているものと同じ中身。公開は、必ずここから行う | 直接コミットしない。`release/*` か `hotfix/*` の PR だけを、CI が通ってから、利用者に確認してマージする。消さない |
| `develop` | 結合環境（テスト環境）。次に公開する分を合わせて確かめる所。たまっているものは、まとめて全部公開する。GitHub のデフォルトブランチ | いつ公開しても困らないものだけを入れる。直接コミットしない（リリースのあとに `main` を取り込むときだけは、直接入れてよい）。PR で CI が通ってから、利用者に確認してマージする。消さない |
| `release/vX.Y.Z` | リリースの準備 | `develop` から作る。版の番号・リリースノート・ガイドの画像と動画の撮り直し・見つけた不具合の修正だけを入れ、PR で `main` に入れる。`main` を `develop` に取り込んでから消す |
| `hotfix/*` | 公開中の版の、急ぎの修正 | `main` から作り、PR で `main` に入れる。`main` を `develop` に取り込んでから消す |
| `feature/*`・`fix/*`・`docs/*`・`design/*`・`test/*`・`ci/*`・`chore/*` | 1 つの作業用。機能・不具合の修正・文書・デザイン・テスト・CI・雑務 | `develop` から作り、PR で `develop` に戻す。マージしたら、手元と GitHub の両方から消す |
| `verify/cpu-cases` | CPU の強さを Colab で測るための、ただ 1 つの検証用ブランチ。ノートブックがここからプログラムを取得する | `verify/*` を増やさない。検証が終わったら結果を PR で `develop` に入れ、`develop` を取り込んでそろえる。測定の途中で更新すると続きから再開できないことがある。消さない（[手順](docs/cpu-test-cases.md)） |
| `experiment/*` | 採用するか決まっていない試験用 | `develop` にも `main` にもマージしない。採用するなら `feature/*` で作り直す。記録を文書か PR に残してから消す |
| `worktree-*` | 別の作業フォルダー（git worktree）で使用中のもの | そのフォルダーを使い終わるまで消さない |

- 消す前に、`develop` に入っていること（`git branch --no-merged develop`）と、開いている PR がないことを確かめる
- Issue・PR・文書に、ブランチ名の入ったリンク（画像など）があると、消したときに切れる。次の 7 本は、マージ済みだがリンクのために GitHub に残している: `docs/characters-v2`、`feature/guide-video-phase4`、`feature/redesign-98-start-guidance`、`feature/redesign-99-board-area`、`feature/redesign-100-history`、`feature/redesign-101-replay`、`feature/story-progress`
- 新しいリンクには、ブランチ名ではなくコミットの番号か `main` を使う

### Issue のルール

書き方は `docs/issues.md`、ひな型は `.github/ISSUE_TEMPLATE/task.md`。人物の設計の Issue は対象外（`docs/character-sheets/adding.md`）。

- Issue を作る・直すときは、先頭の 4 行（種類・状態・次の一手・最終確認）と、完了の定義を必ず書く。チェックボックスは完了の定義にだけ置き、開いている条件には担当と確かめ方、済んだ条件には証拠を書く
- **着手したら、ほかの作業より先に、その Issue の状態を `進行中` にし、作業番号を書き、次の一手と最終確認を直す。** PR を出すまで待たない（PR の前は、Issue の状態だけが着手の目印になるため）。手を止めるときは `待ち（…）` か `先送り（…）` にする
- **PR の本文には、元の Issue の番号を必ず書く。** 文書だけの小さな PR も同じ。Issue がなければ、PR より先に作る。目的が同じ Issue があれば、それを使う（閉じていれば開き直す）。例外は `release/*` の PR だけ
- **着手のときに PR を作るなら、必ず下書き（`gh pr create --draft`）にする。** 作業と手元のチェックが終わったら、`gh pr ready` で下書きを外す。「順番待ち」のラベルがない下書きは「作業中」の意味で、マージの確認を求めない
- Issue と PR には、6 桁の作業番号を書く（`docs/issues.md` の「先頭の 4 行」）。番号だけにし、リンクや元の値を書かない
- **PR をマージしたら、同じ流れの中で、その Issue の条件に印と証拠を付け、状態と次の一手を直す。** 全部そろったら閉じる。証拠がなければ印を付けない
- 書いたあとに `node scripts/issues/check.mjs <番号>` を流し、直す所がないことを確かめる
- 公開していないリポジトリの名前・番号・リンクと、そこに続きがあることを、Issue・PR・コメントに書かない

### 新しい開発開始時の手順

1. 最新の develop を取得 (`git fetch origin`)
2. develop から、新しいブランチと worktree を作成 (`git worktree add --no-track ../simple_shogi-xxx -b feature/xxx origin/develop`)。`hotfix/*` は `origin/main` から作る
3. 作った worktree に移る (`cd ../simple_shogi-xxx`)
4. 元の Issue の状態を `進行中` にする。なければ作る（「Issue のルール」）
5. Docker環境を起動 (`docker-compose up -d`)。コンテナ名 `shogi-frontend` とポート 8080 は 1 つしか使えないので、先に `docker ps` で確かめ、ほかのセッションが使っていたら止めない
6. 開発を開始する

### タスク開始時の手順

1. 仕様を満たすテストを作成する
2. テストが失敗することを確認する(TDD)

### タスク完了時の手順

1. コードをフォーマッターにかけ、コードの体裁を整える
2. テストを実行してください。エラーなくテストが実行できることを確認する
3. README.mdに仕様を記載する(更新する)
4. Git に commit する。タスクの内容をコメントに記載する

### 開発完了時の手順

1. Linter を実行してコード品質をチェック (`docker-compose exec frontend npm run lint`)
2. Formatter を実行してコード整形 (`docker-compose exec frontend npm run format`)
3. テストを実行してエラーがないことを確認 (`docker-compose exec frontend npm run test`)
4. 全チェックが通ったら、Git に pushする (`git push -u origin feature/xxx`)
5. プルリクエストに記載する内容の提案をだしてください（マージ先は `develop`。「前後関係」と「リリースノート」の欄も書く。着手のときに下書きの PR を作っていれば、本文を仕上げて `gh pr ready` で下書きを外す。待つ相手がある PR は、下書きのままラベル「順番待ち」を付ける）

### マージ後の手順

「worktree のルール」の 4 のとおり、Pencil を閉じ、一時的に起動した Docker・worktree のフォルダー・ブランチを削除する

### リリースの手順

`docs/release.md` に従う。`develop` から `release/vX.Y.Z` を作り、リリースノートを付けて `main` に入れる

- 原則として、`develop` にたまっているものをまとめてリリースする。版の番号は、PR のマージの段階では決めず、リリースブランチを作るときに決める
- 公開の順番が入れ替わると食い違いが出るものは、`develop` に入れずに PR のまま止め、Issue と PR に前後関係を書く（`docs/release.md` の「前後関係」）

### ガイドの画像・動画の撮り直し

`docs/release.md` の「ガイドの撮り直し」に従う（2027-01-02 決定）。

- 原則として、リリースブランチでまとめて 1 回だけ撮り直す（push すると自動で動く）。画面を変える PR では、軽微でも大きくても撮り直さず、撮り直すかを利用者に聞かない
- 例外は、画像を使った説明や動画の再生など、ガイドの画像・動画そのものに関わる PR。ラベル「撮り直し」を付けると、その PR で撮り直される。迷ったら付けない
- 後に回すのは撮影だけ。ガイドの文と撮影の対象（`frontend/src/guide/content.ts`）は、画面を変えた PR で直す

## デザイン変更（Pencil）

- 画面や部品を作る・直すときは、先に `ui-patterns` スキル（`.claude/skills/ui-patterns/SKILL.md`）を読み、動き・手ごたえ・待ち時間・空の状態を名前と数値で決める
- 機能追加にともなうデザイン変更は、原則として Codex 経由で `design/shogi.pen` を直す（2026-12-19 決定）
- 手順: `docs/codex-design-integration/procedure.md`、ルール: `docs/claude-codex-design-workflow.md`
- 依頼書は `docs/design-requests/TEMPLATE.md` から作り、`node scripts/codex/run-design-request.mjs <依頼ID> --mode read|edit` で呼ぶ
- リデザインの Issue は、原則として Codex から案をもらって作る（種別「案出し」の読み取りの依頼。手順書の 5）
- 開いた .pen は、使い終わったら必ず閉じる（「worktree のルール」の 2）
- **`design/shogi.pen` を直す作業は、全 worktree で同時に 1 つだけ**（2027-01-01 決定）。1 ファイルに全画面が入っていて、衝突すると手で合わせられないため。Codex に頼むときも、Claude が直接直すときも同じ
  - 直す前に `node scripts/codex/pen-lock.mjs take "<目的>"` で順番札を取る。ほかの作業が持っていたら直さず、依頼書や画面に関わらない実装を先に進める。人の札は外さない
  - デザインだけの小さな PR にして、実装より先にマージし、`pen-lock.mjs release` で札を返す。札を持ったまま実装をしない
  - 依頼番号は `pen-lock.mjs next-id` で取る（自分で数えない）
  - 衝突したら手で合わせない。手順は手順書の「順番札」
- 本番の shogi.pen を直す前の状態は `design/snapshots/` に .pen の複製で残してコミットする（道具の `--allow-production --snapshot-only` で作ってコミットしてから、本番を直す実行をする。未コミットなら道具が止める）

## テスト戦略

- 各サービスは独立してテスト可能
- TDD（テスト駆動開発）を採用
- Vitest を使用したユニットテスト

## コード品質

- TypeScript を使用（フロントエンド・バックエンド共通）
- ESLint + Prettier でコード品質管理
- ファイルの置き場所と依存の向きは `docs/architecture.md` に従う（層・ドメインの区分・用語集）
- Git commit 前に自動フォーマット実行


## フォーマッター・リンター

- npm run format: Prettier でコード整形
- npm run lint: ESLint でコード品質チェック
- npm run test: Vitest でテスト実行

## Docker環境

### 構成
- `frontend`: React + TypeScript アプリケーション（開発時: Node.js、本番時: Nginx）
- 将来的に`backend`、`database`サービスを追加可能

### 主要コマンド
- `docker-compose up -d`: 環境起動
- `docker-compose down`: 環境停止
- `docker-compose exec frontend sh`: frontendコンテナにアクセス
- `docker-compose logs -f frontend`: ログ確認

### 注意事項
- 開発時はホットリロードが有効
- node_modulesはDockerボリュームで管理
- ポートは8080で公開
