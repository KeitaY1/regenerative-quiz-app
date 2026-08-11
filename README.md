# 細胞培養スタディアプリ

Vue 3、TypeScript、Vite、Vue Router、Pinia、Tailwind CSS、Netlify Functions、Prismaを使用した、細胞培養を体系的に学べる4択クイズアプリです。

細胞の基礎から、培養環境・基本操作・状態評価・トラブル対応までをカテゴリ別に学べます。

## セットアップ

```bash
npm install
npm run dev
```

## 主な機能

- 学習カテゴリと出題数の選択
- 4択回答、正誤判定、解説表示
- 学習履歴、復習、ブックマーク
- IndexedDBによる問題カタログのキャッシュ
- Supabase Authによる認証

## 問題データ

問題JSONの仕様と配置方法は、[`public/data/questions/README.md`](public/data/questions/README.md)を参照してください。

問題インポートは実DBを更新します。接続先と入力内容を確認できる運用担当者だけが実行してください。

```bash
npm run questions:import
```

## クイズデータのリセット

認証ユーザーと`profiles`を維持したままクイズ関連データだけを初期化する管理CLIがあります。デフォルト実行は件数確認だけで、削除には`--execute`と確認用環境変数の両方が必要です。

```bash
npm run db:reset-quiz-data
```
