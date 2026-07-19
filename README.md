# 再生医療クイズアプリ

Vue 3 + TypeScript + Vite + Vue Router + Pinia + Tailwind CSS で実装した、再生医療を学ぶ4択クイズアプリのMVPです。

## セットアップ

```bash
npm install
npm run dev
```

## 主な機能

- 学習テーマ選択
- 出題数選択
- questions.json からの問題読み込み
- 4択回答
- 正誤判定
- 解説表示
- 結果表示
- 間違えた問題の復習
- Tailwind CSS によるレスポンシブUI

## 問題データ

問題データは以下に配置しています。

```text
public/data/questions.json
```

MVP段階では静的JSONを利用します。将来的にAPI化する場合は `src/services/questionService.ts` を差し替える想定です。

## Commit例

git commit -m "chore: Supabase Authの依存関係と環境変数を追加"
git commit -m "feat: 認証サービスと認証ストアを実装"
git commit -m "feat: ログインと新規登録画面を実装"
git commit -m "feat: 認証が必要なルートにガードを追加"
git commit -m "ui: 認証画面を既存デザインに統一"
git commit -m "fix: ログイン後に元のページへ戻れない問題を修正"
