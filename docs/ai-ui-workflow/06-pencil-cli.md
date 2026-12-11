# 06 Pencil（pen.dev）CLI の実際の仕様

## このドキュメントについて

PDF が前提にしている Pencil（pen.dev）CLI について、実際の仕様と PDF の記載との差をまとめます。
仕様は npm パッケージ `@pen.dev/cli` 0.3.22 の README とパッケージ内容を静的に確認したもので、**CLI は実行していません**。

凡例: ✅ 実際に動かして確認 / 🟡 仕様・静的検査で確認（未実行） / ⚠️ 条件付きで可 / ❌ そのままでは動かない / ❓ 確認できず

関連: [05-ci-workflows.md](./05-ci-workflows.md) / [07-corrections.md](./07-corrections.md) / [08-feasibility.md](./08-feasibility.md)

## 1. PDF での Pencil の位置づけ

| PDF | 記載内容 |
|---|---|
| p12 | フェーズ「1. UI設計」のツールは「Pencil（有料版）」。`.pen` の Git 管理、Variables 統一、GUI 微調整。非エンジニアとの接点は CI 書き出し PNG（Slack 通知） |
| p16 | ワークフロー内のコメント「Pencil 有料版（Pro / Ultra）の CI/CD 開発者キー」（`PEN_DEV_KEY`） |
| p21 | Secrets 表の `PEN_DEV_KEY` は「Pencil 有料版の CI/CD 開発者キー」で必須 |
| p22 | 「② UI設計」担当。Git 管理できる UI 設計基盤で、`.pen` ファイルが設計の正本。エンジニア主導チーム向け |
| p23–24 | 4ツール最小構成の1つ「Pencil（有料版 + `@pen.dev/cli`）」。UI 設計、GUI 微調整、CI での PNG 書き出しを担当 |

「有料版（Pro / Ultra）が必要」という点は確認できていません（❓、N5）。

## 2. 実際の CLI 仕様（🟡）

### 2.1 パッケージ

| 項目 | 内容 |
|---|---|
| パッケージ名 | `@pen.dev/cli` |
| バージョン / 公開日 | 0.3.22 / 2026-12-02 |
| コマンド（`bin`） | `pen` / `pencil` |
| `engines` | `node >= 22.19.0` |
| 旧パッケージ | `@pencil.dev/cli`（0.2.9 がある。README は "formerly Pencil CLI" と記載） |

```bash
npm install -g @pen.dev/cli@0.3.22
```

### 2.2 認証

| 方法 | コマンド・設定 |
|---|---|
| 対話ログイン | `pen login` |
| 非対話（メール OTP） | `pen login --email you@example.com` でコードを受け取り、`pen login --email you@example.com --code <code>` |
| CLI キー（CI/CD 向け） | 環境変数 `PEN_CLI_KEY`（または `PENCIL_CLI_KEY`） |
| 状態確認 | `pen status` |

- CLI キーは組織スコープで、pen.dev Web の組織設定「Developer Keys」で発行します。
- README によると、CLI キーは保存済みのセッショントークンより優先されます。
- 未認証時のメッセージは `Authentication required. Run "pen login" or set PEN_CLI_KEY environment variable.` です。

### 2.3 書き出し

```bash
pen --in design.pen --export out.png [--export-scale 2] [--export-type png|jpeg|webp|pdf|svg] [--export-node <id>]
```

| オプション | 内容 | 既定値 |
|---|---|---|
| `--in`, `-i` | 入力 `.pen` ファイル | — |
| `--export`, `-e` | 出力先ファイル | — |
| `--export-scale` | 拡大率 | 1 |
| `--export-type` | `png` / `jpeg` / `webp` / `pdf` / `svg` | `png` |
| `--export-node` | 書き出すページまたはノードの ID | 中身のある最初のページ |

- `--prompt` を付けなければ、入力ファイルをそのまま書き出します（README の記載）。
- **既定では「中身のある最初のページ」だけ**が書き出されます。
- ページは名前ではなく **ID** で指定し、**1回の実行で1ページ**です。
- `export` サブコマンド、`--format`、`--output` は存在しません。

### 2.4 ページ ID の調べ方

README に記載の手順です（実行はしていません）。対話シェルで `execute` ツールを呼び、ページの ID と名前を表示します。

```text
pen interactive -i design.pen
pen > execute({ input: 'for (const page of Pages()) Print(page.id, page.name)' })
```

表示された ID を `--export-node` に渡します。

```bash
pen --in design.pen --export checkout.png --export-scale 2 --export-node <pageId>
```

### 2.5 環境変数（README 記載）

| 変数 | 内容 |
|---|---|
| `PEN_CLI_KEY` | CI/CD 用の CLI API キー（保存済みセッションより優先） |
| `PEN_AGENT_API_KEY` | 選択したエージェントの API キー |
| `ANTHROPIC_API_KEY` | Claude エージェント用の Anthropic API キー |
| `GEMINI_API_KEY`, `XAI_API_KEY` など | 各プロバイダーの API キー |
| `PEN_API_BASE` | バックエンド API のベース URL（既定: `https://api.pen.dev`） |
| `PEN_CURSOR_HTTP1` | `1` で Cursor エージェントを HTTP/1.1 で実行 |
| `DEBUG` | デバッグログを有効化 |

`PEN_DEV_KEY` という文字列は、パッケージ内にありません。

## 3. PDF 記載との対照表

| 項目 | PDF の記載 | 実際 | 判定 |
|---|---|---|---|
| パッケージ | `@pen.dev/cli`（p17, p23, p29） | `@pen.dev/cli` は実在 | 🟡 一致 |
| コマンド | `npx @pen.dev/cli export "$file" …`（p17, p29） | `export` サブコマンドは無い。`pen --in "$file" --export <出力先>` | ❌（N1） |
| 書き出し形式の指定 | `--format png`（p17, p29） | `--export-type png`（既定が `png`） | ❌（N1） |
| 出力先の指定 | `--output "./pen-exports/….png"`（p17, p29） | `--export <path>`（`--out` は `.pen` の保存先） | ❌（N1） |
| 認証の環境変数 | `PEN_DEV_KEY`（p16, p21, p28） | `PEN_CLI_KEY`（または `PENCIL_CLI_KEY`） | ❌（N2） |
| xvfb | `xvfb` / `libgbm1` / `libnss3` / `libasound2t64` を導入し `xvfb-run` で実行（p17, p29） | README はヘッドレス描画と記載し、CLI は xvfb を参照しない。不要と考えられる | 🟡（N3） |
| 複数ページ | 1ファイルにつき1 PNG（p17, p29） | 既定は最初のページのみ。複数ページは `--export-node` で1ページずつ | ⚠️（N4） |
| 料金プラン | 有料版（Pro / Ultra）が必要（p16, p21） | 料金プランとの関係は未確認 | ❓（N5） |

PDF のコマンドと Secret 名のままでは、CI での書き出しは動きません。

## 4. 訂正後のコマンド

[reference/workflows/pen-preview.yml](./reference/workflows/pen-preview.yml) の該当部分です（未実行）。

```yaml
    env:
      PEN_CLI_KEY: ${{ secrets.PEN_CLI_KEY }}
```

```yaml
      - name: Install pen.dev CLI
        if: steps.changed-files.outputs.has_changes == 'true'
        run: npm install -g @pen.dev/cli@0.3.22

      - name: Export .pen files to PNG
        if: steps.changed-files.outputs.has_changes == 'true'
        env:
          FILES: ${{ steps.changed-files.outputs.files }}
        run: |
          mkdir -p ./pen-exports
          while IFS= read -r file; do
            [ -z "$file" ] && continue
            base_name=$(echo "$file" | sed 's/\//__/g' | sed 's/\.pen$//')
            pen --in "$file" --export "./pen-exports/${base_name}.png" --export-scale 2
          done <<< "$FILES"
```

この訂正版が書き出すのは、各ファイルの最初のページだけです。

### 4.1 複数ページを書き出す場合の考え方（推測）

以下は仕様からの**推測**で、実装も実行もしていません。

- 方法の一例: 書き出したいページの ID 一覧をリポジトリで管理し、CI でループして `--export-node` に渡す。

```bash
# 推測に基づく例（未実行）。page-ids.txt は「ページID 出力名」を1行ずつ並べた想定のファイル
while read -r page_id name; do
  pen --in design.pen --export "./pen-exports/${name}.png" --export-scale 2 --export-node "$page_id"
done < page-ids.txt
```

- ページを追加・削除したときは、一覧の更新が必要になります。
- 一覧を管理せずに `pen interactive` の出力から ID を自動取得する方法も考えられますが、出力形式を確認していないため、可否は分かりません。

## 5. 検証の範囲と限界

| 項目 | 状況 |
|---|---|
| CLI の構文・オプション・環境変数 | 🟡 npm の README とパッケージ内容の静的確認のみ |
| CLI の実行 | CLI キーを持っていないため、実行していない |
| 書き出しだけで認証が必要か | ❓ 未確認（README はエージェント操作の実行前に認証が必要と記載） |
| 料金プランとの関係 | ❓ 未確認 |
| Pencil MCP | ✅ 実在し、このリポジトリの `design/shogi.pen` の作成で実際に使用済み |

Pencil MCP（Claude Code から `.pen` を読み書きする手段）の確認結果は、CLI による CI 書き出しが動くことを示すものではありません。
