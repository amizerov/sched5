'use client'

import { useActionState } from 'react'
import Link from 'next/link'
import { loginAction, type LoginState } from './actions'

export default function LoginClient({ nextPath }: { nextPath: string }) {
  const [state, formAction, isPending] = useActionState<LoginState | null, FormData>(loginAction, null)

  const fieldErrors = state?.ok === false ? state.errors ?? {} : {}

  return (
    <main className="min-h-screen bg-white px-4 py-9 text-[#020817]">
      <div className="mx-auto flex min-h-[calc(100vh-72px)] w-full max-w-[448px] flex-col items-center">
        <header className="mb-9 flex flex-col items-center text-center">
          <img
            src="/images/logo/znak-NIVC-110x100.jpg"
            alt="Логотип НИВЦ МГУ"
            className="mb-5 h-[55px] w-[61px] object-contain"
          />
          <h1 className="text-[26px] font-bold leading-8 tracking-normal text-black">
            АИС &quot;Распиисание&quot;
          </h1>
          <p className="mt-1 text-sm leading-5 text-[#64748b]">Управление расписанием МГУ</p>
        </header>

        <section className="w-full rounded-lg border border-[#e2e8f0] bg-white px-6 py-6 shadow-[0_1px_3px_rgba(15,23,42,0.12),0_1px_2px_rgba(15,23,42,0.06)]">
          <div className="mb-7">
            <h2 className="text-2xl font-bold leading-8 text-black">Вход в систему</h2>
            <p className="mt-1 text-sm leading-5 text-[#64748b]">Введите ваши учетные данные для входа</p>
          </div>

          {state?.ok === false && state.message && (
            <div
              className="mb-6 rounded-md border border-red-200 bg-red-50 p-4"
              role="alert"
              aria-live="polite"
            >
              <p className="text-sm text-red-800">{state.message}</p>
            </div>
          )}

          <form action={formAction} className="space-y-5">
            <input type="hidden" name="next" value={nextPath} />

            <div>
              <label htmlFor="email" className="mb-2 block text-sm font-semibold text-black">
                Email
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
                  h-10 w-full rounded-md border px-3 py-2 text-sm text-[#020817] shadow-sm
                  transition-colors duration-200
                  focus:border-[#3b82b6] focus:outline-none focus:ring-2 focus:ring-[#3b82b6]/25
                  disabled:cursor-not-allowed disabled:bg-gray-100
                  ${
                    fieldErrors.email
                      ? 'border-red-300 bg-red-50 focus:ring-red-500/25'
                      : 'border-[#cbd5e1] bg-white'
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
              <label htmlFor="password" className="mb-2 block text-sm font-semibold text-black">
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
                  h-10 w-full rounded-md border px-3 py-2 text-sm text-[#020817] shadow-sm
                  transition-colors duration-200
                  focus:border-[#3b82b6] focus:outline-none focus:ring-2 focus:ring-[#3b82b6]/25
                  disabled:cursor-not-allowed disabled:bg-gray-100
                  ${
                    fieldErrors.password
                      ? 'border-red-300 bg-red-50 focus:ring-red-500/25'
                      : 'border-[#cbd5e1] bg-white'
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

            <div>
              <Link
                href="/forgot-password"
                className="rounded text-sm text-[#2563a7] hover:text-[#1f5f99] hover:underline focus:outline-none focus:ring-2 focus:ring-[#3b82b6] focus:ring-offset-2"
              >
                Забыли пароль?
              </Link>
            </div>

            <button
              type="submit"
              disabled={isPending}
              className={`
                h-10 w-full rounded-md px-4 text-sm font-semibold text-white
                transition-all duration-200
                focus:outline-none focus:ring-2 focus:ring-[#3b82b6] focus:ring-offset-2
                ${
                  isPending
                    ? 'cursor-not-allowed bg-[#7fb0d4]'
                    : 'cursor-pointer bg-[#3b7fb3] hover:bg-[#326f9d] active:bg-[#2c628a]'
                }
              `}
            >
              {isPending ? (
                <span className="flex items-center justify-center">
                  <svg
                    className="-ml-1 mr-3 h-5 w-5 animate-spin text-white"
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
        </section>

        <p className="mt-6 text-center text-xs leading-5 text-[#64748b]">
          © 2025 НИВЦ МГУ имени М.В.Ломоносова
        </p>
      </div>
    </main>
  )
}
