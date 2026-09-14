export const USER_CREATOR_LOGIN = 'admin'

export const USER_SCOPE_TYPES = ['university', 'faculty', 'timetable', 'room_pool'] as const

export type UserScopeType = (typeof USER_SCOPE_TYPES)[number]

export type NewUserInput = {
  login: string
  fio: string
  email: string
  phone: string
  password: string
  confirmPassword: string
  roleCode: string
  scopeType: UserScopeType
  scopeId: number | null
  facultyId: number | null
}

export type NewUserField =
  | 'login'
  | 'fio'
  | 'email'
  | 'phone'
  | 'password'
  | 'confirmPassword'
  | 'roleCode'
  | 'scopeType'
  | 'scopeId'
  | 'facultyId'

export type NewUserErrors = Partial<Record<NewUserField, string[]>>

export function isUserCreatorLogin(login: string): boolean {
  return login.trim().toLowerCase() === USER_CREATOR_LOGIN
}

export function validateNewUser(input: NewUserInput): NewUserErrors {
  const errors: NewUserErrors = {}

  if (!input.login) errors.login = ['Введите логин']
  else if (input.login.length > 255) errors.login = ['Логин должен быть не длиннее 255 символов']
  else if (/\s/.test(input.login)) errors.login = ['Логин не должен содержать пробелы']

  if (!input.fio) errors.fio = ['Введите ФИО или отображаемое имя']
  else if (input.fio.length > 255) errors.fio = ['ФИО должно быть не длиннее 255 символов']

  if (input.email.length > 320) errors.email = ['Email должен быть не длиннее 320 символов']
  else if (input.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email)) {
    errors.email = ['Введите корректный email']
  }

  if (input.phone.length > 32) errors.phone = ['Телефон должен быть не длиннее 32 символов']

  if (input.password.length < 8) errors.password = ['Пароль должен содержать не менее 8 символов']
  else if (input.password.length > 128) errors.password = ['Пароль должен быть не длиннее 128 символов']
  if (input.password !== input.confirmPassword) errors.confirmPassword = ['Пароли не совпадают']

  if (!input.roleCode || input.roleCode.length > 80) errors.roleCode = ['Выберите роль']
  if (!USER_SCOPE_TYPES.includes(input.scopeType)) errors.scopeType = ['Выберите область доступа']

  if (input.scopeType === 'university') {
    if (input.scopeId !== null) errors.scopeId = ['Для области университета ID не указывается']
  } else if (!input.scopeId || !Number.isInteger(input.scopeId) || input.scopeId <= 0) {
    errors.scopeId = ['Укажите положительный ID области']
  }

  if (input.facultyId !== null && (!Number.isInteger(input.facultyId) || input.facultyId <= 0)) {
    errors.facultyId = ['ID факультета должен быть положительным числом']
  }

  return errors
}
