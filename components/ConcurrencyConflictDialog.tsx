'use client'

import Alert from '@/components/Alert'

interface ConcurrencyConflictDialogProps {
  isOpen: boolean
  entity?: string | null
  onReload: () => void
  onStay: () => void
}

function entityLabel(entity: string | null | undefined): string {
  switch (entity) {
    case 'Timetable':
      return 'Параметры этого расписания'
    case 'Series':
      return 'Это занятие'
    case 'Schedule':
    case 'ScheduleCollection':
    case 'ScheduleSnapshot':
      return 'Одно или несколько проведений этого занятия'
    default:
      return 'Эти данные'
  }
}

export default function ConcurrencyConflictDialog({
  isOpen,
  entity,
  onReload,
  onStay
}: ConcurrencyConflictDialogProps) {
  return (
    <Alert
      isOpen={isOpen}
      title="Данные уже изменены"
      message={`${entityLabel(entity)} были изменены после того, как вы открыли страницу — возможно, другим пользователем или в другой вкладке. Ваши изменения не сохранены и чужие данные не перезаписаны. Загрузите актуальную версию страницы. Если нужно сначала скопировать введённые значения, останьтесь на странице.`}
      type="warning"
      confirmText="Загрузить актуальные"
      cancelText="Остаться на странице"
      onConfirm={onReload}
      onCancel={onStay}
    />
  )
}
