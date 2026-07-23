'use client'

import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { CircleHelp, X } from 'lucide-react'
import HelpHtmlFrame from '@/components/modals/HelpHtmlFrame'
import { ResizeHandles, useWindowChrome } from '@/components/modals/windowChrome'

type TimetableEditorHelpDialogProps = {
  open: boolean
  onClose: () => void
}

export default function TimetableEditorHelpDialog({ open, onClose }: TimetableEditorHelpDialogProps) {
  const closeButtonRef = useRef<HTMLButtonElement>(null)
  const { windowStyle, handleHeaderMouseDown, handleResizeMouseDown } = useWindowChrome({
    defaultState: { x: 8, y: 8, width: 1200, height: 800 },
    minWidth: 640,
    minHeight: 420,
    startMaximized: true
  })

  useEffect(() => {
    if (!open) return
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null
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
        aria-labelledby="timetable-editor-help-title"
        aria-describedby="timetable-editor-help-summary"
        className="absolute flex flex-col overflow-hidden rounded-lg border border-[#cbd5e1] bg-white shadow-2xl"
        style={windowStyle}
      >
        <header className="flex shrink-0 select-none items-center justify-between gap-4 border-b border-[#dbe4ee] bg-[#fffdf2] px-5 py-3" onMouseDown={handleHeaderMouseDown}>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <CircleHelp className="h-5 w-5 shrink-0 text-[#3b7fb3]" aria-hidden="true" />
              <h2 id="timetable-editor-help-title" className="truncate text-lg font-bold text-[#0b2b50]">Справка: параметры расписания и учебные планы</h2>
            </div>
            <p id="timetable-editor-help-summary" className="mt-0.5 truncate text-xs text-[#64748b]">Логика, маршруты, SQL и схема данных экрана</p>
          </div>
          <button ref={closeButtonRef} type="button" onClick={onClose} aria-label="Закрыть справку" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-[#64748b] transition-colors hover:bg-white hover:text-[#0b2b50] focus:outline-none focus:ring-2 focus:ring-[#3b82b6]">
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </header>

        <HelpHtmlFrame slug="timetable-editor" title="Справка по редактору расписания" onEscape={onClose} />

        <footer className="flex shrink-0 items-center justify-between gap-3 border-t border-[#dbe4ee] bg-[#fffdf2] px-5 py-3">
          <span className="text-xs text-[#64748b]">Esc — закрыть · перетаскивание — за заголовок · размер — за границы окна</span>
          <button type="button" onClick={onClose} className="h-9 rounded-md bg-[#3b7fb3] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#326f9d] focus:outline-none focus:ring-2 focus:ring-[#3b82b6] focus:ring-offset-2">Закрыть</button>
        </footer>
        <ResizeHandles onResizeMouseDown={handleResizeMouseDown} />
      </div>
    </div>,
    document.body
  )
}
