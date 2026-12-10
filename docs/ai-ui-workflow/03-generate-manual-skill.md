# 03 generate-manual Skill（マニュアルと撮影スクリプトの生成）

## 概要

PDF（p.5–8）が提示する `generate-manual` は、フロントエンドのコンポーネントコード（React / Next.js / Vue など）を解析し、次の2つをセットで生成・同期する Claude Code 用 Skill です。

- ユーザー向け操作マニュアル（Markdown）
- `captureWithAnnotations` を使った Playwright 撮影スクリプト

配置場所（p.5）:

| 用途 | パス |
|---|---|
| プロジェクト用 | `.claude/skills/generate-manual/SKILL.md` |
| 個人用 | `~/.claude/skills/generate-manual/SKILL.md` |

凡例: ✅ 実際に動かして確認 / 🟡 仕様・静的検査で確認（未実行） / ⚠️ 条件付きで可 / ❌ そのままでは動かない / ❓ 確認できず

## SKILL.md の内容（p.6–8）

p.6 は PDF 上で行末が切れている文があります。該当箇所は「…（PDF 上で行末が切れて判読不能）」と記し、続きは補っていません。

### frontmatter と実行ワークフロー（p.6）

~~~~markdown
---
name: generate-manual
description: >
  フロントエンドのコンポーネントコードを解析し、ユーザー向け操作マニュアル（Markdown）と
  Playwright（captureWithAnnotations）による注釈付きスクリーンショット自動撮影スクリプトを同時生成する。
  「マニュアルを作成」「操作手順書を生成」「画面の撮影スクリプトを作って」と依頼されたときに使用する。
allowed-tools: Read, Write, Edit, Glob, Grep
---

# 操作マニュアル ＆ Playwright 自動撮影スクリプト生成スキル

あなたはテクニカルライター兼 QA オートメーションエンジニアです。
指定されたフロントエンドのコンポーネントコードおよびルーティング定義を読み込み、非エンジニアのエンドユーザーが迷わず操作できる**操…（PDF 上で行末が切れて判読不能）

---

## 実行ワークフロー

### Step 1: コンポーネントと関連ファイルの解析
1. 対象画面のコンポーネントファイル、子コンポーネント、バリデーションスキーマ、ルーティング定義を `Read` / `Grep` で読み込む。
2. 画面内のインタラクティブ要素（ボタン、入力欄、セレクトボックス、タブ、モーダル開閉トリガー）をすべて抽出する。
3. 要素の `data-testid` 属性を確認する。
   - **重要:** 操作対象となる主要要素に `data-testid` が付与されていない場合は、撮影の安定性を確保するため、**対象コンポーネントの JS…（PDF 上で行末が切れて判読不能）

### Step 2: 操作ステップと撮影ポイントの設計
ユーザーの業務フローに沿って操作手順を分割し、どのタイミングでどの要素に赤枠・番号バッジ（`captureWithAnnotations`）を付与する…（PDF 上で行末が切れて判読不能）

- **1画像あたりの注釈数:** 視認性を保つため、1枚のスクリーンショットに付与する番号バッジは **1〜3個まで** に抑える。
- **撮影タイミング:**
  - 初期表示時の全体像と最初のアクション（例: 検索欄・新規作成ボタン）
  - フォーム入力後の状態（具体的な業務イメージが湧く日本語サンプル値を入力した状態）
  - 確認ダイアログや完了トースト表示時

### Step 3: Playwright 撮影スクリプトの生成
`scripts/manual/capture-<feature-name>.ts` に撮影スクリプトを生成する。

#### 実装ルール
1. 既存のヘルパー `scripts/manual/highlight.ts` の `captureWithAnnotations` をインポートして使用する（未作成の場合は同時に生成す…（PDF 上で行末が切れて判読不能）
2. アクセス先 URL は環境変数 `process.env.PREVIEW_URL` をベースとし、固定モックデータ表示用のクエリパラメータ `?mode=manua…（PDF 上で行末が切れて判読不能）
3. ビューポートは `width: 1280, height: 800`, `deviceScaleFactor: 2` に統一する。
4. フォームに入力するダミーデータは、日付・金額・名称などが自然でリアルな日本語データ（例: `2026年12月度 サーバー保守費用`）を使…（PDF 上で行末が切れて判読不能）
5. 保存先パスは `docs/manual/images/<feature-name>/01_<step-name>.png` のように連番で統一し、後続の Markdown 内の画像リン…（PDF 上で行末が切れて判読不能）

### Step 4: 操作マニュアル（Markdown）の生成
`docs/manual/<feature-name>.md` に操作マニュアルを生成する。

#### ライティングルール
1. **画像番号と手順番号の完全一致:**
   スクリーンショット内の赤枠バッジ番号（①, ②...）と、Markdown 内の手順番号・説明文を厳密に一致させる。
2. **平易な日本語:**
   エンジニア用語（モーダル、トースト、バリデーション等）は避け、「入力画面」「完了メッセージ」「入力チェック」など業務ユーザーに伝わ…（PDF 上で行末が切れて判読不能）
3. **コンポーネント実装からの仕様反映:**
   コード内の必須項目（`required`）、文字数制限、選択可能なオプション、権限による表示制御などを読み取り、「補足・注意点」として漏れ…（PDF 上で行末が切れて判読不能）
~~~~

### 出力テンプレート: 操作マニュアル（p.6–7）

出力先は `docs/manual/<feature-name>.md` です。

```markdown
# <機能名> 操作マニュアル

## 概要
<この画面で何ができるのかを1〜2文で簡潔に説明>

## 前提条件・権限
- <コードから読み取ったアクセス権限や事前準備があれば記載>

---

## 操作手順

### 1. <ステップ1の見出し（例：新規作成画面を開く）>

![<ステップ1の画面説明>](./images/<feature-name>/01_<step-name>.png)

1. **<画面上のラベル名>**（画像内 **①**）に検索キーワードを入力します。
2. **<ボタンのラベル名>**（画像内 **②**）をクリックします。

> **補足:** <必須項目の条件や入力制限など、コードから抽出した仕様メモ>

---

### 2. <ステップ2の見出し（例：必要事項を入力して登録する）>

![<ステップ2の画面説明>](./images/<feature-name>/02_<step-name>.png)

1. **<項目名>**（画像内 **①**）に内容を入力します。（必須）
2. 入力内容を確認し、**<ボタン名>**（画像内 **②**）をクリックします。
```

### 出力テンプレート: 撮影スクリプト（p.7–8）

出力先は `scripts/manual/capture-<feature-name>.ts` です。以下は **PDF の原文**（訂正前）です。

```typescript
import { chromium } from '@playwright/test';
import { captureWithAnnotations } from './highlight';

async function run() {
  const baseUrl = process.env.PREVIEW_URL;
  if (!baseUrl) {
    throw new Error('環境変数 PREVIEW_URL が設定されていません。');
  }

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 2,
    locale: 'ja-JP',
    timezoneId: 'Asia/Tokyo',
  });

  const page = await context.newPage();

  try {
    // Step 1: 対象画面へ遷移（固定モックデータモード）
    await page.goto(`${baseUrl}/<route-path>?mode=manual`, { waitUntil: 'networkidle' });

    await captureWithAnnotations(page, 'docs/manual/images/<feature-name>/01_<step-name>.png', [
      { locator: page.getByTestId('<testid-1>'), stepNumber: 1 },
      { locator: page.getByTestId('<testid-2>'), stepNumber: 2, badgePosition: 'top-right' },
    ]);

    // Step 2: ユーザー操作と次画面の撮影
    // ...
  } finally {
    await browser.close();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
```

### 完了時の報告事項（p.8）

ファイルの生成・編集が完了したら、次の3点を簡潔に報告します。

1. 生成したマニュアルファイルと撮影スクリプトのパス一覧
2. 撮影の安定化のためにコンポーネントへ追加した `data-testid` の一覧（追加した場合）
3. ローカル環境で撮影をテストするための実行コマンド例（`PREVIEW_URL=http://localhost:3000 npx tsx scripts/manual/capture-<feature-name>.ts`）

### 使い方の例（p.8）

配置後、Claude Code のセッションで対象コンポーネントを指定して指示します。

```text
/generate-manual src/app/orders/page.tsx と src/components/orders/CreateOrderModal.tsx を読み込んで、受注管理機能の操作マニ…（PDF 上で行末が切れて判読不能）
```

### 運用上の工夫（p.8）

| 項目 | 内容 |
|---|---|
| Progressive Disclosure（必要な時だけ読み込み） | YAML frontmatter の `description` により、通常のコーディング作業時にはコンテキストを消費せず、マニュアル生成を依頼したときだけ Skill 本体が展開される |
| UI改修時のメンテナンス | 画面の項目追加やレイアウト変更を行ったら、PR作成前に Claude Code へ「CreateOrderModal.tsx の変更に合わせて /generate-manual でマニュアルと撮影スクリプトを更新して」と指示し、コード・手順書・撮影用セレクタの3点を同期する |

> 検証メモ: 🟡 常時読み込まれるのは `description` で、本体は使用時に展開されます。「コンテキストを消費しない」のは本体部分と理解してください。

## 矛盾と訂正

### ① 画像の保存パス（PDF 自身が訂正済み、p.12–13）

| 項目 | 内容 |
|---|---|
| 矛盾 | 先に提示された撮影スクリプトと YAML はフラット構造（`docs/manual/images/01_order_list.png`、`git add docs/manual/images/*.png`）だが、SKILL.md は機能別サブディレクトリ（`docs/manual/images/<feature-name>/`）を指定している。このままでは Skill が生成した画像がコミット漏れになる |
| PDF の訂正 | 機能別サブディレクトリに統一し、YAML 側は `git add docs/manual/images/` に変更する |
| 評価 | 指摘は正しく、訂正も妥当（🟡）。Skill 側の実装ルール5は変更不要。ただし p.3 の `PREVIEW_URL` 版撮影スクリプトはフラット構造のまま残っている |

### ② 4ツール最小構成と前提が違う

Skill のテンプレートは **`PREVIEW_URL` + `?mode=manual` + `networkidle`** が前提です。一方、後半の4ツール最小構成（p.23–30）は **`BASE_URL` + `page.route()`** で、アプリ本体にモック分岐を入れません。

最小構成を採る場合は、Skill の実装ルール2を書き換える必要があります。書き換えないと、Skill は存在しない `?mode=manual` の仕組みを前提にしたスクリプトを生成します。

### ③ そのほかの注意点

| 項目 | 内容 | 判定 |
|---|---|---|
| `waitUntil: 'networkidle'`（N7） | Playwright の型定義で **DISCOURAGED**（"Don't use this method for testing, rely on web assertions"）。画面要素の表示で待つ方がよい | ⚠️ |
| `VERCEL_BYPASS_SECRET`（N19） | p.5 は `extraHTTPHeaders` で `x-vercel-protection-bypass` を渡す方法を説明しているが、Skill のテンプレートには反映されていない。保護されたプレビュー環境では追加が必要 | ⚠️ |
| ネイティブ `<dialog>`（N6） | `showModal()` で開いた `<dialog>` 上では注釈が写らない（✅ 実測）。Skill は「確認ダイアログ」を撮影タイミングに挙げているので影響を受けうる。訂正版の `highlight.ts` で解消。`div` 製モーダルでは注釈が出る | ⚠️ |

詳細は [07 訂正一覧](./07-corrections.md) と [02 注釈付きスクリーンショット](./02-annotated-screenshots.md) を参照してください。

> 検証メモ: Skill は `highlight.ts` が未作成の場合に同時に生成する指示を含みます（実装ルール1。文末は判読不能）。上記の `<dialog>` 対策を効かせるには、訂正版の [highlight.ts](./reference/scripts/manual/highlight.ts) を先にリポジトリへ置いておくのが確実です。

## 実現可能性

| 項目 | 判定 | 根拠 |
|---|---|---|
| Claude Code Skill としての形式 | 🟡 | `.claude/skills/<name>/SKILL.md`、frontmatter の `name` / `description` / `allowed-tools`、`/generate-manual` でのスラッシュ実行は妥当。このリポジトリでは `.claude/skills/frontend-design/SKILL.md` という同形式の Skill を実際に使っている |
| 生成できる範囲 | 🟡 | `allowed-tools` に `Bash` が無いので、撮影スクリプトの **生成** まで行い、撮影は実行しない設計。報告事項で実行コマンド例を示す流れと整合する |
| この Skill 自体の動作 | 🟡 | `generate-manual` を実際に動かしての検証はしていない。生成されるマニュアルやスクリプトの品質は未確認 |

## 訂正版の推奨ルール

4ツール最小構成（`page.route()`）に合わせる場合の差分の提案です。この Skill に適用して動かす検証はしていません。

撮影スクリプトは [reference/scripts/manual/capture-order-guide.ts](./reference/scripts/manual/capture-order-guide.ts) を雛形にします（✅ この雛形は検証用アプリで3枚の撮影に成功）。

### 実装ルール2の書き換え案

> 2. アクセス先 URL は `process.env.BASE_URL` → `process.env.PREVIEW_URL` → `http://localhost:3000` の順に解決する。URL に `?mode=manual` は付けない。API は撮影スクリプト内の `page.route()` で固定データを返す。URL パターンは、クエリ文字列付きにもマッチする正規表現（例: `/\/api\/orders(\?.*)?$/`）にする。`VERCEL_BYPASS_SECRET` があるときだけ `x-vercel-protection-bypass` ヘッダーを付与する。

上の正規表現はサブパス（`/api/orders/ord-001`）にはマッチしません。詳細 API を使う画面では、そのパス用のパターンを追加してください。

### 実装ルール3の書き換え案

> 3. ビューポートは `width: 1280, height: 800`、`deviceScaleFactor: 2`、`locale: 'ja-JP'`、`timezoneId: 'Asia/Tokyo'` に統一し、`page.clock.setFixedTime()` で日時を固定する。画面の待機には `networkidle` を使わず、`expect(locator).toBeVisible()` を使う。登録などの更新操作では `page.waitForResponse()` で応答を待ち、作成された ID は API 応答から取得する。

### あわせて直す箇所

| 箇所 | 変更案 |
|---|---|
| 撮影スクリプトの標準構成 | `PREVIEW_URL` 必須のチェックと `?mode=manual` + `networkidle` の行を、上記のルールに合わせて差し替える |
| 完了時の報告事項3 | 実行コマンド例を `BASE_URL=http://localhost:3000 npx tsx scripts/manual/capture-<feature-name>.ts` にする |

MSW の `?mode=manual` 方式を採る場合は、URL の指定は原文のままにし、待機方法と Vercel のバイパスヘッダーだけを直します（モックの仕組みは [04 API モック](./04-api-mocking.md) を参照）。
