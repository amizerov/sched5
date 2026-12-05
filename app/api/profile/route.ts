import { NextResponse } from 'next/server'

import { getUserProfileByLogin } from '@/lib/auth/profile'
import { getSessionFromCookies } from '@/lib/auth/session'
import { getCurrentActorRoleSummary, getCurrentSectionPermissions } from '@/lib/auth/authorization'

export async function GET() {
  const startedAt = performance.now()
  try {
    const sessionStartedAt = performance.now()
    const session = await getSessionFromCookies()
    if (process.env.NODE_ENV === 'development') {
      console.log(`[api/profile] session: ${(performance.now() - sessionStartedAt).toFixed(1)} ms`)
    }
    if (!session) {
      return NextResponse.json({ authenticated: false }, { status: 401 })
    }

    const profileStartedAt = performance.now()
    const [profile, roleSummary, sectionPermissions] = await Promise.all([
      getUserProfileByLogin(session.login),
      getCurrentActorRoleSummary(),
      getCurrentSectionPermissions()
    ])
    if (process.env.NODE_ENV === 'development') {
      console.log(`[api/profile] profile DB: ${(performance.now() - profileStartedAt).toFixed(1)} ms`)
    }
    const displayName = profile?.fio || session.displayName || session.unionName || session.login

    return NextResponse.json({
      authenticated: true,
      login: session.login,
      displayName,
      roleLabel: roleSummary.primaryRoleLabel,
      avatarSrc: profile?.avatarSrc ?? null,
      sectionPermissions,
      canSelectAnyFaculty: roleSummary.canSelectAnyFaculty
    })
  } finally {
    if (process.env.NODE_ENV === 'development') {
      console.log(`[api/profile] total: ${(performance.now() - startedAt).toFixed(1)} ms`)
    }
  }
}
