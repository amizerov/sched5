'use client'

import { useActionState, useEffect } from 'react'
import Link from 'next/link'
import { loginAction, type LoginState } from './actions'
import AuthShell from '@/components/AuthShell'
import { clearHeaderProfileCache } from '@/lib/headerProfileCache'

export default function LoginClient({ nextPath }: { nextPath: string }) {
  const [state, formAction, isPending] = useActionState<LoginState | null, FormData>(loginAction, null)

  useEffect(() => {
    clearHeaderProfileCache()
  }, [])

  const fieldErrors = state?.ok === false ? state.errors ?? {} : {}

  return (
    <AuthShell mainClassName="px-4 py-8 lg:py-10">
      <div className="relative w-full">
        <div className="relative grid w-full overflow-hidden rounded-xl border border-[#d9c99d] bg-white shadow-[0_22px_60px_rgba(11,43,80,0.14)] lg:grid-cols-[1.08fr_0.92fr]">
        <section className="relative hidden min-h-[620px] overflow-hidden bg-[#0b0026] lg:block">
          <img
            src="/images/brandbook/msu-270-promo.jpg"
            alt="Главное здание МГУ"
            className="absolute inset-0 h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(11,0,38,0.82)_0%,rgba(11,0,38,0.54)_42%,rgba(11,0,38,0.10)_100%)]" />
          <div className="absolute inset-x-0 bottom-0 h-44 bg-[linear-gradient(0deg,rgba(11,0,38,0.72),rgba(11,0,38,0))]" />
          <div className="relative z-10 flex h-full flex-col justify-between p-10 text-white">
            <img
              src="/images/brandbook/msu-270-logo.svg"
              alt="МГУ 270"
              className="h-auto w-[290px] object-contain"
            />
            <div className="max-w-[420px]">
              <p className="mb-3 text-sm font-semibold uppercase tracking-[0.18em] text-[#f5d67a]">АИС Расписание</p>
              <h1 className="text-[42px] font-bold leading-[1.05] tracking-normal">
                Управление расписанием МГУ
              </h1>
              <p className="mt-4 text-base leading-7 text-white/82">
                Планирование занятий на основе Учебного плана с учетом особенностей использования аудиторного фонда.
                ИИ валидация.
              </p>
            </div>
          </div>
        </section>

        <section className="flex min-h-[620px] items-center justify-center bg-[linear-gradient(180deg,#fffdf8_0%,#fffaf0_100%)] px-5 py-10 sm:px-10">
          <div className="w-full max-w-[430px]">
            <header className="mb-8">
              <img
                src="/images/brandbook/msu-270-logo-alt.svg"
                alt="Московский государственный университет 270 лет"
                className="mb-8 h-auto w-[260px] max-w-full object-contain"
              />
              <p className="mb-2 text-sm font-semibold uppercase tracking-[0.14em] text-[#a06c00]">Система управления расписанием</p>
              <h2 className="text-[30px] font-bold leading-9 text-[#0b0026]">Вход в систему</h2>
              <p className="mt-2 text-sm leading-5 text-[#64748b]">Для сотрудников учебной части.</p>
            </header>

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
                <label htmlFor="email" className="mb-2 block text-sm font-semibold text-[#0b0026]">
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
                    app-focus-ring h-11 w-full rounded-md border px-3 py-2 text-sm text-[#020817] shadow-sm
                    transition-colors duration-200
                    focus:border-[var(--app-focus)]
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
                <label htmlFor="password" className="mb-2 block text-sm font-semibold text-[#0b0026]">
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
                    app-focus-ring h-11 w-full rounded-md border px-3 py-2 text-sm text-[#020817] shadow-sm
                    transition-colors duration-200
                    focus:border-[var(--app-focus)]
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

              <div className="flex justify-end">
                <Link
                  href="/forgot-password"
                  className="app-focus-ring rounded text-sm font-medium text-[#2563a7] hover:text-[#1f5f99] hover:underline"
                >
                  Забыли пароль?
                </Link>
              </div>

              <button
                type="submit"
                disabled={isPending}
                className={`
                  app-focus-ring h-11 w-full rounded-md px-4 text-sm font-semibold text-white shadow-sm
                  transition-all duration-200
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
          </div>
        </section>
        </div>
      </div>
    </AuthShell>
  )
}
