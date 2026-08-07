'use client'

import { useState } from 'react'
import { Phone, ShieldCheck } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useMaxBridge } from '@/components/max/MaxBridgeProvider'
import { loginMaxStudentContact, loginMaxStudentDevelopment } from './actions'

export default function StudentLoginClient({ development }: { development: boolean }) {
  const bridge = useMaxBridge()
  const router = useRouter()
  const [phone, setPhone] = useState('')
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState('')

  const complete = (result: { success: boolean; message?: string; diagnosticId?: string; reason?: string }) => {
    if (result.success) {
      router.refresh()
      return
    }

    const diagnostic = result.diagnosticId ? ` Код диагностики: ${result.diagnosticId}.` : ''
    const reason = result.reason ? ` (${result.reason})` : ''
    console.debug('MAX login failed', { message: result.message, reason, diagnosticId: result.diagnosticId })
    setMessage(`${result.message || 'Не удалось выполнить вход.'}${reason}${diagnostic}`)
  }

  const requestMaxContact = async () => {
    if (!bridge) return
    setPending(true)
    setMessage('')
    try {
      const contact = await bridge.requestContact()
      complete(await loginMaxStudentContact({
        initData: bridge.getInitData(),
        contact,
        client: { platform: bridge.platform, version: bridge.version }
      }))
    } catch {
      setMessage('Номер не был передан. Разрешите доступ к контакту и попробуйте снова.')
    } finally {
      setPending(false)
    }
  }

  const submitDevelopmentPhone = async (event: React.FormEvent) => {
    event.preventDefault()
    setPending(true)
    setMessage('')
    try {
      complete(await loginMaxStudentDevelopment(phone))
    } catch {
      setMessage('Не удалось проверить номер. Попробуйте ещё раз.')
    } finally {
      setPending(false)
    }
  }

  return (
    <main className="max-login-page">
      <section className="max-login-card">
        <div className="max-login-mark"><Phone aria-hidden="true" size={26} /></div>
        <p className="max-login-eyebrow">МГУ · АИС «Расписание»</p>
        <h1>Расписание студента</h1>
        <p className="max-login-lead">Войдите по номеру телефона, указанному в данных студента.</p>

        {bridge ? (
          <button className="max-login-primary" type="button" disabled={pending} onClick={requestMaxContact}>
            <ShieldCheck aria-hidden="true" size={19} />
            {pending ? 'Проверяем…' : 'Продолжить через MAX'}
          </button>
        ) : null}

        {development ? (
          <form className="max-dev-login" onSubmit={submitDevelopmentPhone}>
            <div className="max-login-divider"><span>Локальная разработка</span></div>
            <label htmlFor="max-student-phone">Номер телефона</label>
            <input
              id="max-student-phone"
              name="phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder="+7 999 123-45-67"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              disabled={pending}
              required
            />
            <button className="max-login-secondary" type="submit" disabled={pending}>
              {pending ? 'Проверяем…' : 'Войти по номеру'}
            </button>
            <small>Ручной ввод отключён в production. Код из SMS на этом этапе не отправляется.</small>
          </form>
        ) : null}

        {message ? <p className="max-login-error" role="alert">{message}</p> : null}
      </section>
    </main>
  )
}
