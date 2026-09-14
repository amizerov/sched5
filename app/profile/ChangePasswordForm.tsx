'use client'

import { useActionState, useEffect, useRef, useState } from 'react'
import { KeyRound, Save, X } from 'lucide-react'
import { changePasswordAction, type ChangePasswordState } from './actions'

const inputClassName = 'h-11 w-full rounded-md border border-[#d7dee8] bg-white px-3 text-sm font-semibold text-[#0b2b50] shadow-sm outline-none transition-colors focus:border-[#3b7fb3] focus:ring-2 focus:ring-[#3b7fb3]/20 disabled:bg-slate-100'

function ErrorText({ state, field }: {
  state: ChangePasswordState | null
  field: 'currentPassword' | 'newPassword' | 'confirmPassword'
}) {
  if (state?.ok !== false) return null
  const message = state.errors?.[field]?.[0]
  return message ? <span className="mt-1 block text-sm font-medium text-red-600">{message}</span> : null
}

function ChangePasswordDialog({ login, onClose }: { login: string; onClose: () => void }) {
  const [state, formAction, pending] = useActionState<ChangePasswordState | null, FormData>(changePasswordAction, null)
  const formRef = useRef<HTMLFormElement>(null)

  useEffect(() => {
    if (state?.ok) formRef.current?.reset()
  }, [state])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !pending) onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose, pending])

  return (
    <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-slate-950/45 p-4" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget && !pending) onClose()
    }}>
      <section role="dialog" aria-modal="true" aria-labelledby="change-password-title" className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-2xl">
        <div className="mb-5 flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-[var(--app-gold-soft)] text-[#a06c00]">
              <KeyRound aria-hidden="true" size={22} strokeWidth={1.8} />
            </span>
            <div>
              <h3 id="change-password-title" className="text-xl font-bold leading-7 text-[#0b2b50]">Смена пароля</h3>
              <p className="text-sm text-[#667a96]">Учётная запись: <strong>{login}</strong></p>
            </div>
          </div>
          <button type="button" onClick={onClose} disabled={pending} className="app-focus-ring inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-800 disabled:opacity-50" aria-label="Закрыть">
            <X aria-hidden="true" size={20} />
          </button>
        </div>

        {state?.message && (
          <div className={`mb-5 rounded-md border px-4 py-3 text-sm font-semibold ${state.ok ? 'border-green-200 bg-green-50 text-green-800' : 'border-red-200 bg-red-50 text-red-800'}`} role="status">
            {state.message}
          </div>
        )}

        <form ref={formRef} action={formAction} className="space-y-5">
          <fieldset disabled={pending} className="grid gap-4 md:grid-cols-2">
            <label className="block md:col-span-2">
              <span className="mb-2 block text-sm font-semibold text-[#667a96]">Текущий пароль</span>
              <input name="currentPassword" type="password" required autoComplete="current-password" autoFocus className={inputClassName} />
              <ErrorText state={state} field="currentPassword" />
            </label>
            <label className="block">
              <span className="mb-2 block text-sm font-semibold text-[#667a96]">Новый пароль</span>
              <input name="newPassword" type="password" required minLength={8} maxLength={128} autoComplete="new-password" className={inputClassName} />
              <ErrorText state={state} field="newPassword" />
            </label>
            <label className="block">
              <span className="mb-2 block text-sm font-semibold text-[#667a96]">Повторите новый пароль</span>
              <input name="confirmPassword" type="password" required minLength={8} maxLength={128} autoComplete="new-password" className={inputClassName} />
              <ErrorText state={state} field="confirmPassword" />
            </label>
          </fieldset>

          <div className="flex justify-end gap-3 border-t border-slate-200 pt-5">
            <button type="button" onClick={onClose} disabled={pending} className="app-focus-ring inline-flex h-11 items-center justify-center rounded-md border border-slate-300 bg-white px-5 text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50">Отмена</button>
            <button type="submit" disabled={pending} className="app-focus-ring inline-flex h-11 items-center justify-center gap-2 rounded-md bg-[#0b2b50] px-5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#061f3a] disabled:cursor-not-allowed disabled:opacity-60">
              <Save aria-hidden="true" size={18} />
              {pending ? 'Сохранение…' : 'Изменить пароль'}
            </button>
          </div>
        </form>
      </section>
    </div>
  )
}

export default function ChangePasswordForm({ login }: { login: string }) {
  const [open, setOpen] = useState(false)

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="app-focus-ring mt-4 inline-flex h-11 w-full items-center justify-center gap-2 rounded-md border border-[#c9d4e1] bg-white px-4 text-sm font-bold text-[#0b2b50] shadow-sm transition-colors hover:bg-[#f5f8fb]">
        <KeyRound aria-hidden="true" size={18} />
        Смена пароля
      </button>
      {open ? <ChangePasswordDialog login={login} onClose={() => setOpen(false)} /> : null}
    </>
  )
}
