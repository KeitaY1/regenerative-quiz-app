export type SignInInput = {
  email: string
  password: string
}

export type SignUpInput = {
  displayName: string
  email: string
  password: string
}

export type SignUpResult =
  | 'signed-in'
  | 'email-confirmation-required'

export type PasswordResetInput = {
  email: string
}

export type UpdatePasswordInput = {
  password: string
}
