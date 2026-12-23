'use client'

import { useEffect, useRef, useState } from 'react'
import AudienceManager from '@/app/schedule/audiences/components/AudienceManager'
import HelpIconButton from '@/components/HelpIconButton'
import HelpDocumentDialog from '@/components/modals/HelpDocumentDialog'
import { ResizeHandles, useWindowChrome } from '@/components/modals/windowChrome'

const DEFAULT_WIDTH = 1050
const DEFAULT_HEIGHT = 760
const MIN_WIDTH = 520
const MIN_HEIGHT = 480

type AudienceEditorModalProps = {
  open: boolean
  mode?: 'create' | 'edit'
  audienceId: number | null
  defaultContext?: AudienceManagerProps['createContext']
  onClose: () => void
  onSaved: () => void
  onDeleted: () => void
}

type AudienceManagerProps = Parameters<typeof AudienceManager>[0]

export default function AudienceEditorModal({ open, mode = 'edit', audienceId, defaultContext, onClose, onSaved, onDeleted }: AudienceEditorModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null)
  const openerRef = useRef<HTMLElement | null>(null)
  const helpOpenRef = useRef(false)
  const [helpOpen, setHelpOpen] = useState(false)
  const { windowStyle, handleHeaderMouseDown, handleResizeMouseDown } = useWindowChrome({
    fitContentRef: dialogRef,
    defaultState: { x: 80, y: 40, width: DEFAULT_WIDTH, height: DEFAULT_HEIGHT },
    minWidth: MIN_WIDTH,
    minHeight: MIN_HEIGHT,
    storageKey: 'audienceEditorModal'
  })

  useEffect(() => {
    if (!open) return
    openerRef.current = document.activeElement as HTMLElement | null
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        if (helpOpenRef.current) {
          helpOpenRef.current = false
          setHelpOpen(false)
          return
        }
        onClose()
        return
      }
      if (event.key !== 'Tab' || !dialogRef.current) return
      const focusable = Array.from(dialogRef.current.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'))
      if (!focusable.length) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    window.setTimeout(() => dialogRef.current?.querySelector<HTMLElement>('input, button')?.focus(), 0)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', handleKeyDown)
      openerRef.current?.focus()
    }
  }, [onClose, open])

  if (!open || (mode === 'edit' && !audienceId)) return null

  return (
    <div className="fixed inset-0 z-50 bg-black/30">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Редактор состава"
        className="absolute flex flex-col overflow-hidden rounded-lg border border-[#dbe4ee] bg-white shadow-2xl"
        style={windowStyle}
      >
        <header
          className="flex shrink-0 select-none items-center justify-between border-b border-[#e2e8f0] bg-[#fffdf2] px-5 py-3"
          onMouseDown={handleHeaderMouseDown}
        >
          <div>
            <h2 className="text-lg font-bold text-[#0b2b50]">Редактор состава</h2>
            <p className="text-xs text-[#64748b]">{mode === 'create' ? 'Новый состав слушателей' : 'Редактирование сохранённого состава'}</p>
          </div>
          <div className="flex items-center gap-1">
            <HelpIconButton
              onClick={() => {
                helpOpenRef.current = true
                setHelpOpen(true)
              }}
              title="Справка по редактору состава"
            />
            <button type="button" onClick={onClose} aria-label="Закрыть" className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-md text-xl text-[#64748b] hover:bg-white">×</button>
          </div>
        </header>
        <div className="min-h-0 flex-1 overflow-hidden p-4">
          <AudienceManager
            key={`${mode}-${audienceId ?? 'new'}`}
            initialAudienceId={audienceId}
            mode="modal"
            createContext={defaultContext}
            onSaved={() => { onSaved(); onClose() }}
            onDeleted={() => { onDeleted(); onClose() }}
            onCancel={onClose}
          />
        </div>
        <ResizeHandles onResizeMouseDown={handleResizeMouseDown} />
      </div>
      <HelpDocumentDialog
        open={helpOpen}
        onClose={() => {
          helpOpenRef.current = false
          setHelpOpen(false)
        }}
        title="Справка: редактор состава слушателей"
        summary="Участники, учебные планы, подпланы, уровень, форма и проверки перед сохранением"
        slug="audience-editor"
        frameTitle="Справка по редактору состава слушателей"
      />
    </div>
  )
}
