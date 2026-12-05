import { redirect } from 'next/navigation'
import { Suspense } from 'react'
import {
  BadgeCheck,
  Building2,
  Mail,
  Phone,
  Save,
  ShieldCheck,
  UserRound
} from 'lucide-react'

import AppShell from '@/components/AppShell'
import { ensureUserProfile } from '@/lib/auth/profile'
import { getSessionFromCookies } from '@/lib/auth/session'
import { getCurrentActorRoleSummary, getCurrentSectionPermissions } from '@/lib/auth/authorization'
import { saveProfileAction } from './actions'
import LogoutForm from './LogoutForm'
import ProfileAvatar from './ProfileAvatar'
import ProfileCacheSync from './ProfileCacheSync'
import ChangePasswordForm from './ChangePasswordForm'

function initialsFromLogin(login: string): string {
  const trimmed = login.trim()
  return trimmed ? trimmed.slice(0, 1).toUpperCase() : 'П'
}

async function ProfileContent() {
  const session = await getSessionFromCookies()

  if (!session) {
    redirect('/login?next=/profile')
  }

  const displayName = session.displayName || session.unionName || session.login
  const [userProfile, roleSummary, sectionPermissions] = await Promise.all([
    ensureUserProfile(session.login),
    getCurrentActorRoleSummary(),
    getCurrentSectionPermissions()
  ])
  const profileDisplayName = userProfile.fio || displayName
  const roleLabel = roleSummary.primaryRoleLabel
  const headerRoleLabel = roleSummary.primaryRoleLabel
  const facultyId = session.facultyId ?? session.nfirm
  const facultyLabel = typeof facultyId === 'number' && facultyId > 0
    ? `Факультет ID: ${facultyId}`
    : 'Не привязан'

  return (
    <AppShell mainClassName="px-6 py-10">
      <ProfileCacheSync profile={{
        authenticated: true,
        login: session.login,
        displayName: profileDisplayName,
        roleLabel: headerRoleLabel,
        avatarSrc: userProfile.avatarSrc,
        sectionPermissions,
        canSelectAnyFaculty: roleSummary.canSelectAnyFaculty
      }} />
      <section className="mb-8">
        <h2 className="text-4xl font-bold leading-tight text-[#0b2b50]">Профиль пользователя</h2>
      </section>

      <div className="grid gap-6 xl:grid-cols-[360px_1fr]">
        <aside className="rounded-lg border border-[var(--app-border)] bg-white/92 p-6 shadow-[var(--app-shadow-lg)]">
          <div className="flex flex-col items-center text-center">
            <ProfileAvatar initials={initialsFromLogin(profileDisplayName)} avatarSrc={userProfile.avatarSrc} />
            <h3 className="mt-5 text-2xl font-bold leading-8 text-[#0b2b50]">{profileDisplayName}</h3>
            <p className="mt-1 text-sm font-medium leading-5 text-[#667a96]">{roleLabel}</p>
          </div>

          <div className="mt-6 rounded-lg border border-[#edf0f4] bg-[#fffaf0] px-4 py-3">
            <div className="text-xs font-semibold uppercase tracking-[0.12em] text-[#8a7751]">Логин</div>
            <div className="mt-1 break-all text-sm font-bold text-[#0b2b50]">{session.login}</div>
          </div>

          <ChangePasswordForm login={session.login} />

          <LogoutForm />
        </aside>

        <div className="space-y-6">
          <section className="rounded-lg border border-[var(--app-border)] bg-white/92 p-6 shadow-[var(--app-shadow-lg)]" aria-labelledby="profile-main-title">
            <div className="mb-5 flex items-center gap-3">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-md bg-[var(--app-gold-soft)] text-[#a06c00]">
                <UserRound aria-hidden="true" size={23} strokeWidth={1.8} />
              </span>
              <h3 id="profile-main-title" className="text-xl font-bold leading-7 text-[#0b2b50]">Основные данные</h3>
            </div>

            <form action={saveProfileAction} className="space-y-5">
              <div className="grid gap-4 md:grid-cols-2">
                <label className="block">
                  <span className="mb-2 flex items-center gap-2 text-sm font-semibold leading-5 text-[#667a96]">
                    <UserRound aria-hidden="true" size={17} strokeWidth={1.8} />
                    ФИО
                  </span>
                  <input name="fio" defaultValue={userProfile.fio} maxLength={32} className="h-11 w-full rounded-md border border-[#d7dee8] bg-white px-3 text-sm font-semibold text-[#0b2b50] shadow-sm outline-none transition-colors focus:border-[#3b7fb3] focus:ring-2 focus:ring-[#3b7fb3]/20" />
                </label>

                <label className="block">
                  <span className="mb-2 flex items-center gap-2 text-sm font-semibold leading-5 text-[#667a96]">
                    <Phone aria-hidden="true" size={17} strokeWidth={1.8} />
                    Телефон
                  </span>
                  <input name="phone" defaultValue={userProfile.phone} maxLength={32} className="h-11 w-full rounded-md border border-[#d7dee8] bg-white px-3 text-sm font-semibold text-[#0b2b50] shadow-sm outline-none transition-colors focus:border-[#3b7fb3] focus:ring-2 focus:ring-[#3b7fb3]/20" />
                </label>

                <label className="block md:col-span-2">
                  <span className="mb-2 flex items-center gap-2 text-sm font-semibold leading-5 text-[#667a96]">
                    <Mail aria-hidden="true" size={17} strokeWidth={1.8} />
                    Email
                  </span>
                  <input name="email" type="email" defaultValue={userProfile.email} maxLength={255} className="h-11 w-full rounded-md border border-[#d7dee8] bg-white px-3 text-sm font-semibold text-[#0b2b50] shadow-sm outline-none transition-colors focus:border-[#3b7fb3] focus:ring-2 focus:ring-[#3b7fb3]/20" />
                </label>
              </div>

              <div className="grid gap-3 md:grid-cols-3">
                <div className="rounded-lg border border-[#edf0f4] bg-white px-5 py-4 shadow-sm">
                  <div className="mb-2 flex items-center gap-2 text-sm font-semibold leading-5 text-[#667a96]">
                    <ShieldCheck aria-hidden="true" size={17} strokeWidth={1.8} />
                    Роль
                  </div>
                  <div className="break-words text-sm font-bold leading-6 text-[#0b2b50]">{roleLabel}</div>
                </div>
                <div className="rounded-lg border border-[#edf0f4] bg-white px-5 py-4 shadow-sm">
                  <div className="mb-2 flex items-center gap-2 text-sm font-semibold leading-5 text-[#667a96]">
                    <Building2 aria-hidden="true" size={17} strokeWidth={1.8} />
                    Подразделение
                  </div>
                  <div className="break-words text-sm font-bold leading-6 text-[#0b2b50]">Локальная учётная запись</div>
                </div>
                <div className="rounded-lg border border-[#edf0f4] bg-white px-5 py-4 shadow-sm">
                  <div className="mb-2 flex items-center gap-2 text-sm font-semibold leading-5 text-[#667a96]">
                    <BadgeCheck aria-hidden="true" size={17} strokeWidth={1.8} />
                    Факультет
                  </div>
                  <div className="break-words text-sm font-bold leading-6 text-[#0b2b50]">{facultyLabel}</div>
                </div>
              </div>

              <button type="submit" className="app-focus-ring inline-flex h-11 items-center justify-center gap-2 rounded-md bg-[#0b2b50] px-5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#061f3a]">
                <Save aria-hidden="true" size={18} />
                Сохранить изменения
              </button>
            </form>
          </section>

        </div>
      </div>
    </AppShell>
  )
}

export default function ProfilePage() {
  return (
    <Suspense fallback={(
      <AppShell mainClassName="px-6 py-10">
        <div className="rounded-lg border border-[var(--app-border)] bg-white/92 p-6 text-sm font-semibold text-[#667a96] shadow-[var(--app-shadow-lg)]">
          Загрузка профиля...
        </div>
      </AppShell>
    )}>
      <ProfileContent />
    </Suspense>
  )
}
