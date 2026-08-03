'use client'

import HelpDocumentDialog from '@/components/modals/HelpDocumentDialog'

export default function SeriesEditorHelpDialog({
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
      title="Справка: создание и редактирование серии занятий"
      summary="Логика шаблона, генерация занятий, сохранение, SQL и схема данных"
      slug="series-editor"
      frameTitle="Справка по редактору серии занятий"
    />
  )
}
