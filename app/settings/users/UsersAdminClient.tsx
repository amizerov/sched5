'use client'

import { useRef, useEffect, useMemo, useState, useTransition } from 'react'
import { LockKeyhole, Plus, Search, ShieldCheck, UserRound, Users } from 'lucide-react'
import Alert from '@/components/Alert'
import {
  oneCFooterClassName,
  oneCHeaderClassName,
  oneCPanelClassName,
  oneCPrimaryButtonClassName,
  oneCSecondaryButtonClassName,
  oneCWindowClassName,
  ResizeHandles,
  useWindowChrome
} from '@/components/modals/windowChrome'
import type { AdminUserRecord, SaveAdminUserInput, UserAdministrationData } from '@/lib/auth/user-administration'
import type { UserScopeType } from '@/lib/auth/user-creation-core'
import { deleteUserAction, resetUserPasswordAction, saveUserAction, setUserActiveAction } from './actions'

type UserSortKey = 'user' | 'role' | 'faculty' | 'scope' | 'status'
type SortDirection = 'asc' | 'desc'

type UserDraft = {
  id: number | null
  login: string
  displayName: string
  email: string
  phone: string
  password: string
  confirmPassword: string
  roleCode: string
  scopeType: UserScopeType
  scopeId: string
  facultyId: string
}

const scopeOptions: Array<{ value: UserScopeType; label: string }> = [
  { value: 'faculty', label: 'Факультет' },
  { value: 'university', label: 'Весь университет' },
  { value: 'timetable', label: 'Расписание' },
  { value: 'room_pool', label: 'Пул аудиторий' }
]
const inputClassName = 'h-10 w-full rounded-sm border border-[#aeb8c4] bg-white px-3 text-sm text-[#111827] outline-none transition-colors focus:border-[#d8a600] focus:ring-1 focus:ring-[#f3d36b] disabled:bg-[#f1f5f9] disabled:text-[#64748b]'
const labelClassName = 'mb-1 block text-xs font-semibold uppercase tracking-wide text-[#475569]'

function primaryAssignment(user: AdminUserRecord) {
  return user.assignments[0] ?? null
}

function createDraft(data: UserAdministrationData): UserDraft {
  const defaultRole = data.roles.find((role) => role.code === 'faculty_dispatcher') ?? data.roles[0]
  return { id: null, login: '', displayName: '', email: '', phone: '', password: '', confirmPassword: '', roleCode: defaultRole?.code ?? '', scopeType: defaultRole?.code === 'system_admin' ? 'university' : 'faculty', scopeId: '', facultyId: '' }
}

function editDraft(user: AdminUserRecord): UserDraft {
  const assignment = primaryAssignment(user)
  return {
    id: user.id,
    login: user.login,
    displayName: user.displayName,
    email: user.email,
    phone: user.phone,
    password: '',
    confirmPassword: '',
    roleCode: assignment?.roleCode ?? '',
    scopeType: assignment?.scopeType ?? 'faculty',
    scopeId: assignment?.scopeType === 'faculty' || assignment?.scopeId == null ? '' : String(assignment.scopeId),
    facultyId: user.facultyId == null ? '' : String(user.facultyId)
  }
}

function formatDate(value: string): string {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : new Intl.DateTimeFormat('ru-RU', { dateStyle: 'short', timeStyle: 'short' }).format(date)
}

function UserEditorDialog({ draft, data, isPending, message, onChange, onClose, onSave, onToggleActive, onResetPassword, onRequestDelete }: {
  draft: UserDraft | null
  data: UserAdministrationData
  isPending: boolean
  message: { ok: boolean; text: string } | null
  onChange: (draft: UserDraft) => void
  onClose: () => void
  onSave: () => void
  onToggleActive: () => void
  onResetPassword: (password: string) => void
  onRequestDelete: () => void
}) {
  const [showPasswordReset, setShowPasswordReset] = useState(false)
  const [resetPassword, setResetPassword] = useState('')
  const [resetConfirmation, setResetConfirmation] = useState('')
  const [resetMessage, setResetMessage] = useState('')
  const initialWindowState = useMemo(() => ({ x: 300, y: 80, width: 820, height: 720 }), [])
  const dialogRef = useRef<HTMLElement>(null)
  const { windowStyle, handleHeaderMouseDown, handleResizeMouseDown } = useWindowChrome({ fitContentRef: dialogRef, defaultState: initialWindowState, minWidth: 680, minHeight: 560, storageKey: 'settings.userEditorDialog' })

  useEffect(() => {
    if (!draft) return
    setShowPasswordReset(false)
    setResetPassword('')
    setResetConfirmation('')
    setResetMessage('')
  }, [draft?.id])

  useEffect(() => {
    if (!draft) return
    const handleKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape' && !isPending) onClose() }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [draft, isPending, onClose])

  if (!draft) return null
  const user = draft.id == null ? null : data.users.find((item) => item.id === draft.id) ?? null
  const protectedAdmin = Boolean(user?.isProtectedAdmin)
  const creating = draft.id == null

  const update = <K extends keyof UserDraft>(field: K, value: UserDraft[K]) => {
    const next = { ...draft, [field]: value }
    if (field === 'roleCode' && value === 'system_admin') {
      next.scopeType = 'university'
      next.scopeId = ''
      next.facultyId = ''
    }
    if (field === 'scopeType' && value === 'university') next.scopeId = ''
    onChange(next)
  }

  const submitReset = () => {
    setResetMessage('')
    if (resetPassword.length < 8 || resetPassword.length > 128) return setResetMessage('Пароль должен содержать от 8 до 128 символов.')
    if (resetPassword !== resetConfirmation) return setResetMessage('Пароли не совпадают.')
    onResetPassword(resetPassword)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center">
      <div className="absolute inset-0 bg-slate-900/20" onClick={() => { if (!isPending) onClose() }} />
      <section role="dialog" aria-modal="true" aria-labelledby="user-editor-title" className={`${oneCWindowClassName} relative z-10 flex flex-col overflow-hidden`} ref={dialogRef} style={windowStyle}>
        <div className={`${oneCHeaderClassName} flex items-center justify-between gap-4`} onMouseDown={handleHeaderMouseDown}>
          <div className="min-w-0"><h2 id="user-editor-title" className="truncate text-lg font-semibold text-[#111827]">{creating ? 'Новый пользователь' : 'Карточка пользователя'}</h2><p className="mt-0.5 truncate text-xs text-[#64748b]">{creating ? 'Создание локальной учётной записи' : `${user?.login} · ID ${user?.id} · Создан: ${formatDate(user?.createdAt ?? '')} · Изменён: ${formatDate(user?.updatedAt ?? '')}`}</p></div>
          <button type="button" onClick={onClose} disabled={isPending} className="flex h-7 w-7 items-center justify-center text-xl font-bold text-[#475569] hover:bg-[#ece7cf] disabled:opacity-50" title="Закрыть">×</button>
        </div>

        <div className="flex-1 overflow-auto bg-white p-4">
          {message ? <div role="status" className={`mb-4 rounded-sm border px-3 py-2 text-sm ${message.ok ? 'border-green-200 bg-green-50 text-green-800' : 'border-red-200 bg-red-50 text-red-700'}`}>{message.text}</div> : null}
          {protectedAdmin ? <div className="mb-4 rounded-sm border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">Системная учётная запись admin защищена от изменения, блокировки и удаления.</div> : null}

          <div className={`${oneCPanelClassName} rounded-sm p-4`}>
            <h3 className="mb-3 text-sm font-bold text-[#163a5f]">Учётная запись</h3>
            <div className="grid gap-4 md:grid-cols-2">
              <label><span className={labelClassName}>Логин *</span><input value={draft.login} onChange={(event) => update('login', event.target.value)} disabled={isPending || protectedAdmin} maxLength={255} className={inputClassName} autoComplete="off" /></label>
              <label><span className={labelClassName}>ФИО или отображаемое имя *</span><input value={draft.displayName} onChange={(event) => update('displayName', event.target.value)} disabled={isPending || protectedAdmin} maxLength={255} className={inputClassName} /></label>
              <label><span className={labelClassName}>Email</span><input type="email" value={draft.email} onChange={(event) => update('email', event.target.value)} disabled={isPending || protectedAdmin} maxLength={320} className={inputClassName} /></label>
              <label><span className={labelClassName}>Телефон</span><input value={draft.phone} onChange={(event) => update('phone', event.target.value)} disabled={isPending || protectedAdmin} maxLength={32} className={inputClassName} /></label>
              {creating ? <><label><span className={labelClassName}>Временный пароль *</span><input type="password" value={draft.password} onChange={(event) => update('password', event.target.value)} disabled={isPending} minLength={8} maxLength={128} className={inputClassName} autoComplete="new-password" /></label><label><span className={labelClassName}>Повторите пароль *</span><input type="password" value={draft.confirmPassword} onChange={(event) => update('confirmPassword', event.target.value)} disabled={isPending} minLength={8} maxLength={128} className={inputClassName} autoComplete="new-password" /></label></> : null}
            </div>
          </div>

          <div className={`${oneCPanelClassName} mt-4 rounded-sm p-4`}>
            <h3 className="mb-3 text-sm font-bold text-[#163a5f]">Роль и область доступа</h3>
            <div className="grid gap-4 md:grid-cols-2">
              <label><span className={labelClassName}>Роль *</span><select value={draft.roleCode} onChange={(event) => update('roleCode', event.target.value)} disabled={isPending || protectedAdmin} className={inputClassName}>{data.roles.map((role) => <option key={role.code} value={role.code}>{role.name}</option>)}</select></label>
              <label><span className={labelClassName}>Область доступа *</span><select value={draft.scopeType} onChange={(event) => update('scopeType', event.target.value as UserScopeType)} disabled={isPending || protectedAdmin} className={inputClassName}>{scopeOptions.map((scope) => <option key={scope.value} value={scope.value}>{scope.label}</option>)}</select></label>
              <label><span className={labelClassName}>Факультет{draft.scopeType === 'faculty' ? ' *' : ''}</span><select value={draft.facultyId} onChange={(event) => update('facultyId', event.target.value)} disabled={isPending || protectedAdmin} className={inputClassName}><option value="">Без факультета</option>{data.faculties.map((faculty) => <option key={faculty.id} value={faculty.id}>{faculty.name} ({faculty.id})</option>)}</select></label>
              {draft.scopeType !== 'university' && draft.scopeType !== 'faculty' ? <label><span className={labelClassName}>{draft.scopeType === 'timetable' ? 'ID расписания *' : 'ID пула аудиторий *'}</span><input type="number" min={1} step={1} value={draft.scopeId} onChange={(event) => update('scopeId', event.target.value)} disabled={isPending || protectedAdmin} className={inputClassName} /></label> : null}
            </div>
            {user && user.assignments.length > 1 ? <p className="mt-3 text-xs text-amber-700">Сейчас у пользователя несколько назначений. Сохранение заменит их одной выбранной ролью и областью доступа.</p> : null}
          </div>

          {!creating && !protectedAdmin ? <div className={`${oneCPanelClassName} mt-4 rounded-sm p-4`}>
            <div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="text-sm font-bold text-[#163a5f]">Пароль</h3><p className="mt-1 text-xs text-[#64748b]">Установите новый временный пароль и передайте его пользователю.</p></div><button type="button" onClick={() => { setShowPasswordReset((value) => !value); setResetMessage('') }} disabled={isPending} className={oneCSecondaryButtonClassName}><LockKeyhole size={15} aria-hidden="true" /> Сбросить пароль</button></div>
            {showPasswordReset ? <div className="mt-4 grid gap-3 border-t border-[#d7dee8] pt-4 md:grid-cols-[1fr_1fr_auto] md:items-end"><label><span className={labelClassName}>Новый временный пароль</span><input type="password" value={resetPassword} onChange={(event) => setResetPassword(event.target.value)} disabled={isPending} minLength={8} maxLength={128} className={inputClassName} autoComplete="new-password" /></label><label><span className={labelClassName}>Повторите пароль</span><input type="password" value={resetConfirmation} onChange={(event) => setResetConfirmation(event.target.value)} disabled={isPending} minLength={8} maxLength={128} className={inputClassName} autoComplete="new-password" /></label><button type="button" onClick={submitReset} disabled={isPending} className={oneCPrimaryButtonClassName}>Установить</button>{resetMessage ? <p className="text-sm text-red-700 md:col-span-3">{resetMessage}</p> : null}</div> : null}
          </div> : null}
        </div>

        <div className={`${oneCFooterClassName} flex flex-wrap items-center justify-between gap-3 p-4`}>
          <div className="flex gap-2">{!creating && !protectedAdmin ? <><button type="button" onClick={onRequestDelete} disabled={isPending} className="h-10 rounded-sm border border-red-300 bg-white px-4 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50">Удалить</button><button type="button" onClick={onToggleActive} disabled={isPending} className="h-10 rounded-sm border border-[#aeb8c4] bg-white px-4 text-sm font-semibold text-[#334155] hover:bg-[#f1f5f9] disabled:opacity-50">{user?.isActive ? 'Заблокировать' : 'Разблокировать'}</button></> : null}</div>
          <div className="flex gap-2"><button type="button" onClick={onClose} disabled={isPending} className={oneCSecondaryButtonClassName}>Закрыть</button>{!protectedAdmin ? <button type="button" onClick={onSave} disabled={isPending} className={oneCPrimaryButtonClassName}>{isPending ? 'Сохранение...' : 'Сохранить'}</button> : null}</div>
        </div>
        <ResizeHandles onResizeMouseDown={handleResizeMouseDown} />
      </section>
    </div>
  )
}

export default function UsersAdminClient({ initialData }: { initialData: UserAdministrationData }) {
  const [data, setData] = useState(initialData)
  const [draft, setDraft] = useState<UserDraft | null>(null)
  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState('all')
  const [facultyFilter, setFacultyFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const [deleteCandidate, setDeleteCandidate] = useState<AdminUserRecord | null>(null)
  const [sortKey, setSortKey] = useState<UserSortKey>('user')
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc')
  const [pageIndex, setPageIndex] = useState(0)
  const [pageSize, setPageSize] = useState(10)
  const [isPending, startTransition] = useTransition()

  const allFilteredUsers = useMemo(() => {
    const query = search.trim().toLocaleLowerCase('ru-RU')
    return data.users.filter((user) => {
      if (query && ![user.login, user.displayName, user.email, user.facultyName].some((value) => value.toLocaleLowerCase('ru-RU').includes(query))) return false
      if (roleFilter !== 'all' && !user.assignments.some((assignment) => assignment.roleCode === roleFilter)) return false
      if (facultyFilter !== 'all' && user.facultyId !== Number(facultyFilter)) return false
      if (statusFilter === 'active' && !user.isActive) return false
      if (statusFilter === 'blocked' && user.isActive) return false
      return true
    })
  }, [data.users, facultyFilter, roleFilter, search, statusFilter])

  const sortedUsers = useMemo(() => {
    const direction = sortDirection === 'asc' ? 1 : -1
    const text = (value: string | null | undefined) => (value ?? '').toLocaleLowerCase('ru-RU')
    return [...allFilteredUsers].sort((left, right) => {
      let result = 0
      if (sortKey === 'user') result = text(left.displayName).localeCompare(text(right.displayName), 'ru') || text(left.login).localeCompare(text(right.login), 'ru')
      if (sortKey === 'role') result = text(primaryAssignment(left)?.roleName).localeCompare(text(primaryAssignment(right)?.roleName), 'ru')
      if (sortKey === 'faculty') result = text(left.facultyName).localeCompare(text(right.facultyName), 'ru')
      if (sortKey === 'scope') result = text(primaryAssignment(left)?.scopeType).localeCompare(text(primaryAssignment(right)?.scopeType), 'ru')
      if (sortKey === 'status') result = Number(left.isActive) - Number(right.isActive)
      return (result || left.id - right.id) * direction
    })
  }, [allFilteredUsers, sortDirection, sortKey])

  const pageCount = Math.max(1, Math.ceil(sortedUsers.length / pageSize))
  const safePageIndex = Math.min(pageIndex, pageCount - 1)
  const pagedUsers = sortedUsers.slice(safePageIndex * pageSize, (safePageIndex + 1) * pageSize)
  const filteredUsers = pagedUsers
  const setSort = (nextKey: UserSortKey) => {
    if (nextKey === sortKey) setSortDirection((value) => value === 'asc' ? 'desc' : 'asc')
    else { setSortKey(nextKey); setSortDirection('asc') }
    setPageIndex(0)
  }
  const sortMark = (key: UserSortKey) => sortKey === key ? (sortDirection === 'asc' ? '↑' : '↓') : '↕'
  const sortButton = (key: UserSortKey, label: string) => <button type="button" onClick={() => setSort(key)} className="flex w-full items-center gap-1 text-left text-xs font-bold uppercase tracking-wide text-[#475569] hover:text-[#0b2b50]" aria-label={`Сортировать по колонке ${label}`}><span>{label}</span><span className="text-[11px] text-[#94a3b8]">{sortMark(key)}</span></button>

  const applyResult = (result: Awaited<ReturnType<typeof saveUserAction>>, closeOnSuccess = false) => {
    setMessage({ ok: result.success, text: result.message })
    if (!result.success) return
    setData(result.data)
    if (closeOnSuccess) setDraft(null)
    else if (draft?.id != null) {
      const refreshed = result.data.users.find((user) => user.id === draft.id)
      if (refreshed) setDraft(editDraft(refreshed))
    }
  }

  const save = () => {
    if (!draft || isPending) return
    if (draft.password !== draft.confirmPassword) return setMessage({ ok: false, text: 'Пароли не совпадают.' })
    const payload: SaveAdminUserInput = { id: draft.id, login: draft.login, displayName: draft.displayName, email: draft.email, phone: draft.phone, password: draft.password, roleCode: draft.roleCode, scopeType: draft.scopeType, scopeId: draft.scopeId ? Number(draft.scopeId) : null, facultyId: draft.facultyId ? Number(draft.facultyId) : null }
    startTransition(async () => applyResult(await saveUserAction(payload), true))
  }

  const toggleActive = () => {
    if (!draft?.id || isPending) return
    const user = data.users.find((item) => item.id === draft.id)
    if (user) startTransition(async () => applyResult(await setUserActiveAction(user.id, !user.isActive)))
  }
  const resetPassword = (password: string) => { if (draft?.id && !isPending) startTransition(async () => applyResult(await resetUserPasswordAction(draft.id!, password))) }
  const remove = () => {
    if (!deleteCandidate || isPending) return
    startTransition(async () => { const result = await deleteUserAction(deleteCandidate.id); applyResult(result, true); if (result.success) setDeleteCandidate(null) })
  }

  return (
    <section>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-4"><div><h1 className="text-2xl font-bold text-[#020817]">Пользователи</h1><p className="mt-1 text-sm text-[#64748b]">Учётные записи, роли, факультеты и доступ к системе.</p></div><button type="button" onClick={() => { setDraft(createDraft(data)); setMessage(null) }} className="inline-flex h-10 items-center gap-2 rounded-md bg-[#3b7fb3] px-4 text-sm font-semibold text-white shadow-sm hover:bg-[#326f9d]"><Plus size={17} aria-hidden="true" /> Новый пользователь</button></div>
      <div className="mb-4 grid gap-3 rounded-lg border border-[#dbe3ec] bg-white p-4 shadow-sm md:grid-cols-[minmax(240px,1fr)_220px_260px_170px]">
        <label className="relative"><span className="sr-only">Поиск пользователей</span><Search size={16} className="pointer-events-none absolute left-3 top-3 text-[#64748b]" aria-hidden="true" /><input value={search} onChange={(event) => setSearch(event.target.value)} className={`${inputClassName} pl-9`} placeholder="Логин, ФИО, email или факультет" /></label>
        <label><span className="sr-only">Фильтр по роли</span><select value={roleFilter} onChange={(event) => setRoleFilter(event.target.value)} className={inputClassName}><option value="all">Все роли</option>{data.roles.map((role) => <option key={role.code} value={role.code}>{role.name}</option>)}</select></label>
        <label><span className="sr-only">Фильтр по факультету</span><select value={facultyFilter} onChange={(event) => setFacultyFilter(event.target.value)} className={inputClassName}><option value="all">Все факультеты</option>{data.faculties.map((faculty) => <option key={faculty.id} value={faculty.id}>{faculty.name}</option>)}</select></label>
        <label><span className="sr-only">Фильтр по состоянию</span><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className={inputClassName}><option value="all">Все состояния</option><option value="active">Активные</option><option value="blocked">Заблокированные</option></select></label>
      </div>
      <div className="overflow-hidden rounded-lg border border-[#e2e8f0] bg-white shadow-[0_1px_3px_rgba(15,23,42,0.12),0_1px_2px_rgba(15,23,42,0.06)]">
        <div className="overflow-x-auto"><table className="w-full min-w-[760px] border-collapse text-left text-sm"><thead className="bg-[#f1f3f5] text-xs uppercase tracking-wide text-[#475569]"><tr><th className="px-4 py-3">{sortButton('user', 'Пользователь')}</th><th className="px-4 py-3">{sortButton('role', 'Роль')}</th><th className="px-4 py-3">{sortButton('faculty', 'Факультет')}</th><th className="px-4 py-3">{sortButton('scope', 'Область')}</th><th className="px-4 py-3">{sortButton('status', 'Состояние')}</th></tr></thead><tbody>{filteredUsers.map((user) => { const assignment = primaryAssignment(user); const openUser = () => { setDraft(editDraft(user)); setMessage(null) }; return <tr key={user.id} tabIndex={0} role="button" aria-label={`Открыть пользователя ${user.displayName}`} onClick={openUser} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); openUser() } }} className="cursor-pointer border-t border-[#e8edf2] hover:bg-[#fafcff] focus:bg-[#f4f9fd] focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#3b7fb3]"><td className="px-4 py-3"><div className="flex items-center gap-3"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#eaf3fa] text-[#2f6f9f]"><UserRound size={17} aria-hidden="true" /></span><span><span className="block font-semibold text-[#0b2b50]">{user.displayName}</span><span className="block text-xs text-[#64748b]">{user.login}{user.email ? ` · ${user.email}` : ''}</span></span></div></td><td className="px-4 py-3 text-[#334155]">{user.assignments.length ? user.assignments.map((item) => item.roleName).join(', ') : 'Не назначена'}</td><td className="px-4 py-3 text-[#334155]">{user.facultyName || 'Весь университет'}</td><td className="px-4 py-3 text-[#64748b]">{assignment ? scopeOptions.find((scope) => scope.value === assignment.scopeType)?.label ?? assignment.scopeType : '—'}{assignment?.scopeId != null ? ` · ${assignment.scopeId}` : ''}</td><td className="px-4 py-3"><span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${user.isActive ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>{user.isProtectedAdmin ? <ShieldCheck size={13} aria-hidden="true" /> : null}{user.isActive ? 'Активен' : 'Заблокирован'}</span></td></tr> })}</tbody></table>{filteredUsers.length === 0 ? <div className="px-4 py-12 text-center text-sm text-[#64748b]">По выбранным фильтрам пользователи не найдены.</div> : null}</div>
      </div>
      <div className="mt-3 rounded-lg border border-[#e2e8f0] bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.12),0_1px_2px_rgba(15,23,42,0.06)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-[#64748b]">Найдено: {allFilteredUsers.length} · Всего: {data.users.length}</span>
            <button type="button" onClick={() => setPageIndex(0)} disabled={safePageIndex === 0} className="cursor-pointer rounded-md bg-[#3b7fb3] px-3 py-1.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#326f9d] disabled:cursor-not-allowed disabled:bg-[#cbd5e1]">{'<<'}</button>
            <button type="button" onClick={() => setPageIndex((value) => Math.max(0, value - 1))} disabled={safePageIndex === 0} className="cursor-pointer rounded-md bg-[#3b7fb3] px-3 py-1.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#326f9d] disabled:cursor-not-allowed disabled:bg-[#cbd5e1]">Назад</button>
            <span className="text-sm text-[#020817]">Страница {safePageIndex + 1} из {pageCount}</span>
            <button type="button" onClick={() => setPageIndex((value) => Math.min(pageCount - 1, value + 1))} disabled={safePageIndex >= pageCount - 1} className="cursor-pointer rounded-md bg-[#3b7fb3] px-3 py-1.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#326f9d] disabled:cursor-not-allowed disabled:bg-[#cbd5e1]">Далее</button>
            <button type="button" onClick={() => setPageIndex(pageCount - 1)} disabled={safePageIndex >= pageCount - 1} className="cursor-pointer rounded-md bg-[#3b7fb3] px-3 py-1.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#326f9d] disabled:cursor-not-allowed disabled:bg-[#cbd5e1]">{'>>'}</button>
          </div>
          <label className="flex items-center gap-2 text-sm text-[#020817]">Показать:<select value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPageIndex(0) }} className="h-9 rounded-md border border-[#cbd5e1] bg-white px-2 text-sm text-[#020817] shadow-sm focus:border-[#3b82b6] focus:outline-none focus:ring-2 focus:ring-[#3b82b6]/25">{[5, 6, 7, 8, 9, 10, 20, 30, 40, 50].map((size) => <option key={size} value={size}>{size}</option>)}</select> записей</label>
        </div>
      </div>
      <UserEditorDialog draft={draft} data={data} isPending={isPending} message={message} onChange={(next) => { setDraft(next); setMessage(null) }} onClose={() => { if (!isPending) setDraft(null) }} onSave={save} onToggleActive={toggleActive} onResetPassword={resetPassword} onRequestDelete={() => { const user = draft?.id ? data.users.find((item) => item.id === draft.id) : null; if (user) setDeleteCandidate(user) }} />
      <Alert isOpen={Boolean(deleteCandidate)} title="Удалить пользователя?" message={`Учётная запись «${deleteCandidate?.login ?? ''}» и её назначения ролей будут удалены без возможности восстановления.`} confirmText="Удалить" type="danger" isPending={isPending} onConfirm={remove} onCancel={() => { if (!isPending) setDeleteCandidate(null) }} />
    </section>
  )
}
