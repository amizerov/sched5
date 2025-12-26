'use client'

import { useActionState } from 'react'
import Link from 'next/link'
import { resetPasswordAction, type ResetPasswordState } from './actions'

export default function ResetPasswordClient({ token }: { token: string }) {
  const [state, formAction, isPending] = useActionState<ResetPasswordState | null, FormData>(resetPasswordAction, null)

  const fieldErrors = state?.ok === false ? state.errors ?? {} : {}

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4 py-12">
      <div className="w-full max-w-md">
        <div className="bg-white shadow-lg rounded-lg px-8 pt-8 pb-10">
          <div className="text-center mb-8">
            <h1 className="text-3xl font-bold text-gray-900 mb-2">Новый пароль</h1>
            <p className="text-gray-600">Задайте новый пароль для входа</p>
          </div>

          {state?.ok === false && state.message && (
            <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-md" role="alert" aria-live="polite">
              <p className="text-sm text-red-800">{state.message}</p>
            </div>
          )}

          <form action={formAction} className="space-y-6">
            <input type="hidden" name="token" value={token} />

            <div>
              <label htmlFor="password" className="block text-sm font-medium text-gray-700 mb-2">
                Новый пароль
              </label>
              <input
                id="password"
                name="password"
                type="password"
                required
                disabled={isPending}
                aria-invalid={fieldErrors.password ? 'true' : 'false'}
                aria-describedby={fieldErrors.password ? 'password-error' : undefined}
                className={`
                  w-full px-4 py-2.5 border rounded-md shadow-sm
                  focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent
                  disabled:bg-gray-100 disabled:cursor-not-allowed
                  transition-colors duration-200
                  ${
                    fieldErrors.password
                      ? 'border-red-300 bg-red-50 focus:ring-red-500'
                      : 'border-gray-300 bg-white'
                  }
                `}
                placeholder="••••••••"
              />
              {fieldErrors.password && (
                <p id="password-error" className="mt-2 text-sm text-red-600" role="alert">
                  {fieldErrors.password[0]}
                </p>
              )}
              <p className="mt-2 text-xs text-gray-500">Ограничение текущей БД: максимум 15 символов.</p>
            </div>

            <div>
              <label htmlFor="confirmPassword" className="block text-sm font-medium text-gray-700 mb-2">
                Повторите пароль
              </label>
              <input
                id="confirmPassword"
                name="confirmPassword"
                type="password"
                required
                disabled={isPending}
                aria-invalid={fieldErrors.confirmPassword ? 'true' : 'false'}
                aria-describedby={fieldErrors.confirmPassword ? 'confirm-password-error' : undefined}
                className={`
                  w-full px-4 py-2.5 border rounded-md shadow-sm
                  focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent
                  disabled:bg-gray-100 disabled:cursor-not-allowed
                  transition-colors duration-200
                  ${
                    fieldErrors.confirmPassword
                      ? 'border-red-300 bg-red-50 focus:ring-red-500'
                      : 'border-gray-300 bg-white'
                  }
                `}
                placeholder="••••••••"
              />
              {fieldErrors.confirmPassword && (
                <p id="confirm-password-error" className="mt-2 text-sm text-red-600" role="alert">
                  {fieldErrors.confirmPassword[0]}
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
              {isPending ? 'Сохраняем…' : 'Сохранить новый пароль'}
            </button>

            <div className="text-center">
              <Link
                href="/login"
                className="text-sm text-blue-600 hover:text-blue-800 hover:underline focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 rounded"
              >
                Вернуться ко входу
              </Link>
            </div>
          </form>
        </div>

        <p className="mt-6 text-center text-xs text-gray-500">© {new Date().getFullYear()} МГУ. Все права защищены.</p>
      </div>
    </div>
  )
}
