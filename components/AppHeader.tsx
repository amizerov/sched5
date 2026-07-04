 'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { Bell, CircleHelp, Settings } from 'lucide-react'

type AppHeaderProps = {
  contentWidthClassName?: string
}

type HeaderProfile = {
  authenticated: boolean
  displayName: string
  roleLabel: string
  avatarSrc: string | null
}

function initialsFromName(value: string): string {
  const trimmed = value.trim()
  return trimmed ? trimmed.slice(0, 1).toUpperCase() : 'П'
}

export default function AppHeader({ contentWidthClassName = 'max-w-[1120px]' }: AppHeaderProps) {
  const [profile, setProfile] = useState<HeaderProfile | null>(null)
  const displayName = profile?.displayName || 'Профиль'
  const roleLabel = profile?.roleLabel || 'Личный кабинет'

  useEffect(() => {
    let cancelled = false

    fetch('/api/profile', { cache: 'no-store' })
      .then((response) => response.ok ? response.json() : null)
      .then((data: HeaderProfile | null) => {
        if (!cancelled) setProfile(data)
      })
      .catch(() => {
        if (!cancelled) setProfile(null)
      })

    return () => {
      cancelled = true
    }
  }, [])

  return (
    <header className="app-shell-header">
      <div className={`mx-auto flex h-[72px] w-full ${contentWidthClassName} items-center justify-between gap-4 px-6`}>
        <h1 className="min-w-0 text-lg font-bold leading-6 text-[#0b2b50] sm:text-xl">
          Система управления расписанием
        </h1>

        <div className="flex shrink-0 items-center gap-3">
          <div className="hidden items-center gap-2 sm:flex">
            <button type="button" className="app-topbar-icon-button" aria-label="Уведомления">
              <Bell aria-hidden="true" size={19} />
            </button>
            <button type="button" className="app-topbar-icon-button" aria-label="Помощь">
              <CircleHelp aria-hidden="true" size={19} />
            </button>
            <button type="button" className="app-topbar-icon-button" aria-label="Настройки">
              <Settings aria-hidden="true" size={19} />
            </button>
          </div>

          <Link href="/profile" className="app-user-button app-focus-ring" title="Открыть профиль">
              {profile?.avatarSrc ? (
                <img src={profile.avatarSrc} alt="Аватар пользователя" className="app-user-avatar object-cover" />
              ) : (
                <span className="app-user-avatar" aria-hidden="true">{initialsFromName(displayName)}</span>
              )}
              <span className="hidden text-left leading-4 md:block">
                <span className="block max-w-[160px] truncate text-sm font-bold text-[#0b2b50]">{displayName}</span>
                <span className="block text-xs font-medium text-[#64748b]">{roleLabel}</span>
              </span>
          </Link>
        </div>
      </div>
    </header>
  )
}
