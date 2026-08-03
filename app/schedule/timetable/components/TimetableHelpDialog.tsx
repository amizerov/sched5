'use client'

import HelpDocumentDialog from '@/components/modals/HelpDocumentDialog'

type TimetableHelpDialogProps = {
  open: boolean
  onClose: () => void
}

export default function TimetableHelpDialog({ open, onClose }: TimetableHelpDialogProps) {
  return (
    <HelpDocumentDialog
      open={open}
      onClose={onClose}
      title="Справка: список расписаний факультета"
      summary="Логика, маршруты, SQL и схема данных экрана"
      slug="timetable-list"
      frameTitle="Справка по списку расписаний"
    />
  )
}
