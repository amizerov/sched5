'use client'

import {
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react'

export type ModalNoticeVariant = 'info' | 'warning' | 'error' | 'success'

export interface ModalNoticeOptions {
  title?: string
  message: ReactNode
  variant?: ModalNoticeVariant
  autoHideMs?: number | null
}

export interface ModalNoticeState extends ModalNoticeOptions {
  id: number
}

interface ModalNoticeProps {
  notice: ModalNoticeState | null
  onDismiss: () => void
  placementClassName?: string
}

const variantClasses: Record<
  ModalNoticeVariant,
  { container: string; arrow: string; close: string }
> = {
  info: {
    container: 'border-blue-300 bg-blue-50 text-blue-950',
    arrow: 'border-blue-300 bg-blue-50',
    close: 'text-blue-800 hover:bg-blue-100 hover:text-blue-950',
  },
  warning: {
    container: 'border-amber-300 bg-amber-50 text-amber-950',
    arrow: 'border-amber-300 bg-amber-50',
    close: 'text-amber-800 hover:bg-amber-100 hover:text-amber-950',
  },
  error: {
    container: 'border-red-300 bg-red-50 text-red-950',
    arrow: 'border-red-300 bg-red-50',
    close: 'text-red-800 hover:bg-red-100 hover:text-red-950',
  },
  success: {
    container: 'border-emerald-300 bg-emerald-50 text-emerald-950',
    arrow: 'border-emerald-300 bg-emerald-50',
    close: 'text-emerald-800 hover:bg-emerald-100 hover:text-emerald-950',
  },
}

/**
 * Единое всплывающее уведомление для окон-модалок.
 *
 * По умолчанию закрывается через 10 секунд. Передайте autoHideMs: null,
 * если сообщение должно оставаться до ручного закрытия.
 */
export function ModalNotice({
  notice,
  onDismiss,
  placementClassName = 'right-3 top-12',
}: ModalNoticeProps) {
  useEffect(() => {
    if (!notice || notice.autoHideMs === null) return

    const timeoutId = window.setTimeout(
      onDismiss,
      notice.autoHideMs ?? 10_000,
    )
    return () => window.clearTimeout(timeoutId)
  }, [notice, onDismiss])

  if (!notice) return null

  const variant = notice.variant ?? 'info'
  const classes = variantClasses[variant]
  const isError = variant === 'error'

  return (
    <div
      className={`absolute z-30 w-[min(430px,calc(100%-24px))] rounded-md border px-3 py-2.5 pr-9 text-xs leading-5 shadow-lg ${classes.container} ${placementClassName}`}
      role={isError ? 'alert' : 'status'}
      aria-live={isError ? 'assertive' : 'polite'}
    >
      <span
        aria-hidden="true"
        className={`absolute -top-1.5 right-10 h-3 w-3 rotate-45 border-l border-t ${classes.arrow}`}
      />
      {notice.title && (
        <div className="mb-0.5 font-semibold">{notice.title}</div>
      )}
      <div>{notice.message}</div>
      <button
        type="button"
        aria-label="Закрыть уведомление"
        onClick={onDismiss}
        className={`absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded text-base font-semibold leading-none ${classes.close}`}
      >
        ×
      </button>
    </div>
  )
}

export function useModalNotice() {
  const [notice, setNotice] = useState<ModalNoticeState | null>(null)
  const nextId = useRef(0)

  const showNotice = useCallback((options: ModalNoticeOptions) => {
    nextId.current += 1
    setNotice({
      ...options,
      id: nextId.current,
      variant: options.variant ?? 'info',
      autoHideMs: options.autoHideMs === undefined ? 10_000 : options.autoHideMs,
    })
  }, [])

  const dismissNotice = useCallback(() => setNotice(null), [])

  return {
    notice,
    showNotice,
    dismissNotice,
  }
}
