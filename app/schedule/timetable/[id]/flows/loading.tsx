import AppShell from '@/components/AppShell'

export default function PlanFlowsLoading() {
  return (
    <AppShell>
      <div className="flex min-h-[55vh] items-center justify-center">
        <div className="text-center">
          <div className="mx-auto h-10 w-10 animate-spin rounded-full border-2 border-[#dbeafe] border-b-[#3b82b8]" />
          <p className="mt-3 text-sm text-[#64748b]">Загрузка потоков занятий…</p>
        </div>
      </div>
    </AppShell>
  )
}
