'use client'

import { useEffect } from 'react'

export type NotificationType = 'success' | 'error' | 'info'

interface InfoCloudProps {
  isVisible: boolean
  message: string
  type?: NotificationType
  onClose: () => void
  autoClose?: boolean
  autoCloseDelay?: number
}

const getNotificationStyles = (type: NotificationType) => {
  switch (type) {
    case 'success':
      return {
        container: 'bg-green-50 border-green-200',
        text: 'text-green-800',
        icon: '✅',
        tail: 'bg-green-50 border-green-200'
      }
    case 'error':
      return {
        container: 'bg-red-50 border-red-200',
        text: 'text-red-800',
        icon: '❌',
        tail: 'bg-red-50 border-red-200'
      }
    case 'info':
    default:
      return {
        container: 'bg-blue-50 border-blue-200',
        text: 'text-blue-800',
        icon: 'ℹ️',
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
  autoCloseDelay = 3000
}: InfoCloudProps) {
  const styles = getNotificationStyles(type)

  useEffect(() => {
    if (isVisible && autoClose) {
      const timer = setTimeout(() => {
        onClose()
      }, autoCloseDelay)

      return () => clearTimeout(timer)
    }
  }, [isVisible, autoClose, autoCloseDelay, onClose])

  if (!isVisible) return null

  return (
    <div className="fixed top-4 right-4 z-[9999] animate-bounce">
      <div className={`relative ${styles.container} border-2 rounded-xl px-4 py-3 shadow-lg max-w-sm`}>
        {/* Хвостик облака */}
        <div className={`absolute -bottom-2 left-6 w-4 h-4 ${styles.tail} border-r-2 border-b-2 transform rotate-45`}></div>
        
        {/* Содержимое */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="text-xl">{styles.icon}</div>
            <p className={`${styles.text} font-medium text-sm`}>
              {message}
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 font-bold text-lg leading-none"
            style={{ fontSize: '16px', lineHeight: '1' }}
          >
            ×
          </button>
        </div>
      </div>
    </div>
  )
}

// Компонент для уведомлений об ошибках валидации
interface ValidationErrorCloudProps {
  isVisible: boolean
  errors: string[]
  onClose?: () => void
}

export function ValidationErrorCloud({ isVisible, errors, onClose }: ValidationErrorCloudProps) {
  if (!isVisible || errors.length === 0) return null

  return (
    <div className="fixed top-4 right-4 z-50 max-w-md">
      <div className="bg-red-50 border-2 border-red-200 rounded-xl px-4 py-3 shadow-lg">
        <div className="text-red-800">
          <h3 className="font-medium mb-2">Необходимо исправить ошибки:</h3>
          <ul className="list-disc list-inside space-y-1">
            {errors.map((error, index) => (
              <li key={index} className="text-sm">{error}</li>
            ))}
          </ul>
        </div>
        {onClose && (
          <button
            onClick={onClose}
            className="absolute top-2 right-2 text-red-400 hover:text-red-600 font-bold text-lg leading-none"
            style={{ fontSize: '16px', lineHeight: '1' }}
          >
            ×
          </button>
        )}
        <div className="absolute -bottom-2 right-6 w-4 h-4 bg-red-50 border-r-2 border-b-2 border-red-200 transform rotate-45"></div>
      </div>
    </div>
  )
}

// Компонент для операционных уведомлений (успех/ошибка)
interface OperationMessageCloudProps {
  isVisible: boolean
  message: string
  onClose?: () => void
}

export function OperationMessageCloud({ isVisible, message, onClose }: OperationMessageCloudProps) {
  const isError = message.includes('Ошибка') || message.includes('исправьте')
  
  if (!isVisible || !message) return null

  return (
    <div className="fixed top-4 right-4 z-50 max-w-md">
      <div className={`rounded-xl px-4 py-3 shadow-lg border-2 ${
        isError ? 'bg-red-50 border-red-200' : 'bg-green-50 border-green-200'
      }`}>
        <p className={`text-sm font-medium ${
          isError ? 'text-red-800' : 'text-green-800'
        }`}>
          {message}
        </p>
        {onClose && (
          <button
            onClick={onClose}
            className={`absolute top-2 right-2 font-bold text-lg leading-none ${
              isError ? 'text-red-400 hover:text-red-600' : 'text-green-400 hover:text-green-600'
            }`}
            style={{ fontSize: '16px', lineHeight: '1' }}
          >
            ×
          </button>
        )}
        <div className={`absolute -bottom-2 right-6 w-4 h-4 border-r-2 border-b-2 transform rotate-45 ${
          isError ? 'bg-red-50 border-red-200' : 'bg-green-50 border-green-200'
        }`}></div>
      </div>
    </div>
  )
}