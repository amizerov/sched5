import { NextResponse } from 'next/server'

import { getUserProfileByLogin } from '@/lib/auth/profile'
import { getSessionFromCookies } from '@/lib/auth/session'

export async function GET() {
  const session = await getSessionFromCookies()
  if (!session) {
    return NextResponse.json({ authenticated: false }, { status: 401 })
  }

  const profile = await getUserProfileByLogin(session.login)
  const displayName = profile?.fio || session.unionName || session.login

  return NextResponse.json({
    authenticated: true,
    login: session.login,
    displayName,
    roleLabel: session.login === 'admin' ? 'Администратор' : 'Личный кабинет',
    avatarSrc: profile?.avatarSrc ?? null
  })
}