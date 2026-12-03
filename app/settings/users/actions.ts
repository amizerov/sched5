'use server'

import {
  deleteAdminUser,
  resetAdminUserPassword,
  saveAdminUser,
  setAdminUserActive,
  type SaveAdminUserInput,
  type UserAdministrationData
} from '@/lib/auth/user-administration'

export type UserAdministrationActionResult =
  | { success: true; message: string; data: UserAdministrationData }
  | { success: false; message: string }

function failure(error: unknown, fallback: string): UserAdministrationActionResult {
  console.error(fallback, error)
  return { success: false, message: error instanceof Error ? error.message : fallback }
}

export async function saveUserAction(input: SaveAdminUserInput): Promise<UserAdministrationActionResult> {
  try {
    const creating = input.id == null
    return {
      success: true,
      message: creating ? 'Пользователь создан.' : 'Карточка пользователя сохранена.',
      data: await saveAdminUser(input)
    }
  } catch (error) {
    return failure(error, 'Не удалось сохранить пользователя.')
  }
}

export async function setUserActiveAction(userId: number, isActive: boolean): Promise<UserAdministrationActionResult> {
  try {
    return {
      success: true,
      message: isActive ? 'Пользователь разблокирован.' : 'Пользователь заблокирован. Доступ к защищённым разделам прекращён.',
      data: await setAdminUserActive(userId, isActive)
    }
  } catch (error) {
    return failure(error, 'Не удалось изменить состояние пользователя.')
  }
}

export async function resetUserPasswordAction(userId: number, password: string): Promise<UserAdministrationActionResult> {
  try {
    return {
      success: true,
      message: 'Новый временный пароль установлен.',
      data: await resetAdminUserPassword(userId, password)
    }
  } catch (error) {
    return failure(error, 'Не удалось сбросить пароль.')
  }
}

export async function deleteUserAction(userId: number): Promise<UserAdministrationActionResult> {
  try {
    return {
      success: true,
      message: 'Пользователь удалён.',
      data: await deleteAdminUser(userId)
    }
  } catch (error) {
    return failure(error, 'Не удалось удалить пользователя.')
  }
}
