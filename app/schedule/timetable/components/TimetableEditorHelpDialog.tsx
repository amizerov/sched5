'use client'

import HelpDocumentDialog from '@/components/modals/HelpDocumentDialog'

export default function TimetableEditorHelpDialog({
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
      title="Справка: учебные планы и свойства расписания"
      summary="Логика, маршруты, SQL и схема данных экрана"
      slug="timetable-editor"
      frameTitle="Справка по учебным планам"
    />
  )
}
