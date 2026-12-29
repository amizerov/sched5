'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

export type NotificationType = 'success' | 'error' | 'warning' | 'info'

interface InfoCloudProps {
  isVisible: boolean
  message: string
  type?: NotificationType
  onClose: () => void
  autoClose?: boolean
  autoCloseDelay?: number
}

function NotificationPortal({ children }: { children: ReactNode }) {
  const [target, setTarget] = useState<HTMLElement | null>(null)

  useEffect(() => {
    setTarget(document.body)
  }, [])

  return target ? createPortal(children, target) : null
}

const getNotificationStyles = (type: NotificationType) => {
  switch (type) {
    case 'success':
      return {
        container: 'bg-emerald-50 border-emerald-200',
        text: 'text-emerald-800',
        icon: '✓',
        iconClass: 'border-emerald-300 bg-emerald-100 text-emerald-700',
        close: 'text-emerald-500 hover:bg-emerald-100 hover:text-emerald-800',
        tail: 'bg-emerald-50 border-emerald-200'
      }
    case 'error':
      return {
        container: 'bg-red-50 border-red-200',
        text: 'text-red-800',
        icon: '!',
        iconClass: 'border-red-300 bg-red-100 text-red-700',
        close: 'text-red-500 hover:bg-red-100 hover:text-red-800',
        tail: 'bg-red-50 border-red-200'
      }
    case 'warning':
      return {
        container: 'bg-amber-100 border-amber-500',
        text: 'text-amber-950',
        icon: '!',
        iconClass: 'border-amber-600 bg-amber-300 text-amber-950',
        close: 'text-amber-800 hover:bg-amber-200',
        tail: 'bg-amber-100 border-amber-500'
      }
    case 'info':
    default:
      return {
        container: 'bg-blue-50 border-blue-200',
        text: 'text-blue-800',
        icon: 'i',
        iconClass: 'border-blue-300 bg-blue-100 text-blue-700',
        close: 'text-blue-500 hover:bg-blue-100 hover:text-blue-800',
        tail: 'bg-blue-50 border-blue-200'
      }
  }
}

export default function InfoCloud({
  isVisible,
  message,
  type = 'info',
  onClose,
  autoClose = true,
  autoCloseDelay = 5000
}: InfoCloudProps) {
  const styles = getNotificationStyles(type)
  const shouldAutoClose = autoClose && type !== 'error'

  useEffect(() => {
    if (!isVisible || !shouldAutoClose) return

    const timer = window.setTimeout(onClose, autoCloseDelay)
    return () => window.clearTimeout(timer)
  }, [isVisible, shouldAutoClose, autoCloseDelay, onClose])

  if (!isVisible || !message) return null

  return (
    <NotificationPortal>
    <div className={`pointer-events-none fixed right-4 top-4 w-[min(420px,calc(100vw-2rem))] ${type === 'warning' ? 'z-[9999]' : 'z-[10000]'}`}>
      <div
        role={type === 'error' || type === 'warning' ? 'alert' : 'status'}
        className={`pointer-events-auto relative rounded-xl border-2 px-4 py-3 pr-11 shadow-xl ${styles.container}`}
      >
        <div className="flex items-start gap-3">
          <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-sm font-bold ${styles.iconClass}`} aria-hidden="true">
            {styles.icon}
          </span>
          <p className={`min-w-0 whitespace-pre-wrap break-words text-sm font-medium leading-5 ${styles.text}`}>{message}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className={`absolute right-2 top-2 flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-xl leading-none transition-colors ${styles.close}`}
          aria-label="Закрыть уведомление"
          title="Закрыть"
        >
          ×
        </button>
        <div className={`absolute -bottom-2 right-7 h-4 w-4 rotate-45 border-b-2 border-r-2 ${styles.tail}`} aria-hidden="true" />
      </div>
    </div>
    </NotificationPortal>
  )
}

interface ErrorCloudProps {
  isVisible: boolean
  message: string
  onClose: () => void
  title?: string
  actions?: ReactNode
}

/** Постоянное сообщение об ошибке. Закрывается только явным нажатием на крестик. */
export function ErrorCloud({ isVisible, message, onClose, title = 'Ошибка', actions }: ErrorCloudProps) {
  if (!isVisible || !message) return null

  return (
    <NotificationPortal>
    <div className="pointer-events-none fixed right-4 top-4 z-[10000] w-[min(440px,calc(100vw-2rem))]">
      <div
        role="alert"
        aria-live="assertive"
        className="pointer-events-auto relative rounded-xl border-2 border-red-200 bg-red-50 px-4 py-3 pr-11 text-red-800 shadow-[0_14px_35px_rgba(127,29,29,0.22)]"
      >
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-red-300 bg-red-100 text-sm font-bold text-red-700" aria-hidden="true">!</span>
          <div className="min-w-0">
            <div className="text-sm font-semibold">{title}</div>
            <div className="mt-0.5 whitespace-pre-wrap break-words text-sm leading-5">{message}</div>
            {actions ? <div className="mt-3 flex flex-wrap gap-2">{actions}</div> : null}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="absolute right-2 top-2 flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-xl leading-none text-red-500 transition-colors hover:bg-red-100 hover:text-red-800"
          aria-label="Закрыть сообщение об ошибке"
          title="Закрыть"
        >
          ×
        </button>
        <div className="absolute -bottom-2 right-7 h-4 w-4 rotate-45 border-b-2 border-r-2 border-red-200 bg-red-50" aria-hidden="true" />
      </div>
    </div>
    </NotificationPortal>
  )
}

interface ValidationErrorCloudProps {
  isVisible: boolean
  errors: string[]
  onClose: () => void
}

export function ValidationErrorCloud({ isVisible, errors, onClose }: ValidationErrorCloudProps) {
  if (!isVisible || errors.length === 0) return null

  return (
    <ErrorCloud
      isVisible
      title="Необходимо исправить ошибки"
      message={errors.map((error) => `• ${error}`).join('\n')}
      onClose={onClose}
    />
  )
}

interface OperationMessageCloudProps {
  isVisible: boolean
  message: string
  onClose?: () => void
  variant?: 'success' | 'error'
  autoClose?: boolean
  autoCloseDelay?: number
}

/**
 * Единый облачный формат сообщений об операциях: успех — зелёный и закрывается
 * автоматически через пять секунд, ошибка — красная и закрывается вручную.
 */
export function OperationMessageCloud({
  isVisible,
  message,
  onClose,
  variant,
  autoClose = true,
  autoCloseDelay = 5000
}: OperationMessageCloudProps) {
  const isError = variant ? variant === 'error' : /ошиб|не удалось|исправьте/i.test(message)
  const close = onClose ?? (() => undefined)

  useEffect(() => {
    if (!isVisible || isError || !autoClose || !onClose) return

    const timer = window.setTimeout(onClose, autoCloseDelay)
    return () => window.clearTimeout(timer)
  }, [isVisible, isError, autoClose, autoCloseDelay, onClose])

  if (isError) {
    return <ErrorCloud isVisible={isVisible} message={message} onClose={close} />
  }

  return (
    <InfoCloud
      isVisible={isVisible}
      message={message}
      type="success"
      onClose={close}
      autoClose={autoClose}
      autoCloseDelay={autoCloseDelay}
    />
  )
}
