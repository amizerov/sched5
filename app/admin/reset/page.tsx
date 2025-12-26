'use client'

import { useActionState } from 'react'
import { generateResetLinkAction, type AdminResetState } from './actions'

export default function AdminResetPage() {
  const [state, formAction, isPending] = useActionState<AdminResetState | null, FormData>(
    generateResetLinkAction,
    null
  )

  const fieldErrors = state?.ok === false ? state.errors ?? {} : {}

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4 py-12">
      <div className="w-full max-w-xl">
        <div className="bg-white shadow-lg rounded-lg px-8 pt-8 pb-10">
          <div className="mb-6">
            <h1 className="text-2xl font-bold text-gray-900">Админ: сброс пароля</h1>
            <p className="text-sm text-gray-600 mt-1">
              Введите логин пользователя — получите ссылку вида <code>/reset-password?token=...</code>
            </p>
          </div>

          {state?.message && (
            <div
              className={`mb-6 p-4 border rounded-md ${
                state.ok ? 'bg-green-50 border-green-200' : 'bg-red-50 border-red-200'
              }`}
              role="alert"
              aria-live="polite"
            >
              <p className={`text-sm ${state.ok ? 'text-green-800' : 'text-red-800'}`}>{state.message}</p>
            </div>
          )}

          <form action={formAction} className="space-y-6">
            <div>
              <label htmlFor="login" className="block text-sm font-medium text-gray-700 mb-2">
                Логин
              </label>
              <input
                id="login"
                name="login"
                type="text"
                required
                disabled={isPending}
                aria-invalid={fieldErrors.login ? 'true' : 'false'}
                aria-describedby={fieldErrors.login ? 'login-error' : undefined}
                className={`
                  w-full px-4 py-2.5 border rounded-md shadow-sm
                  focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent
                  disabled:bg-gray-100 disabled:cursor-not-allowed
                  transition-colors duration-200
                  ${
                    fieldErrors.login
                      ? 'border-red-300 bg-red-50 focus:ring-red-500'
                      : 'border-gray-300 bg-white'
                  }
                `}
                placeholder="User_Login"
              />
              {fieldErrors.login && (
                <p id="login-error" className="mt-2 text-sm text-red-600" role="alert">
                  {fieldErrors.login[0]}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={isPending}
              className={`
                w-full py-2.5 px-4 rounded-md font-medium text-white
                focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2
                transition-all duration-200
                ${
                  isPending
                    ? 'bg-blue-400 cursor-not-allowed'
                    : 'bg-blue-600 hover:bg-blue-700 active:bg-blue-800'
                }
              `}
            >
              {isPending ? 'Генерируем…' : 'Сгенерировать ссылку'}
            </button>
          </form>

          {state?.ok === true && (
            <div className="mt-6 p-4 border border-gray-200 rounded-md">
              <p className="text-sm text-gray-700 mb-2">Ссылка:</p>
              <div className="flex items-center gap-2">
                <input
                  readOnly
                  value={state.url}
                  className="flex-1 px-3 py-2 border border-gray-300 rounded-md bg-gray-50 text-sm"
                />
                <button
                  type="button"
                  className="px-3 py-2 text-sm rounded-md border border-gray-300 hover:bg-gray-50"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(state.url)
                    } catch {
                      // ignore
                    }
                  }}
                >
                  Копировать
                </button>
              </div>
              <p className="text-xs text-gray-500 mt-2">
                Ссылка действует ограниченное время (по умолчанию 1 час).
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
