'use client'

import type { SourceGroupSummary, SourceStudentSummary } from '@/lib/audienceTypes'

type AudienceSelectedMembersProps = {
  participantCount: number
  groups: SourceGroupSummary[]
  individualStudents: SourceStudentSummary[]
  onRemoveGroup: (group: SourceGroupSummary) => void
  onRemoveStudent: (student: SourceStudentSummary) => void
}

export default function AudienceSelectedMembers({ participantCount, groups, individualStudents, onRemoveGroup, onRemoveStudent }: AudienceSelectedMembersProps) {
  return (
    <section className="flex min-h-0 flex-col overflow-hidden rounded-lg border border-[#dbe4ee] bg-white">
      <div className="flex items-center justify-between border-b border-[#e2e8f0] bg-[#f8fafc] px-4 py-3">
        <h3 className="font-bold text-[#0b2b50]">Состав</h3>
        <span className="text-sm font-semibold text-[#2f6f9f]">{participantCount} участников</span>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {groups.length > 0 ? (
          <div>
            <div className="mb-2 text-xs font-bold uppercase tracking-wide text-[#64748b]">Выбранные группы</div>
            <div className="space-y-2">
              {groups.map((group) => (
                <div key={group.groupId} className="flex items-center gap-3 rounded-md border border-[#dbe4ee] bg-[#f8fafc] px-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold text-[#0b2b50]">{group.groupName}</div>
                    <div className="text-xs text-[#64748b]">{group.studentCount ?? 0} студентов</div>
                  </div>
                  <button type="button" onClick={() => onRemoveGroup(group)} title="Убрать группу" aria-label={`Убрать группу ${group.groupName}`} className="flex h-8 w-8 cursor-pointer items-center justify-center rounded text-xl text-[#64748b] hover:bg-white hover:text-red-700">×</button>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {individualStudents.length > 0 ? (
          <div className={groups.length > 0 ? 'mt-5' : ''}>
            <div className="mb-2 text-xs font-bold uppercase tracking-wide text-[#64748b]">Отдельные студенты</div>
            <div className="space-y-1">
              {individualStudents.map((student) => (
                <div key={student.studentId} className="flex items-center gap-3 rounded-md px-3 py-2 hover:bg-[#f8fafc]">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium text-[#0b2b50]">{student.label}</div>
                    <div className="truncate text-xs text-[#64748b]">{student.groupName || 'Без группы'}</div>
                  </div>
                  <button type="button" onClick={() => onRemoveStudent(student)} title="Убрать студента" aria-label={`Убрать ${student.label}`} className="flex h-7 w-7 cursor-pointer items-center justify-center rounded text-lg text-[#64748b] hover:bg-red-50 hover:text-red-700">×</button>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {groups.length === 0 && individualStudents.length === 0 ? (
          <div className="flex h-full min-h-40 items-center justify-center px-5 text-center text-sm text-[#64748b]">Добавьте группу или отдельных студентов из левой колонки.</div>
        ) : null}
      </div>
    </section>
  )
}
