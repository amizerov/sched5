import Link from 'next/link'
import { redirect } from 'next/navigation'
import { AuthorizationError } from '@/lib/auth/authorization'
import { authorizeAdminUserCreation, getAssignableRoles } from '@/lib/auth/user-creation'
import UserCreateForm from './UserCreateForm'

export default async function AdminUsersPage() {
  try {
    await authorizeAdminUserCreation()
  } catch (error) {
    if (error instanceof AuthorizationError) redirect('/schedule')
    throw error
  }

  const roles = await getAssignableRoles()

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 md:px-8">
      <div className="mx-auto max-w-4xl">
        <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-blue-700">Администрирование</p>
            <h1 className="mt-1 text-3xl font-bold tracking-tight text-gray-950">Создание пользователя</h1>
            <p className="mt-2 max-w-2xl text-sm text-gray-600">
              Учётная запись создаётся в msu_sched и сразу получает одну роль в выбранной области доступа.
            </p>
          </div>
          <div className="flex gap-3 text-sm">
            <Link href="/admin/reset" className="font-medium text-blue-700 hover:text-blue-900">Сброс пароля</Link>
            <Link href="/help/user-guide/user-administration" className="font-medium text-blue-700 hover:text-blue-900">Справка</Link>
          </div>
        </div>

        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm md:p-8">
          <UserCreateForm roles={roles} />
        </section>
      </div>
    </main>
  )
}
