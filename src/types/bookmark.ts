/**
 * ユーザーが手動で保存したブックマーク情報です。
 *
 * 問題文・カテゴリなどは問題カタログから取得するため、
 * ブックマーク側では問題IDと追加日時だけを保存します。
 */
export type BookmarkItem = {
  questionId: number
  createdAt: string
}
