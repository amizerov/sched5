'use client';

import { useEffect } from 'react';

interface AlertProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  showCancel?: boolean;
  type?: 'warning' | 'danger' | 'info';
  isPending?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export default function Alert({
  isOpen,
  title,
  message,
  confirmText = 'Подтвердить',
  cancelText = 'Отмена',
  showCancel = true,
  type = 'warning',
  isPending = false,
  onConfirm,
  onCancel
}: AlertProps) {
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onCancel();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onCancel]);

  if (!isOpen) return null;

  const styles = {
    danger: {
      icon: '!',
      eyebrow: 'Опасное действие',
      accent: 'border-red-200 bg-red-50 text-red-700',
      confirm:
        'bg-red-600 text-white hover:bg-red-700 focus:ring-red-500 disabled:bg-red-300'
    },
    warning: {
      icon: '!',
      eyebrow: 'Подтверждение',
      accent: 'border-amber-200 bg-amber-50 text-amber-700',
      confirm:
        'bg-[#3b7fb3] text-white hover:bg-[#326f9d] focus:ring-[#3b82b6] disabled:bg-[#7fb0d4]'
    },
    info: {
      icon: 'i',
      eyebrow: 'Информация',
      accent: 'border-[#bfdbfe] bg-[#eff6ff] text-[#2f6f9f]',
      confirm:
        'bg-[#3b7fb3] text-white hover:bg-[#326f9d] focus:ring-[#3b82b6] disabled:bg-[#7fb0d4]'
    }
  }[type];

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-[#020817]/35 px-4 py-6 backdrop-blur-[2px]"
      role="presentation"
      onMouseDown={onCancel}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="alert-title"
        className="w-full max-w-[440px] overflow-hidden rounded-lg border border-[#dbe3ee] bg-white text-[#020817] shadow-[0_22px_60px_rgba(15,23,42,0.22)]"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="px-6 pb-5 pt-5">
          <div className="flex items-start gap-4">
            <div
              className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full border text-lg font-bold ${styles.accent}`}
            >
              {styles.icon}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold uppercase tracking-[0.12em] text-[#64748b]">
                {styles.eyebrow}
              </div>
              <h3 id="alert-title" className="mt-1 text-lg font-bold leading-6 text-[#020817]">
                {title}
              </h3>
              <p className="mt-2 text-sm leading-6 text-[#475569]">{message}</p>
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-[#e2e8f0] bg-[#f8fafc] px-6 py-4">
          {showCancel ? (
            <button
              type="button"
              className="inline-flex h-10 min-w-[104px] cursor-pointer items-center justify-center rounded-md border border-[#cbd5e1] bg-white px-4 text-sm font-semibold text-[#020817] shadow-sm transition-colors hover:bg-[#f1f5f9] focus:outline-none focus:ring-2 focus:ring-[#3b82b6] focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
              disabled={isPending}
              onClick={onCancel}
            >
              {cancelText}
            </button>
          ) : null}
          <button
            type="button"
            className={`inline-flex h-10 min-w-[128px] cursor-pointer items-center justify-center rounded-md px-4 text-sm font-semibold shadow-sm transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 disabled:cursor-not-allowed ${styles.confirm}`}
            disabled={isPending}
            onClick={onConfirm}
          >
            {isPending ? 'Выполняется...' : confirmText}
          </button>
        </div>
      </div>
    </div>
  );
}
