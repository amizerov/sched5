'use client'

import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { CircleHelp, ExternalLink, X } from 'lucide-react'

import HelpHtmlFrame from '@/components/modals/HelpHtmlFrame'
import { ResizeHandles, useWindowChrome } from '@/components/modals/windowChrome'
import { findHelpDocumentByApiSlug } from '@/lib/helpNavigation'

type HelpDocumentDialogProps = {
  open: boolean
  onClose: () => void
  title: string
  summary: string
  slug: string
  frameTitle: string
  standaloneHref?: string
}

export default function HelpDocumentDialog({
  open,
  onClose,
  title,
  summary,
  slug,
  frameTitle,
  standaloneHref
}: HelpDocumentDialogProps) {
  const resolvedStandaloneHref = standaloneHref ?? findHelpDocumentByApiSlug(slug)?.href
  const closeButtonRef = useRef<HTMLButtonElement>(null)
  const { windowStyle, handleHeaderMouseDown, handleResizeMouseDown } = useWindowChrome({
    defaultState: { x: 8, y: 8, width: 1280, height: 840 },
    minWidth: 680,
    minHeight: 440,
    startMaximized: true
  })

  useEffect(() => {
    if (!open) return
    const previouslyFocused = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeButtonRef.current?.focus()

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', handleKeyDown)
      previouslyFocused?.focus()
    }
  }, [onClose, open])

  if (!open || typeof document === 'undefined') return null

  return createPortal(
    <div className="fixed inset-0 z-[1000] bg-[#0b2b50]/35">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="help-document-title"
        aria-describedby="help-document-summary"
        className="absolute flex flex-col overflow-hidden rounded-lg border border-[#cbd5e1] bg-white shadow-2xl"
        style={windowStyle}
      >
        <header
          className="flex shrink-0 select-none items-center justify-between gap-4 border-b border-[#dbe4ee] bg-[#fffdf2] px-5 py-3"
          onMouseDown={handleHeaderMouseDown}
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <CircleHelp className="h-5 w-5 shrink-0 text-[#3b7fb3]" aria-hidden="true" />
              <h2 id="help-document-title" className="truncate text-lg font-bold text-[#0b2b50]">
                {title}
              </h2>
            </div>
            <p id="help-document-summary" className="mt-0.5 truncate text-xs text-[#64748b]">
              {summary}
            </p>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Закрыть справку"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-[#64748b] transition-colors hover:bg-white hover:text-[#0b2b50] focus:outline-none focus:ring-2 focus:ring-[#3b82b6]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </header>

        <HelpHtmlFrame slug={slug} title={frameTitle} onEscape={onClose} />

        <footer className="flex shrink-0 items-center justify-between gap-3 border-t border-[#dbe4ee] bg-[#fffdf2] px-5 py-3">
          <span className="text-xs text-[#64748b]">
            Esc — закрыть · перетаскивание — за заголовок · размер — за границы окна
          </span>
          <div className="flex items-center gap-2">
            {resolvedStandaloneHref ? (
              <a
                href={resolvedStandaloneHref}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-9 items-center gap-2 rounded-md border border-[#9db8ce] bg-white px-4 text-sm font-semibold text-[#2f6f9f] transition-colors hover:bg-[#eef7fd] focus:outline-none focus:ring-2 focus:ring-[#3b82b6] focus:ring-offset-2"
              >
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
                Открыть отдельной страницей
              </a>
            ) : null}
            <button
              type="button"
              onClick={onClose}
              className="h-9 rounded-md bg-[#3b7fb3] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#326f9d] focus:outline-none focus:ring-2 focus:ring-[#3b82b6] focus:ring-offset-2"
            >
              Закрыть
            </button>
          </div>
        </footer>
        <ResizeHandles onResizeMouseDown={handleResizeMouseDown} />
      </div>
    </div>,
    document.body
  )
}
