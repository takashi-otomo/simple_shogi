# Contributing to Simple Shogi

## 開発環境のセットアップ

Docker Desktop と Git を用意します。コンテナを使わずに手元で動かすときは、Node.js 26.15.0 以上が必要です（`frontend/package.json` の `engines`）。

```bash
git clone https://github.com/takashi-otomo/simple_shogi.git
cd simple_shogi
docker-compose up -d
```

ブラウザで http://localhost:8080 を開きます。くわしくは [README の「動かす」](README.md#動かす) と [README の「開発する」](README.md#開発する) を見てください。

## 開発フローと規約

![ブランチを切り、テストを先に書き、実装し、確かめ、PR にして CI が通ればマージする](docs/images/development/dev-flow.png)

- `develop` から `feature/*` のブランチを作り、テストを先に書いて（TDD、Vitest）実装します。手順は [CLAUDE.md](CLAUDE.md) にあります。
- 画面は React + TypeScript です。`any` は避けます。ファイルの置き場所と依存の向きは [docs/architecture.md](docs/architecture.md) に従います。
- push する前に、次を実行します。

```bash
docker-compose exec frontend npm run lint
docker-compose exec frontend npm run format
docker-compose exec frontend npm run type-check
docker-compose exec frontend npm run test
```

- コミットメッセージは `type: 簡潔な説明` の形です。type は `feat`、`fix`、`docs`、`test`、`refactor`、`style`、`chore` です。

## プルリクエスト

### チェックリスト
- [ ] 機能が仕様通りに動作する
- [ ] テストが全て通る
- [ ] リンターエラーがない
- [ ] 型チェックが通る
- [ ] レスポンシブ対応されている
- [ ] アクセシビリティを考慮している

### レビュー観点
- コードの可読性
- パフォーマンス
- セキュリティ
- 将棋ルールの正確性

## トラブルシューティング

### よくある問題

1. **Docker環境でホットリロードが効かない**
   ```bash
   docker-compose down -v
   docker-compose build --no-cache
   docker-compose up -d
   ```

2. **テストが失敗する**
   ```bash
   docker-compose exec frontend npm run test -- --reporter=verbose
   ```

3. **型エラーが発生**
   ```bash
   docker-compose exec frontend npm run type-check
   ```

## 質問・要望

[Issues](https://github.com/takashi-otomo/simple_shogi/issues) に書いてください。

## ライセンス

このプロジェクトはMITライセンスの下で公開されています。