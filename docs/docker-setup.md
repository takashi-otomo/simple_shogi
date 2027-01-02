# Docker環境セットアップガイド

![ブラウザは 8080 番でコンテナの開発サーバーにつながり、手元のコードの変更がすぐ映る](images/development/docker.png)

## 前提条件

- Docker Desktop（またはDocker Engine）がインストールされていること
- Docker Composeがインストールされていること

## 初回セットアップ

1. プロジェクトルートで以下のコマンドを実行:

```bash
# Docker環境をビルド
docker-compose build

# バックグラウンドで起動
docker-compose up -d
```

2. ブラウザで http://localhost:8080 にアクセス

## 公開するときと同じ形で動かす

```bash
docker compose --profile preview up -d --build preview
```

http://localhost:8081 で開きます。開発用の 8080 と同時に動かせます。

| | 開発用（8080） | 公開と同じ形（8081） |
|---|---|---|
| 使う場面 | コードを直しながら見る | 公開の前に確かめる |
| 中身 | 開発サーバー。変更がすぐ映る | 組み立て済みのファイルを Nginx が配る。直したら、もう一度コマンドを実行する |
| 安全の設定 | なし | `frontend/public/_headers` の「/*」の分を、イメージを作るときに読み込む |

配信のソフトは公開先と違うので、最後の確認は公開先で行います。

`_headers` の `Strict-Transport-Security` は、一度開いた人のブラウザーに「このサイトは HTTPS だけで開く」と覚えさせる設定です。いまは試しに 1 日（86400 秒）で、ほかのサブドメインは含めません。問題がなければ期間を延ばします。延ばすと、その間は HTTP に戻せません。手元の 8081 は HTTP なので、ブラウザーはこの設定を無視します。

## よく使うコマンド

### 環境の操作

```bash
# 起動
docker-compose up -d

# 停止
docker-compose down

# ログ確認
docker-compose logs -f frontend

# 再ビルド
docker-compose build --no-cache
```

### コンテナ内での作業

```bash
# コンテナにアクセス
docker-compose exec frontend sh

# コンテナ内でnpmコマンドを実行
docker-compose exec frontend npm install <package>
docker-compose exec frontend npm run test
docker-compose exec frontend npm run lint
```

## トラブルシューティング

### ポート8080が使用中の場合

他のアプリケーションがポート8080を使用している場合は、`docker-compose.yml`の
ポート設定を変更してください：

```yaml
ports:
  - "3000:8080"  # ホストの3000番ポートを使用
```

### ホットリロードが効かない場合

ホットリロードは、`frontend/vite.config.ts` の `server.watch.usePolling: true` で有効にしています。変更が反映されないときは、`docker-compose restart frontend` でコンテナを再起動してください。

### node_modulesの問題

コンテナとホストでnode_modulesが競合する場合：

```bash
# コンテナを停止してボリュームを削除
docker-compose down -v

# 再ビルド
docker-compose build --no-cache
docker-compose up -d
```