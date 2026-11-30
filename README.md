# 細胞培養スタディアプリ

細胞培養に関する知識を体系的に習得するためのWeb学習アプリケーションです。

細胞の基礎知識から培養環境、基本操作、状態評価、トラブル対応までを、クイズや確認テストを通じて学習できます。

## 開発背景・目的

細胞培養シミュレーションシステムの開発に携わる中で、質の高いシステム開発には、技術力だけでなく顧客の
業務領域への理解も重要であると考え、本アプリケーションを自主的に企画・開発しました。

また、業務知識の習得だけでなく、モダンなWeb開発技術の実践や、保守性・拡張性を考慮したアーキテクチャ設計への理解を深めることも目的としています。

## 主な機能

- カテゴリ別のクイズ出題
- 4択回答・正誤判定・解説表示
- 解説画像・関連用語の表示
- 学習履歴・回答結果の確認
- 苦手な問題の復習
- 問題のブックマーク
- 週単位の確認テスト（50問）
- 学習状況・正答率の確認
- クイズの中断・再開
- ユーザー認証
- 問題データのキャッシュ

## 使用技術

| 分類                   | 使用技術                   |
| ---------------------- | -------------------------- |
| 開発言語               | TypeScript                 |
| フロントエンド         | Vue 3, Vue Router          |
| ビルドツール           | Vite                       |
| UI・スタイリング       | Tailwind CSS               |
| 状態管理               | Pinia                      |
| バックエンド           | Node.js, Netlify Functions |
| データベース           | Supabase（PostgreSQL）     |
| ORM                    | Prisma                     |
| 認証基盤               | Supabase Auth              |
| クライアントキャッシュ | IndexedDB                  |
| 一時データ保存         | Session Storage            |
| ホスティング           | Netlify                    |
| コードフォーマッター   | Prettier                   |
| バージョン管理         | Git, GitHub                |

## システム構成

フロントエンドにはVue 3、バックエンドにはNetlify Functionsを採用し、データベースおよび認証基盤にはSupabaseを利用しています。

サーバーレス構成を採用することで、インフラの運用負荷を抑え、アプリケーション開発や機能改善に注力できる構成としています。

```mermaid
flowchart TD
    subgraph Client["クライアント（ブラウザ）"]
        FE["Vue 3 / TypeScript"]
        Pinia["Pinia"]
        IDB[("IndexedDB")]
        SS[("Session Storage")]

        FE <--> Pinia
        FE <--> IDB
        FE <--> SS
    end

    subgraph Netlify["Netlify"]
        Hosting["Static Hosting"]
        API["Netlify Functions"]
        Prisma["Prisma Client"]

        API --> Prisma
    end

    subgraph Supabase["Supabase"]
        Auth["Supabase Auth"]
        DB[("PostgreSQL")]
    end

    Hosting -->|静的コンテンツ配信| FE
    FE -->|HTTP API / Bearer Token| API
    FE <-->|ユーザー認証| Auth
    API -->|アクセストークン検証| Auth
    Prisma --> DB
```

## アーキテクチャ設計

### 設計方針

保守性・拡張性・実装効率を総合的に考慮し、以下の方針に基づいて設計しています。

- 各処理の責務を明確に分離する
- 仕様変更時の影響範囲を局所化する
- 共通処理の再利用性を高める
- テスト可能な構成を意識する

SOLID原則を意識しつつ、過度な抽象化による複雑化を避け、将来的な保守コストと実装コストの両立を考慮した設計を心掛けています。

### フロントエンド

画面表示、状態管理、ビジネスロジック、データ取得・永続化処理の責務を分離しています。

以下は問題データ取得処理を例とした構成です。

```mermaid
flowchart TD
    View["View / Component"]
    Store["Store（Pinia）"]
    Service["Service"]
    Repository["Repository"]
    API["Question API / API Client"]
    Cache["Cache Service"]
    Backend["Netlify Functions"]
    IDB[("IndexedDB")]

    View --> Store
    Store --> Service
    Service --> Repository
    Repository --> API
    Repository --> Cache
    API --> Backend
    Cache --> IDB
```

| レイヤー      | 主な責務                                  |
| ------------- | ----------------------------------------- |
| View          | 画面構成・ユーザー操作の受付              |
| Component     | UIの部品化・再利用                        |
| Composable    | 再利用可能なUI関連ロジック                |
| Store         | 状態管理・画面横断の処理制御              |
| Service       | ビジネスロジック・データ加工・検証        |
| Repository    | データ取得元の選択・永続化方針            |
| API Client    | API通信・認証トークン付与・通信エラー処理 |
| Cache Service | IndexedDBへのアクセス・キャッシュ管理     |

各処理の責務を分離することで、特定の画面や外部サービスへの依存を抑え、機能追加や仕様変更時の影響範囲を限定しています。

### バックエンド

Netlify Functionsを用いたサーバーレスアーキテクチャを採用しています。

```mermaid
flowchart TD
    Client["Frontend"]
    Handler["Function Handler"]
    Auth["認証処理"]
    Validation["リクエスト検証"]
    Service["Service"]
    Prisma["Prisma Client"]
    DB[("PostgreSQL")]
    Error["共通エラーハンドリング"]

    Client --> Handler
    Handler --> Auth
    Handler --> Validation
    Handler --> Service
    Handler --> Error
    Service --> Prisma
    Prisma --> DB
```

| レイヤー      | 主な責務                               |
| ------------- | -------------------------------------- |
| Handler       | HTTPリクエストの受付・レスポンスの返却 |
| Auth          | アクセストークンの検証                 |
| Validation    | 入力値・リクエストデータの検証         |
| Service       | ビジネスロジック・データ永続化処理     |
| Prisma Client | データベースアクセス                   |
| Error Handler | エラーレスポンスの共通化               |

HTTP通信に関する処理とビジネスロジックを分離し、認証・バリデーション・エラーハンドリングなどを共通化しています。

## 技術的な工夫

### 1. IndexedDBを活用したデータ取得の最適化

問題データをIndexedDBにキャッシュし、サーバー側で管理しているカタログバージョンと比較することで、問題データの不要な再取得を抑制しています。

```mermaid
flowchart TD
    Start["問題データ取得要求"]
    Cache["IndexedDBからキャッシュを取得"]
    Version["サーバーのカタログVersionを取得"]
    Compare{"Versionが一致するか"}
    UseCache["キャッシュを利用"]
    Fetch["APIから問題データを取得"]
    Update["IndexedDBを更新"]
    Return["問題データを返却"]

    Start --> Cache
    Cache --> Version
    Version --> Compare
    Compare -->|Yes| UseCache
    Compare -->|No| Fetch
    Fetch --> Update
    Update --> Return
    UseCache --> Return
```

以下の点を考慮して実装しています。

- カタログバージョンによるキャッシュ更新判定
- 問題データとバージョン情報の同一トランザクションでの更新
- 通信障害発生時の既存キャッシュへのフォールバック
- IndexedDBが利用できない環境でのAPI取得への切り替え
- データ取得処理のパフォーマンス計測

関連コード：

- [questionRepository.ts](src/services/quiz/questionRepository.ts)
- [questionCacheService.ts](src/services/quiz/questionCacheService.ts)
- [questionService.ts](src/services/quiz/questionService.ts)

### 2. 問題改訂を考慮したデータベース設計

問題文や正解、解説などが将来的に変更されることを想定し、
問題の識別情報と問題内容を分離しています。

Questionで問題自体を管理し、QuestionRevisionで問題内容のバージョンを管理しています。

さらに、回答時点の問題内容をスナップショットとして保存することで、問題の改訂や非公開化が行われた場合でも、過去の回答内容を再現できる構成としています。

```mermaid
flowchart TD
    Q["Question<br/>問題の識別情報"]
    R1["QuestionRevision 1<br/>改訂前の問題"]
    R2["QuestionRevision 2<br/>現在の問題"]
    Answer["QuizAnswer<br/>回答時のRevision ID"]
    Snapshot["Question Snapshot<br/>回答時点の問題内容"]

    Q --> R1
    Q --> R2
    R1 -.-> Answer
    Answer --> Snapshot
```

単純に現在の問題データと回答履歴を紐付けるのではなく、データのライフサイクルや将来的な変更を考慮した設計としています。

関連コード：

- [schema.prisma](prisma/schema.prisma)
- [historyService.ts](netlify/functions/_shared/historyService.ts)

### 3. 認証・認可を考慮したセキュリティ設計

Supabase Authを活用したユーザー認証を実装しています。

バックエンドAPIへのアクセス時には、アクセストークンを検証した上でユーザーを特定し、認証済みユーザーのIDを基にデータの所有者を判定しています。

また、データベースへのアクセスをバックエンド側に集約し、データベース接続情報をクライアントへ公開しない構成としています。

関連コード：

- [auth.ts](netlify/functions/_shared/auth.ts)
- [apiClient.ts](src/services/api/apiClient.ts)
- [histories.ts](netlify/functions/histories.ts)

### 4. 学習継続性を考慮したUI/UX設計

クイズの進行状態をSession Storageへ保存することで、ページの再読み込みが発生した場合でも、同一タブ内で学習を再開できる仕組みを実装しています。

保存対象を必要な情報に限定し、復元時にはデータ構造の検証を行うことで、不正なデータや旧形式のデータによる状態の不整合を防止しています。

また、問題の出題順や回答状況、問題のRevisionを保持することで、再開時に問題内容が変化しないよう考慮しています。

関連コード：

- [quizStore.ts](src/stores/quizStore.ts)
- [inProgressQuizRepository.ts](src/services/quiz/inProgressQuizRepository.ts)

### 5. トランザクション・同時実行を考慮したデータ整合性の確保

週単位で共通の確認テストを生成し、出題内容をスナップショットとして保存しています。

通常のクイズと確認テストのデータモデルを分離し、それぞれの機能特性に応じたデータ管理を行っています。

また、複数リクエストの同時実行や通信失敗後の再送を考慮し、以下の対策を実装しています。

- トランザクションによるデータ更新の原子性確保
- Serializable分離レベルを利用した競合制御
- トランザクション競合時のリトライ
- ユニーク制約による重複登録の防止
- 学習履歴の再送時における二重登録防止
- 確認テストの出題データの完全性検証

正常系だけでなく、異常系や同時実行時におけるデータの整合性を考慮した設計としています。

関連コード：

- [confirmationTestService.ts](netlify/functions/_shared/confirmationTestService.ts)
- [confirmationTestSampling.ts](netlify/functions/_shared/confirmationTestSampling.ts)
- [historyService.ts](netlify/functions/_shared/historyService.ts)

### 6. 問題データ管理の効率化

JSON形式の問題データを検証し、データベースへ取り込む管理CLIを実装しています。

問題内容のハッシュ値を比較することで、内容に変更があった場合のみ新しいRevisionを作成しています。

また、問題データとカタログバージョンの更新を同一トランザクションで管理することで、クライアントキャッシュとの整合性を考慮しています。

関連コード：

- [import-questions.ts](scripts/import-questions.ts)
- [questionKeyTerms.ts](scripts/questionKeyTerms.ts)

### 7. サーバーレス環境を考慮したデータベース接続管理

サーバーレス環境では、Functionの同時実行に伴い、データベースへの接続数が増加する可能性があります。

そのため、Prisma Clientの再利用や、インスタンス単位の接続プールサイズの制限を行い、不要なデータベース接続の増加を抑制しています。

関連コード：

- [prisma.ts](netlify/functions/_shared/prisma.ts)

## テスト・品質管理

ビジネスロジックやデータ整合性に関わる処理を中心に、テストコードを作成しています。

主なテスト対象：

- 確認テストの問題抽出ロジック
- 確認テストの回答・提出ルール
- 確認テストの出題データの完全性
- 選択肢の並び替え処理
- 日本標準時（JST）を基準とした週の判定
- 画面遷移に関する制御

また、ビルド時にはフロントエンド・バックエンド双方のTypeScriptの型チェックを実施しています。

## ディレクトリ構成

```text
regenerative-quiz-app/
├── src/
│   ├── views/              # ページ単位の画面
│   ├── components/         # UIコンポーネント
│   ├── composables/        # 再利用可能なUI関連ロジック
│   ├── stores/             # Piniaによる状態管理
│   ├── services/
│   │   ├── api/            # API通信
│   │   ├── auth/           # 認証処理
│   │   ├── quiz/           # クイズ・Repository・キャッシュ
│   │   ├── history/        # 学習履歴
│   │   ├── bookmark/       # ブックマーク
│   │   └── review/         # 復習ロジック
│   ├── router/             # ルーティング
│   ├── types/              # 型定義
│   ├── constants/          # 定数定義
│   ├── lib/                # 外部ライブラリの初期化
│   └── utils/              # 共通ユーティリティ
│
├── netlify/
│   └── functions/
│       ├── _shared/        # 認証・Service・DB接続・共通処理
│       └── *.ts            # APIエンドポイント
│
├── prisma/
│   ├── schema.prisma       # データモデル
│   └── migrations/         # マイグレーション管理
│
├── scripts/                # データ管理用CLI
├── shared/                 # FE・BE・CLI間の共通定義
├── tests/                  # テストコード
├── public/                 # 問題データ・解説画像
├── netlify.toml            # Netlifyの設定
└── package.json
```

## セットアップ

### 前提条件

- Node.js 22.12以降の22系、または対応するNode.jsバージョン
- npm
- Supabaseプロジェクト

### 1. 依存ライブラリのインストール

```bash
npm install
```

### 2. 環境変数の設定

`.env.example`を参考に、`.env.local`を作成してください。

```bash
cp .env.example .env.local
```

| 環境変数                      | 用途                         |
| ----------------------------- | ---------------------------- |
| VITE_SUPABASE_URL             | フロントエンド用Supabase URL |
| VITE_SUPABASE_PUBLISHABLE_KEY | フロントエンド用公開キー     |
| SUPABASE_URL                  | バックエンド用Supabase URL   |
| SUPABASE_PUBLISHABLE_KEY      | バックエンドでのトークン検証 |
| DATABASE_URL                  | Prisma ClientのDB接続        |
| DIRECT_DATABASE_URL           | Prisma MigrateのDB接続       |

データベース接続情報などの機密情報は、Gitリポジトリへコミットしないでください。

### 3. Prisma Clientの生成

```bash
npm run prisma:generate
```

### 4. データベースマイグレーション

接続先のデータベースを確認してから実行してください。

```bash
npm run prisma:migrate:deploy
```

### 5. 開発サーバーの起動

フロントエンドのみを起動する場合：

```bash
npm run dev
```

Netlify Functionsを含めて起動する場合：

```bash
npm run dev:netlify
```

### 6. ビルド

```bash
npm run build
```

## 問題データの管理

問題JSONの仕様と配置方法は、[問題データ管理用README](public/data/questions/README.md)を参照してください。

問題データのインポート：

```bash
npm run questions:import
```

問題インポートは実際のデータベースを更新します。接続先と入力内容を確認した上で実行してください。

### クイズデータのリセット

認証ユーザーおよびprofilesを維持したまま、クイズ関連データのみを初期化する管理CLIを用意しています。

```bash
npm run db:reset-quiz-data
```

デフォルト実行では対象データの件数確認のみを行います。実際の削除には、`--execute`と確認用環境変数の両方が必要です。

## 開発を通じて重視していること

本アプリケーションの開発では、機能を実現するだけでなく、以下の観点を重視しています。

- 業務知識および技術知識の主体的な習得
- 保守性・拡張性・開発効率を考慮した設計
- ユーザビリティおよびパフォーマンスの向上
- データ整合性・セキュリティ・異常系への配慮
- 継続的な機能改善や運用を考慮した開発

今後もアプリケーションの改善を通じて、業務知識と技術力の双方を継続的に高めていきます。
