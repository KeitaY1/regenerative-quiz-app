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
