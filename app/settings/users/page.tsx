import { redirect } from 'next/navigation'
import { Suspense } from 'react'
import AppShell from '@/components/AppShell'
import { AuthorizationError } from '@/lib/auth/authorization'
import { getUserAdministrationData } from '@/lib/auth/user-administration'
import UsersAdminClient from './UsersAdminClient'

async function UsersContent() {
  try {
    const data = await getUserAdministrationData()
    return <UsersAdminClient initialData={data} />
  } catch (error) {
    if (error instanceof AuthorizationError) redirect('/settings/bell-schemes')
    throw error
  }
}

export default function SettingsUsersPage() {
  return (
    <AppShell width="wide" mainClassName="px-4 py-5">
      <Suspense fallback={<div className="rounded-lg border border-[#dbe3ec] bg-white p-6 text-sm text-[#64748b] shadow-sm">Загрузка пользователей...</div>}>
        <UsersContent />
      </Suspense>
    </AppShell>
  )
}
