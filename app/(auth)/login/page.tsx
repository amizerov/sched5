import LoginClient from './LoginClient'

function safeNextPath(value: unknown): string {
  if (typeof value !== 'string') return '/'
  const trimmed = value.trim()
  if (!trimmed.startsWith('/')) return '/'
  if (trimmed.startsWith('//')) return '/'
  return trimmed
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams?:
    | Record<string, string | string[] | undefined>
    | Promise<Record<string, string | string[] | undefined>>
}) {
  const sp = await Promise.resolve(searchParams)
  const nextRaw = sp?.next
  const nextValue = Array.isArray(nextRaw) ? nextRaw[0] : nextRaw
  const nextPath = safeNextPath(nextValue)
  return <LoginClient nextPath={nextPath} />
}
