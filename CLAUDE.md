# 将棋アプリ開発ルール

## 開発フロー

### 基本ルール

- main ブランチにswitchする
- main ブランチをpullする
- git ブランチを作成し開発をスタートします
- 1タスクごとに実施してください
- Docker Composeを使用した開発環境で作業します

### 新しい開発開始時の手順

1. mainブランチに切り替える (`git checkout main`)
2. 最新のmainブランチを取得 (`git pull origin main`)
3. mainブランチから新しいブランチを作成 (`git checkout -b feature/xxx`)
4. Docker環境を起動 (`docker-compose up -d`)
5. 開発を開始する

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
5. プルリクエストに記載する内容の提案をだしてください

## デザイン変更（Pencil）

- 機能追加にともなうデザイン変更は、原則として Codex 経由で `design/shogi.pen` を直す（2026-12-19 決定）
- 手順: `docs/codex-design-integration/procedure.md`、ルール: `docs/claude-codex-design-workflow.md`
- 依頼書は `docs/design-requests/TEMPLATE.md` から作り、`node scripts/codex/run-design-request.mjs <依頼ID> --mode read|edit` で呼ぶ
- リデザインの Issue は、原則として Codex から案をもらって作る（種別「案出し」の読み取りの依頼。手順書の 5）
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
