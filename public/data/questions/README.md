# 細胞培養クイズの問題JSON仕様

問題JSONはこのディレクトリ、または配下のサブディレクトリへ `.json` 拡張子で配置します。各ファイルの最上位は問題オブジェクトの配列にしてください。

## category

利用できるカテゴリコードは次の5つです。

| category              | 表示名       |
| --------------------- | ------------ |
| `cell_basics`         | 細胞の基礎   |
| `culture_environment` | 培養環境     |
| `basic_operations`    | 基本操作     |
| `state_evaluation`    | 状態評価     |
| `troubleshooting`     | トラブル対応 |

## 必須項目

- `id`: 1以上の重複しない整数
- `category`: 上記5カテゴリのいずれか
- `question`: 問題文
- `choices`: 空でない文字列4件の配列
- `answerIndex`: 正解選択肢の位置。0始まりのため、先頭は`0`、末尾は`3`
- `explanation`: 正解の解説

`wrongChoiceExplanation`は任意です。キーには選択肢ラベルの`A`、`B`、`C`、`D`を使い、値にその選択肢が誤りである理由を記述します。

難易度の概念は存在しないため、`difficulty`は記述しません。旧形式の`theme`も使用せず、`category`を使用してください。どちらかの旧フィールドを含むJSONはインポート時にエラーになります。

## 配置とインポート

`sample.question.json.example`をコピーして内容を編集し、たとえば`cell-basics.json`のような`.json`ファイルとしてこのディレクトリへ配置します。サンプル自身は`.json`で終わらないため、インポート対象になりません。

入力内容を確認したうえで、次のコマンドを実行します。

```bash
npm run questions:import
```

このコマンドは実DBを更新します。接続先と入力ファイルを確認できる運用担当者だけが実行してください。
