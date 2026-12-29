# 開発環境用ステージ
FROM node:26.15.0-alpine AS development

WORKDIR /app

# package.jsonとpackage-lock.json（存在する場合）をコピー
COPY package*.json ./

# 依存関係をインストール
RUN npm ci || npm install

# アプリケーションコードをコピー
COPY . .

# 開発サーバーを起動
EXPOSE 8080
CMD ["npm", "run", "dev"]

# ビルドステージ
FROM node:26.15.0-alpine AS build

WORKDIR /app

COPY package*.json ./
RUN npm ci || npm install

COPY . .
RUN npm run build
# 「/*」に書いた安全の設定を、Nginx の書き方に直す
RUN awk '/^[^ ]/ { all = ($0 == "/*"); next } all && NF { i = index($0, ":"); name = substr($0, 1, i - 1); gsub(/ /, "", name); printf "add_header %s \"%s\" always;\n", name, substr($0, i + 2) }' \
  public/_headers > /security-headers.conf && test -s /security-headers.conf

# 本番環境用ステージ
FROM nginx:alpine AS production

# Nginxの設定ファイルをコピー
COPY nginx.conf /etc/nginx/nginx.conf
COPY --from=build /security-headers.conf /etc/nginx/security-headers.conf

# ビルドステージから成果物をコピー
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
