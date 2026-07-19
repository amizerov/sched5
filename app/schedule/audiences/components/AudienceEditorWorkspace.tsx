'use client'

import Alert from '@/components/Alert'
import type { AudienceType, SourceGroupSummary, SourceStudentSummary } from '@/lib/audienceTypes'
import AudienceAvailableMembers, { type AudienceGroupUsage } from './AudienceAvailableMembers'
import AudienceSelectedMembers from './AudienceSelectedMembers'

type EditorForm = {
  id: number | null
  name: string
  type: AudienceType
  comment: string
  expectedCount: string
  isActive: boolean
}

type AudienceEditorWorkspaceProps = {
  editor: EditorForm
  detailLoading: boolean
  participantsLoading: boolean
  saving: boolean
  error: string
  message: string
  participantCount: number
  tab: 'groups' | 'students'
  query: string
  groups: SourceGroupSummary[]
  students: SourceStudentSummary[]
  selectedGroups: SourceGroupSummary[]
  selectedGroupIds: Set<number>
  selectedIndividualMembers: SourceStudentSummary[]
  selectedIndividualMemberIds: Set<number>
  groupUsageById: Record<number, AudienceGroupUsage[]>
  deleteConfirmOpen: boolean
  onEditorChange: (patch: Partial<EditorForm>) => void
  onTabChange: (tab: 'groups' | 'students') => void
  onQueryChange: (query: string) => void
  onToggleGroup: (group: SourceGroupSummary, checked: boolean) => void
  onToggleStudent: (student: SourceStudentSummary, checked: boolean) => void
  onOpenAudience: (audienceId: number) => void
  onCancel: () => void
  onSave: () => void
  onDelete: () => void
  onConfirmDelete: () => void
  onCancelDelete: () => void
}

const editorTypeOptions: Array<{ value: AudienceType; label: string }> = [
  { value: 'group', label: 'Учебная группа' },
  { value: 'subgroup', label: 'Подгруппа' },
  { value: 'stream', label: 'Поток' },
  { value: 'virtual', label: 'Индивидуальный состав' }
]

export default function AudienceEditorWorkspace(props: AudienceEditorWorkspaceProps) {
  const { editor } = props

  return (
    <div className="flex h-full min-h-0 flex-col">
      {props.error ? <div className="mb-3 shrink-0 rounded-md border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">{props.error}</div> : null}
      {props.message ? <div className="mb-3 shrink-0 rounded-md border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-700">{props.message}</div> : null}
      {props.detailLoading ? <div className="flex flex-1 items-center justify-center text-sm text-[#64748b]">Загрузка состава...</div> : (
        <>
          <div className="grid shrink-0 gap-3 border-b border-[#e2e8f0] pb-4 md:grid-cols-[minmax(0,1fr)_210px_150px]">
            <label className="text-sm font-medium text-[#334155]">
              Название
              <input value={editor.name} onChange={(event) => props.onEditorChange({ name: event.target.value })} placeholder="Название состава" className="mt-1 h-10 w-full rounded-md border border-[#cbd5e1] px-3 text-sm font-normal outline-none focus:border-[#3b82b6] focus:ring-2 focus:ring-[#3b82b6]/20" />
            </label>
            <label className="text-sm font-medium text-[#334155]">
              Тип состава
              <select value={editor.type} onChange={(event) => props.onEditorChange({ type: event.target.value as AudienceType })} className="mt-1 h-10 w-full cursor-pointer rounded-md border border-[#cbd5e1] bg-white px-3 text-sm font-normal">
                {editorTypeOptions.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
              </select>
            </label>
            <div className="rounded-md bg-[#f8fafc] px-3 py-2 text-sm text-[#64748b]">
              <div>Участников</div>
              <div className="text-xl font-bold text-[#0b2b50]">{props.participantCount}</div>
            </div>
          </div>

          <div className="grid min-h-0 flex-1 gap-4 py-4 lg:grid-cols-[minmax(0,1.08fr)_minmax(340px,0.92fr)]">
            <AudienceAvailableMembers
              tab={props.tab}
              query={props.query}
              loading={props.participantsLoading}
              groups={props.groups}
              students={props.students}
              selectedGroupIds={props.selectedGroupIds}
              selectedIndividualMemberIds={props.selectedIndividualMemberIds}
              groupUsageById={props.groupUsageById}
              onTabChange={props.onTabChange}
              onQueryChange={props.onQueryChange}
              onToggleGroup={props.onToggleGroup}
              onToggleStudent={props.onToggleStudent}
              onOpenAudience={props.onOpenAudience}
            />
            <AudienceSelectedMembers
              participantCount={props.participantCount}
              groups={props.selectedGroups}
              individualStudents={props.selectedIndividualMembers}
              onRemoveGroup={(group) => props.onToggleGroup(group, false)}
              onRemoveStudent={(student) => props.onToggleStudent(student, false)}
            />
          </div>

          <details className="shrink-0 border-t border-[#e2e8f0] py-2 text-sm">
            <summary className="cursor-pointer select-none font-semibold text-[#64748b]">Дополнительные параметры</summary>
            <div className="mt-3 grid gap-3 rounded-md bg-[#f8fafc] p-3 md:grid-cols-[minmax(0,1fr)_180px_auto]">
              <label className="text-sm font-medium text-[#334155]">Описание<input value={editor.comment} onChange={(event) => props.onEditorChange({ comment: event.target.value })} className="mt-1 h-9 w-full rounded-md border border-[#cbd5e1] bg-white px-3 font-normal" /></label>
              <label className="text-sm font-medium text-[#334155]">Ожидаемая численность<input type="number" min="0" value={editor.expectedCount} onChange={(event) => props.onEditorChange({ expectedCount: event.target.value })} className="mt-1 h-9 w-full rounded-md border border-[#cbd5e1] bg-white px-3 font-normal" /></label>
              <label className="mt-7 inline-flex items-center gap-2 text-sm text-[#334155]"><input type="checkbox" checked={editor.isActive} onChange={(event) => props.onEditorChange({ isActive: event.target.checked })} />Активен</label>
            </div>
          </details>

          <footer className="flex shrink-0 items-center justify-between gap-4 border-t border-[#e2e8f0] pt-3">
            <div>{editor.id ? <button type="button" onClick={props.onDelete} disabled={props.saving} className="h-10 cursor-pointer rounded-md border border-red-200 bg-white px-4 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50">Удалить состав</button> : null}</div>
            <div className="flex gap-2">
              <button type="button" onClick={props.onCancel} disabled={props.saving} className="h-10 cursor-pointer rounded-md border border-[#cbd5e1] bg-white px-4 text-sm font-semibold text-[#334155] hover:bg-[#f8fafc] disabled:opacity-50">Отмена</button>
              <button type="button" onClick={props.onSave} disabled={props.saving || !editor.name.trim()} className="h-10 cursor-pointer rounded-md bg-[#3b7fb3] px-5 text-sm font-semibold text-white hover:bg-[#2f6f9f] disabled:cursor-not-allowed disabled:opacity-50">{props.saving ? 'Сохранение...' : 'Сохранить состав'}</button>
            </div>
          </footer>
        </>
      )}
      <Alert
        isOpen={props.deleteConfirmOpen}
        title="Удаление состава"
        message={`Удалить состав «${editor.name || 'Без названия'}»? Если состав используется в сериях, удаление будет запрещено.`}
        type="danger"
        confirmText="Удалить"
        cancelText="Отмена"
        isPending={props.saving}
        onConfirm={props.onConfirmDelete}
        onCancel={props.onCancelDelete}
      />
    </div>
  )
}
