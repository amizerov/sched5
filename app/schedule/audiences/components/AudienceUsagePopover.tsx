'use client'

import { useEffect, useId, useRef, useState } from 'react'

export type AudienceUsageItem = {
  id: number
  name: string
  typeLabel: string
  memberCount: number
  isActive: boolean
  href?: string
}

type AudienceUsagePopoverProps = {
  groupName: string
  items: AudienceUsageItem[]
  className?: string
  getHref?: (item: AudienceUsageItem) => string
}

function pluralCount(value: number, one: string, few: string, many: string): string {
  const absolute = Math.abs(value)
  const mod10 = absolute % 10
  const mod100 = absolute % 100

  if (mod10 === 1 && mod100 !== 11) return one
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few
  return many
}

export default function AudienceUsagePopover({
  groupName,
  items,
  className = '',
  getHref
}: AudienceUsagePopoverProps) {
  const [isOpen, setIsOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement | null>(null)
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const popoverId = useId()

  useEffect(() => {
    if (!isOpen) return

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target
      if (!(target instanceof Node)) return
      if (!rootRef.current?.contains(target)) setIsOpen(false)
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      setIsOpen(false)
      triggerRef.current?.focus()
    }

    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen])

  if (items.length === 0) {
    return <span className={`text-xs text-[#94a3b8] ${className}`}>Не используется</span>
  }

  const resolveHref = (item: AudienceUsageItem) => {
    if (getHref) return getHref(item)
    if (item.href) return item.href
    return `/schedule/audiences?audienceId=${item.id}`
  }

  return (
    <div ref={rootRef} className={`relative inline-flex ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={isOpen}
        aria-controls={popoverId}
        aria-haspopup="dialog"
        onClick={() => setIsOpen((current) => !current)}
        className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-[#fff4cc] px-2.5 py-1 text-xs font-semibold text-[#8a5a00] transition hover:bg-[#ffe8a3] focus:outline-none focus:ring-2 focus:ring-[#d9a400]/30"
      >
        Участвует в {items.length}{' '}
        {pluralCount(items.length, 'составе', 'составах', 'составах')}
        <span aria-hidden="true" className="text-[10px]">
          {isOpen ? '▲' : '▼'}
        </span>
      </button>

      {isOpen ? (
        <div
          id={popoverId}
          role="dialog"
          aria-label={`Составы, в которых участвует группа ${groupName}`}
          className="absolute right-0 top-full z-[90] mt-2 w-[min(360px,calc(100vw-32px))] overflow-hidden rounded-xl border border-[#dbe4ee] bg-white shadow-2xl"
        >
          <div className="flex items-start justify-between gap-3 border-b border-[#e2e8f0] bg-[#f8fafc] px-4 py-3">
            <div className="min-w-0">
              <div className="text-sm font-bold text-[#0b2b50]">
                Используется в составах
              </div>
              <div className="mt-0.5 truncate text-xs text-[#64748b]">
                {groupName}
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setIsOpen(false)
                triggerRef.current?.focus()
              }}
              aria-label="Закрыть"
              className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-lg leading-none text-[#64748b] hover:bg-[#e2e8f0]"
            >
              ×
            </button>
          </div>

          <div className="max-h-80 overflow-y-auto p-2">
            {items.map((item) => (
              <div
                key={item.id}
                className="rounded-lg border border-transparent px-3 py-2.5 hover:border-[#dbe4ee] hover:bg-[#f8fbff]"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-[#0b2b50]">
                      {item.name}
                    </div>

                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-[#64748b]">
                      <span className="rounded-full bg-[#eef4fa] px-2 py-0.5 font-medium text-[#365b7d]">
                        {item.typeLabel}
                      </span>

                      <span>
                        {item.memberCount}{' '}
                        {pluralCount(item.memberCount, 'студент', 'студента', 'студентов')}
                      </span>

                      <span
                        className={`rounded-full px-2 py-0.5 font-medium ${
                          item.isActive
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {item.isActive ? 'Активен' : 'Неактивен'}
                      </span>
                    </div>
                  </div>

                  <a
                    href={resolveHref(item)}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setIsOpen(false)}
                    className="shrink-0 rounded-md border border-[#cbd5e1] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#2f6f9f] hover:bg-[#f8fbff]"
                  >
                    Открыть ↗
                  </a>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  )
}
