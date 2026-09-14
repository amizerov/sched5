export type PasswordChangeErrors = Partial<Record<
  'currentPassword' | 'newPassword' | 'confirmPassword',
  string[]
>>

export function validatePasswordChange(input: {
  currentPassword: string
  newPassword: string
  confirmPassword: string
}): PasswordChangeErrors {
  const errors: PasswordChangeErrors = {}

  if (!input.currentPassword) errors.currentPassword = ['Введите текущий пароль']
  if (!input.newPassword) errors.newPassword = ['Введите новый пароль']
  else if (input.newPassword.length < 8) errors.newPassword = ['Пароль должен содержать не менее 8 символов']
  else if (input.newPassword.length > 128) errors.newPassword = ['Пароль должен быть не длиннее 128 символов']
  else if (input.newPassword === input.currentPassword) errors.newPassword = ['Новый пароль должен отличаться от текущего']

  if (!input.confirmPassword) errors.confirmPassword = ['Повторите новый пароль']
  else if (input.newPassword !== input.confirmPassword) errors.confirmPassword = ['Пароли не совпадают']

  return errors
}
