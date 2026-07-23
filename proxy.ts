import { NextRequest, NextResponse } from 'next/server'
import { verifySession, SESSION_COOKIE_NAME } from '@/lib/auth/session'

const publicRoutes = ['/login', '/forgot-password', '/reset-password', '/help/roadmap']
const publicRoutePrefixes = ['/docs']

const redirectIfAuthedRoutes = ['/login', '/forgot-password']

function isPublicRoute(pathname: string) {
  return publicRoutes.includes(pathname) || publicRoutePrefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))
}

export async function proxy(req: NextRequest) {
  const { pathname, searchParams } = req.nextUrl

  if (isPublicRoute(pathname)) {
    return NextResponse.next()
  }

  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value
  const session = await verifySession(token)

  const authenticated = Boolean(session?.userId)

  // Admin area protection (optimistic check from cookie only).
  if (pathname.startsWith('/admin')) {
    if (!authenticated) {
      const url = new URL('/login', req.nextUrl)
      url.searchParams.set('next', pathname)
      return NextResponse.redirect(url)
    }
    if (session?.login !== 'admin') {
      return NextResponse.redirect(new URL('/schedule', req.nextUrl))
    }
  }

  // If already authenticated, keep /login and /forgot-password unused.
  if (authenticated && redirectIfAuthedRoutes.includes(pathname)) {
    return NextResponse.redirect(new URL('/', req.nextUrl))
  }

  // If not authenticated, block everything except public routes.
  if (!authenticated) {
    const url = new URL('/login', req.nextUrl)

    // Preserve the original destination.
    const next = pathname + (searchParams.size ? `?${searchParams.toString()}` : '')
    url.searchParams.set('next', next)

    return NextResponse.redirect(url)
  }

  return NextResponse.next()
}

export const config = {
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico|.*\\..*).*)'],
}
