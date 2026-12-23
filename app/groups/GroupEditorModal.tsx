'use client'

import { useRef, useEffect, useMemo, useState } from 'react'

import type { EducPlanDictionaryOption } from '@/app/educplans/actions'
import {
  oneCFooterClassName,
  oneCHeaderClassName,
  oneCPanelClassName,
  oneCWindowClassName,
  ResizeHandles,
  useWindowChrome
} from '@/components/modals/windowChrome'
import type { SelectedFaculty } from '@/lib/facultySession'
import type { GroupData } from './actions'

type GroupEditorMode = 'create' | 'edit'

type GroupEditorForm = {
  groupName: string
  yearEnter: string
  educLevelId: string
  formEducId: string
  course: string
  planName: string
  subPlanName: string
  specialtyName: string
  studentsCount: string
}

type GroupEditorModalProps = {
  isOpen: boolean
  mode: GroupEditorMode
  faculty: SelectedFaculty | null
  year: number
  group?: GroupData | null
  educLevelOptions: EducPlanDictionaryOption[]
  formEducOptions: EducPlanDictionaryOption[]
  onClose: () => void
  onSubmit?: (data: GroupEditorForm) => void
}

function findOptionByLabel(options: EducPlanDictionaryOption[], label: string | null | undefined): string {
  const normalizedLabel = String(label ?? '').trim().toLocaleLowerCase('ru-RU')
  if (!normalizedLabel) return ''
  return options.find((option) => option.label.trim().toLocaleLowerCase('ru-RU') === normalizedLabel)?.value ?? ''
}

function buildInitialForm(args: {
  mode: GroupEditorMode
  group?: GroupData | null
  year: number
  educLevelOptions: EducPlanDictionaryOption[]
  formEducOptions: EducPlanDictionaryOption[]
}): GroupEditorForm {
  const { mode, group, year, educLevelOptions, formEducOptions } = args

  if (mode === 'edit' && group) {
    return {
      groupName: String(group.Группа ?? '').trim(),
      yearEnter: String(group['Год поступления'] ?? year),
      educLevelId: findOptionByLabel(educLevelOptions, group.Тип),
      formEducId: findOptionByLabel(formEducOptions, group.Форма),
      course: String(group.Курс ?? ''),
      planName: String(group.План ?? '').trim(),
      subPlanName: String(group.Подплан ?? '').trim(),
      specialtyName: String(group.Специальность ?? '').trim(),
      studentsCount: String(group.Студентов ?? '')
    }
  }

  return {
    groupName: '',
    yearEnter: String(year),
    educLevelId: '',
    formEducId: '',
    course: '',
    planName: '',
    subPlanName: '',
    specialtyName: '',
    studentsCount: ''
  }
}

const inputClassName = 'h-10 w-full rounded-sm border border-[#aeb8c4] bg-white px-3 text-sm text-[#111827] outline-none transition-colors focus:border-[#d8a600] focus:ring-1 focus:ring-[#f3d36b] disabled:bg-[#f1f5f9] disabled:text-[#64748b]'
const labelClassName = 'mb-1 block text-xs font-semibold uppercase tracking-wide text-[#475569]'

export default function GroupEditorModal({
  isOpen,
  mode,
  faculty,
  year,
  group,
  educLevelOptions,
  formEducOptions,
  onClose,
  onSubmit
}: GroupEditorModalProps) {
  const initialWindowState = useMemo(() => ({ x: 360, y: 120, width: 760, height: 620 }), [])
  const dialogRef = useRef<HTMLDivElement>(null)
  const { windowStyle, handleHeaderMouseDown, handleResizeMouseDown } = useWindowChrome({
    fitContentRef: dialogRef,
    defaultState: initialWindowState,
    minWidth: 620,
    minHeight: 480,
    storageKey: 'groups.groupEditorModal'
  })

  const [form, setForm] = useState<GroupEditorForm>(() => buildInitialForm({ mode, group, year, educLevelOptions, formEducOptions }))
  const [message, setMessage] = useState('')

  useEffect(() => {
    if (!isOpen) return
    setForm(buildInitialForm({ mode, group, year, educLevelOptions, formEducOptions }))
    setMessage('')
  }, [educLevelOptions, formEducOptions, group, isOpen, mode, year])

  useEffect(() => {
    if (!isOpen) return

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose])

  if (!isOpen) return null

  const title = mode === 'edit' ? 'Редактирование группы' : 'Создание группы'
  const canSubmit = Boolean(faculty && form.groupName.trim() && form.yearEnter.trim())

  const updateField = (field: keyof GroupEditorForm, value: string) => {
    setForm((current) => ({ ...current, [field]: value }))
    setMessage('')
  }

  const handleSubmit = () => {
    if (!canSubmit) {
      setMessage('Заполните факультет, год поступления и название группы.')
      return
    }

    onSubmit?.(form)
    setMessage('Форма подготовлена. Подключение сохранения в БД можно сделать следующим шагом.')
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center">
      <div className="absolute inset-0 bg-slate-900/15" onClick={onClose} />

      <div className={`${oneCWindowClassName} relative z-10 flex flex-col overflow-hidden select-none`} ref={dialogRef} style={windowStyle}>
        <div className={`${oneCHeaderClassName} flex items-center justify-between gap-4`} onMouseDown={handleHeaderMouseDown}>
          <div className="min-w-0">
            <h3 className="truncate text-lg font-semibold text-[#111827]">{title}</h3>
            <p className="mt-0.5 truncate text-xs text-[#64748b]">
              {faculty ? `${faculty.name} • NFirm: ${faculty.id}` : 'Факультет не выбран'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-7 w-7 cursor-pointer items-center justify-center text-xl font-bold text-[#475569] hover:bg-[#ece7cf] hover:text-[#111827]"
            title="Закрыть"
          >
            ×
          </button>
        </div>

        <div className="flex-1 overflow-auto bg-white p-4">
          <div className={`${oneCPanelClassName} mb-4 rounded-sm p-3`}>
            <div className="grid gap-3 md:grid-cols-[1fr_160px_160px]">
              <div>
                <label className={labelClassName}>Факультет</label>
                <input className={inputClassName} value={faculty?.name ?? 'Факультет не выбран'} disabled />
              </div>
              <div>
                <label htmlFor="group-year-enter" className={labelClassName}>Год поступления</label>
                <input
                  id="group-year-enter"
                  className={inputClassName}
                  value={form.yearEnter}
                  onChange={(event) => updateField('yearEnter', event.target.value)}
                  inputMode="numeric"
                />
              </div>
              <div>
                <label htmlFor="group-course" className={labelClassName}>Курс</label>
                <input
                  id="group-course"
                  className={inputClassName}
                  value={form.course}
                  onChange={(event) => updateField('course', event.target.value)}
                  inputMode="numeric"
                />
              </div>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div>
              <label htmlFor="group-name" className={labelClassName}>Название группы</label>
              <input
                id="group-name"
                className={inputClassName}
                value={form.groupName}
                onChange={(event) => updateField('groupName', event.target.value)}
                placeholder="Например: 101"
              />
            </div>

            <div>
              <label htmlFor="group-students-count" className={labelClassName}>Студентов</label>
              <input
                id="group-students-count"
                className={inputClassName}
                value={form.studentsCount}
                onChange={(event) => updateField('studentsCount', event.target.value)}
                inputMode="numeric"
                placeholder="Количество студентов"
              />
            </div>

            <div>
              <label htmlFor="group-educ-level" className={labelClassName}>Уровень образования</label>
              <select
                id="group-educ-level"
                className={inputClassName}
                value={form.educLevelId}
                onChange={(event) => updateField('educLevelId', event.target.value)}
              >
                <option value="">Не выбран</option>
                {educLevelOptions.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="group-form-educ" className={labelClassName}>Форма обучения</label>
              <select
                id="group-form-educ"
                className={inputClassName}
                value={form.formEducId}
                onChange={(event) => updateField('formEducId', event.target.value)}
              >
                <option value="">Не выбрана</option>
                {formEducOptions.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-2">
              <label htmlFor="group-plan" className={labelClassName}>Учебный план</label>
              <input
                id="group-plan"
                className={inputClassName}
                value={form.planName}
                onChange={(event) => updateField('planName', event.target.value)}
                placeholder="Учебный план"
              />
            </div>

            <div className="lg:col-span-2">
              <label htmlFor="group-subplan" className={labelClassName}>Подплан</label>
              <input
                id="group-subplan"
                className={inputClassName}
                value={form.subPlanName}
                onChange={(event) => updateField('subPlanName', event.target.value)}
                placeholder="Подплан"
              />
            </div>

            <div className="lg:col-span-2">
              <label htmlFor="group-specialty" className={labelClassName}>Специальность</label>
              <input
                id="group-specialty"
                className={inputClassName}
                value={form.specialtyName}
                onChange={(event) => updateField('specialtyName', event.target.value)}
                placeholder="Специальность"
              />
            </div>
          </div>

          {message ? (
            <div className="mt-4 rounded-sm border border-[#f3d36b] bg-[#fff8d9] px-3 py-2 text-sm text-[#6b4b00]">
              {message}
            </div>
          ) : null}
        </div>

        <div className={`${oneCFooterClassName} flex items-center justify-between gap-3 px-4 py-3`}>
          <span className="text-xs text-[#64748b]">
            {mode === 'edit' && group?.Sub_Plan_ID ? `SubPlan ID: ${group.Sub_Plan_ID}` : 'Новая группа'}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-9 rounded-sm border border-[#aeb8c4] bg-white px-4 text-sm font-semibold text-[#111827] hover:bg-[#fff8d9]"
            >
              Отмена
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              className="h-9 rounded-sm bg-[#3b7fb3] px-4 text-sm font-semibold text-white hover:bg-[#326f9d] disabled:cursor-not-allowed disabled:bg-[#cbd5e1]"
              disabled={!canSubmit}
            >
              {mode === 'edit' ? 'Сохранить' : 'Создать'}
            </button>
          </div>
        </div>

        <ResizeHandles onResizeMouseDown={handleResizeMouseDown} />
      </div>
    </div>
  )
}
