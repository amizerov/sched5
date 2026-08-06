'use client'

import { AlertCircle, RotateCw } from 'lucide-react'

export default function MaxStudentScheduleError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="max-status-page">
      <div className="max-status-card max-error-card">
        <div className="max-status-icon"><AlertCircle aria-hidden="true" size={32} /></div>
        <h1>Не удалось загрузить расписание</h1>
        <p>Проверьте подключение и попробуйте ещё раз.</p>
        <button type="button" onClick={reset}>
          <RotateCw aria-hidden="true" size={17} />
          Повторить
        </button>
      </div>
    </main>
  )
}
