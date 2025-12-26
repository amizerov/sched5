'use server'

export type ForgotPasswordState =
  | { ok: true; message: string }
  | {
      ok: false
      message: string
      errors?: {
        email?: string[]
      }
    }

function isValidEmail(value: string) {
  // Minimal validation; don't over-reject real emails.
  return value.includes('@') && value.length <= 255
}

export async function forgotPasswordAction(
  _prevState: ForgotPasswordState | null,
  formData: FormData
): Promise<ForgotPasswordState> {
  const email = String(formData.get('email') ?? '').trim()

  if (!email) {
    return { ok: false, message: 'Введите email', errors: { email: ['Введите email'] } }
  }

  if (!isValidEmail(email)) {
    return { ok: false, message: 'Проверьте email', errors: { email: ['Некорректный email'] } }
  }

  // Intentionally do NOT reveal whether the account exists.
  // Password reset is admin-assisted in this project.
  return {
    ok: true,
    message: 'Сброс пароля выполняет администратор. Передайте ему ваш логин (email) для выдачи ссылки на сброс.',
  }
}
