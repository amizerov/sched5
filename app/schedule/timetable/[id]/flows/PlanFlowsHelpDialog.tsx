'use client'

import HelpDocumentDialog from '@/components/modals/HelpDocumentDialog'

export default function PlanFlowsHelpDialog({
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
      title="Справка: плановые нагрузки учебного плана"
      summary="Логика, маршруты, SQL и схема данных экрана"
      slug="plan-flows"
      frameTitle="Справка по плановым нагрузкам"
    />
  )
}
