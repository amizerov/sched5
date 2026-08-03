'use client'

import HelpDocumentDialog from '@/components/modals/HelpDocumentDialog'

export default function ScheduleBoardHelpDialog({
  open,
  onClose
}: {
  open: boolean
  onClose: () => void
}) {
  return (
    <HelpDocumentDialog
      open={open}
      onClose={onClose}
      title="Справка: шахматка расписания"
      summary="Рабочий контекст, разрезы, конфликты и SQL экрана"
      slug="schedule-board"
      frameTitle="Справка по шахматке расписания"
    />
  )
}
