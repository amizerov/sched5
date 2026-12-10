'use client'

import { useEffect, useMemo, useState } from 'react'
import PickerBase, { PickerItem } from './PickerBase'
import { getSubjects, Subject } from '@/lib/subjects'

export interface SubjectSelectionDetails {
  subjectOrderId?: number
  componentId?: number
  activityType?: string
  hours?: number
  totalHours?: number
  weeksCount?: number
  studentCount?: number
  subPlanId?: number
}

interface SubjectPickerProps {
  isOpen: boolean
  onClose: () => void
  onSelect: (
    subject: string,
    hours?: { lect: number; sem: number; lab: number; pract: number },
    subjectId?: number,
    details?: SubjectSelectionDetails
  ) => void
  selectedValue?: string
  subjects?: string[]
  facultyId?: number
  course?: string
  studyYear?: string
  semester?: string
  typeBusinessId?: number
  formEducId?: number
  subPlanId?: number
  planId?: number
}

function normalizeActivityType(value?: string): string | undefined {
  const raw = String(value ?? '').trim().toLowerCase()
  if (!raw) return undefined
  if (raw.includes('\u043b\u0435\u043a')) return '\u041b\u0435\u043a\u0446\u0438\u044f'
  if (raw.includes('\u0441\u0435\u043c')) return '\u0421\u0435\u043c\u0438\u043d\u0430\u0440'
  if (raw.includes('\u043b\u0430\u0431')) return '\u041b\u0430\u0431\u043e\u0440\u0430\u0442\u043e\u0440\u043d\u0430\u044f \u0440\u0430\u0431\u043e\u0442\u0430'
  if (raw.includes('\u043f\u0440\u0430\u043a')) return '\u041f\u0440\u0430\u043a\u0442\u0438\u043a\u0443\u043c'
  return String(value ?? '').trim()
}

function parseStudyYearStart(value?: string): number | null {
  const raw = String(value ?? '').trim()
  const match = raw.match(/^(\d{4})/)
  if (!match) return null
  const year = Number(match[1])
  return Number.isFinite(year) ? year : null
}

function parseCourse(value?: string): number | null {
  const course = Number.parseInt(String(value ?? '').replace(/\D/g, ''), 10)
  return Number.isFinite(course) && course > 0 ? course : null
}

function parseSemester(value?: string): number | null {
  const raw = String(value ?? '').trim().toLowerCase()
  if (!raw) return null
  if (raw === '1' || raw.includes('\u043e\u0441\u0435\u043d')) return 1
  if (raw === '2' || raw.includes('\u0432\u0435\u0441\u0435\u043d')) return 2
  return null
}

function buildSubtitle(subject: Subject): string {
  const parts: string[] = []
  const activityType = normalizeActivityType(subject.Activity_Type)
  const hoursPerWeek = subject.hoursPerWeek ?? subject.Hours_Per_Week
  const weeksCount = subject.weeksCount ?? subject.Weeks_Count
  const totalHours = subject.totalHours ?? subject.Total_Hours

  if (activityType) parts.push(activityType)
  if (hoursPerWeek != null) parts.push(`${hoursPerWeek} ч/нед`)
  if (weeksCount != null) parts.push(`${weeksCount} нед`)
  if (totalHours != null) parts.push(`всего ${totalHours} ч`)
  if (subject.SubPlanSpecializationText || subject.Subplan_Specialization || subject.Sub_Plan_Name) {
    parts.push(String(subject.SubPlanSpecializationText || subject.Subplan_Specialization || subject.Sub_Plan_Name))
  }
  if (subject.Group_Count != null) parts.push(`Групп: ${subject.Group_Count}`)
  if (subject.Student_Count != null) parts.push(`Студентов: ${subject.Student_Count}`)
  parts.push(`ID: ${subject.Subject_ID}`)

  return parts.join(' • ')
}

export default function SubjectPicker({
  isOpen,
  onClose,
  onSelect,
  selectedValue,
  subjects,
  facultyId,
  course,
  studyYear,
  semester,
  typeBusinessId = 1,
  formEducId,
  subPlanId,
  planId
}: SubjectPickerProps) {
  const [dbSubjects, setDbSubjects] = useState<Subject[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!isOpen || subjects) return
    if (!facultyId || !course || !studyYear || !semester) return

    const currentYear = parseStudyYearStart(studyYear)
    const courseNumber = parseCourse(course)
    const semesterNumber = parseSemester(semester)

    if (!currentYear || !courseNumber || !semesterNumber) return

    if (!planId) {
      setDbSubjects([])
      setError('PlanId is required')
      return
    }

    let cancelled = false

    const loadSubjects = async () => {
      setLoading(true)
      setError('')

      try {
        const yearEnter = currentYear - courseNumber + 1
        const result = await getSubjects(
          facultyId,
          yearEnter,
          currentYear,
          semesterNumber,
          typeBusinessId,
          formEducId,
          subPlanId,
          planId
        )

        if (cancelled) return

        if (result.success && result.subjects) {
          setDbSubjects(result.subjects)
        } else {
          setDbSubjects([])
          setError(result.error || 'Failed to load subjects')
        }
      } catch (err) {
        if (!cancelled) {
          setDbSubjects([])
          setError(err instanceof Error ? err.message : 'Failed to load subjects')
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    loadSubjects()

    return () => {
      cancelled = true
    }
  }, [course, facultyId, formEducId, isOpen, planId, semester, studyYear, subPlanId, subjects, typeBusinessId])

  const items = useMemo<PickerItem[]>(() => {
    if (subjects) {
      const normalizedSelectedValue = String(selectedValue || '').trim()
      const values = normalizedSelectedValue && !subjects.includes(normalizedSelectedValue)
        ? [normalizedSelectedValue, ...subjects]
        : subjects

      return values.map((subject, index) => ({
        id: index,
        label: subject,
        value: subject,
        subtitle: subject === normalizedSelectedValue ? 'Текущий предмет занятия' : ''
      }))
    }

    return dbSubjects.map((subject, index) => ({
      id: index,
      label: subject.Display_Name || subject.Subject_Name,
      value: `db:${index}`,
      subtitle: buildSubtitle(subject)
    }))
  }, [dbSubjects, selectedValue, subjects])

  const handleSelect = (item: PickerItem) => {
    if (String(item.value).startsWith('db:')) {
      const index = Number(item.id)
      const subjectData = Number.isInteger(index) ? dbSubjects[index] : undefined
      if (!subjectData) return

      onSelect(subjectData.Subject_Name, {
        lect: subjectData.Lect_Hours,
        sem: subjectData.Sem_Hours,
        lab: subjectData.Lab_Hours,
        pract: subjectData.Pract_Hours
      }, subjectData.Subject_ID, {
        subjectOrderId: subjectData.Subject_Order_ID,
        componentId: subjectData.Component_ID,
        activityType: normalizeActivityType(subjectData.Activity_Type),
        hours: subjectData.hoursPerWeek ?? subjectData.Hours_Per_Week,
        totalHours: subjectData.totalHours ?? subjectData.Total_Hours,
        weeksCount: subjectData.weeksCount ?? subjectData.Weeks_Count,
        studentCount: subjectData.Student_Count,
        subPlanId: subjectData.Sub_Plan_ID
      })
      return
    }

    onSelect(item.value)
  }

  return (
    <PickerBase
      isOpen={isOpen}
      onClose={onClose}
      title={loading ? 'Загрузка предметов...' : 'Выберите предмет'}
      items={items}
      onSelect={handleSelect}
      selectedValue={selectedValue}
      searchPlaceholder="Поиск предмета..."
      storageKey="subjectPickerModal"
      defaultSize={{ width: 600, height: 500 }}
      allowCustomInput={false}
      hideSearch
      loading={loading}
      error={error}
    />
  )
}
