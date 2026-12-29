'use client'

import { useState, useTransition, useEffect, useMemo, useRef } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import AppShell from '@/components/AppShell'
import { resolveSeriesPlanNavigation, type PlanFlowsSelection, type SeriesPlanNavigation } from '@/lib/series-plan-navigation'
import { validateScheduleData, saveSeriesToDatabase, SeriesData, getBellSchedules, getSubjectHours, getTermDates, getRoomRegularBusySlots, getStudentRegularBusySlots, getTeacherRegularBusySlots, getSeriesConflictContext, type RoomRegularBusySlot, type SeriesConflictContext, type SeriesTemplateSlot, type StudentRegularBusySlot, type SubjectHoursData, type TeacherRegularBusySlot, type TermDatesResult } from '../new/actions'
import { getSubPlanSummaryById } from '../actions'
import type { SubPlanRow } from '@/app/educplans/actions'
import { checkLessonPlacementAction, deleteSeries, loadSeriesForEdit, saveSeriesEdits } from '../[id]/actions'
import {
  loadSeriesRoomOccupancyOptions,
  removeSeriesFromRoomOccupancy,
  syncSeriesWithRoomOccupancy,
  type SeriesRoomOccupancyOptionsResult
} from '../[id]/room-occupancy-actions'
import RoomPicker from '@/components/modals/RoomPicker'
import SubjectPicker, { type SubjectSelectionDetails } from '@/components/modals/SubjectPicker'
import PrepodPicker from '@/components/modals/PrepodPicker'
import AudiencePicker from '@/components/modals/AudiencePicker'
import LessonPicker, { LessonData } from '@/components/modals/LessonPicker'
import {
  oneCFooterClassName,
  oneCHeaderClassName,
  oneCPanelClassName,
  oneCWindowClassName,
  ResizeHandles,
  useWindowChrome
} from '@/components/modals/windowChrome'
import Alert from '@/components/Alert'
import ConcurrencyConflictDialog from '@/components/ConcurrencyConflictDialog'
import { normalizeSeriesOccupancy } from '@/lib/series-occupancy'
import ScheduleAuditDialog from '@/components/ScheduleAuditDialog'
import { ValidationErrorCloud, OperationMessageCloud } from '@/components/InfoCloud'
import { useRoomCapacityWarning } from '@/components/RoomCapacityWarningProvider'
import LessonsTable, { LessonRecord } from './LessonsTable'
import ScheduleGrid, { TimeSlot, type ScheduleGridConflictReference } from './ScheduleGrid'
import BellScheme, { DEFAULT_BELL_SCHEDULES, getTimeSlotsByScheduleId, type BellSchedule } from '@/components/BellScheme'
import type { AudienceSummary } from '../../../../lib/audienceTypes'
import { useSeriesContext, type SeriesContextState } from '../../SeriesContext'
import {
  attachCreatedSeriesToPlanFlowLoads,
  initialPlanLoadAssignment,
  mergePlanLoadInputs,
  planLoadAssignmentKey,
  shouldIncludePlanLoadInEditor,
  type PlanLoadEditorAssignment
} from '@/lib/plan-load-editor-assignments'
import type { CommonSeriesPlanLoadInput } from '@/lib/plan-flow-types'
import SeriesEditorHelpDialog from './SeriesEditorHelpDialog'
import { OPEN_PAGE_HELP_EVENT } from '@/lib/pageHelp'
import {
  applyTemplateSavePolicy,
  getManualOverrideMask,
  MANUAL_OVERRIDE_MASK,
  type TemplateApplyMode
} from '@/lib/manual-overrides'
import { getTeachingChairs, type TeachingChairsResult } from '@/lib/teachers'
import { academicHoursToMinutes, durationToAcademicHours } from '@/lib/academic-hours'
import {
  buildSeriesEditorDraftStorageKey,
  parseSeriesEditorDraft,
  SERIES_EDITOR_DRAFT_VERSION
} from '@/lib/series-editor-draft'
import { normalizeSeriesPlacementMode, type SeriesPlacementMode } from '@/lib/series-placement-mode'
import { buildSelectedPlacements } from '@/lib/series-placement-projection'
import { buildSeriesOccurrenceDates } from '@/lib/series-occurrence-dates'
import { activeLessonsOutsidePeriod, calculatePeriodWeeks } from '@/lib/series-period'
import {
  assignStorageSlotIndexes,
  allocateStorageSlotIndex,
  createPlacementClientId,
  hasPlacementPairAnchor,
  inferPlacementTimeOverride,
  normalizeDraftPlacement,
  placementIdentity,
  placementsFromLegacyWeekTemplate,
  replacePlacementByIdentity,
  resolvePlacementDraftCapacity,
  updatePlacementTime,
  updateAbsolutePlacement,
  type SeriesPlacement
} from '@/lib/series-placement-state'
import { resolveLoadedSeriesSlotTimeOverride } from '@/lib/series-slot-time-override'
import {
  hasAssignedPlanLoadComposition,
  isUnplacedSeriesDraft,
  requiresCompositionForNewSeriesPlacement
} from '@/lib/series-draft-readiness'

// Типы данных на основе структуры БД
interface ScheduleFormData {
  facultet: string
  facultetId: number  // Добавляем ID факультета
  educPlanId?: number | null
  typeBusiness: number // Тип обучения (dbo.Type_Business)
  audiences: AudienceSummary[]
  subject: string
  subjectOrderId?: number
  componentId?: number
  subjectId?: number // Добавляем ID предмета
  expectedStudentCount?: number | null
  lessonType: string
  hours: string
  totalHours: string
  course: string
  year: string
  semester: string
  weeks: number // Количество недель в семестре
  componentWeeksCount?: number | null
  startWeek: number
  skipWeeks: number
  groups: string[]
  groupIds: Array<number | null>
  groupStudentCounts: Array<number | null> // Количество студентов в каждой группе
  auditoriya: string
  auditoriyaRoomId: number | null
  prepods: string[]
  prepodIds: Array<number | null> // Храним ID по тем же индексам, что и имена преподавателей
  hoursData?: { // Информация о часах по всем типам
    lect: number;
    sem: number;
    lab: number;
    pract: number;
  };
}

interface SeriesLesson {
  id?: string // Добавляем ID для редактирования
  seriesSlotId?: number | null
  day: number
  slot: number
  date: Date // Дата конкретного занятия
  startTime: string
  endTime: string
  auditoriya: string
  roomId?: number | null
  prepods: string[]
  weekNumbers: number[]
  academicHours: number
}

const SKIP_WEEKS_OPTIONS: Array<{ value: number; label: string }> = [
  { value: 0, label: 'Без пропуска' },
  { value: 1, label: 'Пропуск 1 недели' },
  { value: 2, label: 'Пропуск 2 недель' },
  { value: 3, label: 'Пропуск 3 недель' },
  { value: 4, label: 'Пропуск 4 недель' }
]

function getLessonClassTypeId(lessonType: string): number | null {
  switch (String(lessonType ?? '').trim()) {
    case 'Лекция':
      return 1
    case 'Семинар':
      return 2
    case 'Лабораторная работа':
      return 3
    case 'Практикум':
      return 4
    case 'Зачет':
    case 'Зачёт':
      return 5
    case 'Экзамен':
      return 5
    default:
      return null
  }
}

const EMPTY_HOURS_DATA: SubjectHoursData = {
  lect: 0,
  sem: 0,
  lab: 0,
  pract: 0
}

function hasAnySubjectHours(hoursData?: SubjectHoursData | null): boolean {
  return Boolean(hoursData && [hoursData.lect, hoursData.sem, hoursData.lab, hoursData.pract].some((value) => Number(value) > 0))
}

function formatLocalDate(date: Date): string {
  const year = date.getFullYear()
  const month = `${date.getMonth() + 1}`.padStart(2, '0')
  const day = `${date.getDate()}`.padStart(2, '0')
  return `${year}-${month}-${day}`
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date)
  next.setDate(next.getDate() + days)
  return next
}

function getWeekdayIndex(date: string): number | null {
  const value = new Date(`${date}T00:00:00`)
  if (Number.isNaN(value.getTime())) return null
  return (value.getDay() + 6) % 7
}

function normalizeGroupName(value: unknown): string {
  return String(value ?? '').trim().replace(/\s+/g, ' ').toLowerCase()
}

function deriveLegacyGroupsFromAudiences(audiences: AudienceSummary[]): Pick<ScheduleFormData, 'groups' | 'groupIds' | 'groupStudentCounts'> {
  const seen = new Set<string>()
  const groups: string[] = []
  const groupIds: Array<number | null> = []
  const groupStudentCounts: Array<number | null> = []

  for (const audience of audiences) {
    for (const group of audience.groups ?? []) {
      const key = `${group.groupId}|${group.groupName}`
      if (seen.has(key)) continue
      seen.add(key)

      groups.push(group.groupName)
      groupIds.push(group.groupId)
      groupStudentCounts.push(group.studentCount ?? null)
    }
  }

  return { groups, groupIds, groupStudentCounts }
}

function normalizeLoadedLessons(lessons: LessonRecord[]): LessonRecord[] {
  const hasSunday = lessons.some((lesson) => {
    const date = new Date(lesson.date)
    return !Number.isNaN(date.getTime()) && date.getDay() === 0
  })

  if (!hasSunday) return lessons

  return lessons.map((lesson) => {
    const date = new Date(lesson.date)
    if (Number.isNaN(date.getTime())) return lesson

    return {
      ...lesson,
      date: formatLocalDate(addDays(date, 1))
    }
  })
}

function applyInheritedAudiences(
  lessons: LessonRecord[],
  seriesAudiences: AudienceSummary[] | null | undefined
): LessonRecord[] {
  const audienceIds = (seriesAudiences ?? []).map((audience) => audience.id)
  const audienceNames = (seriesAudiences ?? []).map((audience) => audience.name)
  const audienceNameById = new Map(
    (seriesAudiences ?? []).map((audience) => [audience.id, audience.name] as const)
  )
  if (!audienceIds.length) return lessons

  return lessons.map((lesson) => {
    const hasManualAudienceOverride = Boolean(lesson.isManualOverride)
      && ((lesson.manualOverrideMask ?? 0) & MANUAL_OVERRIDE_MASK.GROUPS) === MANUAL_OVERRIDE_MASK.GROUPS
    if (hasManualAudienceOverride) return lesson

    if ((lesson.audienceIds?.length ?? 0) > 0) {
      if (lesson.groups.length > 0) return lesson
      const resolvedNames = lesson.audienceIds!
        .map((audienceId) => audienceNameById.get(audienceId) ?? '')
        .filter(Boolean)
      return resolvedNames.length > 0
        ? { ...lesson, groups: resolvedNames }
        : lesson
    }

    return {
      ...lesson,
      audienceIds: [...audienceIds],
      groups: [...audienceNames]
    }
  })
}

function restoreDraftPlanLoadAssignments(value: Record<string, unknown>): Record<string, PlanLoadEditorAssignment> {
  return Object.fromEntries(Object.entries(value).flatMap(([key, assignment]) => {
    if (!assignment || typeof assignment !== 'object' || Array.isArray(assignment)) return []
    const candidate = assignment as Partial<PlanLoadEditorAssignment>
    const audienceId = Number(candidate.audienceId)
    const sourceAudienceIds = Array.isArray(candidate.sourceAudienceIds)
      ? candidate.sourceAudienceIds
        .map(Number)
        .filter((id) => Number.isSafeInteger(id) && id > 0)
      : []
    return [[key, {
      audienceId: Number.isSafeInteger(audienceId) && audienceId > 0 ? audienceId : null,
      sourceAudienceIds
    }]]
  }))
}

function buildPlacementsFromLessons(lessons: LessonRecord[]): SeriesPlacement[] {
  const placements = new Map<string, SeriesPlacement>()
  for (const lesson of lessons) {
    const date = new Date(lesson.date)
    if (Number.isNaN(date.getTime())) continue

    const dayIndex = (date.getDay() + 6) % 7
    if (dayIndex < 0 || dayIndex > 5) continue
    const key = lesson.seriesSlotId != null
      ? `series-slot:${lesson.seriesSlotId}`
      : `legacy:${dayIndex}:${lesson.plannedSlotIndex ?? 'none'}:${lesson.startTime}:${lesson.endTime}`
    if (placements.has(key)) continue

    placements.set(key, {
      id: lesson.seriesSlotId ?? null,
      clientId: lesson.seriesSlotId == null ? createPlacementClientId() : null,
      placementMode: null,
      day: dayIndex,
      storageSlotIndex: lesson.plannedSlotIndex ?? null,
      canonicalPairIndex: null,
      paraNumId: null,
      paraNum: null,
      bellSchemaId: null,
      timeOverride: null,
      startTime: lesson.startTime,
      endTime: lesson.endTime,
      academicHours: lesson.academicHours ?? (durationToAcademicHours(
        (new Date(`2000-01-01T${lesson.endTime}:00`).getTime() - new Date(`2000-01-01T${lesson.startTime}:00`).getTime()) / 60000
      ) || 2),
      auditoriya: lesson.auditoriya || '',
      roomId: lesson.roomId ?? null,
      startWeek: null,
      endWeek: null,
      skipWeeks: null,
      comment: ''
    })
  }
  return Array.from(placements.values())
}

function buildPlacementsFromTemplateSlots(templateSlots: SeriesTemplateSlot[], timeSlots: TimeSlot[]): SeriesPlacement[] {
  return templateSlots.flatMap((templateSlot) => {
    if (!Number.isInteger(templateSlot.day) || templateSlot.day < 0 || templateSlot.day > 5) return []
    const placementMode = normalizeSeriesPlacementMode(templateSlot.placementMode)
    const canonicalPairIndex = templateSlot.paraNumId != null
      ? timeSlots.findIndex((slot) => slot.paraNumId === templateSlot.paraNumId)
      : templateSlot.paraNum != null
        ? timeSlots.findIndex((slot) => slot.number === templateSlot.paraNum)
        : -1
    const normativePair = canonicalPairIndex >= 0 ? timeSlots[canonicalPairIndex] : null
    return [{
      id: templateSlot.id ?? null,
      clientId: templateSlot.id == null ? createPlacementClientId() : null,
      placementMode,
      storageSlotIndex: templateSlot.storageSlotIndex ?? templateSlot.slot,
      canonicalPairIndex: canonicalPairIndex >= 0 ? canonicalPairIndex : null,
      paraNumId: templateSlot.paraNumId ?? null,
      paraNum: templateSlot.paraNum ?? null,
      bellSchemaId: templateSlot.bellSchemaId ?? null,
      timeOverride: resolveLoadedSeriesSlotTimeOverride({
        columnAvailable: templateSlot.timeOverridePersisted === true,
        persistedValue: templateSlot.timeOverride,
        inferredValue: inferPlacementTimeOverride({
          paraNumId: templateSlot.paraNumId ?? null,
          paraNum: templateSlot.paraNum ?? null,
          startTime: templateSlot.startTime,
          endTime: templateSlot.endTime
        }, normativePair)
      }),
      day: templateSlot.day,
      startTime: templateSlot.startTime,
      endTime: templateSlot.endTime,
      academicHours: Number(templateSlot.academicHours) > 0
        ? Number(templateSlot.academicHours)
        : durationToAcademicHours(
          (new Date(`2000-01-01T${templateSlot.endTime}:00`).getTime() - new Date(`2000-01-01T${templateSlot.startTime}:00`).getTime()) / 60000
        ) || 2,
      auditoriya: templateSlot.auditoriya || '',
      roomId: templateSlot.roomId ?? null,
      startWeek: templateSlot.startWeek ?? null,
      endWeek: templateSlot.endWeek ?? null,
      skipWeeks: templateSlot.skipWeeks ?? null,
      comment: templateSlot.comment ?? ''
    }]
  })
}

function deriveWeeksFromLessons(lessons: LessonRecord[]): number {
  if (!lessons.length) return 18

  const uniqueSlots = new Set(
    lessons.map((lesson) => {
      const date = new Date(lesson.date)
      const dayIndex = Number.isNaN(date.getTime()) ? -1 : (date.getDay() + 6) % 7
      return `${dayIndex}|${lesson.startTime}|${lesson.endTime}`
    })
  )

  const slotCount = uniqueSlots.size || 1
  return Math.max(1, Math.ceil(lessons.length / slotCount))
}

function normalizeStartWeek(value: unknown, weeksCount: number): number {
  const numeric = Number(value)
  const normalizedWeeks = Number.isFinite(weeksCount) && weeksCount > 0 ? Math.trunc(weeksCount) : 1
  if (!Number.isFinite(numeric) || numeric < 1) return 1
  return Math.max(1, Math.min(normalizedWeeks, Math.trunc(numeric)))
}

function normalizeSkipWeeks(value: unknown): number {
  const numeric = Number(value)
  if (!Number.isFinite(numeric) || numeric < 0) return 0
  return Math.max(0, Math.min(4, Math.trunc(numeric)))
}

function buildWeekPatternFromLegacyParity(weekParity: 'all' | 'odd' | 'even' | null | undefined): { startWeek: number; skipWeeks: number } | null {
  if (weekParity === 'odd') return { startWeek: 1, skipWeeks: 1 }
  if (weekParity === 'even') return { startWeek: 2, skipWeeks: 1 }
  if (weekParity === 'all') return { startWeek: 1, skipWeeks: 0 }
  return null
}

function shouldIncludeWeek(weekNumber: number, startWeek: number, skipWeeks: number): boolean {
  if (weekNumber < startWeek) return false
  return (weekNumber - startWeek) % (skipWeeks + 1) === 0
}

function getActiveWeekNumbers(weeksCount: number, startWeek: number, skipWeeks: number): number[] {
  const normalizedWeeks = Number.isFinite(weeksCount) && weeksCount > 0 ? Math.trunc(weeksCount) : 0
  const normalizedStartWeek = normalizeStartWeek(startWeek, Math.max(normalizedWeeks, 1))
  const normalizedSkipWeeks = normalizeSkipWeeks(skipWeeks)
  const weekNumbers: number[] = []

  for (let weekNumber = 1; weekNumber <= normalizedWeeks; weekNumber++) {
    if (shouldIncludeWeek(weekNumber, normalizedStartWeek, normalizedSkipWeeks)) {
      weekNumbers.push(weekNumber)
    }
  }

  return weekNumbers
}

function countWeeks(startWeek: number, endWeek: number, weekPattern: number): number {
  const normalizedEndWeek = Math.max(1, Math.trunc(Number(endWeek) || 1))
  const normalizedStartWeek = normalizeStartWeek(startWeek, normalizedEndWeek)
  const normalizedSkipWeeks = normalizeSkipWeeks(weekPattern)
  let count = 0

  for (let weekNumber = normalizedStartWeek; weekNumber <= normalizedEndWeek; weekNumber++) {
    if (shouldIncludeWeek(weekNumber, normalizedStartWeek, normalizedSkipWeeks)) {
      count += 1
    }
  }

  return count
}

function calcSlotHours(slot: Pick<SeriesPlacement, 'day' | 'startWeek' | 'endWeek' | 'skipWeeks' | 'academicHours'>, semesterWeeks: number, fallbackStartWeek: number, fallbackSkipWeeks: number, periodStart?: string | null, periodEnd?: string | null): number {
  const endWeek = normalizeStartWeek(slot.endWeek ?? semesterWeeks, semesterWeeks)
  const startWeek = normalizeStartWeek(slot.startWeek ?? fallbackStartWeek, endWeek)
  const skipWeeks = normalizeSkipWeeks(slot.skipWeeks ?? fallbackSkipWeeks)
  const occurrenceCount = periodStart
    ? buildSeriesOccurrenceDates({
        startDate: periodStart,
        endDate: periodEnd,
        dayOfWeek: slot.day,
        weeksCount: semesterWeeks,
        startWeek,
        endWeek,
        skipWeeks
      }).length
    : countWeeks(startWeek, endWeek, skipWeeks)
  return slot.academicHours * occurrenceCount
}

function calcPlacedHours(slots: SeriesPlacement[], semesterWeeks: number, fallbackStartWeek: number, fallbackSkipWeeks: number, periodStart?: string | null, periodEnd?: string | null): number {
  return slots
    .reduce((sum, slot) => sum + calcSlotHours(slot, semesterWeeks, fallbackStartWeek, fallbackSkipWeeks, periodStart, periodEnd), 0)
}

function formatSkipWeeksLabel(skipWeeks: number): string {
  if (skipWeeks === 1) return 'через неделю'
  if (skipWeeks > 1) return `пропуск ${skipWeeks} нед.`
  return 'каждую неделю'
}

function normalizePeriodInputDate(value: unknown): string {
  if (typeof value === 'string') {
    const raw = value.trim()
    const isoMatch = raw.match(/^(\d{4})-(\d{2})-(\d{2})/)
    if (isoMatch) return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`
    const russianMatch = raw.match(/^(\d{2})\.(\d{2})\.(\d{4})$/)
    if (russianMatch) return `${russianMatch[3]}-${russianMatch[2]}-${russianMatch[1]}`
  }
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`
  }
  return ''
}

function inferWeekPatternFromLessons(
  lessons: LessonRecord[],
  weeksCount: number,
  periodStartDate: string | null | undefined,
  fallbackYear: string,
  fallbackSemester: string
): { startWeek: number; skipWeeks: number } | null {
  if (!lessons.length || weeksCount < 1) return null

  const baseDate = periodStartDate
    ? new Date(`${periodStartDate}T00:00:00`)
    : new Date(
        Number.parseInt(fallbackYear.split('-')[0], 10) || new Date().getFullYear(),
        fallbackSemester === 'Весенний' ? 1 : 8,
        1
      )

  if (Number.isNaN(baseDate.getTime())) return null

  const firstMonday = new Date(baseDate)
  const mondayOffset = (firstMonday.getDay() + 6) % 7
  firstMonday.setDate(firstMonday.getDate() - mondayOffset)

  const uniqueWeekNumbers = Array.from(
    new Set(
      lessons
        .map((lesson) => {
          const lessonDate = new Date(`${lesson.date}T00:00:00`)
          if (Number.isNaN(lessonDate.getTime())) return null

          const diffDays = Math.floor((lessonDate.getTime() - firstMonday.getTime()) / (24 * 60 * 60 * 1000))
          if (diffDays < 0) return null

          const weekNumber = Math.floor(diffDays / 7) + 1
          return weekNumber >= 1 && weekNumber <= weeksCount ? weekNumber : null
        })
        .filter((weekNumber): weekNumber is number => weekNumber != null)
    )
  ).sort((left, right) => left - right)

  if (!uniqueWeekNumbers.length) return null
  if (uniqueWeekNumbers.length === 1) {
    return {
      startWeek: normalizeStartWeek(uniqueWeekNumbers[0], weeksCount),
      skipWeeks: 0
    }
  }

  const interval = uniqueWeekNumbers[1] - uniqueWeekNumbers[0]
  if (!Number.isFinite(interval) || interval < 1 || interval > 5) return null

  const hasConsistentPattern = uniqueWeekNumbers.every((weekNumber, index, values) => {
    if (index === 0) return true
    return weekNumber - values[index - 1] === interval
  })

  if (!hasConsistentPattern) return null

  return {
    startWeek: normalizeStartWeek(uniqueWeekNumbers[0], weeksCount),
    skipWeeks: normalizeSkipWeeks(interval - 1)
  }
}

type SeriesEditorProps = {
  mode: 'create' | 'edit'
  seriesId?: string | null
  initialStep?: 'template' | 'list'
  origin?: 'board' | 'plan-flow'
  originSelection?: PlanFlowsSelection
}

type SaveSeriesRecordsResult = 'saved' | 'conflict' | 'failed'

type PlacementDraft = {
  identity: string | null
  clientId: string | null
  day: number
  canonicalPairIndex: number | null
  placementMode: SeriesPlacementMode | null
  paraNumId: number | null
  paraNum: number | null
  bellSchemaId: number | null
  timeOverride: boolean | null
  startTime: string
  endTime: string
  academicHours: number
  startWeek: number
  endWeek: number
  skipWeeks: number
  auditoriya: string
  roomId: number | null
  comment: string
}

function courseLabelFromContext(value: number | null | undefined): string | null {
  const course = Number(value)
  if (!Number.isInteger(course) || course < 1 || course > 6) return null
  const labels: Record<number, string> = {
    1: '1-ый',
    2: '2-ой',
    3: '3-ий',
    4: '4-ый',
    5: '5-ый',
    6: '6-ой'
  }
  return labels[course]
}

const primaryButtonClassName = 'inline-flex h-10 cursor-pointer items-center justify-center rounded-md bg-[#3b7fb3] px-4 text-sm font-semibold leading-4 text-white shadow-sm transition-colors hover:bg-[#326f9d] focus:outline-none focus:ring-2 focus:ring-[#3b82b6] focus:ring-offset-2 disabled:cursor-not-allowed disabled:bg-[#7fb0d4] disabled:opacity-70'
const secondaryButtonClassName = 'inline-flex h-10 cursor-pointer items-center justify-center rounded-md border border-[#cbd5e1] bg-white px-4 text-sm font-semibold leading-4 text-[#020817] shadow-sm transition-colors hover:bg-[#f8fafc] focus:outline-none focus:ring-2 focus:ring-[#3b82b6] focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50'
const dangerButtonClassName = 'inline-flex h-10 cursor-pointer items-center justify-center rounded-md bg-red-600 px-4 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50'
const cardClassName = 'rounded-lg border border-[#e2e8f0] bg-white shadow-[0_1px_3px_rgba(15,23,42,0.12),0_1px_2px_rgba(15,23,42,0.06)]'

export default function SeriesEditor(props: SeriesEditorProps) {
  const { state: seriesCtx, isHydrated } = useSeriesContext()
  const editorKey = props.mode === 'edit'
    ? `edit:${props.seriesId ?? ''}:${props.origin ?? 'direct'}:${JSON.stringify(props.originSelection ?? null)}`
    : `create:${isHydrated ? seriesCtx.editorSessionKey ?? 'direct' : 'hydrating'}`

  return <SeriesEditorInstance key={editorKey} {...props} />
}

function SeriesEditorInstance({ mode, seriesId = null, initialStep = 'template', origin, originSelection }: SeriesEditorProps) {
  const showRoomCapacityWarning = useRoomCapacityWarning()
  const router = useRouter()
  const editSeriesId = mode === 'edit' ? seriesId : null
  const isEditMode = Boolean(editSeriesId)
  const {
    state: navigationCtx,
    isHydrated: isSeriesContextHydrated,
    setState: setSeriesCtx
  } = useSeriesContext()
  const [editContext, setEditContext] = useState<Partial<SeriesContextState> | null>(null)
  const [loadedTimetableId, setLoadedTimetableId] = useState<number | null>(null)
  const [seriesPlanNavigation, setSeriesPlanNavigation] = useState<SeriesPlanNavigation | null>(null)
  const planFlowRequested = navigationCtx.source === 'plan-flow'
    && navigationCtx.planFlow != null
    && (!isEditMode || (origin === 'plan-flow' && !editContext && navigationCtx.planFlow.seriesId === Number(editSeriesId)
      && originSelection?.educPlanId === navigationCtx.educPlanId && originSelection?.kurs === navigationCtx.kurs))
  const activePlanFlow = planFlowRequested && (!isEditMode || (loadedTimetableId != null && loadedTimetableId === navigationCtx.timetableId))
  const isLocalEditContext = isEditMode && !activePlanFlow
  const seriesCtx = useMemo(() => editContext ? { ...navigationCtx, ...editContext } : navigationCtx, [navigationCtx, editContext])
  const editorReturnHref = activePlanFlow && seriesCtx.planFlow
    ? seriesCtx.planFlow.originHref
    : origin === 'board' ? '/schedule/board' : '/schedule/series'
  const [isPending, startTransition] = useTransition()
  const [isDeletePending, startDeleteTransition] = useTransition()
  const [isRoomOccupancyPending, startRoomOccupancyTransition] = useTransition()
  const [validationState, setValidationState] = useState<{ isValid: boolean; errors: string[] } | null>(null)
  const [operationMessage, setOperationMessage] = useState<string>('')
  const [currentStep, setCurrentStep] = useState<'template' | 'list'>(initialStep)
  const [isLoading, setIsLoading] = useState(true)
  const [isContextApplied, setIsContextApplied] = useState(false)
  const [isEditSeriesLoaded, setIsEditSeriesLoaded] = useState(false)
  const [isDeleteSeriesAlertOpen, setIsDeleteSeriesAlertOpen] = useState(false)
  const [isRoomOccupancyOpen, setIsRoomOccupancyOpen] = useState(false)
  const [roomOccupancyOptions, setRoomOccupancyOptions] = useState<SeriesRoomOccupancyOptionsResult | null>(null)
  const [selectedRoomOccupancyPoolId, setSelectedRoomOccupancyPoolId] = useState<number | null>(null)
  const [isHelpOpen, setIsHelpOpen] = useState(false)
  const [isAuditOpen, setIsAuditOpen] = useState(false)
  const [seriesRowVersion, setSeriesRowVersion] = useState<string | null>(null)
  const [expectedLessonVersions, setExpectedLessonVersions] = useState<Array<{ id: string; rowVersion: string }>>([])
  const [conflictEntity, setConflictEntity] = useState<string | null>(null)

  useEffect(() => {
    const openHelp = () => setIsHelpOpen(true)
    window.addEventListener(OPEN_PAGE_HELP_EVENT, openHelp)
    return () => window.removeEventListener(OPEN_PAGE_HELP_EVENT, openHelp)
  }, [])

  const [termDates, setTermDates] = useState<TermDatesResult | null>(null)
  const [periodDraft, setPeriodDraft] = useState<{ startDate: string; endDate: string }>({ startDate: '', endDate: '' })
  const periodTouchedRef = useRef(false)
  const [teachingChairs, setTeachingChairs] = useState<TeachingChairsResult>({
    source: null,
    chairNames: [],
    facultyNames: []
  })
  const [isTermDatesLoading, setIsTermDatesLoading] = useState(false)
  const [subPlanStudentCount, setSubPlanStudentCount] = useState<number | null>(null)
  const [subPlanNumber, setSubPlanNumber] = useState<string | null>(null)
  const [timetableName, setTimetableName] = useState<string | null>(null)
  const subPlanSummaryRequestedRef = useRef<string | null>(null)
  
  // Состояние модального окна выбора аудитории
  const [isAuditoriumModalOpen, setIsAuditoriumModalOpen] = useState(false)
  const [modalContext, setModalContext] = useState<{ placementIdentity: string } | null>(null)
  const [isPlacementModalOpen, setIsPlacementModalOpen] = useState(false)
  const [placementDraft, setPlacementDraft] = useState<PlacementDraft | null>(null)
  const [templateSaveDialog, setTemplateSaveDialog] = useState<{
    isOpen: boolean
    manualCount: number
    cancelledCount: number
    additionalCount: number
    totalCount: number
    confirmOverwrite: boolean
  }>({
    isOpen: false,
    manualCount: 0,
    cancelledCount: 0,
    additionalCount: 0,
    totalCount: 0,
    confirmOverwrite: false
  })
  const templateSaveWindowRef = useRef<HTMLDivElement>(null)
  const templateSaveWindow = useWindowChrome({
    fitContentRef: templateSaveWindowRef,
    defaultState: { x: 580, y: 250, width: 610, height: 300 },
    minWidth: 560,
    minHeight: 260,
    storageKey: 'seriesTemplateSaveDialog'
  })
  const placementWindowRef = useRef<HTMLDivElement>(null)
  const placementWindow = useWindowChrome({
    fitContentRef: placementWindowRef,
    defaultState: { x: 560, y: 170, width: 720, height: 560 },
    minWidth: 620,
    minHeight: 460,
    storageKey: 'seriesPlacementDialog'
  })
  
  const [formData, setFormData] = useState<ScheduleFormData>({
    facultet: '',
    facultetId: 0,
    educPlanId: null,
    typeBusiness: 1, // По умолчанию: основное отделение
    audiences: [],
    subject: '',
    subjectOrderId: undefined,
    componentId: undefined,
    subjectId: undefined,
    expectedStudentCount: null,
    lessonType: '',
    hours: '',
    totalHours: '',
    course: '1-ый',
    year: '2025-2026',
    semester: 'Осенний',
    weeks: 1, // Безопасное временное значение до загрузки учебного периода
    componentWeeksCount: null,
    startWeek: 1,
    skipWeeks: 0,
    groups: [],
    groupIds: [],
    groupStudentCounts: [],
    auditoriya: '',
    auditoriyaRoomId: null,
    prepods: [],
    prepodIds: [],
    hoursData: { ...EMPTY_HOURS_DATA }
  })

  const applyPeriodDraft = (nextPeriod: { startDate: string; endDate: string }, markAsTouched = false) => {
    if (markAsTouched) periodTouchedRef.current = true
    setPeriodDraft(nextPeriod)

    const nextWeeks = calculatePeriodWeeks(nextPeriod.startDate, nextPeriod.endDate)
    if (!nextWeeks || nextWeeks <= 0) return

    setFormData((previous) => {
      const currentWeeks = Number(previous.weeks)
      const storedTotalHours = Number(previous.totalHours)
      const totalHours = Number.isFinite(storedTotalHours) && storedTotalHours > 0
        ? storedTotalHours
        : Number(previous.hours) > 0 && currentWeeks > 0
          ? Number(previous.hours) * currentWeeks
          : 0
      const nextHours = totalHours > 0 ? totalHours / nextWeeks : Number(previous.hours)
      return {
        ...previous,
        weeks: nextWeeks,
        startWeek: normalizeStartWeek(previous.startWeek, nextWeeks),
        hours: Number.isFinite(nextHours) && nextHours > 0 ? formatHoursValue(nextHours) : previous.hours,
        totalHours: totalHours > 0 ? formatHoursValue(totalHours) : previous.totalHours
      }
    })
  }

  const [isSubjectPickerOpen, setIsSubjectPickerOpen] = useState(false)
  const [isLessonTypeDropdownOpen, setIsLessonTypeDropdownOpen] = useState(false)
  const [isSaveActionsOpen, setIsSaveActionsOpen] = useState(false)
  const [isPrepodPickerOpen, setIsPrepodPickerOpen] = useState(false)
  const [isAudiencePickerOpen, setIsAudiencePickerOpen] = useState(false)
  const [planLoadAssignments, setPlanLoadAssignments] = useState<Record<string, PlanLoadEditorAssignment>>({})
  const [persistedPlanLoads, setPersistedPlanLoads] = useState<CommonSeriesPlanLoadInput[]>([])
  const planLoadAssignmentsContextRef = useRef<string | null>(null)
  const [selectedBellSchedule, setSelectedBellSchedule] = useState<number>(0)
  const [persistedSeriesBellScheduleId, setPersistedSeriesBellScheduleId] = useState<number | null>(null)
  const [showBellGuides, setShowBellGuides] = useState(true)
  const [bellSchedules, setBellSchedules] = useState<BellSchedule[]>(DEFAULT_BELL_SCHEDULES)
  const bellGuideChoiceRestoredRef = useRef(false)
  const [placements, setPlacements] = useState<SeriesPlacement[]>([])
  const selectedPlacements = useMemo(() => buildSelectedPlacements(placements), [placements])
  const [draftReadyStorageKey, setDraftReadyStorageKey] = useState<string | null>(null)
  const restoredDraftStorageKeyRef = useRef<string | null>(null)
  const lessonTypeDropdownRef = useRef<HTMLDivElement | null>(null)
  const saveActionsRef = useRef<HTMLDivElement | null>(null)

  const creationDraftStorageKey = !isEditMode && isSeriesContextHydrated
    ? buildSeriesEditorDraftStorageKey({
        timetableId: seriesCtx.timetableId,
        educPlanId: formData.educPlanId ?? seriesCtx.educPlanId,
        subPlanId: seriesCtx.subPlanId,
        compTermId: formData.componentId ?? seriesCtx.compTermId,
        subjectId: formData.subjectId ?? seriesCtx.subjectId,
        lessonTypeId: seriesCtx.lessonTypeId,
        planFlowClusterKey: activePlanFlow ? seriesCtx.planFlow?.clusterKey : null
      })
    : null

  const currentPlanFlowSeriesId = isEditMode && Number.isFinite(Number(editSeriesId))
    ? Number(editSeriesId)
    : seriesCtx.planFlow?.seriesId ?? null
  const isMainPlanFlowLoad = activePlanFlow && seriesCtx.planFlow?.loads.some((load) => (
    shouldIncludePlanLoadInEditor(load, currentPlanFlowSeriesId)
    && load.subPlanNum === 0
  )) === true

  useEffect(() => {
    if (!activePlanFlow || !seriesCtx.planFlow) {
      planLoadAssignmentsContextRef.current = null
      setPlanLoadAssignments({})
      return
    }

    const contextKey = [
      seriesCtx.planFlow.clusterKey,
      currentPlanFlowSeriesId ?? 'new',
      ...seriesCtx.planFlow.loads.map((load) => [
        planLoadAssignmentKey(load),
        load.audienceId ?? 'null',
        (load.seriesAudienceAssignments ?? []).map((item) => `${item.seriesId}:${item.audienceId ?? 'null'}`).join(',')
      ].join('='))
    ].join('|')
    if (planLoadAssignmentsContextRef.current === contextKey) return

    const initialAssignments: Record<string, PlanLoadEditorAssignment> = {}
    for (const load of seriesCtx.planFlow.loads) {
      if (!shouldIncludePlanLoadInEditor(load, currentPlanFlowSeriesId)) continue
      initialAssignments[planLoadAssignmentKey(load)] = initialPlanLoadAssignment(load, currentPlanFlowSeriesId)
    }
    setPlanLoadAssignments(initialAssignments)
    planLoadAssignmentsContextRef.current = contextKey
  }, [activePlanFlow, currentPlanFlowSeriesId, seriesCtx.planFlow])
  
  // Загрузка факультета из localStorage
  useEffect(() => {
    const savedFaculty = localStorage.getItem('selectedFaculty')
    const savedFacultyId = localStorage.getItem('selectedFacultyId')
    
    if (savedFaculty && savedFacultyId) {
      setFormData(prev => ({
        ...prev,
        facultet: savedFaculty,
        facultetId: parseInt(savedFacultyId)
      }))
      if (!isEditMode) setIsLoading(false)
    } else {
      // Если факультет не выбран, перенаправляем на главную страницу
      window.location.href = '/schedule'
    }
  }, [isEditMode])

  // Однократно применяем параметры из глобального контекста серии (если они есть)
  useEffect(() => {
    if (!isSeriesContextHydrated) return
    if (isContextApplied || isEditMode) return

    const patch: Partial<ScheduleFormData> = {}

    if (seriesCtx.educPlanId != null) patch.educPlanId = seriesCtx.educPlanId

    if (seriesCtx.academicYearStart != null) {
      const y = Number(seriesCtx.academicYearStart)
      if (Number.isFinite(y) && y > 1900) patch.year = `${y}-${y + 1}`
    }

    if (seriesCtx.semestr != null) {
      patch.semester = seriesCtx.semestr === 1 ? 'Осенний' : 'Весенний'
    }

    const contextCourseLabel = courseLabelFromContext(seriesCtx.kurs)
    if (contextCourseLabel) patch.course = contextCourseLabel

    if (seriesCtx.typeBusinessId != null) {
      const tb = Number(seriesCtx.typeBusinessId)
      if (Number.isFinite(tb) && tb > 0) patch.typeBusiness = tb
    }

    if (seriesCtx.subjectId != null) {
      patch.subjectId = seriesCtx.subjectId
      if (seriesCtx.subjectName) patch.subject = seriesCtx.subjectName
    }

    if (seriesCtx.lessonTypeName) {
      patch.lessonType = seriesCtx.lessonTypeName
    }

    if (seriesCtx.compTermId != null) {
      patch.componentId = seriesCtx.compTermId
    }

    if (seriesCtx.hoursPerWeek != null) {
      patch.hours = String(seriesCtx.hoursPerWeek)
      if (!isEditMode) patch.skipWeeks = 0
    }

    if (seriesCtx.weeksCount != null) {
      patch.weeks = seriesCtx.weeksCount
      patch.componentWeeksCount = seriesCtx.weeksCount
      patch.startWeek = normalizeStartWeek(patch.startWeek ?? 1, seriesCtx.weeksCount)
    }

    if (seriesCtx.totalHours != null) {
      patch.totalHours = String(seriesCtx.totalHours)
    } else if (seriesCtx.hoursPerWeek != null && seriesCtx.weeksCount != null) {
      patch.totalHours = String(seriesCtx.hoursPerWeek * seriesCtx.weeksCount)
    }

    if (activePlanFlow) {
      patch.expectedStudentCount = seriesCtx.studentCount
    }

    if (!isEditMode && seriesCtx.defaultPrepodName) {
      patch.prepods = [seriesCtx.defaultPrepodName]
      patch.prepodIds = [seriesCtx.defaultPrepodId]
    }

    setFormData((prev) => ({ ...prev, ...patch }))
    setIsContextApplied(true)
  }, [isContextApplied, isEditMode, isSeriesContextHydrated, seriesCtx])

  useEffect(() => {
    if (isEditMode || !isContextApplied || !creationDraftStorageKey) return
    if (restoredDraftStorageKeyRef.current === creationDraftStorageKey) return

    let draft = null
    try {
      draft = parseSeriesEditorDraft(window.sessionStorage.getItem(creationDraftStorageKey))
    } catch {
      draft = null
    }

    if (draft) {
      if (!bellSchedules.some((scheme) => scheme.id === draft.selectedBellSchedule)) return
      const audiences = draft.audiences.filter((audience): audience is AudienceSummary => (
        Boolean(audience)
        && typeof audience === 'object'
        && !Array.isArray(audience)
        && Number.isSafeInteger(Number((audience as { id?: unknown }).id))
        && typeof (audience as { name?: unknown }).name === 'string'
      ))
      setFormData((prev) => ({
        ...prev,
        prepods: draft.prepods,
        prepodIds: draft.prepodIds,
        audiences,
        groups: draft.groups,
        groupIds: draft.groupIds,
        groupStudentCounts: draft.groupStudentCounts,
        auditoriya: draft.auditoriya,
        auditoriyaRoomId: draft.auditoriyaRoomId,
        startWeek: normalizeStartWeek(draft.startWeek, prev.weeks),
        skipWeeks: normalizeSkipWeeks(draft.skipWeeks)
      }))
      bellGuideChoiceRestoredRef.current = true
      setSelectedBellSchedule(draft.selectedBellSchedule)
      setShowBellGuides(draft.showBellGuides)
      const restoredPlacementsRaw = draft.placements.length
        ? draft.placements.map(normalizeDraftPlacement).filter((placement): placement is SeriesPlacement => placement != null)
        : placementsFromLegacyWeekTemplate(draft.legacyWeekTemplate ?? [])
      const draftTimeSlots = getTimeSlotsByScheduleId(draft.selectedBellSchedule, bellSchedules)
      const restoredPlacements = restoredPlacementsRaw.map((placement) => {
        if (!hasPlacementPairAnchor(placement)) return { ...placement, canonicalPairIndex: null, timeOverride: null }
        const canonicalPairIndex = placement.canonicalPairIndex ?? draftTimeSlots.findIndex((slot) => (
          (placement.paraNumId != null && slot.paraNumId === placement.paraNumId)
          || (placement.paraNum != null && slot.number === placement.paraNum)
        ))
        const normativePair = canonicalPairIndex >= 0 ? draftTimeSlots[canonicalPairIndex] : null
        return {
          ...placement,
          canonicalPairIndex: canonicalPairIndex >= 0 ? canonicalPairIndex : null,
          timeOverride: placement.timeOverride ?? inferPlacementTimeOverride(placement, normativePair)
        }
      })
      setPlacements(restoredPlacements)
      setPlanLoadAssignments(restoreDraftPlanLoadAssignments(draft.planLoadAssignments))
    }

    restoredDraftStorageKeyRef.current = creationDraftStorageKey
    setDraftReadyStorageKey(creationDraftStorageKey)
  }, [bellSchedules, creationDraftStorageKey, isContextApplied, isEditMode])

  useEffect(() => {
    if (
      isEditMode
      || !creationDraftStorageKey
      || draftReadyStorageKey !== creationDraftStorageKey
    ) return

    try {
      window.sessionStorage.setItem(creationDraftStorageKey, JSON.stringify({
        version: SERIES_EDITOR_DRAFT_VERSION,
        savedAt: new Date().toISOString(),
        selectedBellSchedule,
        showBellGuides,
        prepods: formData.prepods,
        prepodIds: formData.prepodIds,
        audiences: formData.audiences,
        groups: formData.groups,
        groupIds: formData.groupIds,
        groupStudentCounts: formData.groupStudentCounts,
        auditoriya: formData.auditoriya,
        auditoriyaRoomId: formData.auditoriyaRoomId,
        startWeek: formData.startWeek,
        skipWeeks: formData.skipWeeks,
        placements,
        planLoadAssignments
      }))
    } catch {
      // The form stays usable when browser storage is unavailable.
    }
  }, [
    creationDraftStorageKey,
    draftReadyStorageKey,
    formData.audiences,
    formData.auditoriya,
    formData.auditoriyaRoomId,
    formData.groupIds,
    formData.groupStudentCounts,
    formData.groups,
    formData.prepodIds,
    formData.prepods,
    formData.skipWeeks,
    formData.startWeek,
    isEditMode,
    showBellGuides,
    planLoadAssignments,
    selectedBellSchedule,
    placements
  ])

  useEffect(() => {
    if (isEditMode) return
    const typeBusinessId = Number(seriesCtx.typeBusinessId)
    if (!Number.isFinite(typeBusinessId) || typeBusinessId <= 0) return

    setFormData((prev) => (
      prev.typeBusiness === typeBusinessId
        ? prev
        : { ...prev, typeBusiness: typeBusinessId }
    ))
  }, [isEditMode, seriesCtx.typeBusinessId])

  useEffect(() => {
    const facultyId = Number(formData.facultetId)
    const academicYearStart = Number(seriesCtx.academicYearStart)
    const subjectName = formData.subject.trim()
    const subjectId = formData.subjectId ?? seriesCtx.subjectId ?? null

    if (
      !Number.isInteger(facultyId)
      || facultyId <= 0
      || !Number.isInteger(academicYearStart)
      || academicYearStart < 1900
      || !subjectName
    ) {
      setTeachingChairs({ source: null, chairNames: [], facultyNames: [] })
      return
    }

    let cancelled = false
    setTeachingChairs({ source: null, chairNames: [], facultyNames: [] })

    getTeachingChairs(facultyId, subjectName, subjectId, academicYearStart)
      .then((result) => {
        if (!cancelled) setTeachingChairs(result)
      })
      .catch((error) => {
        console.error('Failed to load teaching chairs', error)
        if (!cancelled) setTeachingChairs({ source: null, chairNames: [], facultyNames: [] })
      })

    return () => {
      cancelled = true
    }
  }, [
    formData.facultetId,
    formData.subject,
    formData.subjectId,
    seriesCtx.academicYearStart,
    seriesCtx.subjectId
  ])

  useEffect(() => {
    if (isEditMode || activePlanFlow) return
    const cachedSubPlanId = Number(seriesCtx.subPlanId)
    const hasCachedSubPlanSummary = Number.isFinite(cachedSubPlanId)
      && cachedSubPlanId > 0
      && Boolean(seriesCtx.subPlanName)
      && seriesCtx.studentCount != null

    if (hasCachedSubPlanSummary) {
      setSubPlanStudentCount(seriesCtx.studentCount)
      setSubPlanNumber(seriesCtx.subPlanNumber ?? null)
      return
    }

    if (
      !formData.facultetId ||
      !seriesCtx.educPlanId ||
      !seriesCtx.subPlanId ||
      !seriesCtx.academicYearStart ||
      !seriesCtx.kurs ||
      !seriesCtx.semestr
    ) {
      setSubPlanStudentCount(null)
      setSubPlanNumber(null)
      return
    }

    const requestKey = [formData.facultetId, seriesCtx.educPlanId, seriesCtx.subPlanId, seriesCtx.academicYearStart, seriesCtx.kurs].join('|')
    if (subPlanSummaryRequestedRef.current === requestKey) return
    subPlanSummaryRequestedRef.current = requestKey

    let cancelled = false

    getSubPlanSummaryById({
      facultyId: formData.facultetId,
      planId: seriesCtx.educPlanId,
      subPlanId: seriesCtx.subPlanId,
      academicYearStart: seriesCtx.academicYearStart,
      kurs: seriesCtx.kurs
    })
      .then((summary) => {
        if (!cancelled) {
          setSubPlanStudentCount(summary?.studentCount ?? null)
          setSubPlanNumber(summary?.subPlanNumber ?? null)
          if (summary) {
            setSeriesCtx({
              subPlanName: summary.subPlanName,
              subPlanNumber: summary.subPlanNumber,
              studentCount: summary.studentCount
            })
          }
        }
      })
      .catch((error) => {
        console.error('Failed to load subplan student count', error)
        if (!cancelled) {
          setSubPlanStudentCount(null)
          setSubPlanNumber(null)
        }
      })

    return () => {
      cancelled = true
    }
  }, [
    formData.facultetId,
    isEditMode,
    activePlanFlow,
    seriesCtx.educPlanId,
    seriesCtx.subPlanId,
    seriesCtx.academicYearStart,
    seriesCtx.kurs,
    seriesCtx.semestr,
    seriesCtx.subPlanName,
    seriesCtx.subPlanNumber,
    seriesCtx.studentCount,
    setSeriesCtx
  ])

  // Загружаем список подпланов при смене учебного плана / курса
  useEffect(() => {
    setTimetableName(seriesCtx.timetableName ?? null)
  }, [seriesCtx.timetableName])

  useEffect(() => {
    const timetableId = Number(seriesCtx.timetableId)
    if (!Number.isSafeInteger(timetableId) || timetableId <= 0) return
    let cancelled = false
    getBellSchedules({ timetableId }).then((result) => {
      if (cancelled || !result.success) return
      setBellSchedules(result.schedules)
      if (result.schedules.length === 0) {
        setSelectedBellSchedule(0)
        setShowBellGuides(false)
        return
      }
      setSelectedBellSchedule((current) => bellGuideChoiceRestoredRef.current && result.schedules.some((scheme) => scheme.id === current)
        ? current
        : result.schedules.find((scheme) => scheme.isDefault)?.id ?? result.schedules[0].id)
      if (!bellGuideChoiceRestoredRef.current) setShowBellGuides(true)
    })
    return () => { cancelled = true }
  }, [seriesCtx.timetableId])

  useEffect(() => {
    if (!isSeriesContextHydrated || !editSeriesId || isEditSeriesLoaded || !formData.facultetId) return

    let cancelled = false
    setIsLoading(true)

    loadSeriesForEdit(editSeriesId)
      .then((data) => {
        if (cancelled) return

        const isReturningToPlanFlow = planFlowRequested && data.series.timetableId != null && data.series.timetableId === navigationCtx.timetableId
        if (!data.loadError) {
          setSeriesPlanNavigation(resolveSeriesPlanNavigation(data.series, originSelection))
        }
        setLoadedTimetableId(data.series.timetableId ?? null)
        const loadedLessons = applyInheritedAudiences(
          normalizeLoadedLessons(data.lessons || []),
          data.series.audiences
        )
        const loadedWeeks = data.series.weeksCount ?? deriveWeeksFromLessons(loadedLessons)
        const nextBellScheduleId = data.series.bellScheduleId || 1
        const ownStartDate = normalizePeriodInputDate(data.series.startDate)
        const ownEndDate = normalizePeriodInputDate(data.series.endDate)
        if (!periodTouchedRef.current) {
          applyPeriodDraft({
            startDate: ownStartDate || periodDraft.startDate,
            endDate: ownEndDate || periodDraft.endDate
          })
        }
        if (!ownStartDate || !ownEndDate) {
          const fallbackPlanId = data.series.educPlanId ?? planId
          const fallbackYearStudy = data.series.academicYearStart ?? yearStudy
          const fallbackTerm = data.series.semestr != null && data.series.kursNumber != null
            ? (Number(data.series.kursNumber) - 1) * 2 + Number(data.series.semestr)
            : term
          if (fallbackPlanId && fallbackYearStudy && fallbackTerm) {
            getTermDates({
              planId: Number(fallbackPlanId),
              yearStudy: Number(fallbackYearStudy),
              term: Number(fallbackTerm)
            }).then((stageDates) => {
              if (cancelled || !stageDates.success || periodTouchedRef.current) return
              applyPeriodDraft({
                startDate: ownStartDate || normalizePeriodInputDate(stageDates.startDate),
                endDate: ownEndDate || normalizePeriodInputDate(stageDates.endDate)
              })
            })
          }
        }
        setPersistedSeriesBellScheduleId(data.series.bellScheduleId ?? null)
        const inferredWeekPattern = inferWeekPatternFromLessons(
          loadedLessons,
          loadedWeeks,
          ownStartDate,
          data.series.year || formData.year,
          data.series.semester || formData.semester
        )
        const legacyWeekPattern = buildWeekPatternFromLegacyParity(data.series.weekParity)

        const loadedPlacements = data.templateSlots?.length
          ? buildPlacementsFromTemplateSlots(data.templateSlots, getTimeSlotsByScheduleId(nextBellScheduleId, bellSchedules))
          : buildPlacementsFromLessons(loadedLessons)
        const loadedRooms = new Map<string, { name: string; roomId: number | null }>()
        for (const placement of loadedPlacements) {
          if (!placement.auditoriya) continue
          const roomId = Number.isFinite(Number(placement.roomId)) && Number(placement.roomId) > 0
            ? Number(placement.roomId)
            : null
          loadedRooms.set(`${roomId ?? 'name'}:${placement.auditoriya}`, {
            name: placement.auditoriya,
            roomId
          })
        }
        const loadedCommonRoom = loadedRooms.size === 1
          ? Array.from(loadedRooms.values())[0]
          : null

        setFormData((prev) => ({
          ...prev,
          educPlanId: data.series.educPlanId ?? prev.educPlanId ?? null,
          typeBusiness: data.series.typeBusinessId ?? prev.typeBusiness,
          audiences: data.series.audiences?.length ? data.series.audiences : prev.audiences,
          subject: data.series.subject || prev.subject,
          subjectId: data.series.subjectId ?? prev.subjectId,
          lessonType: data.series.lessonType || prev.lessonType,
          hours: data.series.componentHoursPerWeek != null ? String(data.series.componentHoursPerWeek) : (data.series.hours || prev.hours),
          totalHours: data.series.componentTotalHours != null
            ? String(data.series.componentTotalHours)
            : Number(data.series.hours) > 0 && (data.series.componentWeeksCount ?? loadedWeeks) > 0
              ? String(Number(data.series.hours) * (data.series.componentWeeksCount ?? loadedWeeks))
              : prev.totalHours,
          year: data.series.year || prev.year,
          semester: data.series.semester || prev.semester,
          course: (isReturningToPlanFlow ? courseLabelFromContext(navigationCtx.kurs) : null) ?? data.series.course,
          componentId: isReturningToPlanFlow ? navigationCtx.compTermId ?? undefined : undefined,
          expectedStudentCount: isReturningToPlanFlow ? navigationCtx.studentCount : null,
          weeks: data.series.componentWeeksCount ?? loadedWeeks,
          componentWeeksCount: data.series.componentWeeksCount ?? null,
          startWeek: normalizeStartWeek(
            data.series.startWeek ?? inferredWeekPattern?.startWeek ?? legacyWeekPattern?.startWeek ?? prev.startWeek,
            data.series.componentWeeksCount ?? loadedWeeks
          ),
          skipWeeks: normalizeSkipWeeks(
            data.series.skipWeeks ?? inferredWeekPattern?.skipWeeks ?? legacyWeekPattern?.skipWeeks ?? prev.skipWeeks
          ),
          prepods: data.series.prepods || prev.prepods,
          prepodIds: data.series.prepodIds || prev.prepodIds,
          auditoriya: loadedCommonRoom?.name ?? data.series.defaultRoomName ?? '',
          auditoriyaRoomId: loadedCommonRoom?.roomId ?? data.series.defaultRoomId ?? null,
          ...(data.series.audiences?.length
            ? deriveLegacyGroupsFromAudiences(data.series.audiences)
            : {
                groups: data.series.groups?.length ? data.series.groups : prev.groups,
                groupIds: data.series.groupIds?.length ? data.series.groupIds : prev.groupIds,
                groupStudentCounts: data.series.groupStudentCounts?.length ? data.series.groupStudentCounts : prev.groupStudentCounts
              })
        }))

        setPersistedPlanLoads(data.series.planLoads ?? [])
        if (isReturningToPlanFlow && data.series.planLoads?.length) {
          setPlanLoadAssignments((current) => {
            const next = { ...current }
            for (const load of data.series.planLoads ?? []) {
              next[planLoadAssignmentKey(load)] = {
                audienceId: load.audienceId,
                sourceAudienceIds: []
              }
            }
            return next
          })
        }

        setLessonRecords(loadedLessons)
        setSeriesRowVersion(data.series.rowVersion ?? null)
        setExpectedLessonVersions(loadedLessons.flatMap((lesson) => (
          lesson.rowVersion ? [{ id: lesson.id, rowVersion: lesson.rowVersion }] : []
        )))
        setPlacements(loadedPlacements)
        setCurrentStep(initialStep)
        setTimetableName(data.series.timetableName ?? seriesCtx.timetableName ?? null)

        if (isReturningToPlanFlow) {
          // Контекст потока является адресом возврата. Данные загруженной серии
          // не должны подменять в нём учебный план или курс.
          setSeriesCtx((prev) => ({
            timetableId: prev.timetableId ?? data.series.timetableId ?? null,
            timetableName: prev.timetableName ?? data.series.timetableName ?? null,
            educPlanId: prev.educPlanId ?? data.series.educPlanId ?? null
          }))
        } else {
          setEditContext({
            timetableId: data.series.timetableId ?? null,
            timetableName: data.series.timetableName ?? null,
            educPlanId: data.series.educPlanId ?? null,
            educPlanName: data.series.educPlanName ?? null,
            subPlanId: data.series.contextSubPlanId ?? null,
            subPlanName: data.series.subPlanName ?? null,
            subPlanNumber: data.series.subPlanNumber ?? null,
            studentCount: data.series.studentCount ?? null,
            typeBusinessId: data.series.typeBusinessId ?? null,
            educationLevelId: data.series.educationLevelId ?? null,
            educationLevelName: data.series.educationLevelName ?? null,
            formEducId: data.series.formEducId ?? null,
            formEducName: data.series.formEducName ?? null,
            academicYearStart: data.series.academicYearStart ?? null,
            semestr: data.series.semestr ?? null,
            kurs: data.series.kursNumber ?? null,
            subjectId: data.series.subjectId ?? null,
            subjectName: data.series.subject || null,
            lessonTypeId: data.series.classTypeId ?? null,
            lessonTypeName: data.series.lessonType || null
          })
        }

        if (data.loadError) {
          setOperationMessage(`Часть данных занятия не удалось загрузить: ${data.loadError}`)
        }

        setIsEditSeriesLoaded(true)
      })
      .catch((error) => {
        if (cancelled) return
        setOperationMessage(
          `Ошибка загрузки шаблона занятия: ${error instanceof Error ? error.message : 'Неизвестная ошибка'}`
        )
        setIsEditSeriesLoaded(true)
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [editSeriesId, formData.facultetId, initialStep, isEditSeriesLoaded, isSeriesContextHydrated, navigationCtx.compTermId, navigationCtx.kurs, navigationCtx.studentCount, navigationCtx.timetableId, originSelection, planFlowRequested, setSeriesCtx])

  useEffect(() => {
    // The selected picker row is the sole source of load and lesson type.
    return

    if (!formData.facultetId || !formData.subject) return
    if (hasAnySubjectHours(formData.hoursData) && formData.expectedStudentCount != null) return

    let cancelled = false
    const requestedSubject = formData.subject

    getSubjectHours({
      facultyId: formData.facultetId,
      subjectId: formData.subjectId ?? null,
      subjectName: formData.subject,
      course: formData.course,
      year: formData.year,
      semester: formData.semester,
      typeBusinessId: formData.typeBusiness,
      formEducId: seriesCtx.formEducId ?? null,
      subPlanId: seriesCtx.subPlanId ?? null,
      planId: formData.educPlanId ?? seriesCtx.educPlanId ?? null
    })
      .then((result) => {
        if (cancelled || !result.success || !hasAnySubjectHours(result.hours)) return

        setFormData((prev) => {
          if (prev.subject !== requestedSubject) return prev

          const nextHours = getHoursForLessonType(prev.lessonType, result.hours)
          return {
            ...prev,
            subjectId: result.subjectId ?? prev.subjectId,
            hoursData: result.hours,
            hours: nextHours > 0 ? String(nextHours) : prev.hours,
            totalHours: nextHours > 0 ? String(nextHours * prev.weeks) : prev.totalHours,
            expectedStudentCount: result.studentCount ?? prev.expectedStudentCount
          }
        })
      })
      .catch((error) => {
        console.error('Не удалось автоматически загрузить часы предмета:', error)
      })

    return () => {
      cancelled = true
    }
  }, [
    formData.course,
    formData.educPlanId,
    formData.expectedStudentCount,
    formData.facultetId,
    formData.hoursData,
    formData.semester,
    formData.subject,
    formData.subjectId,
    formData.typeBusiness,
    formData.year,
    seriesCtx.educPlanId,
    seriesCtx.formEducId,
    seriesCtx.subPlanId
  ])

  useEffect(() => {
    if (!isLessonTypeDropdownOpen) return

    const handlePointerDown = (event: MouseEvent) => {
      if (lessonTypeDropdownRef.current && !lessonTypeDropdownRef.current.contains(event.target as Node)) {
        setIsLessonTypeDropdownOpen(false)
      }
    }

    document.addEventListener('mousedown', handlePointerDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
    }
  }, [isLessonTypeDropdownOpen])

  useEffect(() => {
    if (!isSaveActionsOpen) return

    const handlePointerDown = (event: MouseEvent) => {
      if (saveActionsRef.current && !saveActionsRef.current.contains(event.target as Node)) {
        setIsSaveActionsOpen(false)
      }
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsSaveActionsOpen(false)
    }

    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isSaveActionsOpen])

  const yearStudy = seriesCtx.academicYearStart != null ? Number(seriesCtx.academicYearStart) : null
  const term = seriesCtx.kurs != null && seriesCtx.semestr != null ? (Number(seriesCtx.kurs) - 1) * 2 + Number(seriesCtx.semestr) : null
  const planId = seriesCtx.educPlanId != null ? Number(seriesCtx.educPlanId) : null
  const yearEnter = (() => {
    if (!yearStudy || !term || !Number.isFinite(yearStudy) || !Number.isFinite(term) || term <= 0) return undefined
    return yearStudy - Math.floor((term - 1) / 2)
  })()
  const totalSelectedStudents = formData.groupStudentCounts.reduce<number>((sum, count) => {
    return sum + (typeof count === 'number' && count > 0 ? count : 0)
  }, 0)
  const displayAudience = formData.audiences.find((audience) => audience.type === 'stream' || (audience.groups?.length ?? 0) > 1)
    ?? formData.audiences[0]
    ?? null
  const displayAudienceCount = displayAudience
    ? displayAudience.plannedMemberCount ?? displayAudience.effectiveMemberCount ?? displayAudience.expectedCount ?? displayAudience.actualMemberCount ?? displayAudience.memberCount ?? totalSelectedStudents
    : totalSelectedStudents
  const displayAudienceLabel = displayAudience
    ? formData.audiences.length > 1
      ? `${formData.audiences.length} состава (${formData.audiences.reduce((sum, audience) => sum + (audience.plannedMemberCount ?? audience.effectiveMemberCount ?? audience.expectedCount ?? audience.actualMemberCount ?? audience.memberCount ?? 0), 0)} чел.)`
      : `${displayAudience.name || 'Состав слушателей'}${displayAudienceCount > 0 ? ` (${displayAudienceCount} чел.)` : ''}`
    : ''
  const expectedSubjectStudents = formData.expectedStudentCount

  const formatAcademicYear = (start: number | null): string => {
    if (!start) return '—'
    return `${start}–${start + 1}`
  }

  const formatSemestr = (s: number | null): string => {
    if (s === 1) return 'Осенний'
    if (s === 2) return 'Весенний'
    return '—'
  }

  // Подтягиваем даты начала/окончания серии (терма) строго из SeriesContextState
  useEffect(() => {
    if (!planId || !yearStudy || !term) {
      setTermDates(null)
      return
    }

    let cancelled = false
    setIsTermDatesLoading(true)
    getTermDates({ planId, yearStudy, term })
      .then((res) => {
        if (!cancelled) {
          setTermDates(res)
          if (res.success && !isEditMode && !periodTouchedRef.current && !periodDraft.startDate && !periodDraft.endDate) {
            applyPeriodDraft({
              startDate: normalizePeriodInputDate(res.startDate),
              endDate: normalizePeriodInputDate(res.endDate)
            })
          }
        }
      })
      .finally(() => {
        if (!cancelled) setIsTermDatesLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [planId, yearStudy, term])

  // Для нового занятия учебный календарь задаёт начальный период.
  // У существующей серии приоритет имеют её собственные даты и weeks_count.
  useEffect(() => {
    if (!termDates?.success) return
    if (isEditMode) return
    const w = termDates.durationWeeks
    if (w == null) return
    const weeks = Number(w)
    if (!Number.isFinite(weeks) || weeks <= 0) return
    setFormData((prev) => {
      if (prev.componentWeeksCount != null) return prev
      const nextStartWeek = normalizeStartWeek(prev.startWeek, weeks)
      if (prev.weeks === weeks && prev.startWeek === nextStartWeek) return prev
      return { ...prev, weeks, startWeek: nextStartWeek }
    })
  }, [isEditMode, termDates])

  const [teacherBusySlots, setTeacherBusySlots] = useState<TeacherRegularBusySlot[]>([])
  const [roomBusySlots, setRoomBusySlots] = useState<RoomRegularBusySlot[]>([])
  const [studentBusySlots, setStudentBusySlots] = useState<StudentRegularBusySlot[]>([])
  const [conflictContextReferences, setConflictContextReferences] = useState<ScheduleGridConflictReference[] | null>(null)
  const [conflictContextCache, setConflictContextCache] = useState<Record<string, SeriesConflictContext>>({})
  const [isConflictContextLoading, setIsConflictContextLoading] = useState(false)
  const [conflictContextError, setConflictContextError] = useState<string | null>(null)
  const conflictContextCacheRef = useRef<Record<string, SeriesConflictContext>>({})
  // Prepared for recurrence filtering and geometry; ScheduleGrid still receives the legacy sources.
  const normalizedOccupancy = useMemo(() => normalizeSeriesOccupancy({
    teachers: teacherBusySlots,
    rooms: roomBusySlots,
    listeners: studentBusySlots.map((slot) => ({
      ...slot,
      studentIds: slot.conflicts.map((detail) => detail.studentId)
    }))
  }), [roomBusySlots, studentBusySlots, teacherBusySlots])
  void normalizedOccupancy

  useEffect(() => {
    const timetableId = Number(seriesCtx.timetableId)
    const prepodIds = formData.prepodIds
      .map((value) => Number(value))
      .filter((value) => Number.isSafeInteger(value) && value > 0)

    if (!Number.isSafeInteger(timetableId) || timetableId <= 0 || prepodIds.length === 0) {
      setTeacherBusySlots([])
      return
    }

    let cancelled = false
    void getTeacherRegularBusySlots({
      timetableId,
      prepodIds,
      excludeSeriesId: isEditMode ? Number(editSeriesId) : null
    }).then((result) => {
      if (cancelled) return
      setTeacherBusySlots(result.success ? result.slots : [])
    })

    return () => {
      cancelled = true
    }
  }, [editSeriesId, formData.prepodIds, isEditMode, seriesCtx.timetableId])

  useEffect(() => {
    const timetableId = Number(seriesCtx.timetableId)
    const roomId = Number(formData.auditoriyaRoomId)

    if (
      !Number.isSafeInteger(timetableId)
      || timetableId <= 0
      || !Number.isSafeInteger(roomId)
      || roomId <= 0
    ) {
      setRoomBusySlots([])
      return
    }

    let cancelled = false
    void getRoomRegularBusySlots({
      timetableId,
      roomId,
      excludeSeriesId: isEditMode ? Number(editSeriesId) : null
    }).then((result) => {
      if (cancelled) return
      setRoomBusySlots(result.success ? result.slots : [])
    })

    return () => {
      cancelled = true
    }
  }, [editSeriesId, formData.auditoriyaRoomId, isEditMode, seriesCtx.timetableId])

  useEffect(() => {
    const timetableId = Number(seriesCtx.timetableId)
    const audienceIds = formData.audiences
      .map((audience) => Number(audience.id))
      .filter((value) => Number.isSafeInteger(value) && value > 0)

    if (!Number.isSafeInteger(timetableId) || timetableId <= 0 || audienceIds.length === 0) {
      setStudentBusySlots([])
      return
    }

    let cancelled = false
    void getStudentRegularBusySlots({
      timetableId,
      audienceIds,
      excludeSeriesId: isEditMode ? Number(editSeriesId) : null
    }).then((result) => {
      if (cancelled) return
      setStudentBusySlots(result.success ? result.slots : [])
    })

    return () => {
      cancelled = true
    }
  }, [editSeriesId, formData.audiences, isEditMode, seriesCtx.timetableId])

  const openConflictContext = (references: ScheduleGridConflictReference[]) => {
    const timetableId = Number(seriesCtx.timetableId)
    const uniqueReferences = Array.from(new Map(references
      .filter((reference) => reference.seriesId > 0 && reference.sourceSlotId > 0)
      .map((reference) => [`${reference.seriesId}:${reference.sourceSlotId}`, reference])
    ).values())
    if (!Number.isSafeInteger(timetableId) || timetableId <= 0 || !uniqueReferences.length) return

    setConflictContextReferences(uniqueReferences)
    setConflictContextError(null)
    const missing = uniqueReferences.filter((reference) => !conflictContextCacheRef.current[`${reference.seriesId}:${reference.sourceSlotId}`])
    if (!missing.length) return

    setIsConflictContextLoading(true)
    void Promise.all(missing.map((reference) => getSeriesConflictContext({
      timetableId,
      seriesId: reference.seriesId,
      sourceSlotId: reference.sourceSlotId
    }))).then((results) => {
      const additions: Record<string, SeriesConflictContext> = {}
      let firstError: string | null = null
      results.forEach((result) => {
        if (result.success) additions[`${result.context.seriesId}:${result.context.sourceSlotId}`] = result.context
        else firstError ||= result.message
      })
      if (Object.keys(additions).length) {
        conflictContextCacheRef.current = { ...conflictContextCacheRef.current, ...additions }
        setConflictContextCache(conflictContextCacheRef.current)
      }
      setConflictContextError(firstError)
    }).catch(() => {
      setConflictContextError('Не удалось загрузить подробности конфликтующего занятия.')
    }).finally(() => setIsConflictContextLoading(false))
  }

  // Серии занятий для формирования в таблицу Timetable
  const [seriesLessons, setSeriesLessons] = useState<SeriesLesson[]>([])
  
  // Список занятий для ручного редактирования
  const [lessonRecords, setLessonRecords] = useState<LessonRecord[]>([])
  const [editingLesson, setEditingLesson] = useState<LessonRecord | null>(null)
  const [isAddLessonPickerOpen, setIsAddLessonPickerOpen] = useState(false)

  const openPlacementForEdit = (identity: string) => {
    const placement = placements.find((candidate) => placementIdentity(candidate) === identity)
    if (!placement) return
    setModalContext({ placementIdentity: identity })
    setPlacementDraft({
      identity,
      clientId: placement.clientId,
      day: placement.day,
      canonicalPairIndex: placement.canonicalPairIndex,
      placementMode: placement.placementMode,
      paraNumId: placement.paraNumId,
      paraNum: placement.paraNum,
      bellSchemaId: placement.bellSchemaId,
      timeOverride: placement.timeOverride,
      startTime: placement.startTime,
      endTime: placement.endTime,
      academicHours: placement.academicHours,
      startWeek: normalizeStartWeek(placement.startWeek ?? formData.startWeek, formData.weeks),
      endWeek: normalizeStartWeek(placement.endWeek ?? formData.weeks, formData.weeks),
      skipWeeks: normalizeSkipWeeks(placement.skipWeeks ?? formData.skipWeeks),
      auditoriya: placement.auditoriya || formData.auditoriya,
      roomId: placement.roomId ?? formData.auditoriyaRoomId,
      comment: placement.comment
    })
    setIsPlacementModalOpen(true)
  }

  const openPlacementForCreate = (input: { day: number; canonicalPairIndex: number | null; startTime: string; endTime: string; placementMode: SeriesPlacementMode; paraNumId: number | null; paraNum: number | null; bellSchemaId: number | null }) => {
    if (!resolvePlacementDraftCapacity(placements, input.day, null).allowed) {
      setOperationMessage('На один день пока можно разместить не более 6 занятий')
      return
    }
    const clientId = createPlacementClientId()
    setModalContext(null)
    setPlacementDraft({
      identity: null,
      clientId,
      day: input.day,
      canonicalPairIndex: input.canonicalPairIndex,
      placementMode: input.placementMode,
      paraNumId: input.paraNumId,
      paraNum: input.paraNum,
      bellSchemaId: input.bellSchemaId,
      timeOverride: null,
      startTime: input.startTime,
      endTime: input.endTime,
      academicHours: durationToAcademicHours(
        (new Date(`2000-01-01T${input.endTime}:00`).getTime() - new Date(`2000-01-01T${input.startTime}:00`).getTime()) / 60000
      ) || Math.max(1, Number(formData.hours) || 2),
      startWeek: normalizeStartWeek(formData.startWeek, formData.weeks),
      endWeek: normalizeStartWeek(formData.weeks, formData.weeks),
      skipWeeks: normalizeSkipWeeks(formData.skipWeeks),
      auditoriya: formData.auditoriya,
      roomId: formData.auditoriyaRoomId,
      comment: ''
    })
    setIsPlacementModalOpen(true)
  }

  // Функция для расчета дат занятий
  const calculateLessonDates = (
    dayOfWeek: number,
    weeksCount: number,
    startWeek: number,
    skipWeeks: number,
    endWeek: number = weeksCount
  ): Array<{ date: Date; weekNumber: number }> => {
    const fallbackYear = Number.parseInt(formData.year.split('-')[0], 10) || new Date().getFullYear()
    const fallbackMonth = formData.semester === 'Весенний' ? 1 : 8
    const fallbackStart = `${fallbackYear}-${String(fallbackMonth + 1).padStart(2, '0')}-01`

    return buildSeriesOccurrenceDates({
      startDate: periodDraft.startDate || fallbackStart,
      endDate: periodDraft.endDate || null,
      dayOfWeek,
      weeksCount,
      startWeek,
      endWeek: normalizeStartWeek(endWeek, weeksCount),
      skipWeeks
    }).map(({ date, weekNumber }) => ({
      date: new Date(`${date}T00:00:00`),
      weekNumber
    }))
  }

  // Обработчик выбора аудитории
  const handleAuditoriumSelect = (auditorium: { id?: string | number; value: string }) => {
    const parsedRoomId = auditorium.id == null ? NaN : Number(auditorium.id)
    const nextRoomId = Number.isFinite(parsedRoomId) && parsedRoomId > 0 ? parsedRoomId : null

    if (isPlacementModalOpen) {
      setPlacementDraft((current) => current ? { ...current, auditoriya: auditorium.value, roomId: nextRoomId } : current)
      setIsAuditoriumModalOpen(false)
      return
    }

    // Выбор из верхней строки задаёт аудиторию по умолчанию и заменяет
    // аудиторию во всех уже отмеченных слотах шаблона.
    setFormData((current) => ({
      ...current,
      auditoriya: auditorium.value,
      auditoriyaRoomId: nextRoomId
    }))
    setPlacements((current) => current.map((placement) => ({
      ...placement,
      auditoriya: auditorium.value,
      roomId: nextRoomId
    })))
    setIsAuditoriumModalOpen(false)
  };

  // Обработчик закрытия модального окна
  const handleAuditoriumModalClose = () => {
    setIsAuditoriumModalOpen(false)
    if (!isPlacementModalOpen) setModalContext(null)
  }

  const closePlacementModal = () => {
    setIsPlacementModalOpen(false)
    setPlacementDraft(null)
    setModalContext(null)
    setIsAuditoriumModalOpen(false)
  }

  const savePlacementDraft = () => {
    if (!placementDraft) return

    if (!placementDraft.auditoriya.trim()) {
      setOperationMessage('Выберите аудиторию для занятия в расписании')
      return
    }

    const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/
    if (!timePattern.test(placementDraft.startTime) || !timePattern.test(placementDraft.endTime)) {
      setOperationMessage('Укажите корректное время начала и окончания занятия')
      return
    }
    if (placementDraft.endTime <= placementDraft.startTime) {
      setOperationMessage('Время окончания должно быть позже времени начала')
      return
    }
    if (!Number.isFinite(placementDraft.academicHours) || placementDraft.academicHours <= 0) {
      setOperationMessage('Укажите положительное количество академических часов нагрузки')
      return
    }

    const startWeek = normalizeStartWeek(placementDraft.startWeek, formData.weeks)
    const endWeek = normalizeStartWeek(placementDraft.endWeek, formData.weeks)
    if (endWeek < startWeek) {
      setOperationMessage('Неделя окончания должна быть не меньше недели начала')
      return
    }

    const capacity = resolvePlacementDraftCapacity(placements, placementDraft.day, placementDraft.identity)
    if (!capacity.allowed) {
      if (capacity.reason === 'missing-placement') {
        setOperationMessage('Редактируемое размещение больше не существует')
        return
      }
      setOperationMessage('На выбранный день уже размещено 6 занятий')
      return
    }
    const { existing, storageSlotIndex } = capacity
    const intervalWasEdited = !existing
      || existing.day !== placementDraft.day
      || existing.startTime !== placementDraft.startTime
      || existing.endTime !== placementDraft.endTime
    const nextPlacementBase: SeriesPlacement = {
      id: existing?.id ?? null,
      clientId: existing?.clientId ?? placementDraft.clientId ?? createPlacementClientId(),
      placementMode: placementDraft.placementMode,
      day: placementDraft.day,
      storageSlotIndex: existing ? storageSlotIndex : null,
      canonicalPairIndex: placementDraft.canonicalPairIndex,
      paraNumId: placementDraft.paraNumId,
      paraNum: placementDraft.paraNum,
      bellSchemaId: placementDraft.bellSchemaId,
      timeOverride: placementDraft.timeOverride,
      startTime: placementDraft.startTime,
      endTime: placementDraft.endTime,
      academicHours: placementDraft.academicHours,
      auditoriya: placementDraft.auditoriya,
      roomId: placementDraft.roomId,
      startWeek,
      endWeek,
      skipWeeks: normalizeSkipWeeks(placementDraft.skipWeeks),
      comment: placementDraft.comment
    }
    const nextPlacement = intervalWasEdited
      ? updateAbsolutePlacement(nextPlacementBase, {
          day: placementDraft.day,
          startTime: placementDraft.startTime,
          endTime: placementDraft.endTime
        }, getCurrentTimeSlots(), showBellGuides ? selectedBellSchedule : null)
      : nextPlacementBase
    const nextPlacements = placementDraft.identity
      ? replacePlacementByIdentity(placements, placementDraft.identity, nextPlacement)
      : [...placements, nextPlacement]

    setPlacements(nextPlacements)
    const { series, records } = buildLessonsFromPlacements(lessonRecords, nextPlacements)
    setSeriesLessons(series)
    setLessonRecords(records)
    closePlacementModal()
  }

  const handleInputChange = (field: keyof ScheduleFormData, value: string | number) => {
    setFormData(prev => ({
      ...prev,
      [field]: value
    }))
    
    // Очищаем сообщения об ошибках при изменении формы
    setValidationState(null)
    setOperationMessage('')
  }

  const handleStartWeekChange = (value: string) => {
    setFormData((prev) => ({
      ...prev,
      startWeek: normalizeStartWeek(value, prev.weeks)
    }))
    setValidationState(null)
    setOperationMessage('')
  }

  const handleSkipWeeksChange = (value: string) => {
    setFormData((prev) => ({
      ...prev,
      skipWeeks: normalizeSkipWeeks(value)
    }))
    setValidationState(null)
    setOperationMessage('')
  }

  const applyAudienceSelection = (nextAudiences: AudienceSummary[]) => {
    setFormData((prev) => {
      const nextLegacyGroups = deriveLegacyGroupsFromAudiences(nextAudiences)

      return {
        ...prev,
        audiences: nextAudiences,
        ...nextLegacyGroups
      }
    })
    if (activePlanFlow && seriesCtx.planFlow) {
      const sourceAudienceIdsForSubplan = (subPlanId: number) => nextAudiences
        .filter((audience) => audience.type !== 'subgroup'
          || audience.subPlanIds.length === 0
          || audience.subPlanIds.includes(subPlanId))
        .map((audience) => audience.id)
      const selectedGroupIds = new Set(nextAudiences.flatMap((audience) => audience.groups.map((group) => group.groupId)))
      const selectedSubPlanIds = new Set(
        seriesCtx.planFlow.groups
          .filter((group) => selectedGroupIds.has(group.groupId))
          .flatMap((group) => group.subPlanIds)
      )
      for (const audience of nextAudiences) {
        if (audience.type === 'subgroup') {
          for (const subPlanId of audience.subPlanIds) selectedSubPlanIds.add(subPlanId)
        }
      }
      const restrictNewSeriesToSelectedGroups = currentPlanFlowSeriesId == null && selectedSubPlanIds.size > 0
      setPlanLoadAssignments((current) => {
        const next = { ...current }
        for (const load of seriesCtx.planFlow!.loads) {
          if (!shouldIncludePlanLoadInEditor(load, currentPlanFlowSeriesId)) continue
          if (restrictNewSeriesToSelectedGroups && !selectedSubPlanIds.has(load.subPlanId)) {
            next[planLoadAssignmentKey(load)] = { audienceId: null, sourceAudienceIds: [] }
            continue
          }
          next[planLoadAssignmentKey(load)] = {
            audienceId: null,
            sourceAudienceIds: sourceAudienceIdsForSubplan(load.subPlanId)
          }
        }
        if (currentPlanFlowSeriesId != null) {
          for (const load of persistedPlanLoads) {
            next[planLoadAssignmentKey(load)] = {
              audienceId: null,
              sourceAudienceIds: sourceAudienceIdsForSubplan(load.subPlanId)
            }
          }
        }
        return next
      })
    }
  }

  const removeAudience = (audienceId: number) => {
    applyAudienceSelection(formData.audiences.filter((audience) => audience.id !== audienceId))
  }

  const removePrepod = (prepod: string) => {
    setFormData(prev => {
      const prepodIndex = prev.prepods.indexOf(prepod);
      const nextPrepods = prev.prepods.filter(p => p !== prepod)
      const nextPrepodIds = prepodIndex >= 0 ? prev.prepodIds.filter((_, index) => index !== prepodIndex) : prev.prepodIds
      return {
        ...prev,
        prepods: nextPrepods,
        prepodIds: nextPrepodIds
      };
    });
  }

  // Функция для получения часов по типу занятия
  const getHoursForLessonType = (lessonType: string, hoursData?: { lect: number; sem: number; lab: number; pract: number }): number => {
    if (!hoursData) return 0;
    
    switch (lessonType) {
      case 'Лекция':
        return hoursData.lect;
      case 'Семинар':
        return hoursData.sem;
      case 'Лабораторная работа':
        return hoursData.lab;
      case 'Практикум':
        return hoursData.pract;
      default:
        return 0;
    }
  };

  const selectSubject = (subject: string, hours?: { lect: number; sem: number; lab: number; pract: number }, subjectId?: number, details?: SubjectSelectionDetails) => {
    console.log('selectSubject вызван:', { subject, hours, subjectId });
    const nextLessonType = details?.activityType ?? formData.lessonType
    const currentHours = details?.hours ?? 0
    const componentWeeks = Number(details?.weeksCount)
    const hasComponentWeeks = Number.isFinite(componentWeeks) && componentWeeks > 0
    const subjectChanged = subject !== formData.subject

    setFormData(prev => {
      const nextWeeks = hasComponentWeeks ? Math.trunc(componentWeeks) : prev.weeks
      const nextTotalHours = details?.totalHours ?? (currentHours > 0 ? currentHours * nextWeeks : 0)
      const nextStartWeek = normalizeStartWeek(prev.startWeek, nextWeeks)

      return {
        ...prev,
        subject,
        subjectId,
        subjectOrderId: details?.subjectOrderId,
        componentId: details?.componentId,
        expectedStudentCount: details?.studentCount ?? null,
        lessonType: nextLessonType,
        hoursData: hours || { ...EMPTY_HOURS_DATA },
        hours: currentHours.toString(),
        totalHours: nextTotalHours > 0 ? nextTotalHours.toString() : '',
        weeks: nextWeeks,
        componentWeeksCount: hasComponentWeeks ? nextWeeks : null,
        startWeek: nextStartWeek,
        skipWeeks: 0,
        // Очищаем преподавателей, аудиторию и группы при смене предмета
        ...(subjectChanged ? {
          prepods: [],
          prepodIds: [],
          audiences: [],
          groups: [],
          groupIds: [],
          groupStudentCounts: [],
          auditoriya: '',
          auditoriyaRoomId: null,
        } : {})
      }
    })
    setLessonRecords(prev => prev.map((lesson) => ({
      ...lesson,
      subject,
      lessonType: nextLessonType,
      ...(subjectChanged ? { prepods: [], auditoriya: '' } : {})
    })))
    setIsSubjectPickerOpen(false)
    setValidationState(null)
    setOperationMessage('')
  }

  // Смена подплана — сбрасываем все поля формы
  const changeSubPlan = (row: SubPlanRow) => {
    if (isEditMode) return
    if (row.subPlanId === seriesCtx.subPlanId) return
    setSeriesCtx({ subPlanId: row.subPlanId, subPlanName: row.subPlanName })
    setSubPlanStudentCount(null)
    setSubPlanNumber(null)
    // Сбрасываем все поля ниже
    setFormData(prev => ({
      ...prev,
      subject: '',
      subjectId: undefined,
      lessonType: '',
      expectedStudentCount: null,
      hoursData: { ...EMPTY_HOURS_DATA },
      hours: '0',
      totalHours: '',
      componentWeeksCount: null,
      prepods: [],
      prepodIds: [],
      audiences: [],
      groups: [],
      groupIds: [],
      groupStudentCounts: [],
      auditoriya: '',
      auditoriyaRoomId: null,
    }))
    setLessonRecords([])
    setValidationState(null)
    setOperationMessage('')
  }

  // Обновление часов при изменении типа занятия
  const updateHoursForLessonType = (field: keyof ScheduleFormData, value: any) => {
    if (field === 'lessonType') {
      const hours = getHoursForLessonType(value, formData.hoursData);
      setFormData(prev => ({
        ...prev,
        [field]: value,
        hours: hours.toString(),
        skipWeeks: 0,
        totalHours: hours > 0 ? String(hours * prev.weeks) : ''
      }));
      setLessonRecords(prev => prev.map((lesson) => ({ ...lesson, lessonType: value })))
      setIsLessonTypeDropdownOpen(false)
    } else {
      handleInputChange(field, value);
    }
  }

  const getLessonTypeOptionLabel = (lessonType: string): string => {
    const hours = getHoursForLessonType(lessonType, formData.hoursData)
    return `${lessonType} • ${hours} ч/нед`
  }

  const getCurrentTimeSlots = (): TimeSlot[] => {
    return getTimeSlotsByScheduleId(selectedBellSchedule, bellSchedules)
  }

  const handleGridModeChange = (selection: number | 'free') => {
    bellGuideChoiceRestoredRef.current = true
    if (selection === 'free') {
      setShowBellGuides(false)
      return
    }
    setSelectedBellSchedule(selection)
    setShowBellGuides(true)
  }

  const movePlacementOnTimeline = (identity: string, day: number, startTime: string, endTime: string) => {
    const source = placements.find((placement) => placementIdentity(placement) === identity)
    if (!source) return
    const storageSlotIndex = source.day === day
      ? source.storageSlotIndex
      : allocateStorageSlotIndex(placements, day, identity, source.storageSlotIndex)
    if (storageSlotIndex == null) {
      setOperationMessage('На выбранный день уже размещено 6 занятий')
      return
    }
    const nextPlacements = placements.map((placement) => placementIdentity(placement) === identity
      ? { ...updateAbsolutePlacement(placement, { day, startTime, endTime }, getCurrentTimeSlots(), showBellGuides ? selectedBellSchedule : null), storageSlotIndex }
      : placement)
    setPlacements(nextPlacements)
    const rebuilt = buildLessonsFromPlacements(lessonRecords, nextPlacements)
    setSeriesLessons(rebuilt.series)
    setLessonRecords(rebuilt.records)
  }

  const resizePlacementOnTimeline = (identity: string, startTime: string, endTime: string) => {
    const nextPlacements = placements.map((placement) => placementIdentity(placement) === identity
      ? updateAbsolutePlacement(placement, {
          day: placement.day,
          startTime,
          endTime
        }, getCurrentTimeSlots(), showBellGuides ? selectedBellSchedule : null)
      : placement)
    setPlacements(nextPlacements)
    const rebuilt = buildLessonsFromPlacements(lessonRecords, nextPlacements)
    setSeriesLessons(rebuilt.series)
    setLessonRecords(rebuilt.records)
  }

  const resolveTemplateAuditoriyaForRecord = (record: LessonRecord): string => {
    const dayIndex = getWeekdayIndex(record.date)
    if (dayIndex == null) return record.auditoriya
    const templateSlot = placements.find((placement) => (
      placement.day === dayIndex && placement.startTime === record.startTime && placement.endTime === record.endTime
    ))
    if (!templateSlot?.auditoriya) return record.auditoriya

    return templateSlot.auditoriya
  }

  const resolveTemplateRoomIdForRecord = (record: LessonRecord): number | null | undefined => {
    const dayIndex = getWeekdayIndex(record.date)
    if (dayIndex == null) return record.roomId
    const templateSlot = placements.find((placement) => (
      placement.day === dayIndex && placement.startTime === record.startTime && placement.endTime === record.endTime
    ))
    if (!templateSlot) return record.roomId

    return templateSlot.roomId ?? null
  }

  const applyTemplateFieldsToRecords = (
    records: LessonRecord[],
    mode: TemplateApplyMode = 'template-safe'
  ): LessonRecord[] => {
    return records.map((record) => {
      const templateAuditoriya = resolveTemplateAuditoriyaForRecord(record)
      const templateRoomId = resolveTemplateRoomIdForRecord(record)
      return applyTemplateSavePolicy(record, {
        subject: formData.subject,
        lessonType: formData.lessonType,
        prepods: [...formData.prepods],
        groups: [...formData.groups],
        audienceIds: formData.audiences.map((audience) => audience.id),
        auditoriya: templateAuditoriya,
        roomId: templateRoomId ?? null,
        comment: null,
        lockMask: 0
      }, mode)
    })
  }

  const deletePlacement = (identity: string) => {
    setPlacements((current) => current.filter((placement) => placementIdentity(placement) !== identity))
  }

  const buildLessonsFromPlacements = (
    existingRecords: LessonRecord[] = [],
    sourcePlacements: SeriesPlacement[] = placements,
    mode: TemplateApplyMode = 'template-safe'
  ): { series: SeriesLesson[]; records: LessonRecord[] } => {
    const storedPlacements = assignStorageSlotIndexes(sourcePlacements)
    const generatedSeries: SeriesLesson[] = []

    storedPlacements.forEach((placement) => {
      const slotTimes = {
        startTime: placement.startTime,
        endTime: placement.endTime
      }
      if (!slotTimes.startTime || !slotTimes.endTime) return

      const slotStartWeek = normalizeStartWeek(placement.startWeek ?? formData.startWeek, formData.weeks)
      const slotEndWeek = normalizeStartWeek(placement.endWeek ?? formData.weeks, formData.weeks)
      const slotSkipWeeks = normalizeSkipWeeks(placement.skipWeeks ?? formData.skipWeeks)
      const dates = calculateLessonDates(placement.day, formData.weeks, slotStartWeek, slotSkipWeeks, slotEndWeek)
      dates.forEach(({ date, weekNumber }) => {
        generatedSeries.push({
          seriesSlotId: placement.id,
          day: placement.day,
          slot: placement.storageSlotIndex!,
          date,
          startTime: slotTimes.startTime,
          endTime: slotTimes.endTime,
          auditoriya: placement.auditoriya,
          roomId: placement.roomId,
          prepods: [...formData.prepods],
          weekNumbers: [weekNumber],
          academicHours: placement.academicHours
        })
      })
    })

    generatedSeries.sort((left, right) => left.date.getTime() - right.date.getTime())

    const existingBySlotOccurrence = new Map<string, LessonRecord>()
    const existingByOccurrence = new Map<string, LessonRecord>()
    const existingByFact = new Map<string, LessonRecord>()
    for (const record of existingRecords) {
      if (record.seriesSlotId != null && record.occurrenceNo != null) {
        existingBySlotOccurrence.set(
          `${record.seriesSlotId}|${record.occurrenceNo}`,
          record
        )
      }
      if (
        record.plannedDayOfWeek != null
        && record.plannedSlotIndex != null
        && record.occurrenceNo != null
      ) {
        existingByOccurrence.set(
          `${record.plannedDayOfWeek}|${record.plannedSlotIndex}|${record.occurrenceNo}`,
          record
        )
      }
      existingByFact.set(`${record.date}|${record.startTime}|${record.endTime}`, record)
    }

    const generatedRecords: LessonRecord[] = generatedSeries.map((lesson, index) => {
      const date = formatLocalDate(lesson.date)
      const occurrenceNo = lesson.weekNumbers[0] ?? null
      const slotOccurrenceKey = lesson.seriesSlotId != null
        ? `${lesson.seriesSlotId}|${occurrenceNo}`
        : null
      const occurrenceKey = `${lesson.day}|${lesson.slot}|${occurrenceNo}`
      const factKey = `${date}|${lesson.startTime}|${lesson.endTime}`
      const existingRecord = (
        slotOccurrenceKey ? existingBySlotOccurrence.get(slotOccurrenceKey) : undefined
      ) ?? existingByOccurrence.get(occurrenceKey) ?? existingByFact.get(factKey)
      const preserveManual = mode !== 'template-overwrite'
        && (Boolean(existingRecord?.isManualOverride) || Boolean(existingRecord?.isCancelled))
      const recordPrepods = preserveManual ? (existingRecord?.prepods ?? []) : formData.prepods
      const recordGroups = preserveManual ? (existingRecord?.groups ?? []) : formData.groups

      return {
        id: existingRecord?.id ?? `${lesson.day}-${lesson.slot}-${index}`,
        rowVersion: existingRecord?.rowVersion ?? null,
        date: preserveManual ? (existingRecord?.date ?? date) : date,
        startTime: preserveManual ? (existingRecord?.startTime ?? lesson.startTime) : lesson.startTime,
        endTime: preserveManual ? (existingRecord?.endTime ?? lesson.endTime) : lesson.endTime,
        subject: formData.subject,
        lessonType: formData.lessonType,
        prepods: [...recordPrepods],
        auditoriya: preserveManual ? (existingRecord?.auditoriya ?? '') : lesson.auditoriya,
        roomId: preserveManual ? (existingRecord?.roomId ?? null) : (lesson.roomId ?? null),
        groups: [...recordGroups],
        audienceIds: preserveManual
          ? [...(existingRecord?.audienceIds ?? [])]
          : formData.audiences.map((audience) => audience.id),
        comment: preserveManual ? (existingRecord?.comment ?? null) : null,
        lockMask: preserveManual ? (existingRecord?.lockMask ?? 0) : 0,
        isManualOverride: preserveManual,
        manualOverrideMask: preserveManual ? (existingRecord?.manualOverrideMask ?? 0) : 0,
        manualOverrideAt: preserveManual ? (existingRecord?.manualOverrideAt ?? null) : null,
        seriesSlotId: lesson.seriesSlotId ?? existingRecord?.seriesSlotId ?? null,
        occurrenceNo,
        plannedDayOfWeek: lesson.day,
        plannedSlotIndex: lesson.slot,
        isCancelled: preserveManual ? Boolean(existingRecord?.isCancelled) : false,
        academicHours: preserveManual
          ? (existingRecord?.academicHours ?? lesson.academicHours)
          : lesson.academicHours
      }
    })

    if (mode !== 'template-overwrite') {
      const generatedIds = new Set(generatedRecords.map((record) => record.id))
      for (const record of existingRecords) {
        const isAdditional = record.seriesSlotId == null
          && record.plannedDayOfWeek == null
          && record.occurrenceNo == null
        if (isAdditional && !generatedIds.has(record.id)) generatedRecords.push(record)
      }
    }

    return {
      series: generatedSeries,
      records: generatedRecords
    }
  }

  const reloadLessonsFromDatabase = async () => {
    if (!editSeriesId) return
    const data = await loadSeriesForEdit(editSeriesId)
    const loadedLessons = applyInheritedAudiences(
      normalizeLoadedLessons(data.lessons || []),
      data.series.audiences
    )
    setLessonRecords(loadedLessons)
    setSeriesRowVersion(data.series.rowVersion ?? null)
    setExpectedLessonVersions(loadedLessons.flatMap((lesson) => (
      lesson.rowVersion ? [{ id: lesson.id, rowVersion: lesson.rowVersion }] : []
    )))
  }

  const saveSeriesRecords = async (
    recordsToSave: LessonRecord[],
    options: {
      applyTemplateFields?: boolean
      templateApplyMode?: TemplateApplyMode
      goToList?: boolean
      reloadAfterEdit?: boolean
      successMessage?: string
      placementValidationLessonIds?: string[]
    } = {}
  ): Promise<SaveSeriesRecordsResult> => {
    const contextCourseLabel = courseLabelFromContext(seriesCtx.kurs)
    if (!contextCourseLabel) {
      setValidationState({
        isValid: false,
        errors: ['В рабочем контексте не задан курс. Вернитесь в плановые нагрузки и заново откройте занятие.']
      })
      return 'failed'
    }

    const templateApplyMode = options.templateApplyMode ?? (options.applyTemplateFields ? 'template-safe' : 'manual-list')
    const recordsForSave = options.applyTemplateFields
      ? applyTemplateFieldsToRecords(recordsToSave, templateApplyMode)
      : recordsToSave
    const templatePayload = buildTemplatePayload()

    if (!periodWeeks || templatePayload.weeksCount !== periodWeeks) {
      setValidationState({
        isValid: false,
        errors: ['Проверьте даты периода: дата окончания должна быть не раньше даты начала, а число недель должно соответствовать диапазону.']
      })
      setOperationMessage('Период занятия не прошёл проверку')
      return 'failed'
    }

    const isUnplacedTemplateSave = templatePayload.slots.length === 0 && lessonRecords.length === 0
    if (recordsForSave.length === 0 && !isUnplacedTemplateSave && (!isEditMode || options.applyTemplateFields)) {
      setOperationMessage('Нет занятий для сохранения')
      return 'failed'
    }

    try {
      const seriesData = convertToSeriesData(formData)
      const hasPlanLoadComposition = hasAssignedPlanLoadComposition(seriesData.planLoads)
      if (requiresCompositionForNewSeriesPlacement({
        hasActivePlanFlow: activePlanFlow,
        isEditMode,
        hasComposition: hasPlanLoadComposition,
        lessonCount: recordsForSave.length,
        templateSlotCount: templatePayload.slots.length
      })) {
        setValidationState({
          isValid: false,
          errors: ['Чтобы разместить занятие и создать его проведения, выберите состав слушателей.']
        })
        return 'failed'
      }

      if (isEditMode && editSeriesId) {
        const result = await saveSeriesEdits(editSeriesId, {
          series: {
            id: editSeriesId,
            rowVersion: seriesRowVersion,
            name: `${formData.subject} - ${formData.lessonType}`,
            subject: formData.subject,
            course: contextCourseLabel,
            year: formData.year,
            semester: formData.semester,
            lessonType: formData.lessonType,
            hours: formData.hours,
            timetableId: seriesCtx.timetableId ?? null,
            educPlanId: formData.educPlanId ?? null,
            facultetId: formData.facultetId,
            formEducId: seriesCtx.formEducId ?? null,
            kursNumber: Number(seriesCtx.kurs),
            academicYearStart: Number.parseInt(formData.year.split('-')[0], 10) || null,
            semestr: formData.semester === 'Осенний' ? 1 : formData.semester === 'Весенний' ? 2 : null,
            subjectId: formData.subjectId ?? null,
            audiences: [...formData.audiences],
            groups: [...formData.groups],
            groupIds: [...formData.groupIds],
            weeksCount: formData.weeks,
            startDate: templatePayload.startDate,
            endDate: templatePayload.endDate,
            bellScheduleId: persistedSeriesBellScheduleId ?? selectedBellSchedule,
            defaultRoomId: templatePayload.defaultRoomId,
            defaultRoomName: templatePayload.defaultRoomName,
            startWeek: templatePayload.startWeek,
            skipWeeks: templatePayload.skipWeeks,
            prepods: [...formData.prepods],
            prepodIds: [...formData.prepodIds],
            planLoads: seriesData.planLoads
          },
          lessons: recordsForSave,
          expectedLessonVersions,
          templateSlots: templatePayload.slots,
          templateApplyMode,
          placementValidationLessonIds: options.placementValidationLessonIds
        })

        if (!result.success) {
          if (result.code === 'ROW_VERSION_CONFLICT') {
            setValidationState(null)
            setOperationMessage('')
            setConflictEntity(result.conflictEntity ?? 'Series')
            return 'conflict'
          }
          setValidationState({
            isValid: false,
            errors: result.message.split(/\r?\n/).map((message) => message.trim()).filter(Boolean)
          })
          setOperationMessage('Ошибка сохранения: ' + result.message)
          return 'failed'
        }

        setLessonRecords(recordsForSave)
        if (options.reloadAfterEdit) {
          await reloadLessonsFromDatabase()
        }
        if (options.goToList) {
          setCurrentStep('list')
        }
        const message = options.successMessage ?? result.message
        showRoomCapacityWarning(message, result.capacityWarnings)
        setOperationMessage(result.capacityWarnings?.length ? '' : message)
        return 'saved'
      }

      const result = await saveSeriesToDatabase(seriesData, recordsForSave, templatePayload)

      if (!result.success) {
        setValidationState({
          isValid: false,
          errors: result.message.split(/\r?\n/).map((message) => message.trim()).filter(Boolean)
        })
        setOperationMessage('Ошибка сохранения: ' + result.message)
        return 'failed'
      }

      if (creationDraftStorageKey) {
        try {
          window.sessionStorage.removeItem(creationDraftStorageKey)
        } catch {
          // The database save has already succeeded; storage cleanup is best-effort.
        }
      }
      restoredDraftStorageKeyRef.current = null
      setDraftReadyStorageKey(null)
      showRoomCapacityWarning(result.message, result.capacityWarnings)
      setOperationMessage(result.capacityWarnings?.length ? '' : result.message)
      if (result.seriesId) {
        const planFlowReturnHref = activePlanFlow && seriesCtx.planFlow
          ? seriesCtx.planFlow.originHref
          : null
        if (activePlanFlow && seriesCtx.planFlow) {
          const createdSeriesId = Number(result.seriesId)
          const savedPlanLoads = seriesData.planLoads ?? []
          setSeriesCtx((current) => current.planFlow
            ? {
                planFlow: {
                  ...current.planFlow,
                  seriesId: createdSeriesId,
                  loads: attachCreatedSeriesToPlanFlowLoads(
                    current.planFlow.loads,
                    createdSeriesId,
                    savedPlanLoads
                  )
                }
              }
            : {})
        }
        if (planFlowReturnHref) {
          router.push(planFlowReturnHref, { scroll: false })
        } else {
          router.push(`/schedule/series/${result.seriesId}?view=list`)
        }
      } else {
        router.push('/schedule/series')
      }
      return 'saved'
    } catch (error) {
      setOperationMessage('Ошибка при сохранении занятия: ' + (error instanceof Error ? error.message : 'Неизвестная ошибка'))
      return 'failed'
    }
  }

  const getManualOverrideStats = () => {
    const isAdditionalLesson = (lesson: LessonRecord) => (
      lesson.seriesSlotId == null
      && lesson.plannedDayOfWeek == null
      && lesson.occurrenceNo == null
    )
    const cancelledCount = lessonRecords.filter((lesson) => lesson.isCancelled).length
    const additionalCount = lessonRecords.filter(isAdditionalLesson).length
    const manualCount = lessonRecords.filter((lesson) => (
      lesson.isManualOverride
      && !lesson.isCancelled
      && !isAdditionalLesson(lesson)
    )).length
    return { manualCount, cancelledCount, additionalCount, totalCount: lessonRecords.length }
  }

  const requestTemplateSave = () => {
    const { manualCount, cancelledCount, additionalCount, totalCount } = getManualOverrideStats()
    if (isEditMode && (manualCount > 0 || cancelledCount > 0 || additionalCount > 0)) {
      setTemplateSaveDialog({
        isOpen: true,
        manualCount,
        cancelledCount,
        additionalCount,
        totalCount,
        confirmOverwrite: false
      })
      return
    }

    void generateSchedule('template-safe')
  }

  const closeTemplateSaveDialog = () => {
    setTemplateSaveDialog({
      isOpen: false,
      manualCount: 0,
      cancelledCount: 0,
      additionalCount: 0,
      totalCount: 0,
      confirmOverwrite: false
    })
  }

  useEffect(() => {
    if (!templateSaveDialog.isOpen) return

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeTemplateSaveDialog()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [templateSaveDialog.isOpen])

  const generateSchedule = async (templateApplyMode: TemplateApplyMode = 'template-safe') => {
    startTransition(async () => {
      const slotsWithoutRoomId = placements
        .filter((placement) => placement.auditoriya && !(Number.isFinite(Number(placement.roomId)) && Number(placement.roomId) > 0))

      if (slotsWithoutRoomId.length) {
        setValidationState({
          isValid: false,
          errors: ['В шаблоне есть аудитории без ID. Перевыберите аудитории из справочника.']
        })
        return
      }

      const seriesData = convertToSeriesData(formData)
      const templatePayload = buildTemplatePayload()
      const isUnplacedTemplateSave = isUnplacedSeriesDraft({
        lessonCount: lessonRecords.length,
        templateSlotCount: templatePayload.slots.length
      })
      if (activePlanFlow && !seriesData.planLoads?.length) {
        setValidationState({
          isValid: false,
          errors: ['В выбранном потоке нет доступной плановой нагрузки. Вернитесь к плановым потокам и проверьте статус нагрузки.']
        })
        return
      }
      const hasPlanLoadComposition = hasAssignedPlanLoadComposition(seriesData.planLoads)
      if (requiresCompositionForNewSeriesPlacement({
        hasActivePlanFlow: activePlanFlow,
        isEditMode,
        hasComposition: hasPlanLoadComposition,
        lessonCount: lessonRecords.length,
        templateSlotCount: templatePayload.slots.length
      })) {
        setValidationState({
          isValid: false,
          errors: ['Чтобы разместить занятие и создать его проведения, выберите состав слушателей.']
        })
        return
      }
      const validation = await validateScheduleData(seriesData)

      if (!validation.isValid) {
        setValidationState(validation)
        return
      }

      setValidationState(null)
      const { series: newSeries, records } = buildLessonsFromPlacements(lessonRecords, placements, templateApplyMode)
      if (!records.length && !isUnplacedTemplateSave) {
        setValidationState({ isValid: false, errors: ['Выбранный шаблон недель не даёт ни одного занятия'] })
        return
      }
      setSeriesLessons(newSeries)

      const saved = await saveSeriesRecords(records, {
        applyTemplateFields: true,
        templateApplyMode,
        goToList: true,
        reloadAfterEdit: true,
        successMessage: records.length
          ? `Занятие сохранено. Создано ${records.length} проведений занятия по шаблону.`
          : 'Занятие сохранено без размещения. Периодичность и фактические проведения не созданы.'
      })
      if (saved === 'saved') closeTemplateSaveDialog()
    })
  }

  const backToTemplate = () => {
    setCurrentStep('template')
    setOperationMessage('')
    setValidationState(null)
  }

  const goToLessonsList = () => {
    const { series, records } = buildLessonsFromPlacements(lessonRecords)
    setSeriesLessons(series)
    setLessonRecords(records)
    setCurrentStep('list')
    setOperationMessage('')
    setValidationState(null)
  }

  const persistLessonList = (
    nextRecords: LessonRecord[],
    successMessage: string,
    placementValidationLessonIds: string[] = []
  ) => {
    setLessonRecords(nextRecords)
    if (!isEditMode || !editSeriesId) return

    startTransition(async () => {
      const saved = await saveSeriesRecords(nextRecords, {
        templateApplyMode: 'manual-list',
        reloadAfterEdit: true,
        successMessage,
        placementValidationLessonIds
      })

      if (saved === 'failed') {
        await reloadLessonsFromDatabase()
      }
    })
  }

  const addLessonRecord = (record: Omit<LessonRecord, 'id'>) => {
    const newRecord: LessonRecord = {
      ...record,
      id: Date.now().toString(),
      isManualOverride: true,
      manualOverrideMask: getManualOverrideMask(null, record),
      manualOverrideAt: new Date().toISOString(),
      seriesSlotId: null,
      occurrenceNo: null,
      plannedDayOfWeek: null,
      plannedSlotIndex: null,
      isCancelled: false
    }
    persistLessonList([...lessonRecords, newRecord], 'Проведение добавлено', [newRecord.id])
  }

  const handleAddLessonSubmit = async (lessonData: LessonData) => {
    if (isEditMode && editSeriesId) {
      const selectedAudienceIds = lessonData.audienceIds ?? formData.audiences.map((audience) => audience.id)
      const selectedAudienceSummaries = selectedAudienceIds
        .map((audienceId) => formData.audiences.find((audience) => audience.id === audienceId))
        .filter((audience): audience is AudienceSummary => audience != null)
      const listenerCountFallback = selectedAudienceSummaries.length === selectedAudienceIds.length
        ? selectedAudienceSummaries.reduce((sum, audience) => sum + (
            audience.plannedMemberCount
            ?? audience.effectiveMemberCount
            ?? audience.expectedCount
            ?? audience.actualMemberCount
            ?? audience.memberCount
            ?? 0
          ), 0)
        : null
      const roomCapacityMatch = lessonData.auditoriya.match(/\((\d+)\s+мест/i)

      const placementCheck = await checkLessonPlacementAction(editSeriesId, {
        scheduleId: editingLesson?.id ?? null,
        date: lessonData.date,
        startTime: lessonData.startTime,
        endTime: lessonData.endTime,
        roomId: lessonData.roomId ?? null,
        roomName: lessonData.auditoriya,
        prepods: lessonData.prepods,
        audienceIds: selectedAudienceIds,
        facultyId: formData.facultetId,
        listenerCount: listenerCountFallback,
        roomCapacity: roomCapacityMatch ? Number(roomCapacityMatch[1]) : null
      })

      if (!placementCheck.allowed) {
        return {
          success: false,
          errors: placementCheck.violations
            .filter((violation) => violation.severity === 'hard')
            .map((violation) => violation.message)
        }
      }
    }

    const record: Omit<LessonRecord, 'id'> = {
      date: lessonData.date,
      startTime: lessonData.startTime,
      endTime: lessonData.endTime,
      subject: lessonData.subject,
      lessonType: lessonData.lessonType,
      prepods: lessonData.prepods,
      auditoriya: lessonData.auditoriya,
      roomId: lessonData.roomId ?? null,
      groups: lessonData.groups,
      audienceIds: lessonData.audienceIds ?? formData.audiences.map((audience) => audience.id),
      comment: lessonData.comment ?? null,
      lockMask: lessonData.lockMask ?? 0
    }
    
    if (editingLesson) {
      updateLessonRecord(editingLesson.id, record)
      setEditingLesson(null)
    } else {
      addLessonRecord(record)
    }
    
    setIsAddLessonPickerOpen(false)
    return { success: true }
  }

  const formatHoursValue = (value: number): string => {
    if (!Number.isFinite(value) || value <= 0) return '0'
    return Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/0+$/, '').replace(/\.$/, '')
  }

  const formatHoursForDisplay = (value: number): string => {
    return formatHoursValue(value).replace('.', ',')
  }

  const handlePeriodDateChange = (field: 'startDate' | 'endDate', value: string) => {
    const nextPeriod = { ...periodDraft, [field]: value }
    applyPeriodDraft(nextPeriod, true)
  }

  const updateLessonRecord = (id: string, record: Omit<LessonRecord, 'id'>) => {
    const previousRecord = lessonRecords.find((item) => item.id === id)
    const changedMask = getManualOverrideMask(previousRecord, record)
    const nextManualMask = (previousRecord?.manualOverrideMask ?? 0) | changedMask
    const isManualOverride = Boolean(previousRecord?.isManualOverride) || nextManualMask > 0
    const nextRecords = lessonRecords.map(item =>
      item.id === id
        ? {
            ...record,
            id,
            rowVersion: previousRecord?.rowVersion ?? null,
            seriesSlotId: previousRecord?.seriesSlotId ?? null,
            occurrenceNo: previousRecord?.occurrenceNo ?? null,
            plannedDayOfWeek: previousRecord?.plannedDayOfWeek ?? null,
            plannedSlotIndex: previousRecord?.plannedSlotIndex ?? null,
            isCancelled: false,
            isManualOverride,
            manualOverrideMask: nextManualMask,
            manualOverrideAt: isManualOverride
              ? (changedMask > 0 ? new Date().toISOString() : (previousRecord?.manualOverrideAt ?? null))
              : null
          }
        : item
    )
    persistLessonList(nextRecords, 'Проведение обновлено', [id])
    setEditingLesson(null)
  }

  const deleteLessonRecord = (id: string) => {
    const lesson = lessonRecords.find((item) => item.id === id)
    if (!lesson) return
    const isPlannedOccurrence = lesson.seriesSlotId != null
      || (lesson.plannedDayOfWeek != null && lesson.occurrenceNo != null)
    if (!isPlannedOccurrence) {
      persistLessonList(lessonRecords.filter(item => item.id !== id), 'Дополнительное проведение удалено')
      return
    }
    const nextRecords = lessonRecords.map((item) => item.id === id
      ? {
          ...item,
          isCancelled: true,
          isManualOverride: true,
          manualOverrideMask: Number(item.manualOverrideMask ?? 0) | MANUAL_OVERRIDE_MASK.CANCELLED,
          manualOverrideAt: new Date().toISOString()
        }
      : item)
    persistLessonList(nextRecords, 'Плановое проведение отменено')
  }

  // Функция преобразования ScheduleFormData в SeriesData
  const convertToSeriesData = (formData: ScheduleFormData): SeriesData => {
    const contextPlanLoads: CommonSeriesPlanLoadInput[] = activePlanFlow && seriesCtx.planFlow
      ? seriesCtx.planFlow.loads.flatMap((load) => {
          if (load.resolutionState && load.resolutionState !== 'schedulable') return []
          if (!shouldIncludePlanLoadInEditor(load, currentPlanFlowSeriesId)) return []
          const assignment = planLoadAssignments[planLoadAssignmentKey(load)]
            ?? initialPlanLoadAssignment(load, currentPlanFlowSeriesId)
          return [{
            nfirm: load.nfirm,
            subPlanId: load.subPlanId,
            compTermId: load.compTermId,
            codOrderId: load.codOrderId,
            subjectId: load.subjectId,
            classTypeId: load.classTypeId,
            yearEnter: load.yearEnter,
            numTerm: load.numTerm,
            hoursPerWeek: load.hoursPerWeek,
            weeksCount: load.weeksCount,
            specialTreatmentId: load.specialTreatmentId,
            audienceId: assignment.audienceId,
            sourceAudienceIds: assignment.sourceAudienceIds,
            preserveWithoutAudience: currentPlanFlowSeriesId != null
              && Boolean(load.linkedSeriesIds?.includes(currentPlanFlowSeriesId))
          }]
        })
      : []
    const persistedPlanLoadFallback = persistedPlanLoads.map((load) => {
      const assignment = planLoadAssignments[planLoadAssignmentKey(load)]
      return {
        ...load,
        audienceId: assignment?.audienceId ?? load.audienceId,
        sourceAudienceIds: assignment?.sourceAudienceIds ?? load.sourceAudienceIds ?? [],
        preserveWithoutAudience: true
      }
    })
    const planLoads = activePlanFlow
      ? mergePlanLoadInputs(contextPlanLoads, persistedPlanLoadFallback)
      : undefined

    return {
      facultet: formData.facultet,
      facultetId: formData.facultetId,
      timetableId: seriesCtx.timetableId ?? null,
      educPlanId: formData.educPlanId ?? null,
      subPlanId: seriesCtx.subPlanId ?? null,
      audienceIds: formData.audiences.map((audience) => audience.id),
      subject: formData.subject,
      subjectId: formData.subjectId,
      subjectOrderId: formData.subjectOrderId ?? null,
      componentId: formData.componentId ?? null,
      lessonType: formData.lessonType,
      hours: formData.hours,
      course: courseLabelFromContext(seriesCtx.kurs) ?? '',
      year: formData.year,
      semester: formData.semester,
      weeks: formData.weeks,
      groups: formData.groups,
      groupIds: formData.groupIds,
      auditoriya: formData.auditoriya,
      prepods: formData.prepods,
      prepodIds: formData.prepodIds,
      typeBusiness: formData.typeBusiness,
      formEducId: seriesCtx.formEducId ?? null,
      planLoads
    };
  };

  const buildTemplatePayload = () => {
    const slots: SeriesTemplateSlot[] = assignStorageSlotIndexes(placements)
      .map((placement) => ({
        id: placement.id,
        placementMode: normalizeSeriesPlacementMode(placement.placementMode),
        timeOverride: placement.timeOverride,
        day: placement.day,
        slot: placement.storageSlotIndex!,
        storageSlotIndex: placement.storageSlotIndex,
        canonicalPairIndex: placement.canonicalPairIndex,
        paraNumId: placement.paraNumId,
        paraNum: placement.paraNum,
        bellSchemaId: placement.bellSchemaId,
        startTime: placement.startTime,
        endTime: placement.endTime,
        academicHours: placement.academicHours,
        auditoriya: placement.auditoriya,
        roomId: placement.roomId,
        startWeek: placement.startWeek ?? formData.startWeek,
        endWeek: placement.endWeek ?? formData.weeks,
        skipWeeks: placement.skipWeeks ?? formData.skipWeeks,
        comment: placement.comment
      }))

    return {
      weeksCount: formData.weeks,
      startDate: periodDraft.startDate || null,
      endDate: periodDraft.endDate || null,
      bellScheduleId: isEditMode ? persistedSeriesBellScheduleId : selectedBellSchedule,
      defaultRoomId: formData.auditoriyaRoomId,
      defaultRoomName: formData.auditoriya,
      startWeek: formData.startWeek,
      skipWeeks: formData.skipWeeks,
      slots,
      groups: [...formData.groups],
      groupIds: [...formData.groupIds],
      facultetId: formData.facultetId,
      kursNumber: courseLabelFromContext(seriesCtx.kurs) ? Number(seriesCtx.kurs) : null
    }
  }

  const handleDeleteSeries = () => {
    if (!editSeriesId) return
    setIsDeleteSeriesAlertOpen(true)
  }

  const refreshRoomOccupancyOptions = async (seriesIdValue: number, preferredPoolId?: number | null) => {
    const result = await loadSeriesRoomOccupancyOptions(seriesIdValue)
    setRoomOccupancyOptions(result)
    if (result.success) {
      const availableIds = new Set(result.pools.map((pool) => pool.id))
      const nextPoolId = preferredPoolId && availableIds.has(preferredPoolId)
        ? preferredPoolId
        : result.syncedPoolIds.find((poolId) => availableIds.has(poolId)) ?? result.pools[0]?.id ?? null
      setSelectedRoomOccupancyPoolId(nextPoolId)
    }
    return result
  }

  const openRoomOccupancySync = () => {
    const seriesIdValue = Number(editSeriesId)
    if (!Number.isSafeInteger(seriesIdValue) || seriesIdValue <= 0) return
    setIsRoomOccupancyOpen(true)
    setRoomOccupancyOptions(null)
    setSelectedRoomOccupancyPoolId(null)
    startRoomOccupancyTransition(async () => {
      await refreshRoomOccupancyOptions(seriesIdValue)
    })
  }

  const synchronizeRoomOccupancy = () => {
    const seriesIdValue = Number(editSeriesId)
    if (!Number.isSafeInteger(seriesIdValue) || seriesIdValue <= 0 || !selectedRoomOccupancyPoolId) return
    const poolId = selectedRoomOccupancyPoolId
    startRoomOccupancyTransition(async () => {
      const result = await syncSeriesWithRoomOccupancy(seriesIdValue, poolId)
      setOperationMessage(result.message)
      if (result.success) await refreshRoomOccupancyOptions(seriesIdValue, poolId)
    })
  }

  const removeRoomOccupancySync = () => {
    const seriesIdValue = Number(editSeriesId)
    if (!Number.isSafeInteger(seriesIdValue) || seriesIdValue <= 0 || !selectedRoomOccupancyPoolId) return
    const poolId = selectedRoomOccupancyPoolId
    startRoomOccupancyTransition(async () => {
      const result = await removeSeriesFromRoomOccupancy(seriesIdValue, poolId)
      setOperationMessage(result.message)
      if (result.success) await refreshRoomOccupancyOptions(seriesIdValue, poolId)
    })
  }

  const confirmDeleteSeries = () => {
    if (!editSeriesId) return
    const planFlowReturnHref = activePlanFlow && seriesCtx.planFlow
      ? seriesCtx.planFlow.originHref
      : null
    const deletedSeriesId = Number(editSeriesId)

    startDeleteTransition(async () => {
      const result = await deleteSeries(editSeriesId)
      if (!result.success) {
        setOperationMessage('Ошибка удаления: ' + result.message)
        return
      }

      setIsDeleteSeriesAlertOpen(false)
      setOperationMessage('Занятие удалено')
      if (planFlowReturnHref) {
        setSeriesCtx((current) => current.planFlow
          ? {
              planFlow: {
                ...current.planFlow,
                seriesId: null,
                loads: current.planFlow.loads.map((load) => ({
                  ...load,
                  linkedSeriesIds: load.linkedSeriesIds?.filter((seriesId) => seriesId !== deletedSeriesId),
                  seriesAudienceAssignments: load.seriesAudienceAssignments?.filter(
                    (assignment) => assignment.seriesId !== deletedSeriesId
                  )
                }))
              }
            }
          : {})
      }
      setTimeout(() => {
        if (planFlowReturnHref) {
          router.push(planFlowReturnHref, { scroll: false })
        } else {
          router.push(editorReturnHref)
        }
      }, 600)
    })
  }

  if (isLoading) {
    return (
      <AppShell seriesPlanNavigation={isEditMode ? null : undefined} pageClassName="h-[100dvh] min-h-0 overflow-hidden" mainClassName="flex h-full min-h-0 max-w-none items-center justify-center px-4 py-12" showFooter={false}>
          <div className="text-center">
            <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-2 border-[#dbeafe] border-b-[#3b7fb3]"></div>
            <p className="text-sm text-[#64748b]">Загрузка...</p>
          </div>
      </AppShell>
    )
  }

  const selectedTemplateSlots = placements
  const selectedTemplateRooms = new Map<string, string>()
  for (const slot of selectedTemplateSlots) {
    if (!slot.auditoriya) continue
    selectedTemplateRooms.set(
      `${slot.roomId ?? 'name'}:${slot.auditoriya}`,
      slot.auditoriya
    )
  }
  const templateAuditoriumLabel = selectedTemplateRooms.size > 1
    ? 'Разные аудитории'
    : selectedTemplateRooms.size === 1
      ? Array.from(selectedTemplateRooms.values())[0]
      : formData.auditoriya
  const plannedWeeklyHours = Number(formData.hours) || 0
  const plannedSemesterHours = Number(formData.totalHours) || (plannedWeeklyHours > 0 ? plannedWeeklyHours * formData.weeks : 0)
  const placedHours = Number(calcPlacedHours(selectedTemplateSlots,
    formData.weeks,
    formData.startWeek,
    formData.skipWeeks,
    periodDraft.startDate || null,
    periodDraft.endDate || null
  ).toFixed(2))
  const contextGroupNames = activePlanFlow && seriesCtx.planFlow
    ? Array.from(new Set(seriesCtx.planFlow.groups.map((group) => group.groupName.trim()).filter(Boolean)))
    : []
  const contextGroupCount = activePlanFlow && seriesCtx.planFlow
    ? Math.max(0, Number(seriesCtx.planFlow.groupCount) || 0)
    : 0
  const contextGroupsLabel = contextGroupCount > 0 ? String(contextGroupCount) : '—'
  const displayedSubPlanNumber = isLocalEditContext ? seriesCtx.subPlanNumber : subPlanNumber
  const displayedStudentCount = activePlanFlow || isLocalEditContext ? seriesCtx.studentCount : subPlanStudentCount
  const contextGroupNamesLabel = contextGroupCount > 0 && contextGroupCount <= 2
    ? contextGroupNames.slice(0, 2).join(', ')
    : ''
  const teachingChairsLabel = teachingChairs.chairNames.length === 1
    ? teachingChairs.source === 'plan'
      ? 'Занятия ведут преподаватели кафедры:'
      : 'Ранее занятия вели преподаватели кафедры:'
    : teachingChairs.source === 'plan'
      ? 'Занятия ведут преподаватели кафедр:'
      : 'Ранее занятия вели преподаватели кафедр:'
  const teachingFacultiesLabel = teachingChairs.facultyNames.length === 1
    ? 'Факультет:'
    : 'Факультеты:'
  const historicalOtherChairs = teachingChairs.source === 'history'
    ? teachingChairs.chairNames.slice(1)
    : []
  const visibleTeachingChairs = historicalOtherChairs.length > 0
    ? `${teachingChairs.chairNames[0]} и др.`
    : teachingChairs.chairNames.join(', ')
  const outOfPeriodLessonDates = periodDraft.startDate && periodDraft.endDate
    ? activeLessonsOutsidePeriod(lessonRecords, periodDraft.startDate, periodDraft.endDate)
        .map((lesson) => lesson.date)
    : []
  const periodWeeks = calculatePeriodWeeks(periodDraft.startDate, periodDraft.endDate)
  const periodValidationMessage = periodTouchedRef.current && (!periodDraft.startDate || !periodDraft.endDate)
    ? 'Укажите обе даты периода.'
    : periodTouchedRef.current && !periodWeeks
      ? 'Дата окончания должна быть не раньше даты начала.'
      : null
  const seriesContextCard = (
    <div className={`${cardClassName} flex min-h-0 flex-1 flex-col p-3`}>
      <h2 className="mb-3 text-sm font-bold text-[#163a5f]">Контекст занятия</h2>
      <div className="min-h-0 flex-1 overflow-y-auto pr-1">
      <dl className="space-y-2 text-xs">
        {[
          ['Курс', courseLabelFromContext(seriesCtx.kurs) ?? '—'],
          ['Уровень', seriesCtx.educationLevelName?.trim() || '—'],
          ['Форма обучения', seriesCtx.formEducName?.trim() || '—'],
          ['Стадия', 'Теоретическое обучение'],
          ['Тип занятия', formData.lessonType || '—'],
          ['Нагрузка', `${formatHoursForDisplay(Number(formData.hours))} ч/нед × ${formData.weeks} нед = ${plannedSemesterHours} ч`],
          activePlanFlow && seriesCtx.planFlow
            ? ['Группы', contextGroupsLabel]
            : ['Подплан', `${seriesCtx.subPlanName ?? '—'}${displayedSubPlanNumber != null ? ` №${displayedSubPlanNumber}` : ''}${seriesCtx.subPlanId != null ? ` (ID: ${seriesCtx.subPlanId})` : ''}`],
          ['Студенты', String(displayedStudentCount ?? '—')]
        ].map(([label, value]) => (
          <div key={label} className="grid grid-cols-[88px_minmax(0,1fr)] gap-2">
            <dt className="text-[#71849a]">{label}</dt>
            <dd className="break-words font-semibold text-[#1e293b]">{value}</dd>
            {label === 'Группы' && contextGroupNamesLabel ? (
              <dd className="col-span-2 break-words font-semibold leading-4 text-[#1e293b]">
                {contextGroupNamesLabel}
              </dd>
            ) : null}
          </div>
        ))}
      </dl>
      {outOfPeriodLessonDates.length > 0 ? (
        <div className="mt-3 rounded border border-amber-300 bg-amber-50 p-2 text-xs text-amber-900">
          Обнаружены занятия вне допустимого периода: {Array.from(new Set(outOfPeriodLessonDates)).sort().join(', ')}.
          Они не будут создаваться генератором; существующие записи нужно проверить вручную.
        </div>
      ) : null}
      {teachingChairs.chairNames.length > 0 ? (
        <div className="mt-3 border-t border-[#e2e8f0] pt-3 text-xs leading-5 text-[#1e293b]">
          <div>
            <span className="text-[#71849a]">{teachingChairsLabel}</span>{' '}
            <strong title={historicalOtherChairs.length > 0 ? `Другие кафедры: ${historicalOtherChairs.join(', ')}` : undefined}>
              {visibleTeachingChairs}
            </strong>
          </div>
          {teachingChairs.facultyNames.length > 0 ? (
            <div><span className="text-[#71849a]">{teachingFacultiesLabel}</span> <strong>{teachingChairs.facultyNames.join(', ')}</strong></div>
          ) : null}
        </div>
      ) : null}
      </div>
    </div>
  )

  const periodCard = (
    <div className={`${cardClassName} shrink-0 p-3`}>
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 text-xs">
        <label className="min-w-0 font-semibold text-[#475569]">
          Период
          <input type="date" value={periodDraft.startDate} onChange={(event) => handlePeriodDateChange('startDate', event.target.value)} aria-label="Начало периода" className="mt-1 h-8 w-full min-w-0 rounded-md border border-[#cbd5e1] bg-white px-2 font-normal text-[#1e293b]" />
        </label>
        <span className="mt-5 text-[#94a3b8]">по</span>
        <label className="min-w-0 font-semibold text-[#475569]">
          &nbsp;
          <input type="date" value={periodDraft.endDate} onChange={(event) => handlePeriodDateChange('endDate', event.target.value)} aria-label="Окончание периода" className="mt-1 h-8 w-full min-w-0 rounded-md border border-[#cbd5e1] bg-white px-2 font-normal text-[#1e293b]" />
        </label>
      </div>
      <div className="mt-2 flex items-center justify-between border-t border-[#edf1f5] pt-2 text-xs">
        <span className="text-[#71849a]">Длительность</span>
        <strong className="text-[#1e293b]">{periodWeeks != null ? `${periodWeeks} недель` : '—'}</strong>
      </div>
      {periodValidationMessage ? <div className="mt-2 rounded border border-[#efaaa3] bg-[#fff0ee] px-2 py-1 text-xs text-[#9f3028]">{periodValidationMessage}</div> : null}
    </div>
  )

  const headerEducPlanId = Number(formData.educPlanId ?? seriesCtx.educPlanId)
  const headerSubjectId = Number(formData.subjectId ?? seriesCtx.subjectId)
  const displayedHeaderEducPlanId = Number.isInteger(headerEducPlanId) && headerEducPlanId > 0 ? headerEducPlanId : null
  const displayedHeaderSubjectId = Number.isInteger(headerSubjectId) && headerSubjectId > 0 ? headerSubjectId : null
  const isLikelySingleOccurrence = roomOccupancyOptions?.success ? roomOccupancyOptions.isSingleOccurrence
    ?? (placements.length === 0 && lessonRecords.length <= 1)
    : placements.length === 0 && lessonRecords.length <= 1
  const deleteSeriesMessage = isLikelySingleOccurrence
    ? `Занятие "${formData.subject || 'Без названия'} - ${formData.lessonType || 'тип занятия'}" будет удалено. Это действие нельзя отменить.`
    : `Занятие "${formData.subject || 'Без названия'} - ${formData.lessonType || 'тип занятия'}" и все его проведения будут удалены. Это действие нельзя отменить.`

  return (
    <>
      <AppShell
        seriesPlanNavigation={isEditMode ? seriesPlanNavigation : undefined}
        width="full"
        pageClassName="h-[100dvh] min-h-0 overflow-hidden"
        mainClassName="flex h-full min-h-0 max-w-none flex-col overflow-hidden px-3 py-2"
        showFooter={false}
      >
        {/* Навигация */}
        <div className="mb-2 flex shrink-0 items-end justify-between gap-4 border-b border-[#e5ebf1] pb-2">
          <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-8 gap-y-1 text-sm text-[#64748b]">
            <span className="shrink-0 text-lg text-[#64748b]">{formatAcademicYear(yearStudy)} · {formatSemestr(seriesCtx.semestr)} семестр</span>
            <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-7 gap-y-1">
                <span
                  className="min-w-0 truncate"
                  title={`${seriesCtx.educPlanName ?? '—'}${displayedHeaderEducPlanId != null ? ` (ID: ${displayedHeaderEducPlanId})` : ''}`}
                >
                  Учебный план: <strong className="text-[#1e293b]">{seriesCtx.educPlanName ?? '—'}</strong>
                  {displayedHeaderEducPlanId != null ? <span> (ID: {displayedHeaderEducPlanId})</span> : null}
                </span>
                <span
                  className="min-w-0 truncate"
                  title={`${formData.subject || '—'}${displayedHeaderSubjectId != null ? ` (ID: ${displayedHeaderSubjectId})` : ''}`}
                >
                  Предмет: <strong className="text-[#1e293b]">{formData.subject || '—'}</strong>
                  {displayedHeaderSubjectId != null ? <span> (ID: {displayedHeaderSubjectId})</span> : null}
                </span>
            </div>
          </div>
          <div className="flex flex-col items-end gap-1">
            <Link
              href={editorReturnHref}
              scroll={activePlanFlow && seriesCtx.planFlow ? false : undefined}
              className="inline-flex items-center rounded-md text-sm font-semibold text-[#475569] transition-colors hover:text-[#020817] focus:outline-none focus:ring-2 focus:ring-[#3b82b6] focus:ring-offset-2"
            >
              ← Назад
            </Link>
            {isEditMode ? (
              <button
                type="button"
                onClick={() => setIsAuditOpen(true)}
                className="text-[11px] font-normal text-[#a0aec0] transition-colors hover:text-[#64748b] focus:outline-none focus:underline"
              >
                История изменений
              </button>
            ) : null}
          </div>
        </div>

        {currentStep === 'template' ? (
          <div className="flex min-h-0 flex-1 flex-col">
        {/* Преподаватели, составы и общая аудитория шаблона */}
        <div className="hidden">
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
            {/* Преподаватели */}
            <div>
              <div className="mb-1 text-xs font-semibold text-[#234f79]">Преподаватель</div>
              <div className="flex gap-1">
                <div className="flex min-h-[38px] flex-1 flex-wrap items-center gap-1 rounded-md border border-[#cbd5e1] bg-[#f8fafc] px-2 py-1.5 focus-within:border-[#3b82b6] focus-within:ring-2 focus-within:ring-[#3b82b6]/25">
                  {formData.prepods.map((prepod, index) => (
                    <span
                      key={index}
                      className="inline-flex items-center px-2 py-0.5 rounded-full text-xs bg-gray-100 text-gray-800"
                    >
                      {prepod}
                      <button
                        type="button"
                        onClick={() => removePrepod(prepod)}
                        className="ml-2 cursor-pointer text-[#64748b] hover:text-[#020817]"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                  {formData.prepods.length === 0 && (
                    <span className="text-sm text-gray-500">Выберите преподавателя</span>
                  )}
                  <input
                    type="text"
                    className="flex-1 min-w-[120px] bg-transparent border-none outline-none text-sm"
                    readOnly
                  />
                </div>
                <button
                  type="button"
                  onClick={() => !formData.subject || setIsPrepodPickerOpen(true)}
                  disabled={!formData.subject}
                  className={`h-[38px] w-10 shrink-0 rounded-md text-lg font-semibold leading-none ${
                    !formData.subject
                      ? 'bg-gray-200 text-gray-400 cursor-not-allowed'
                      : 'cursor-pointer bg-[#475569] text-white hover:bg-[#334155] focus:outline-none focus:ring-2 focus:ring-[#3b82b6] focus:ring-offset-2'
                  }`}
                  title={!formData.subject ? 'Сначала выберите предмет' : 'Выбрать преподавателей'}
                  aria-label="Выбрать преподавателей"
                >
                  ...
                </button>
              </div>
            </div>

            {/* Составы */}
            <div>
              <div className="mb-1 text-xs font-semibold text-[#234f79]">Состав / группы слушателей</div>
              <div className="flex gap-1">
                <div className="flex min-h-[38px] flex-1 flex-wrap items-center gap-1 rounded-md border border-[#cbd5e1] bg-[#f8fafc] px-2 py-1.5">
                  {formData.audiences.map((audience) => {
                    const audienceCount = audience.plannedMemberCount
                      ?? audience.effectiveMemberCount
                      ?? audience.expectedCount
                      ?? audience.actualMemberCount
                      ?? audience.memberCount
                      ?? 0
                    const audienceGroups = audience.groups
                      .map((group) => group.groupName)
                      .filter(Boolean)
                      .join(' + ')
                    const audienceTitle = audienceGroups && audienceGroups !== audience.name
                      ? `${audience.name}: ${audienceGroups}`
                      : audience.name

                    return (
                      <span
                        key={audience.id}
                        className="inline-flex max-w-full items-center rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-800"
                        title={audienceTitle}
                      >
                        <span className="max-w-[220px] truncate">
                          {audience.name || `Состав #${audience.id}`}
                          {audienceCount > 0 ? ` (${audienceCount} чел.)` : ''}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeAudience(audience.id)}
                          className="ml-2 cursor-pointer text-[#64748b] hover:text-[#020817]"
                          aria-label={`Убрать состав ${audience.name || audience.id}`}
                        >
                          ×
                        </button>
                      </span>
                    )
                  })}
                  {formData.audiences.length === 0 && (
                    <span className="text-sm font-semibold text-[#2f6f9f]">Выбрать группы слушателей</span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => !formData.facultetId || setIsAudiencePickerOpen(true)}
                  disabled={!formData.facultetId}
                  className={`h-[38px] w-10 shrink-0 rounded-md text-lg font-semibold leading-none ${
                    !formData.facultetId
                      ? 'bg-gray-200 text-gray-400 cursor-not-allowed'
                      : 'cursor-pointer bg-[#475569] text-white hover:bg-[#334155] focus:outline-none focus:ring-2 focus:ring-[#3b82b6] focus:ring-offset-2'
                  }`}
                  title={!formData.facultetId ? 'Сначала выберите факультет' : 'Выбрать состав'}
                  aria-label="Выбрать составы слушателей"
                >
                  ...
                </button>
              </div>
            </div>

            {/* Общая аудитория шаблона */}
            <div>
              <div className="mb-1 text-xs font-semibold text-[#234f79]">Аудитория</div>
              <div className="flex gap-1">
                <div
                  className="flex min-h-[38px] min-w-0 flex-1 items-center rounded-md border border-[#cbd5e1] bg-[#f8fafc] px-2 py-1.5"
                  title={templateAuditoriumLabel || 'Аудитория шаблона не выбрана'}
                >
                  {templateAuditoriumLabel ? (
                    <span className={`truncate text-sm ${
                      selectedTemplateRooms.size > 1 ? 'text-[#b45309]' : 'text-[#334155]'
                    }`}>
                      {templateAuditoriumLabel}
                    </span>
                  ) : (
                    <span className="text-sm text-gray-500">Выберите аудиторию</span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setModalContext(null)
                    setIsAuditoriumModalOpen(true)
                  }}
                  disabled={!formData.facultetId}
                  className={`h-[38px] w-10 shrink-0 rounded-md text-lg font-semibold leading-none ${
                    !formData.facultetId
                      ? 'cursor-not-allowed bg-gray-200 text-gray-400'
                      : 'cursor-pointer bg-[#475569] text-white hover:bg-[#334155] focus:outline-none focus:ring-2 focus:ring-[#3b82b6] focus:ring-offset-2'
                  }`}
                  title={!formData.facultetId ? 'Сначала выберите факультет' : 'Выбрать общую аудиторию шаблона'}
                  aria-label="Выбрать общую аудиторию шаблона"
                >
                  ...
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Сетка расписания */}
        <div className="hidden">
          {formData.audiences.length > 0 ? (
            <div className="rounded-md border border-[#cbd5e1] bg-[#f8fafc] px-3 py-2">
              {formData.audiences.slice(0, 1).map((audience) => {
                const groupsLabel = audience.groups.length > 0
                  ? audience.groups.map((group) => group.groupName).join(' + ')
                  : audience.name
                const count = audience.plannedMemberCount ?? audience.effectiveMemberCount ?? audience.expectedCount ?? audience.actualMemberCount ?? audience.memberCount ?? 0
                const prefix = audience.groups.length > 1 || audience.type === 'stream' ? 'Поток' : 'Группа'

                return (
                  <div key={audience.id} className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-[#020817]">{prefix}: {groupsLabel}</div>
                      <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#64748b]">
                        <span>Плановая численность: <strong className="text-[#020817]">{count}</strong> студентов</span>
                        <span>Фактическая численность: <strong className="text-[#020817]">{(audience.actualMemberCount ?? 0) > 0 ? audience.actualMemberCount : 'Не уточнена'}</strong></span>
                        <span>Источник: АИС Студент</span>
                      </div>
                    </div>
                    <div className="flex shrink-0 gap-2">
                      <button
                        type="button"
                        onClick={() => setIsAudiencePickerOpen(true)}
                        className="cursor-pointer rounded-md border border-[#cbd5e1] bg-white px-3 py-1.5 text-sm font-semibold text-[#020817] hover:bg-[#f8fafc]"
                      >
                        Изменить
                      </button>
                      <a
                        href="/groups"
                        target="_blank"
                        className="inline-flex cursor-pointer items-center rounded-md border border-[#cbd5e1] bg-white px-3 py-1.5 text-sm font-semibold text-[#020817] hover:bg-[#f8fafc]"
                      >
                        Посмотреть студентов
                      </a>
                      <button
                        type="button"
                        onClick={() => removeAudience(audience.id)}
                        className="cursor-pointer rounded-md border border-[#cbd5e1] bg-white px-2.5 py-1.5 text-sm font-semibold text-[#64748b] hover:bg-[#f8fafc] hover:text-[#020817]"
                        aria-label="Убрать состав слушателей"
                      >
                        ×
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => !formData.facultetId || setIsAudiencePickerOpen(true)}
              disabled={!formData.facultetId}
              className={`min-h-[38px] w-full rounded-md border border-[#cbd5e1] px-3 text-left text-sm font-semibold ${
                !formData.facultetId
                  ? 'cursor-not-allowed bg-gray-100 text-gray-400'
                  : 'cursor-pointer bg-[#f8fafc] text-[#2f6f9f] hover:bg-[#eaf3fb] focus:outline-none focus:ring-2 focus:ring-[#3b82b6]/25'
              }`}
              title={!formData.facultetId ? 'Сначала выберите факультет' : 'Выбрать группы слушателей'}
            >
              Выбрать группы слушателей
            </button>
          )}
        </div>

          <div className="grid min-h-0 flex-1 grid-cols-1 items-stretch gap-2 lg:grid-cols-[300px_minmax(0,1fr)]">
          <aside className="flex min-h-0 flex-col gap-2 overflow-hidden">
            <div className={`${cardClassName} p-3`}>
              <h2 className="mb-2 text-sm font-bold text-[#163a5f]">Ресурсы занятия</h2>
              <div className="space-y-2.5">
                <div>
                  <div className="mb-1 text-xs font-semibold text-[#234f79]">Преподаватели</div>
                  <div className="flex min-w-0 gap-1">
                    <div className="flex max-h-32 min-h-9 min-w-0 flex-1 flex-col items-start justify-center gap-1 overflow-y-auto rounded-md border border-[#cbd5e1] bg-[#f8fafc] px-2 py-1 [justify-content:safe_center]">
                      {formData.prepods.length > 0 ? formData.prepods.map((prepod, index) => (
                        <span key={`${prepod}-${index}`} className="inline-flex max-w-full items-center rounded-full bg-gray-100 px-2 py-0.5 text-[11px] text-gray-800" title={prepod}>
                          <span className="[overflow-wrap:anywhere]">{prepod}</span>
                          <button type="button" onClick={() => removePrepod(prepod)} className="ml-1.5 shrink-0 cursor-pointer text-[#64748b] hover:text-[#020817]" aria-label={`Убрать преподавателя ${prepod}`}>×</button>
                        </span>
                      )) : <span className="truncate text-xs text-[#94a3b8]">Не выбраны</span>}
                    </div>
                    <button
                      type="button"
                      onClick={() => !formData.subject || setIsPrepodPickerOpen(true)}
                      disabled={!formData.subject}
                      className={`h-9 w-9 shrink-0 rounded-md text-base font-semibold leading-none ${!formData.subject ? 'cursor-not-allowed bg-gray-200 text-gray-400' : 'cursor-pointer bg-[#475569] text-white hover:bg-[#334155] focus:outline-none focus:ring-2 focus:ring-[#3b82b6] focus:ring-offset-1'}`}
                      title={!formData.subject ? 'Сначала выберите предмет' : 'Выбрать преподавателей'}
                      aria-label="Выбрать преподавателей"
                    >...</button>
                  </div>
                </div>

                <div>
                  <div className="mb-1 text-xs font-semibold text-[#234f79]">Составы слушателей</div>
                  <div className="flex min-w-0 gap-1">
                    <div className="flex min-h-9 min-w-0 flex-1 flex-wrap items-center gap-1 overflow-hidden rounded-md border border-[#cbd5e1] bg-[#f8fafc] px-2 py-1">
                      {formData.audiences.length > 0 ? formData.audiences.map((audience) => {
                        const count = audience.plannedMemberCount ?? audience.effectiveMemberCount ?? audience.expectedCount ?? audience.actualMemberCount ?? audience.memberCount ?? 0
                        const label = `${audience.name || `Состав #${audience.id}`}${count > 0 ? ` (${count} чел.)` : ''}`
                        return (
                          <span key={audience.id} className="inline-flex max-w-full items-center rounded-full bg-gray-100 px-2 py-0.5 text-[11px] text-gray-800" title={label}>
                            <span className="truncate">{label}</span>
                            <button type="button" onClick={() => removeAudience(audience.id)} className="ml-1.5 shrink-0 cursor-pointer text-[#64748b] hover:text-[#020817]" aria-label={`Убрать состав ${audience.name || audience.id}`}>×</button>
                          </span>
                        )
                      }) : <span className="truncate text-xs text-[#94a3b8]">Не выбраны</span>}
                    </div>
                    <button
                      type="button"
                      onClick={() => !formData.facultetId || setIsAudiencePickerOpen(true)}
                      disabled={!formData.facultetId}
                      className={`h-9 w-9 shrink-0 rounded-md text-base font-semibold leading-none ${!formData.facultetId ? 'cursor-not-allowed bg-gray-200 text-gray-400' : 'cursor-pointer bg-[#475569] text-white hover:bg-[#334155] focus:outline-none focus:ring-2 focus:ring-[#3b82b6] focus:ring-offset-1'}`}
                      title={!formData.facultetId ? 'Сначала выберите факультет' : 'Выбрать составы слушателей'}
                      aria-label="Выбрать составы слушателей"
                    >...</button>
                  </div>
                </div>

                <div>
                  <div className="mb-1 text-xs font-semibold text-[#234f79]">Аудитория</div>
                  <div className="flex min-w-0 gap-1">
                    <div className="flex h-9 min-w-0 flex-1 items-center rounded-md border border-[#cbd5e1] bg-[#f8fafc] px-2" title={templateAuditoriumLabel || 'Аудитория не выбрана'}>
                      <span className={`truncate text-xs ${templateAuditoriumLabel ? selectedTemplateRooms.size > 1 ? 'font-semibold text-[#b45309]' : 'text-[#334155]' : 'text-[#94a3b8]'}`}>
                        {templateAuditoriumLabel || 'Не выбрана'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => { setModalContext(null); setIsAuditoriumModalOpen(true) }}
                      disabled={!formData.facultetId}
                      className={`h-9 w-9 shrink-0 rounded-md text-base font-semibold leading-none ${!formData.facultetId ? 'cursor-not-allowed bg-gray-200 text-gray-400' : 'cursor-pointer bg-[#475569] text-white hover:bg-[#334155] focus:outline-none focus:ring-2 focus:ring-[#3b82b6] focus:ring-offset-1'}`}
                      title={!formData.facultetId ? 'Сначала выберите факультет' : 'Выбрать общую аудиторию'}
                      aria-label="Выбрать общую аудиторию шаблона"
                    >...</button>
                  </div>
                </div>
              </div>
            </div>
            {periodCard}
            {seriesContextCard}
            <div className={`${cardClassName} shrink-0 p-3 text-xs text-[#64748b]`}>
              <h2 className="mb-2 text-sm font-bold text-[#163a5f]">Обозначения</h2>
              <div className="space-y-2">
                <div className="flex items-center gap-2"><span className="h-4 w-6 rounded border border-[#6aa5dc] bg-[#eef7ff]" /> Периодичность занятия</div>
                <div className="flex items-center gap-2"><span className="h-4 w-6 rounded border border-[#efaaa3] bg-[#fff0ee]" /> Преподаватель занят</div>
                <div className="flex items-center gap-2"><span className="h-4 w-6 rounded border border-[#efbf73] bg-[#fff7e7]" /> Аудитория занята</div>
                <div className="flex items-center gap-2"><span className="h-4 w-6 rounded border border-[#b9a8df] bg-[#f6f2ff]" /> Студенты заняты</div>
                <div className="flex items-center gap-2"><span className="h-px w-6 bg-[#dfe6ee]" /> 30 минут</div>
              </div>
            </div>
          </aside>

          <div className={`${cardClassName} flex h-full min-h-0 min-w-0 flex-col p-2.5`}>
            {/* Панель недельной временной сетки */}
            <div className="mb-2 flex shrink-0 items-start justify-between gap-3">
              <div className="flex min-w-0 flex-nowrap items-center gap-4">
                <BellScheme
                  selectedSchedule={showBellGuides ? selectedBellSchedule : 'free'}
                  onScheduleChange={handleGridModeChange}
                  schedules={bellSchedules}
                />
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-md border border-[#dbeafe] bg-[#f8fbff] px-3 py-2 text-sm text-[#020817]">
                  <span>Размещено: <strong>{placedHours}</strong> ч</span>
                  <span className="font-semibold text-[#2f6f9f]">
                    По плану: {plannedSemesterHours} ч
                  </span>
                </div>
              </div>
              <div className="flex shrink-0 gap-2">
                {isEditMode ? (
                  <button
                    type="button"
                    onClick={goToLessonsList}
                    className={`${secondaryButtonClassName} min-w-[148px]`}
                  >
                    Список проведений
                  </button>
                ) : null}
                {isEditMode ? (
                  <div ref={saveActionsRef} className="relative flex">
                    <button
                      type="button"
                      onClick={requestTemplateSave}
                      disabled={isPending}
                      className={`${primaryButtonClassName} min-w-[142px] rounded-r-none`}
                    >
                      {isPending ? 'Сохранение...' : 'Сохранить'}
                    </button>
                    <button
                      type="button"
                      aria-label="Другие действия"
                      aria-haspopup="menu"
                      aria-expanded={isSaveActionsOpen}
                      onClick={() => setIsSaveActionsOpen((current) => !current)}
                      className={`${primaryButtonClassName} min-w-0 rounded-l-none border-l border-white/40 px-3`}
                    >
                      <span aria-hidden="true">▾</span>
                    </button>
                    {isSaveActionsOpen ? (
                      <div role="menu" className="absolute right-0 top-full z-30 mt-1 min-w-[180px] overflow-hidden rounded-md border border-[#cbd5e1] bg-white py-1 shadow-lg">
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setIsSaveActionsOpen(false)
                            openRoomOccupancySync()
                          }}
                          className="flex w-full items-center px-4 py-2 text-left text-sm font-semibold text-[#163a5f] hover:bg-[#f1f5f9] focus:bg-[#f1f5f9] focus:outline-none"
                        >
                          Синх. с АФ
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setIsSaveActionsOpen(false)
                            handleDeleteSeries()
                          }}
                          disabled={isDeletePending}
                          className="flex w-full items-center px-4 py-2 text-left text-sm font-semibold text-[#b42318] hover:bg-[#fff1f0] focus:bg-[#fff1f0] focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {isDeletePending ? 'Удаление...' : 'Удалить'}
                        </button>
                      </div>
                    ) : null}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={requestTemplateSave}
                    disabled={isPending}
                    className={`${primaryButtonClassName} min-w-[162px]`}
                  >
                    {isPending ? 'Сохранение...' : 'Сохранить'}
                  </button>
                )}
              </div>
            </div>
            
            <ScheduleGrid
              selectedPlacements={selectedPlacements}
              teacherNames={formData.prepods}
              timeSlots={getCurrentTimeSlots()}
              selectedBellSchemaId={showBellGuides ? selectedBellSchedule : null}
              showBellGuides={showBellGuides}
              defaultLessonDurationMinutes={academicHoursToMinutes(plannedWeeklyHours)}
              teacherBusySlots={teacherBusySlots}
              roomBusySlots={roomBusySlots}
              studentBusySlots={studentBusySlots}
              semesterWeeks={formData.weeks}
              candidateSkipWeeks={formData.skipWeeks}
              onDeletePlacement={deletePlacement}
              onEditPlacement={openPlacementForEdit}
              onCreatePlacement={openPlacementForCreate}
              onMovePlacement={movePlacementOnTimeline}
              onResizePlacement={resizePlacementOnTimeline}
              onBlockedPlacement={() => setOperationMessage('Выбранный интервал занят. Изменение отменено')}
              onOpenConflictContext={openConflictContext}
            />
          </div>
          </div>
          </div>
        ) : (
          // Список проведений для редактирования
          <div className="grid min-h-0 flex-1 grid-cols-1 items-stretch gap-2 lg:grid-cols-[300px_minmax(0,1fr)]">
            <aside className="flex min-h-0 flex-col overflow-hidden">
              {seriesContextCard}
            </aside>
            <LessonsTable
              lessons={lessonRecords}
              selectedGroups={formData.groups}
              selectedAudienceLabel={displayAudienceLabel}
              groupStudentCounts={formData.groupStudentCounts}
              plannedHours={formData.totalHours || ((Number(formData.hours) > 0 && formData.weeks > 0) ? String(Number(formData.hours) * formData.weeks) : formData.hours)}
              subject={formData.subject}
              lessonType={formData.lessonType}
              onEdit={(lesson) => {
                setEditingLesson(applyInheritedAudiences([lesson], formData.audiences)[0])
                setIsAddLessonPickerOpen(true)
              }}
              onDelete={deleteLessonRecord}
              onAdd={() => setIsAddLessonPickerOpen(true)}
              onBackToTemplate={() => setCurrentStep('template')}
            />
          </div>
        )}
      </AppShell>

      {isHelpOpen ? <SeriesEditorHelpDialog open onClose={() => setIsHelpOpen(false)} /> : null}
      {isEditMode && editSeriesId && Number(seriesCtx.timetableId) > 0 ? (
        <ScheduleAuditDialog
          open={isAuditOpen}
          onClose={() => setIsAuditOpen(false)}
          timetableId={Number(seriesCtx.timetableId)}
          entityType="Series"
          entityId={Number(editSeriesId)}
        />
      ) : null}

      {conflictContextReferences ? (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/55 p-4" role="dialog" aria-modal="true" aria-label="Подробности конфликтующего занятия">
          <div className="flex max-h-[min(760px,calc(100vh-2rem))] w-full max-w-2xl flex-col overflow-hidden rounded-lg border border-[#cbd5e1] bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#dbe3ec] bg-[#fffdf5] px-5 py-3">
              <div>
                <h2 className="text-lg font-semibold text-[#0b2b50]">Конфликтующее занятие</h2>
                <p className="mt-0.5 text-xs text-[#64748b]">Просмотр без редактирования</p>
              </div>
              <button type="button" onClick={() => setConflictContextReferences(null)} className="flex h-8 w-8 items-center justify-center rounded text-xl text-[#475569] hover:bg-[#ece7cf]" aria-label="Закрыть">×</button>
            </div>
            <div className="min-h-0 overflow-y-auto p-5">
              {isConflictContextLoading ? <div className="rounded border border-[#cbd5e1] bg-[#f8fafc] p-4 text-sm text-[#475569]">Загрузка подробностей…</div> : null}
              {conflictContextError ? <div className="mb-3 rounded border border-[#efaaa3] bg-[#fff0ee] p-3 text-sm text-[#9f3028]">{conflictContextError}</div> : null}
              <div className="space-y-4">
                {conflictContextReferences.map((reference) => {
                  const key = `${reference.seriesId}:${reference.sourceSlotId}`
                  const context = conflictContextCache[key]
                  if (!context) return null
                  const kinds = new Set(reference.kinds)
                  const reasons = [kinds.has('teacher') ? 'преподаватель занят' : '', kinds.has('room') ? 'аудитория занята' : '', kinds.has('students') ? 'состав слушателей занят' : ''].filter(Boolean)
                  const dayName = ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота'][context.day] ?? 'День не указан'
                  const showLessonType = Boolean(context.lessonType && !context.subjectName.toLocaleLowerCase().includes(context.lessonType.toLocaleLowerCase()))
                  return <section key={key} className="rounded-lg border border-[#dbe3ec] bg-[#fbfdff] p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div><h3 className="font-semibold text-[#0b2b50]">{context.subjectName}</h3>{showLessonType ? <p className="text-sm text-[#475569]">{context.lessonType}</p> : null}</div>
                      <span className="rounded bg-[#fff0ee] px-2 py-1 text-xs font-semibold text-[#9f3028]">{reasons.join(', ')}</span>
                    </div>
                    <dl className="mt-3 grid gap-x-5 gap-y-3 text-sm sm:grid-cols-2">
                      <div><dt className="text-xs font-semibold uppercase text-[#64748b]">Время</dt><dd className="mt-0.5 text-[#0f172a]">{dayName}, {context.startTime}–{context.endTime}{context.paraNum ? ` · ${context.paraNum} пара` : ''}</dd></div>
                      <div><dt className="text-xs font-semibold uppercase text-[#64748b]">Недели</dt><dd className="mt-0.5 text-[#0f172a]">{context.startWeek ?? 1}–{context.endWeek ?? '…'}, {context.skipWeeks === 1 ? 'с чередованием: через неделю' : context.skipWeeks && context.skipWeeks > 1 ? `с чередованием: раз в ${context.skipWeeks + 1} нед.` : 'каждую неделю'}</dd></div>
                      <div><dt className="text-xs font-semibold uppercase text-[#64748b]">Курс</dt><dd className="mt-0.5 text-[#0f172a]">{context.courseNumber ? `${context.courseNumber}-й` : 'Курс не указан'}</dd></div>
                      <div><dt className="text-xs font-semibold uppercase text-[#64748b]">Учебный план</dt><dd className="mt-0.5 text-[#0f172a]">{context.educPlanName || 'Учебный план не указан'}</dd></div>
                      <div><dt className="text-xs font-semibold uppercase text-[#64748b]">Преподаватели</dt><dd className="mt-0.5 text-[#0f172a]">{context.teachers.join(', ') || 'Преподаватель не назначен'}</dd></div>
                      <div><dt className="text-xs font-semibold uppercase text-[#64748b]">Аудитория</dt><dd className="mt-0.5 text-[#0f172a]">{context.roomName || 'Аудитория не указана'}</dd></div>
                      <div className="sm:col-span-2"><dt className="text-xs font-semibold uppercase text-[#64748b]">Состав слушателей</dt><dd className="mt-0.5 text-[#0f172a]">{context.listenerComposition || 'Состав не указан'} · всего {context.listenerStudentCount} студентов</dd></div>
                    </dl>
                  </section>
                })}
              </div>
            </div>
            <div className="flex justify-end border-t border-[#dbe3ec] bg-[#fffdf5] px-5 py-3"><button type="button" onClick={() => setConflictContextReferences(null)} className={secondaryButtonClassName}>Закрыть</button></div>
          </div>
        </div>
      ) : null}

      {templateSaveDialog.isOpen ? (
        <div className="fixed inset-0 z-50 bg-black/55">
          <div className={`${oneCWindowClassName} absolute z-10 flex flex-col overflow-hidden`} ref={templateSaveWindowRef} style={templateSaveWindow.windowStyle}>
              <div
                className={`${oneCHeaderClassName} flex items-center justify-between`}
                onMouseDown={templateSaveWindow.handleHeaderMouseDown}
              >
                <h2 className="truncate text-lg font-semibold text-[#111827]">
                  {templateSaveDialog.confirmOverwrite ? 'Перезаписать проведения шаблоном?' : 'Сохранить изменения в занятии?'}
                </h2>
                <button
                  type="button"
                  onClick={closeTemplateSaveDialog}
                  className="flex h-7 w-7 cursor-pointer items-center justify-center text-xl font-bold text-[#475569] hover:bg-[#ece7cf] hover:text-[#111827]"
                  aria-label="Закрыть"
                >
                  ×
                </button>
              </div>

              <div className="flex min-h-0 flex-1 gap-5 overflow-y-auto px-7 py-6">
                <div className="mt-1 flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#fff3bd]">
                  <div className="relative flex h-9 w-9 items-center justify-center rounded-full bg-[#e8f3ff] text-[#2f82c9]">
                    <svg
                      viewBox="0 0 24 24"
                      className="h-6 w-6"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <rect x="4" y="5" width="16" height="15" rx="2" />
                      <path d="M8 3v4M16 3v4M4 10h16M8 14h3M8 17h2M14 14h2" />
                    </svg>
                    <span className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full border-2 border-white bg-[#48a4f0] text-[10px] font-bold leading-none text-white">
                      ✓
                    </span>
                  </div>
                </div>

                <div className="min-w-0 flex-1">
                  <div className="text-[14px] leading-6 text-[#475569]">
                    {templateSaveDialog.confirmOverwrite ? (
                      <p>
                        Проведения занятия будут приведены в точное соответствие шаблону: индивидуальные изменения
                        сбросятся, отменённые проведения восстановятся, а дополнительные проведения сверх шаблона удалятся.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        <p>В проведениях занятия обнаружены исключения:</p>
                        <ul className="list-disc pl-5">
                          <li>индивидуально изменено — <strong className="text-[#111827]">{templateSaveDialog.manualCount}</strong>;</li>
                          <li>отменено плановых появлений — <strong className="text-[#111827]">{templateSaveDialog.cancelledCount}</strong>;</li>
                          <li>добавлено сверх шаблона — <strong className="text-[#111827]">{templateSaveDialog.additionalCount}</strong>.</li>
                        </ul>
                        <p>
                          Безопасное сохранение обновит занятие и обычные проведения, но не заменит
                          индивидуальные и отменённые проведения.
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className={`${oneCFooterClassName} grid grid-cols-[92px_minmax(190px,1fr)_minmax(170px,1fr)] gap-3 px-6 py-4`}>
                <button
                  type="button"
                  onClick={closeTemplateSaveDialog}
                  className="h-12 cursor-pointer rounded-md border border-[#d8e1eb] bg-white px-4 text-[13px] font-semibold text-[#1f2937] shadow-sm transition-colors hover:bg-[#f8fafc]"
                >
                  Отмена
                </button>
                {templateSaveDialog.confirmOverwrite ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setTemplateSaveDialog((current) => ({ ...current, confirmOverwrite: false }))}
                      className="h-12 cursor-pointer rounded-md bg-[#3b82b6] px-4 text-[13px] font-bold leading-[18px] text-white shadow-sm transition-colors hover:bg-[#326f9d]"
                    >
                      Назад
                    </button>
                    <button
                      type="button"
                      onClick={() => void generateSchedule('template-overwrite')}
                      disabled={isPending}
                      className="h-12 cursor-pointer rounded-md bg-[#ef2f2f] px-4 text-[13px] font-bold leading-[18px] text-white shadow-sm transition-colors hover:bg-[#dc2626] disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      Перезаписать все
                      <br />
                      по шаблону
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => void generateSchedule('template-safe')}
                      disabled={isPending}
                      className="h-12 cursor-pointer rounded-md bg-[#3b82b6] px-4 text-[13px] font-bold leading-[18px] text-white shadow-sm transition-colors hover:bg-[#326f9d] disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      Сохранить и оставить
                      <br />
                      индивидуальные правки
                    </button>
                    <button
                      type="button"
                      onClick={() => setTemplateSaveDialog((current) => ({ ...current, confirmOverwrite: true }))}
                      className="h-12 cursor-pointer rounded-md bg-[#ef2f2f] px-4 text-[13px] font-bold leading-[18px] text-white shadow-sm transition-colors hover:bg-[#dc2626]"
                    >
                      Перезаписать все
                      <br />
                      по шаблону
                    </button>
                  </>
                )}
              </div>
            <ResizeHandles onResizeMouseDown={templateSaveWindow.handleResizeMouseDown} />
          </div>
        </div>
      ) : null}

      {isPlacementModalOpen && placementDraft ? (
        <div className="fixed inset-0 z-40 bg-black/10">
          <div className={`${oneCWindowClassName} absolute z-10 flex flex-col overflow-hidden`} ref={placementWindowRef} style={placementWindow.windowStyle}>
              <div
                className={`${oneCHeaderClassName} flex items-center justify-between`}
                onMouseDown={placementWindow.handleHeaderMouseDown}
              >
                <h2 className="text-lg font-semibold text-[#020817]">Проведение занятия</h2>
                <button type="button" onClick={closePlacementModal} className="flex h-7 w-7 cursor-pointer items-center justify-center text-xl font-bold text-[#475569] hover:bg-[#ece7cf] hover:text-[#111827]">×</button>
              </div>
              <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
                <div className={`${oneCPanelClassName} flex flex-wrap items-center gap-x-6 gap-y-1 rounded-sm px-3 py-2 text-sm`}>
                  <span className="min-w-0">
                    <span className="text-[#64748b]">Предмет:</span>{' '}
                    <strong className="text-[#020817]">{formData.subject || '—'}</strong>
                  </span>
                  <span className="min-w-0">
                    <span className="text-[#64748b]">Тип:</span>{' '}
                    <strong className="text-[#020817]">{formData.lessonType || '—'}</strong>
                  </span>
                  {formData.prepods.length > 0 && (
                    <span className="w-full min-w-0 text-[#475569]">
                      Преподаватели: <strong className="text-[#020817]">{formData.prepods.join(', ')}</strong>
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-[140px_210px]">
                  <div className="text-sm font-semibold text-[#020817]">День
                    <select aria-label="День занятия" value={placementDraft.day} onChange={(event) => setPlacementDraft((current) => current ? { ...current, day: Number(event.target.value) } : current)} className="mt-1 h-9 w-full rounded-md border border-[#cbd5e1] bg-white px-2 font-normal text-[#020817]">
                      {['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота'].map((day, index) => <option key={day} value={index}>{day}</option>)}
                    </select>
                  </div>
                  <div className="text-sm font-semibold text-[#020817]">Время занятия
                    <div className="mt-1 flex h-9 items-center gap-2">
                      <input aria-label="Время начала" type="time" step={60} value={placementDraft.startTime} onChange={(event) => setPlacementDraft((current) => current ? updatePlacementTime(current, { startTime: event.target.value }) : current)} className="h-9 min-w-0 flex-1 rounded-md border border-[#cbd5e1] px-2 font-normal text-[#020817]" />
                      <span className="text-[#64748b]">—</span>
                      <input aria-label="Время окончания" type="time" step={60} value={placementDraft.endTime} onChange={(event) => setPlacementDraft((current) => current ? updatePlacementTime(current, { endTime: event.target.value }) : current)} className="h-9 min-w-0 flex-1 rounded-md border border-[#cbd5e1] px-2 font-normal text-[#020817]" />
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-[190px_minmax(220px,1fr)]">
                  <div className="text-sm font-semibold text-[#020817]">
                    Недели
                    <div className="mt-1 flex h-9 items-center gap-2">
                      <label className="flex items-center gap-1 text-xs font-normal text-[#475569]">
                        нач.
                        <input aria-label="Начальная неделя" type="number" min={1} max={formData.weeks} value={placementDraft.startWeek} onChange={(event) => setPlacementDraft((current) => current ? { ...current, startWeek: normalizeStartWeek(event.target.value, formData.weeks) } : current)} className="h-9 w-[52px] rounded-md border border-[#cbd5e1] px-1.5 text-sm text-[#020817]" />
                      </label>
                      <label className="flex items-center gap-1 text-xs font-normal text-[#475569]">
                        оконч.
                        <input aria-label="Конечная неделя" type="number" min={placementDraft.startWeek} max={formData.weeks} value={placementDraft.endWeek} onChange={(event) => setPlacementDraft((current) => current ? { ...current, endWeek: normalizeStartWeek(event.target.value, formData.weeks) } : current)} className="h-9 w-[52px] rounded-md border border-[#cbd5e1] px-1.5 text-sm text-[#020817]" />
                      </label>
                    </div>
                  </div>
                  <label className="text-sm font-semibold text-[#020817]">Периодичность
                    <select value={placementDraft.skipWeeks} onChange={(event) => setPlacementDraft((current) => current ? { ...current, skipWeeks: normalizeSkipWeeks(event.target.value) } : current)} className="mt-1 h-9 w-full rounded-md border border-[#cbd5e1] px-2 font-normal">
                      <option value={0}>каждую неделю</option>
                      <option value={1}>через неделю</option>
                      <option value={2}>раз в 3 недели</option>
                      <option value={3}>раз в 4 недели</option>
                      <option value={4}>раз в 5 недель</option>
                    </select>
                  </label>
                </div>
                <label className="w-[190px] text-sm font-semibold text-[#020817]">
                  Часы нагрузки
                  <input
                    aria-label="Академические часы нагрузки"
                    type="number"
                    min={0.25}
                    step={0.25}
                    value={placementDraft.academicHours}
                    onChange={(event) => setPlacementDraft((current) => current ? { ...current, academicHours: Number(event.target.value) } : current)}
                    className="mt-1 h-9 w-full rounded-md border border-[#cbd5e1] px-2 font-normal text-[#020817]"
                  />
                </label>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-[minmax(0,1fr)_auto]">
                  <label className="text-sm font-semibold text-[#020817]">Аудитория
                    <div className="mt-1 flex h-9 items-center rounded-md border border-[#cbd5e1] bg-[#f8fafc] px-2 font-normal">
                      {placementDraft.auditoriya || <span className="text-[#94a3b8]">Выберите аудиторию</span>}
                    </div>
                  </label>
                  <button type="button" onClick={() => setIsAuditoriumModalOpen(true)} className={`${secondaryButtonClassName} self-end`}>Выбрать</button>
                </div>
                <label className="flex min-h-[96px] flex-1 flex-col text-sm font-semibold text-[#020817]">Комментарий
                  <textarea value={placementDraft.comment} onChange={(event) => setPlacementDraft((current) => current ? { ...current, comment: event.target.value } : current)} className="mt-1 min-h-[72px] w-full flex-1 resize-none rounded-md border border-[#cbd5e1] px-2 py-1.5 font-normal" />
                </label>
              </div>
              <div className={`${oneCFooterClassName} flex justify-end gap-2 px-4 py-3`}>
                <button type="button" onClick={closePlacementModal} className={secondaryButtonClassName}>Отмена</button>
                <button type="button" onClick={savePlacementDraft} className={primaryButtonClassName}>Сохранить</button>
              </div>
            <ResizeHandles onResizeMouseDown={placementWindow.handleResizeMouseDown} />
          </div>
        </div>
      ) : null}

      {/* SubjectPicker */}
      <SubjectPicker
        isOpen={isSubjectPickerOpen}
        onClose={() => setIsSubjectPickerOpen(false)}
        onSelect={(subject, hours, subjectId, details) => {
          selectSubject(subject, hours, subjectId, details);
        }}
        facultyId={formData.facultetId}
        course={courseLabelFromContext(seriesCtx.kurs) ?? ''}
        studyYear={formData.year}
        semester={formData.semester}
        typeBusinessId={formData.typeBusiness}
        formEducId={seriesCtx.formEducId ?? undefined}
        subPlanId={seriesCtx.subPlanId ?? undefined}
        planId={formData.educPlanId ?? seriesCtx.educPlanId ?? undefined}
        selectedValue={formData.subject}
      />

      {/* PrepodPicker */}
      <PrepodPicker
        isOpen={isPrepodPickerOpen}
        onClose={() => setIsPrepodPickerOpen(false)}
        onSelect={(prepod, prepodId) => {
          const otherTeacher = formData.prepods.some((name, index) => name === prepod &&
            formData.prepodIds[index] != null && formData.prepodIds[index] !== prepodId)
          if (prepodId != null && !formData.prepodIds.includes(prepodId) && otherTeacher) {
            setOperationMessage('В серии уже выбран другой преподаватель с таким ФИО. Чтобы заменить его, сначала удалите его из списка серии.')
            setIsPrepodPickerOpen(false)
            return
          }
          setFormData((previous) => {
            if (prepodId != null && previous.prepodIds.includes(prepodId)) return previous
            const existingIndex = previous.prepods.indexOf(prepod)
            if (existingIndex < 0) {
              return {
                ...previous,
                prepods: [...previous.prepods, prepod],
                prepodIds: [...previous.prepodIds, prepodId ?? null],
              }
            }
            if (prepodId == null || previous.prepodIds[existingIndex] != null) return previous
            return {
              ...previous,
              prepodIds: previous.prepods.map((_, index) => index === existingIndex ? prepodId : previous.prepodIds[index] ?? null),
            }
          })
          setIsPrepodPickerOpen(false)
        }}
        timetableId={isEditMode ? loadedTimetableId : Number(seriesCtx.timetableId) || null}
        facultyId={formData.facultetId}
        subjectName={formData.subject}
        subjectId={formData.subjectId ?? seriesCtx.subjectId ?? null}
        classTypeId={getLessonClassTypeId(formData.lessonType) ?? seriesCtx.lessonTypeId ?? null}
        academicYearStart={seriesCtx.academicYearStart}
      />

      <AudiencePicker
        isOpen={isAudiencePickerOpen}
        onClose={() => setIsAudiencePickerOpen(false)}
        selectedAudienceId={displayAudience?.id ?? null}
        selectedAudienceIds={formData.audiences.map((audience) => audience.id)}
        selectedAudience={displayAudience}
        selectedGroupIds={displayAudience?.groups.map((group) => group.groupId) ?? []}
        selectedGroups={displayAudience?.groups.map((group) => ({
          groupId: group.groupId,
          groupName: group.groupName,
          studentCount: group.studentCount ?? null
        })) ?? []}
        facultyId={formData.facultetId}
        lessonType={formData.lessonType}
        planId={formData.educPlanId ?? seriesCtx.educPlanId ?? undefined}
        planName={seriesCtx.educPlanName ?? null}
        subPlanId={seriesCtx.subPlanId ?? undefined}
        subPlanName={seriesCtx.subPlanName ?? null}
        numTerm={term ?? undefined}
        yearEnter={yearEnter}
        subjectId={formData.subjectId ?? seriesCtx.subjectId ?? null}
        timetableId={seriesCtx.timetableId ?? null}
        subjectName={formData.subject}
        educationLevelId={seriesCtx.educationLevelId ?? null}
        educationLevelName={seriesCtx.educationLevelName ?? null}
        educationFormId={seriesCtx.formEducId ?? null}
        educationFormName={seriesCtx.formEducName ?? null}
        plannedStudentCount={formData.expectedStudentCount ?? null}
        allowedSubPlanIds={activePlanFlow
          ? seriesCtx.planFlow?.loads.map((load) => load.subPlanId)
          : undefined}
        allowedSubPlans={activePlanFlow
          ? seriesCtx.planFlow?.loads.map((load) => ({
              id: load.subPlanId,
              name: load.subPlanName
            }))
          : undefined}
        allowedAudienceIds={activePlanFlow
          ? seriesCtx.planFlow?.loads.map((load) => load.audienceId).filter((id): id is number => id != null)
          : undefined}
        allowAnySubPlanInPlan={isMainPlanFlowLoad}
        hiddenAudienceIds={activePlanFlow
          ? seriesCtx.planFlow?.unavailableAudienceIds
          : undefined}
        hiddenGroupIds={undefined}
        flowGroups={activePlanFlow ? seriesCtx.planFlow?.groups : undefined}
        onSelect={(audience) => {
          applyAudienceSelection([audience])
          setIsAudiencePickerOpen(false)
        }}
        onSelectMany={(audiences) => {
          applyAudienceSelection(audiences)
          setIsAudiencePickerOpen(false)
        }}
      />
      {/* Модальное окно добавления/редактирования занятия */}
      <LessonPicker
        isOpen={isAddLessonPickerOpen}
        onClose={() => {
          setIsAddLessonPickerOpen(false)
          setEditingLesson(null)
        }}
        onSubmit={handleAddLessonSubmit}
        onDelete={(lessonId: string) => {
          deleteLessonRecord(lessonId)
          setIsAddLessonPickerOpen(false)
          setEditingLesson(null)
        }}
        editingLesson={editingLesson}
        fixedSubject={formData.subject}
        subjectId={formData.subjectId ?? seriesCtx.subjectId ?? null}
        classTypeId={getLessonClassTypeId(formData.lessonType) ?? seriesCtx.lessonTypeId ?? null}
        fixedLessonType={formData.lessonType}
        fixedGroups={formData.groups}
        fixedAudienceIds={formData.audiences.map((audience) => audience.id)}
        facultyId={formData.facultetId}
        course={courseLabelFromContext(seriesCtx.kurs) ?? ''}
        studyYear={formData.year}
        semester={formData.semester}
        typeBusinessId={formData.typeBusiness}
        formEducId={seriesCtx.formEducId ?? undefined}
        subPlanId={seriesCtx.subPlanId ?? undefined}
        planId={formData.educPlanId ?? seriesCtx.educPlanId ?? null}
        timetableId={seriesCtx.timetableId ?? null}
        yearEnter={yearEnter}
        numTerm={term}
      />

      {/* Модальное окно выбора аудитории */}
      <RoomPicker
        isOpen={isAuditoriumModalOpen}
        onClose={handleAuditoriumModalClose}
        onSelect={handleAuditoriumSelect}
        facultyId={formData.facultetId}
      />

      {isRoomOccupancyOpen ? (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/55 p-4" role="dialog" aria-modal="true" aria-label="Синхронизация с аудиторным фондом">
          <div className="w-full max-w-xl overflow-hidden rounded-lg border border-[#cbd5e1] bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#d7e1eb] bg-[#edf4fa] px-4 py-3">
              <h2 className="text-base font-bold text-[#163a5f]">Синхронизация с аудиторным фондом</h2>
              <button
                type="button"
                onClick={() => setIsRoomOccupancyOpen(false)}
                disabled={isRoomOccupancyPending}
                className="rounded px-2 py-1 text-lg leading-none text-[#475569] hover:bg-white"
                aria-label="Закрыть"
              >×</button>
            </div>
            <div className="space-y-4 p-4 text-sm text-[#334155]">
              {isRoomOccupancyPending && roomOccupancyOptions == null ? (
                <p>Проверяем учебный период и доступные пулы…</p>
              ) : roomOccupancyOptions == null ? (
                <p>Не удалось загрузить параметры синхронизации.</p>
              ) : !roomOccupancyOptions.success ? (
                <div className="rounded-md border border-red-200 bg-red-50 p-3 text-red-700">{roomOccupancyOptions.message}</div>
              ) : (
                <>
                  <div className="rounded-md border border-[#dbeafe] bg-[#f8fbff] p-3">
                    <div><strong>Учебный год:</strong> {roomOccupancyOptions.academicYear}/{roomOccupancyOptions.academicYear + 1}</div>
                    <div><strong>Семестр:</strong> {roomOccupancyOptions.semester}</div>
                    <div><strong>Фактических занятий:</strong> {roomOccupancyOptions.occurrenceCount}</div>
                    <div><strong>Вид:</strong> {roomOccupancyOptions.isSingleOccurrence ? 'разовое занятие' : 'регулярное занятие'}</div>
                  </div>
                  {!roomOccupancyOptions.migrationInstalled ? (
                    <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-amber-800">
                      Подготовленная миграция ещё не применена к sched_tmp. До её применения передача недоступна.
                    </div>
                  ) : null}
                  <label className="block">
                    <span className="mb-1 block font-semibold text-[#234f79]">Пул загрузок</span>
                    <select
                      value={selectedRoomOccupancyPoolId ?? ''}
                      onChange={(event) => setSelectedRoomOccupancyPoolId(Number(event.target.value) || null)}
                      disabled={isRoomOccupancyPending || roomOccupancyOptions.pools.length === 0}
                      className="h-10 w-full rounded-md border border-[#cbd5e1] bg-white px-3"
                    >
                      {roomOccupancyOptions.pools.length === 0 ? <option value="">Подходящих активных пулов нет</option> : null}
                      {roomOccupancyOptions.pools.map((pool) => (
                        <option key={pool.id} value={pool.id}>
                          {pool.name} · {pool.academicYear}/{pool.academicYear + 1} · {pool.semester} семестр · {pool.dateFrom}—{pool.dateTo}{pool.status === 1 ? '' : ' · закрыт'}
                        </option>
                      ))}
                    </select>
                  </label>
                  <p className="text-xs text-[#64748b]">
                    Повторная синхронизация заменяет только ранее переданные проведения этого занятия в выбранном пуле. Импортированные проведения и другие занятия не изменяются.
                  </p>
                </>
              )}
            </div>
            <div className="flex flex-wrap justify-end gap-2 border-t border-[#d7e1eb] bg-[#f8fafc] px-4 py-3">
              <button type="button" onClick={() => setIsRoomOccupancyOpen(false)} disabled={isRoomOccupancyPending} className={secondaryButtonClassName}>
                Закрыть
              </button>
              {roomOccupancyOptions?.success && selectedRoomOccupancyPoolId != null && roomOccupancyOptions.syncedPoolIds.includes(selectedRoomOccupancyPoolId) ? (
                <button type="button" onClick={removeRoomOccupancySync} disabled={isRoomOccupancyPending} className={dangerButtonClassName}>
                  Убрать из аудиторного фонда
                </button>
              ) : null}
              <button
                type="button"
                onClick={synchronizeRoomOccupancy}
                disabled={isRoomOccupancyPending || !roomOccupancyOptions?.success || !roomOccupancyOptions.migrationInstalled || selectedRoomOccupancyPoolId == null || roomOccupancyOptions.pools.find((pool) => pool.id === selectedRoomOccupancyPoolId)?.status !== 1}
                className={primaryButtonClassName}
              >
                {isRoomOccupancyPending ? 'Выполнение…' : 'Синхронизировать'}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <Alert
        isOpen={isDeleteSeriesAlertOpen}
        title="Удалить занятие?"
        message={deleteSeriesMessage}
        type="danger"
        confirmText="Удалить занятие"
        cancelText="Отмена"
        isPending={isDeletePending}
        onConfirm={confirmDeleteSeries}
        onCancel={() => setIsDeleteSeriesAlertOpen(false)}
      />

      <ConcurrencyConflictDialog
        isOpen={conflictEntity !== null}
        entity={conflictEntity}
        onReload={() => window.location.reload()}
        onStay={() => setConflictEntity(null)}
      />

      {/* Компоненты уведомлений */}
      <ValidationErrorCloud
        isVisible={validationState !== null && !validationState.isValid}
        errors={validationState?.errors || []}
        onClose={() => setValidationState(null)}
      />

      <OperationMessageCloud
        isVisible={!!operationMessage}
        message={operationMessage}
        onClose={() => setOperationMessage('')}
      />
    </>
  )
}
