# シンプル将棋

ブラウザ上で人間同士が将棋を指すことができるシンプルなWebアプリケーション

## 概要

- **目的**: ブラウザ上で人間同士が将棋を指すことができるシンプルなアプリケーションの提供
- **対象ユーザー**: 将棋をオンラインで指したいPCユーザー
- **技術スタック**: React 19 + TypeScript 6（Vue 版から全面移行）
- **ランタイム**: Node.js 26.15.0（`npm audit` で脆弱性 0 件）
- **インフラ**: Docker + Docker Compose
- **デプロイ**: 静的ファイル（Nginx / GitHub Pages）

関連ドキュメント:

- UI デザイン: `design/shogi.pen`（Pencil。画面 01〜16、コンポーネント 22 種。状態ごとのバリアントは「土台パーツ」を参照し、土台の変更が全画面に連動する）
- 機能仕様とデザインの対応: `docs/feature-spec.md`
- React 版の実装設計（API・文言・担当）: `docs/react-design.md`

## 🎮 機能

### 対局のルール
- ✅ **9×9 の盤と平手の初期配置**、全駒種と成り駒の動き
- ✅ **合法手だけを表示** - 自玉が王手になる手（ピンされた駒の移動など）は除く
- ✅ **成り** - 敵陣に入る・出る手は「成る／成らない」を選ぶ。行き所のない駒は自動で成り、通知を出す
- ✅ **持ち駒と駒打ち** - 後手の持ち駒は盤上の後手の駒と同じく逆さ向きで表示。二歩・行き所のない段への打ち・打ち歩詰めを禁止。王手中は合駒になるマスだけに打てる
- ✅ **王手と詰み** - 持ち駒による合駒も考慮して詰みを判定し、自動で終局
- ✅ **投了・局面リセット** - どちらも確認ダイアログを経て実行

### 画面
- ✅ **対局開始ダイアログ** - キャンセル後はヘッダーの「対局を始める」で開始
- ✅ **対局時計** - 経過時間、先手・後手それぞれの消費時間と「この手」の考慮時間
- ✅ **棋譜** - `▲７六歩` `△同銀` `▲２二角成` `▲９三歩不成` `△９五角打` の形式。駒打ちも記録
- ✅ **対局結果ダイアログ** - 勝者・終局理由・手数・対局時間・両者の消費時間。「盤面を見る」で終局図を確認
- ✅ **対局履歴と統計** - localStorage（キー `shogi_game_history_v2`、最大 100 件）、勝率・詰み/投了の件数・平均手数・平均対局時間、1 ページ 10 件、1 件削除と全削除（確認ダイアログ付き）
- ✅ **ダークモード** - OS の設定に従って自動で切り替え
- ✅ **キーボード** - Esc で選択解除、ダイアログは Enter/Esc と Tab のフォーカス循環に対応（Ctrl+R の独自リセットは廃止）
- ✅ **アクセシビリティ** - 盤のマスは「７六 先手の歩」のように読み上げられるボタン、ダイアログは `role="dialog"`

## 🏗️ アーキテクチャ

### ディレクトリ構成
```
frontend/src/
├── domain/                 # UI に依存しない純粋関数（イミュータブル）
│   ├── types.ts            # 共有の型（設計上の契約）
│   ├── pieces.ts           # 駒の字・名前
│   ├── board.ts            # 初期配置・座標
│   ├── movement.ts         # 駒の利き
│   ├── promotion.ts        # 成りの判定
│   ├── rules.ts            # 合法手・駒打ち・王手・詰み・打ち歩詰め
│   ├── kifu.ts             # 棋譜の表記・強制成りの通知文
│   ├── game.ts             # 対局の進行（useReducer 用 reducer）
│   ├── format.ts           # 時間・日付の書式
│   └── history.ts          # 対局履歴の保存と統計
├── hooks/
│   ├── useGameClock.ts     # 対局時計
│   └── useGameHistory.ts   # 対局履歴の状態
├── components/             # 部品ごとに .tsx / .css / .test.tsx
│   ├── Board, BoardCell, Piece, Komadai, PlayerPlate
│   ├── AppHeader, TurnIndicator, Button
│   ├── Dialog, ConfirmDialog, GameStartDialog, PromotionDialog, GameResultDialog, NoticeToast
│   └── KifuPanel, MoveList, HistoryPanel
├── styles/
│   ├── tokens.css          # design/shogi.pen の変数を CSS 変数にしたもの（ライト／ダーク）
│   └── global.css
├── test/                   # テスト設定と盤面ヘルパー
├── App.tsx                 # 画面の組み立て
└── main.tsx
```

### Docker構成
```yaml
services:
  frontend:
    - Node.js 26.15.0（node:26.15.0-alpine）
    - Vite 開発サーバー（ポート 8080）
    - Nginx（プロダクション）
```

## 🚀 クイックスタート

### 環境起動
```bash
# リポジトリをクローン
git clone https://github.com/motowo/simple_shogi.git
cd simple_shogi

# Docker環境を起動
docker compose up -d --build

# ブラウザで http://localhost:8080 を開く
```

### 開発コマンド
```bash
# テスト実行
docker compose exec frontend npm run test

# 型チェック
docker compose exec frontend npm run type-check

# コード品質チェック
docker compose exec frontend npm run lint

# コード整形
docker compose exec frontend npm run format

# プロダクションビルド
docker compose exec frontend npm run build
```

## 🧪 テスト・品質管理

### テスト
- **29 のテストファイル、725 件**（Vitest + Testing Library、TDD で先にテストを作成）
- **ドメイン** - 駒の動き・成り・合法手・駒打ち・詰み・打ち歩詰め・棋譜・対局進行・履歴・書式
- **フック** - 対局時計（fake timers）・対局履歴
- **コンポーネント** - 各部品の表示・操作・アクセシブルな名前
- **統合テスト** - 対局開始から投了・リセット・駒打ち・強制成り・詰み・履歴の削除まで

### 品質管理ツール
- **ESLint 10**（flat config）+ typescript-eslint + react-hooks
- **Prettier 3** - 自動コード整形
- **TypeScript 6** - strict モード（typescript-eslint の対応範囲に合わせて 7.x ではなく 6.0 系を採用）

## 📋 開発フロー

### 1. 開発開始
```bash
git checkout main
git pull origin main
git checkout -b feature/新機能名
docker-compose up -d
```

### 2. TDD実装
```bash
# 1. テスト作成
# 2. テスト失敗確認
# 3. 最小限の実装
# 4. テスト通過確認
# 5. リファクタリング
```

### 3. 品質チェック
```bash
npm run lint    # コード品質
npm run format  # コード整形
npm run test    # テスト実行
```

### 4. 完了・マージ
```bash
git add .
git commit -m "feat: 新機能の実装"
git push -u origin feature/新機能名
# プルリクエスト作成
```

## 🔮 今後の開発計画

### 📅 次期実装予定（優先度：高）

#### 1. 棋譜エクスポート機能
- **KIF形式エクスポート** - 標準棋譜形式での出力
- **CSV形式エクスポート** - 統計分析用データ出力
- **クリップボードコピー** - 手軽な棋譜共有

#### 2. 対局再生機能
- **手順再生** - 保存された対局の再生
- **早送り・巻き戻し** - 任意速度での手順確認
- **局面移動** - 特定手数への直接移動

#### 3. 音声・効果音機能
- **駒音** - リアルな駒音再生
- **警告音** - 王手・詰み時の音声通知
- **音量調整** - 詳細な音響設定

### 🔧 将来実装候補（優先度：中）

#### 4. 対局設定機能
- **持ち時間設定** - 切れ負け対応
- **秒読み機能** - 本格的な時間制限
- **対局者名設定** - カスタマイズ可能な表示名

#### 5. 盤面テーマ機能
- **テーマ切り替え** - 複数の盤面デザイン
- **駒スタイル変更** - 異なる駒セット
- **カラーカスタマイズ** - 個人設定対応

#### 6. 局面分析機能
- **利き表示** - 駒の利き可視化
- **形勢判断** - 攻守バランス分析
- **危険手警告** - 戦術的アドバイス

### 🎯 長期ビジョン（優先度：低）

#### 7. AIとの対局
- **複数難易度AI** - 初心者から上級者まで対応
- **思考時間調整** - AI思考の可視化
- **ヒント機能** - 学習支援機能

#### 8. オンライン対戦
- **リアルタイム対局** - WebSocketによる同期
- **観戦機能** - 対局観戦システム
- **チャット機能** - 対局中コミュニケーション

#### 9. 詰将棋モード
- **問題出題** - 段階的詰将棋問題
- **正解判定** - 自動採点システム
- **学習進捗** - 習熟度管理

## 📊 完了の定義（DoD）

### 機能要件
- ✅ ブラウザで盤面が表示され、駒がルール通りに動く
- ✅ プレイヤーが交互に操作可能
- ✅ 成り・投了・詰み判定が正しく処理される
- ✅ リセットでゲームを再スタートできる
- ✅ 対局時間が正確に計測される
- ✅ 対局履歴が保存・表示される
- ✅ 対戦開始ダイアログで意図的な対局開始が可能
- ✅ 勝利表示ダイアログから新しいゲームへの自然な遷移

### 技術要件
- ✅ 主要ブラウザ（Chrome, Edge, Firefox）で動作確認済み
- ✅ TypeScript型安全性100%
- ✅ テストカバレッジ90%以上
- ✅ ESLint・Prettier通過
- ✅ レスポンシブデザイン対応

## 🛠️ 技術仕様

| 項目 | 技術・ツール |
|------|-------------|
| **フロントエンド** | React 19.3 + TypeScript 6.0 |
| **ビルドツール** | Vite 8.4 + @vitejs/plugin-react 6.3 |
| **テスト** | Vitest 5.1 + jsdom + Testing Library |
| **コード品質** | ESLint 10 + Prettier 3 |
| **スタイル** | コンポーネントごとの CSS + CSS 変数（デザイントークン） |
| **状態管理** | useReducer（純粋関数の reducer）+ カスタムフック |
| **データ永続化** | LocalStorage |
| **ランタイム** | Node.js 26.15.0 |
| **インフラ** | Docker + Docker Compose |

## 🤝 コントリビューション

### 開発参加方法
1. **Issue作成** - 新機能要望・バグ報告
2. **フォーク** - リポジトリの個人フォーク
3. **ブランチ作成** - feature/改善内容
4. **実装** - TDD + 品質チェック
5. **プルリクエスト** - 詳細な変更説明

### コードスタイル
- **TypeScript必須** - 型安全性の確保
- **TDD実践** - テストファースト開発
- **ESLint準拠** - コード品質標準
- **Prettier使用** - 自動整形

## 📝 ライセンス

MIT License

---

**開発者**: [motowo](https://github.com/motowo)  
**最終更新**: 2025年1月  
**バージョン**: 1.0.0