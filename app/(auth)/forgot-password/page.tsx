'use client'

import { Suspense, useActionState } from 'react'
import Link from 'next/link'
import { forgotPasswordAction, type ForgotPasswordState } from './actions'

function ForgotPasswordContent() {
  const [state, formAction, isPending] = useActionState<ForgotPasswordState | null, FormData>(
    forgotPasswordAction,
    null
  )

  const fieldErrors = state?.ok === false ? state.errors ?? {} : {}

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4 py-12">
      <div className="w-full max-w-md">
        <div className="bg-white shadow-lg rounded-lg px-8 pt-8 pb-10">
          <div className="text-center mb-8">
            <h1 className="text-3xl font-bold text-gray-900 mb-2">Восстановление пароля</h1>
            <p className="text-gray-600">Сброс выполняет администратор</p>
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
              <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-2">
                Логин
              </label>
              <input
                id="email"
                name="email"
                type="text"
                autoComplete="username"
                required
                disabled={isPending}
                aria-invalid={fieldErrors.email ? 'true' : 'false'}
                aria-describedby={fieldErrors.email ? 'email-error' : undefined}
                className={`
                  w-full px-4 py-2.5 border rounded-md shadow-sm
                  focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent
                  disabled:bg-gray-100 disabled:cursor-not-allowed
                  transition-colors duration-200
                  ${
                    fieldErrors.email
                      ? 'border-red-300 bg-red-50 focus:ring-red-500'
                      : 'border-gray-300 bg-white'
                  }
                `}
                placeholder="admin"
              />
              {fieldErrors.email && (
                <p id="email-error" className="mt-2 text-sm text-red-600" role="alert">
                  {fieldErrors.email[0]}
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
              {isPending ? 'Отправляем…' : 'Показать инструкцию'}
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

export default function ForgotPasswordPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-gray-50" />}>
      <ForgotPasswordContent />
    </Suspense>
  )
}
