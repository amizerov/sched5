'use client'

import type { SourceGroupSummary, SourceStudentSummary } from '@/lib/audienceTypes'

export type AudienceGroupUsage = { id: number; name: string }

type AudienceAvailableMembersProps = {
  tab: 'groups' | 'students'
  query: string
  loading: boolean
  groups: SourceGroupSummary[]
  students: SourceStudentSummary[]
  selectedGroupIds: Set<number>
  selectedIndividualMemberIds: Set<number>
  groupUsageById: Record<number, AudienceGroupUsage[]>
  onTabChange: (tab: 'groups' | 'students') => void
  onQueryChange: (query: string) => void
  onToggleGroup: (group: SourceGroupSummary, checked: boolean) => void
  onToggleStudent: (student: SourceStudentSummary, checked: boolean) => void
  onOpenAudience: (audienceId: number) => void
}

function studentId(student: SourceStudentSummary): number {
  return Number(student.studentId)
}

export default function AudienceAvailableMembers(props: AudienceAvailableMembersProps) {
  const { tab, query, loading, groups, students, selectedGroupIds, selectedIndividualMemberIds, groupUsageById } = props
  const hasRows = tab === 'groups' ? groups.length > 0 : students.length > 0

  return (
    <section className="flex min-h-0 flex-col overflow-hidden rounded-lg border border-[#dbe4ee] bg-white">
      <div className="border-b border-[#e2e8f0] bg-[#f8fafc] p-3">
        <div className="flex items-center gap-1 rounded-md bg-[#eaf0f6] p-1 text-sm font-semibold">
          <button type="button" onClick={() => props.onTabChange('groups')} className={`h-8 flex-1 cursor-pointer rounded ${tab === 'groups' ? 'bg-white text-[#2f6f9f] shadow-sm' : 'text-[#64748b]'}`}>Группы</button>
          <button type="button" onClick={() => props.onTabChange('students')} className={`h-8 flex-1 cursor-pointer rounded ${tab === 'students' ? 'bg-white text-[#2f6f9f] shadow-sm' : 'text-[#64748b]'}`}>Студенты</button>
        </div>
        <input
          value={query}
          onChange={(event) => props.onQueryChange(event.target.value)}
          placeholder={tab === 'groups' ? 'Поиск группы' : 'ФИО, номер студента или группа'}
          className="mt-2 h-9 w-full rounded-md border border-[#cbd5e1] bg-white px-3 text-sm outline-none focus:border-[#3b82b6] focus:ring-2 focus:ring-[#3b82b6]/20"
        />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {loading ? <div className="py-12 text-center text-sm text-[#64748b]">Загрузка...</div> : null}
        {!loading && tab === 'groups' ? groups.map((group) => {
          const selected = selectedGroupIds.has(group.groupId)
          const usages = groupUsageById[group.groupId] ?? []
          return (
            <div key={group.groupId} className={`flex items-center gap-3 border-b border-[#edf0f4] px-3 py-2.5 ${selected ? 'bg-[#edf6fd]' : 'hover:bg-[#f8fbff]'}`}>
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-semibold text-[#0b2b50]">{group.groupName}</div>
                <div className="truncate text-xs text-[#64748b]">{group.studentCount ?? 0} студентов{group.specializationName ? ` · ${group.specializationName}` : ''}</div>
                {usages.length > 0 ? (
                  <div className="mt-1 flex items-center gap-2">
                    <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-semibold text-amber-800">Состав создан</span>
                    <button type="button" onClick={() => props.onOpenAudience(usages[0].id)} className="cursor-pointer text-xs font-semibold text-[#2f6f9f] hover:underline">Открыть</button>
                  </div>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => props.onToggleGroup(group, !selected)}
                title={selected ? 'Убрать группу из состава' : 'Добавить группу в состав'}
                aria-label={selected ? `Убрать группу ${group.groupName}` : `Добавить группу ${group.groupName}`}
                className={`flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-md border text-lg font-semibold ${selected ? 'border-[#cbd5e1] bg-white text-[#64748b]' : 'border-[#3b7fb3] bg-white text-[#2f6f9f] hover:bg-[#eaf3fb]'}`}
              >
                {selected ? '×' : '+'}
              </button>
            </div>
          )
        }) : null}
        {!loading && tab === 'students' ? students.map((student) => {
          const selected = selectedIndividualMemberIds.has(studentId(student))
          return (
            <div key={student.studentId} className={`flex items-center gap-3 border-b border-[#edf0f4] px-3 py-2.5 ${selected ? 'bg-[#edf6fd]' : 'hover:bg-[#f8fbff]'}`}>
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-semibold text-[#0b2b50]">{student.label}</div>
                <div className="truncate text-xs text-[#64748b]">{student.groupName || 'Без группы'}{student.studiesNum ? ` · ${student.studiesNum}` : ''}</div>
              </div>
              <button
                type="button"
                onClick={() => props.onToggleStudent(student, !selected)}
                title={selected ? 'Убрать студента из состава' : 'Добавить студента в состав'}
                aria-label={selected ? `Убрать ${student.label}` : `Добавить ${student.label}`}
                className={`flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-md border text-lg font-semibold ${selected ? 'border-[#cbd5e1] bg-white text-[#64748b]' : 'border-[#3b7fb3] bg-white text-[#2f6f9f] hover:bg-[#eaf3fb]'}`}
              >
                {selected ? '×' : '+'}
              </button>
            </div>
          )
        }) : null}
        {!loading && !hasRows ? <div className="px-5 py-12 text-center text-sm text-[#64748b]">{tab === 'groups' ? 'Группы выбранного контекста не найдены' : 'Студенты выбранного контекста не найдены'}</div> : null}
      </div>
    </section>
  )
}
