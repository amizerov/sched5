'use client'

import { useActionState } from 'react'
import Link from 'next/link'
import { loginAction, type LoginState } from './actions'

export default function LoginClient({ nextPath }: { nextPath: string }) {
  const [state, formAction, isPending] = useActionState<LoginState | null, FormData>(loginAction, null)

  const fieldErrors = state?.ok === false ? state.errors ?? {} : {}

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4 py-12">
      <div className="w-full max-w-md">
        <div className="bg-white shadow-lg rounded-lg px-8 pt-8 pb-10">
          <div className="text-center mb-8">
            <h1 className="text-3xl font-bold text-gray-900 mb-2">Вход в систему</h1>
            <p className="text-gray-600">МГУ Расписание</p>
          </div>

          {state?.ok === false && state.message && (
            <div
              className="mb-6 p-4 bg-red-50 border border-red-200 rounded-md"
              role="alert"
              aria-live="polite"
            >
              <p className="text-sm text-red-800">{state.message}</p>
            </div>
          )}

          <form action={formAction} className="space-y-6">
            <input type="hidden" name="next" value={nextPath} />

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

            <div>
              <label htmlFor="password" className="block text-sm font-medium text-gray-700 mb-2">
                Пароль
              </label>
              <input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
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
            </div>

            <div className="flex items-center justify-end">
              <Link
                href="/forgot-password"
                className="text-sm text-blue-600 hover:text-blue-800 hover:underline focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 rounded"
              >
                Забыли пароль?
              </Link>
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
              {isPending ? (
                <span className="flex items-center justify-center">
                  <svg
                    className="animate-spin -ml-1 mr-3 h-5 w-5 text-white"
                    xmlns="http://www.w3.org/2000/svg"
                    fill="none"
                    viewBox="0 0 24 24"
                  >
                    <circle
                      className="opacity-25"
                      cx="12"
                      cy="12"
                      r="10"
                      stroke="currentColor"
                      strokeWidth="4"
                    ></circle>
                    <path
                      className="opacity-75"
                      fill="currentColor"
                      d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                    ></path>
                  </svg>
                  Вход...
                </span>
              ) : (
                'Войти'
              )}
            </button>
          </form>

        </div>

        <p className="mt-6 text-center text-xs text-gray-500">© {new Date().getFullYear()} МГУ. Все права защищены.</p>
      </div>
    </div>
  )
}
