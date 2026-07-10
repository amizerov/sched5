'use client'

import { LogOut } from 'lucide-react'

import { logoutAction } from '@/lib/auth/actions'
import { clearHeaderProfileCache } from '@/lib/headerProfileCache'

export default function LogoutForm() {
  return (
    <form action={logoutAction} onSubmit={clearHeaderProfileCache} className="mt-6">
      <button type="submit" className="app-focus-ring inline-flex h-11 w-full items-center justify-center gap-2 rounded-md bg-[#0b2b50] px-4 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#061f3a]">
        <LogOut aria-hidden="true" size={18} />
        Выйти из системы
      </button>
    </form>
  )
}
