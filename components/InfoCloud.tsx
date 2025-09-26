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
      {/* Прозрачная область для закрытия по клику в любом месте экрана */}
      <div 
        className="fixed inset-0 z-[9998]" 
        onClick={onClose}
        aria-hidden="true"
      />
      
      <div 
        className={`relative z-[9999] ${styles.container} border-2 rounded-xl px-4 py-3 shadow-lg max-w-sm cursor-pointer`}
        onClick={onClose}
      >
        {/* Хвостик облака */}
        <div className={`absolute -bottom-2 left-6 w-4 h-4 ${styles.tail} border-r-2 border-b-2 transform rotate-45`}></div>
        
        {/* Содержимое */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-1">
            <div className="text-xl">{styles.icon}</div>
            <p className={`${styles.text} font-medium text-sm`}>
              {message}
            </p>
          </div>
          <button
            onClick={(e) => {
              e.stopPropagation()
              onClose()
            }}
            className="flex-shrink-0 text-gray-400 hover:text-gray-600 font-bold text-lg leading-none transition-colors"
            style={{ fontSize: '16px', lineHeight: '1' }}
            title="Закрыть"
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
      {/* Прозрачная область для закрытия по клику */}
      {onClose && (
        <div 
          className="fixed inset-0 z-40" 
          onClick={onClose}
          aria-hidden="true"
        />
      )}
      
      <div 
        className="relative z-50 bg-red-50 border-2 border-red-200 rounded-xl px-4 py-3 shadow-lg cursor-pointer"
        onClick={onClose}
      >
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
            onClick={(e) => {
              e.stopPropagation()
              onClose()
            }}
            className="absolute top-2 right-2 text-red-400 hover:text-red-600 font-bold text-lg leading-none transition-colors"
            style={{ fontSize: '16px', lineHeight: '1' }}
            title="Закрыть"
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
  autoClose?: boolean
  autoCloseDelay?: number
}

export function OperationMessageCloud({ 
  isVisible, 
  message, 
  onClose,
  autoClose = true,
  autoCloseDelay = 5000 
}: OperationMessageCloudProps) {
  const isError = message.includes('Ошибка') || message.includes('исправьте')
  
  // Автозакрытие через заданное время
  useEffect(() => {
    if (isVisible && autoClose && onClose) {
      const timer = setTimeout(() => {
        onClose()
      }, autoCloseDelay)

      return () => clearTimeout(timer)
    }
  }, [isVisible, autoClose, autoCloseDelay, onClose])
  
  if (!isVisible || !message) return null

  return (
    <div className="fixed top-4 right-4 z-50 max-w-md">
      {/* Прозрачная область для закрытия по клику */}
      <div 
        className="fixed inset-0 z-40" 
        onClick={onClose}
        aria-hidden="true"
      />
      
      <div 
        className={`relative z-50 rounded-xl px-4 py-3 shadow-lg border-2 cursor-pointer ${
          isError ? 'bg-red-50 border-red-200' : 'bg-green-50 border-green-200'
        }`}
        onClick={onClose}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex-1">
            <p className={`text-sm font-medium ${
              isError ? 'text-red-800' : 'text-green-800'
            }`}>
              {message}
            </p>
          </div>
          
          {/* Кнопка закрытия */}
          {onClose && (
            <button
              onClick={(e) => {
                e.stopPropagation()
                onClose()
              }}
              className={`flex-shrink-0 font-bold text-lg leading-none transition-colors ${
                isError 
                  ? 'text-red-400 hover:text-red-600' 
                  : 'text-green-400 hover:text-green-600'
              }`}
              style={{ fontSize: '16px', lineHeight: '1' }}
              title="Закрыть"
            >
              ×
            </button>
          )}
        </div>
        
        {/* Хвостик облака */}
        <div className={`absolute -bottom-2 right-6 w-4 h-4 border-r-2 border-b-2 transform rotate-45 ${
          isError ? 'bg-red-50 border-red-200' : 'bg-green-50 border-green-200'
        }`}></div>
      </div>
    </div>
  )
}