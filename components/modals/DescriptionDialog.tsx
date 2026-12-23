'use client'

import { useEffect, useId, useRef, useState } from 'react'
import {
  oneCFooterClassName,
  oneCHeaderClassName,
  oneCPrimaryButtonClassName,
  oneCSecondaryButtonClassName,
  oneCWindowClassName
} from './windowChrome'

export default function DescriptionDialog({ title, value, maxLength, onApply, onClose }: {
  title: string
  value: string
  maxLength: number
  onApply: (value: string) => void
  onClose: () => void
}) {
  const [draft, setDraft] = useState(value)
  const dialogRef = useRef<HTMLDialogElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const titleId = useId()

  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) dialog.showModal()
    textareaRef.current?.focus()
  }, [])

  const close = () => {
    dialogRef.current?.close()
    onClose()
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      className={`${oneCWindowClassName} m-auto max-h-[90dvh] w-[90vw] max-w-md overflow-auto p-0 backdrop:bg-slate-900/20`}
      onKeyDown={(event) => {
        if (event.key === 'Escape' || event.key === 'Tab') event.stopPropagation()
      }}
      onCancel={(event) => {
        event.preventDefault()
        close()
      }}
    >
      <h2 id={titleId} className={`${oneCHeaderClassName} text-base font-semibold text-[#111827]`}>{title}</h2>
      <div className="p-4">
        <textarea
          ref={textareaRef}
          aria-labelledby={titleId}
          value={draft}
          maxLength={maxLength}
          rows={4}
          onChange={(event) => setDraft(event.target.value)}
          className="block w-full resize-y rounded-sm border border-[#aeb8c4] px-3 py-2 text-sm text-[#111827] outline-none focus:border-[#d8a600] focus:ring-1 focus:ring-[#f3d36b]"
        />
      </div>
      <div className={`${oneCFooterClassName} flex justify-end gap-2 px-4 py-3`}>
        <button type="button" className={oneCSecondaryButtonClassName} onClick={close}>Отмена</button>
        <button type="button" className={oneCPrimaryButtonClassName} onClick={() => {
          onApply(draft)
          close()
        }}>Применить</button>
      </div>
    </dialog>
  )
}
