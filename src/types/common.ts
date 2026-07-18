/**
 * アプリ全体で使う小さな共通型。
 * 機能固有の型は features 配下に置き、ここには依存関係の薄い型だけ置きます。
 */
export type ChoiceLabel = 'A' | 'B' | 'C' | 'D'

export type Nullable<T> = T | null

export type SelectOption<T extends string | number = string> = {
  label: string
  value: T
  description?: string
}
