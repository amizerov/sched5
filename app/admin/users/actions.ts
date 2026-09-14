'use server'

import { revalidatePath } from 'next/cache'
import { AuthorizationError } from '@/lib/auth/authorization'
import {
  authorizeAdminUserCreation,
  createAppUser,
  UserCreationError
} from '@/lib/auth/user-creation'
import {
  USER_SCOPE_TYPES,
  validateNewUser,
  type NewUserErrors,
  type NewUserInput,
  type UserScopeType
} from '@/lib/auth/user-creation-core'

export type CreateUserState =
  | { ok: true; message: string; login: string; userId: number }
  | { ok: false; message: string; errors?: NewUserErrors }

function text(formData: FormData, name: string): string {
  return String(formData.get(name) ?? '').trim()
}

function optionalPositiveInteger(value: string): number | null {
  if (!value) return null
  const number = Number(value)
  return Number.isInteger(number) ? number : Number.NaN
}

export async function createUserAction(
  _previousState: CreateUserState | null,
  formData: FormData
): Promise<CreateUserState> {
  let actor
  try {
    actor = await authorizeAdminUserCreation()
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return { ok: false, message: 'Создание пользователей доступно только администратору admin.' }
    }
    throw error
  }

  const rawScopeType = text(formData, 'scopeType')
  const scopeType = (USER_SCOPE_TYPES.includes(rawScopeType as UserScopeType)
    ? rawScopeType
    : '') as UserScopeType
  const input: NewUserInput = {
    login: text(formData, 'login'),
    fio: text(formData, 'fio'),
    email: text(formData, 'email'),
    phone: text(formData, 'phone'),
    password: String(formData.get('password') ?? ''),
    confirmPassword: String(formData.get('confirmPassword') ?? ''),
    roleCode: text(formData, 'roleCode'),
    scopeType,
    scopeId: optionalPositiveInteger(text(formData, 'scopeId')),
    facultyId: optionalPositiveInteger(text(formData, 'facultyId'))
  }
  if (input.scopeType === 'university') input.scopeId = null

  const errors = validateNewUser(input)
  if (Object.keys(errors).length > 0) {
    return { ok: false, message: 'Проверьте поля формы.', errors }
  }

  try {
    const userId = await createAppUser(input, actor)
    revalidatePath('/admin/users')
    return {
      ok: true,
      message: `Пользователь ${input.login} создан и активирован.`,
      login: input.login,
      userId
    }
  } catch (error) {
    if (error instanceof UserCreationError) {
      return {
        ok: false,
        message: error.message,
        errors: error.code === 'DUPLICATE_LOGIN' ? { login: [error.message] } : { roleCode: [error.message] }
      }
    }
    throw error
  }
}
