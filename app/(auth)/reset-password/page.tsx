import ResetPasswordClient from './ResetPasswordClient'

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams?:
    | Record<string, string | string[] | undefined>
    | Promise<Record<string, string | string[] | undefined>>
}) {
  const sp = await Promise.resolve(searchParams)
  const tokenRaw = sp?.token
  const token = Array.isArray(tokenRaw) ? tokenRaw[0] : tokenRaw

  return <ResetPasswordClient token={typeof token === 'string' ? token : ''} />
}
