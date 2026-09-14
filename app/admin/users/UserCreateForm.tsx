'use client'

import { useActionState, useEffect, useRef, useState } from 'react'
import { createUserAction, type CreateUserState } from './actions'
import type { AssignableRole } from '@/lib/auth/user-creation'
import type { NewUserField, UserScopeType } from '@/lib/auth/user-creation-core'

const scopes: Array<{ value: UserScopeType; label: string; idLabel: string }> = [
  { value: 'faculty', label: 'Факультет', idLabel: 'ID факультета' },
  { value: 'timetable', label: 'Расписание', idLabel: 'ID расписания' },
  { value: 'room_pool', label: 'Пул аудиторий', idLabel: 'ID пула аудиторий' },
  { value: 'university', label: 'Весь университет', idLabel: '' }
]

function FieldError({ state, name }: { state: CreateUserState | null; name: NewUserField }) {
  if (state?.ok !== false) return null
  const message = state.errors?.[name]?.[0]
  return message ? <p className="mt-1 text-sm text-red-600">{message}</p> : null
}

const inputClass = 'mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200 disabled:bg-gray-100'

export default function UserCreateForm({ roles }: { roles: AssignableRole[] }) {
  const [state, formAction, pending] = useActionState<CreateUserState | null, FormData>(createUserAction, null)
  const [scopeType, setScopeType] = useState<UserScopeType>('faculty')
  const formRef = useRef<HTMLFormElement>(null)

  useEffect(() => {
    if (state?.ok) {
      formRef.current?.reset()
      setScopeType('faculty')
    }
  }, [state])

  const selectedScope = scopes.find((scope) => scope.value === scopeType) ?? scopes[0]

  return (
    <form ref={formRef} action={formAction} className="space-y-8">
      {state?.message && (
        <div className={`rounded-md border px-4 py-3 text-sm ${state.ok ? 'border-green-200 bg-green-50 text-green-800' : 'border-red-200 bg-red-50 text-red-800'}`} role="status">
          {state.message}
          {state.ok && <span className="ml-1 text-green-700">ID: {state.userId}</span>}
        </div>
      )}

      <fieldset disabled={pending} className="space-y-5">
        <legend className="text-lg font-semibold text-gray-900">Учётная запись</legend>
        <div className="grid gap-5 md:grid-cols-2">
          <label className="text-sm font-medium text-gray-700">
            Логин <span className="text-red-600">*</span>
            <input name="login" required autoComplete="off" className={inputClass} placeholder="i.ivanov" />
            <FieldError state={state} name="login" />
          </label>
          <label className="text-sm font-medium text-gray-700">
            ФИО или отображаемое имя <span className="text-red-600">*</span>
            <input name="fio" required className={inputClass} placeholder="Иванов Иван Иванович" />
            <FieldError state={state} name="fio" />
          </label>
          <label className="text-sm font-medium text-gray-700">
            Email
            <input name="email" type="email" className={inputClass} placeholder="user@msu.ru" />
            <FieldError state={state} name="email" />
          </label>
          <label className="text-sm font-medium text-gray-700">
            Телефон
            <input name="phone" type="tel" className={inputClass} placeholder="+7 999 000-00-00" />
            <FieldError state={state} name="phone" />
          </label>
          <label className="text-sm font-medium text-gray-700">
            Временный пароль <span className="text-red-600">*</span>
            <input name="password" type="password" required minLength={8} maxLength={128} autoComplete="new-password" className={inputClass} />
            <FieldError state={state} name="password" />
          </label>
          <label className="text-sm font-medium text-gray-700">
            Повторите пароль <span className="text-red-600">*</span>
            <input name="confirmPassword" type="password" required minLength={8} maxLength={128} autoComplete="new-password" className={inputClass} />
            <FieldError state={state} name="confirmPassword" />
          </label>
        </div>
      </fieldset>

      <fieldset disabled={pending} className="space-y-5 border-t border-gray-200 pt-7">
        <legend className="text-lg font-semibold text-gray-900">Права доступа</legend>
        <div className="grid gap-5 md:grid-cols-2">
          <label className="text-sm font-medium text-gray-700">
            Роль <span className="text-red-600">*</span>
            <select name="roleCode" required className={inputClass} defaultValue={roles[0]?.code ?? ''}>
              {roles.length === 0 && <option value="">Активные роли не найдены</option>}
              {roles.map((role) => <option key={role.code} value={role.code}>{role.name}</option>)}
            </select>
            <FieldError state={state} name="roleCode" />
          </label>
          <label className="text-sm font-medium text-gray-700">
            Область доступа <span className="text-red-600">*</span>
            <select name="scopeType" className={inputClass} value={scopeType} onChange={(event) => setScopeType(event.target.value as UserScopeType)}>
              {scopes.map((scope) => <option key={scope.value} value={scope.value}>{scope.label}</option>)}
            </select>
            <FieldError state={state} name="scopeType" />
          </label>
          {scopeType !== 'university' && (
            <label className="text-sm font-medium text-gray-700">
              {selectedScope.idLabel} <span className="text-red-600">*</span>
              <input name="scopeId" type="number" required min={1} step={1} className={inputClass} />
              <FieldError state={state} name="scopeId" />
            </label>
          )}
          <label className="text-sm font-medium text-gray-700">
            ID факультета профиля
            <input name="facultyId" type="number" min={1} step={1} className={inputClass} />
            <span className="mt-1 block text-xs font-normal text-gray-500">Можно не заполнять: для области «Факультет» используется её ID.</span>
            <FieldError state={state} name="facultyId" />
          </label>
        </div>
      </fieldset>

      <div className="flex flex-wrap items-center gap-3 border-t border-gray-200 pt-6">
        <button type="submit" disabled={pending || roles.length === 0} className="rounded-md bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-800 disabled:cursor-not-allowed disabled:bg-blue-300">
          {pending ? 'Создание…' : 'Создать пользователя'}
        </button>
        <p className="text-sm text-gray-500">Пользователь сразу станет активным и сможет войти с временным паролем.</p>
      </div>
    </form>
  )
}
