/**
 * ユーザーが手動で保存したブックマーク情報です。
 *
 * 問題文・テーマ・難易度などは問題JSONから取得するため、
 * ブックマーク側では問題IDと追加日時だけを保存します。
 */
export type BookmarkItem = {
  questionId: number
  createdAt: string
}
