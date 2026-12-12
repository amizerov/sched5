'use server'

import { readFileSync } from 'fs'
import path from 'path'
import { revalidatePath } from 'next/cache'
import sql from 'mssql'
import { getMsuSchedDbPool } from '@/lib/db'
import { loadPlanFlows } from '@/lib/load-plan-flows'
import { getTimetableById } from '../../actions'
import { syncSeriesAudiencesFromPlanLoads } from '@/lib/audiences'
import { validatePlanLoadAudienceAssignments, validatePlanLoadsForScheduling } from '@/lib/plan-load-validation'
import type { CreateCommonSeriesInput, PlanFlowsPageData } from '@/lib/plan-flow-types'
import { authorize, authorizeSectionAccess } from '@/lib/auth/authorization'
import type { PlanFlowsSelection } from '@/lib/series-plan-navigation'

const createCommonSeriesSql = readFileSync(
  path.join(process.cwd(), 'sql', 'create_common_series.sql'),
  'utf8'
)
const validateSeriesPlanNavigationSql = readFileSync(
  path.join(process.cwd(), 'sql', 'validate_series_plan_navigation.sql'),
  'utf8'
)

function positiveInt(value: unknown): number | null {
  const numeric = Number(value)
  return Number.isFinite(numeric) && numeric > 0 ? Math.trunc(numeric) : null
}


export async function loadPlanFlowsAction(input: PlanFlowsSelection & {
  timetableId: number
}): Promise<{
  success: boolean
  message: string
  data?: PlanFlowsPageData
  needsPlanSelection?: boolean
}> {
  const timetableId = positiveInt(input.timetableId)
  const educPlanId = positiveInt(input.educPlanId)
  const kurs = positiveInt(input.kurs)

  if (!timetableId || !educPlanId || !kurs) {
    return { success: false, message: 'Контекст плановых нагрузок заполнен не полностью.' }
  }

  try {
    const timetable = await getTimetableById(timetableId)
    if (!timetable || !timetable.nFirm) {
      return { success: false, message: 'Расписание не найдено.' }
    }

    const academicYearStart = positiveInt(String(timetable.academicYear).split('-')[0])
    if (!academicYearStart) {
      return { success: false, message: 'В расписании не указан корректный учебный год.' }
    }

    let facultyId = timetable.nFirm
    let facultyName = timetable.facultyName ?? null
    if (input.linkedSeriesId != null || input.facultyId != null) {
      const seriesId = positiveInt(input.linkedSeriesId)
      const linkedFacultyId = positiveInt(input.facultyId)
      if (!seriesId || !linkedFacultyId) return { success: false, message: '', needsPlanSelection: true }
      await authorizeSectionAccess('section.schedule.view')
      const pool = await getMsuSchedDbPool()
      const result = await pool.request()
        .input('series_id', sql.Int, seriesId)
        .input('timetable_id', sql.Int, timetableId)
        .input('nfirm', sql.Int, linkedFacultyId)
        .input('educ_plan_id', sql.Int, educPlanId)
        .input('year_enter', sql.Int, academicYearStart - kurs + 1)
        .input('num_term', sql.Int, (kurs - 1) * 2 + timetable.semestr)
        .query<{ faculty_name: string | null }>(validateSeriesPlanNavigationSql)
      if (!result.recordset.length) return { success: false, message: '', needsPlanSelection: true }
      facultyId = linkedFacultyId
      facultyName = result.recordset[0].faculty_name?.trim() || null
    }

    const data = await loadPlanFlows({
      timetableId,
      timetableCreatedAt: timetable.createdAt,
      timetableName: timetable.name,
      facultyId,
      facultyName,
      educPlanId,
      academicYearStart,
      kurs,
      semestr: timetable.semestr
    })

    return { success: true, message: '', data }
  } catch (error) {
    console.error('loadPlanFlowsAction error:', error)
    return {
      success: false,
      message: error instanceof Error ? error.message : 'Не удалось загрузить плановые нагрузки.'
    }
  }
}

export async function createCommonSeriesAction(input: CreateCommonSeriesInput): Promise<{
  success: boolean
  message: string
  seriesId?: number
}> {
  const timetableId = positiveInt(input.timetableId)
  const educPlanId = positiveInt(input.educPlanId)
  const subjectId = positiveInt(input.subjectId)
  const classTypeId = positiveInt(input.classTypeId)
  const academicYearStart = positiveInt(input.academicYearStart)
  const kurs = positiveInt(input.kurs)
  const weeksCount = positiveInt(input.weeksCount)
  const hoursPerWeek = Number(input.hoursPerWeek)
  const planLoads = Array.isArray(input.planLoads) ? input.planLoads : []

  if (!timetableId || !educPlanId || !subjectId || !classTypeId || !academicYearStart || !kurs || !weeksCount) {
    return { success: false, message: 'Контекст общего занятия заполнен не полностью.' }
  }
  if (!Number.isFinite(hoursPerWeek) || hoursPerWeek <= 0) {
    return { success: false, message: 'Некорректная недельная нагрузка.' }
  }
  if (planLoads.length < 2) {
    return { success: false, message: 'Для общего занятия выберите минимум две нагрузки.' }
  }

  try {
    await authorize({
      permission: 'schedule.edit',
      resource: { type: 'timetable', id: timetableId }
    })
  } catch (error) {
    return {
      success: false,
      message: error instanceof Error ? error.message : 'Недостаточно прав для создания общего занятия.'
    }
  }

  const normalizedLoads = planLoads.map((load) => ({
    nfirm: positiveInt(load.nfirm),
    subPlanId: positiveInt(load.subPlanId),
    compTermId: positiveInt(load.compTermId),
    codOrderId: positiveInt(load.codOrderId),
    subjectId: positiveInt(load.subjectId),
    classTypeId: positiveInt(load.classTypeId),
    yearEnter: positiveInt(load.yearEnter),
    numTerm: positiveInt(load.numTerm),
    hoursPerWeek: Number(load.hoursPerWeek),
    weeksCount: positiveInt(load.weeksCount),
    specialTreatmentId: positiveInt(load.specialTreatmentId),
    audienceId: positiveInt(load.audienceId)
  }))
  if (normalizedLoads.some((load) => (
    !load.nfirm || !load.subPlanId || !load.compTermId || !load.codOrderId
    || !load.subjectId || !load.classTypeId || !load.yearEnter || !load.numTerm
    || !load.weeksCount || !load.audienceId
    || !Number.isFinite(load.hoursPerWeek) || load.hoursPerWeek <= 0
  ))) {
    return { success: false, message: 'Одна из выбранных нагрузок заполнена не полностью.' }
  }

  const pool = await getMsuSchedDbPool()
  const transaction = pool.transaction()
  await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE)

  try {
    const validationLoads = normalizedLoads.map((load) => ({
      nfirm: Number(load.nfirm),
      subPlanId: Number(load.subPlanId),
      compTermId: Number(load.compTermId),
      codOrderId: Number(load.codOrderId),
      subjectId: Number(load.subjectId),
      classTypeId: Number(load.classTypeId),
      yearEnter: Number(load.yearEnter),
      numTerm: Number(load.numTerm),
      hoursPerWeek: load.hoursPerWeek,
      weeksCount: Number(load.weeksCount),
      specialTreatmentId: load.specialTreatmentId,
      audienceId: load.audienceId
    }))
    const planLoadsValidationError = await validatePlanLoadsForScheduling(transaction, {
      educPlanId,
      planLoads: validationLoads
    })
    if (planLoadsValidationError) throw new Error(planLoadsValidationError)
    const assignmentsValidationError = await validatePlanLoadAudienceAssignments(transaction, {
      educPlanId,
      planLoads: validationLoads
    })
    if (assignmentsValidationError) throw new Error(assignmentsValidationError)

    const request = transaction.request()
      .input('timetable_id', sql.Int, timetableId)
      .input('educ_plan_id', sql.Int, educPlanId)
      .input('nfirm', sql.Int, normalizedLoads[0].nfirm)
      .input('subject_id', sql.Int, subjectId)
      .input('subject_name', sql.NVarChar(500), String(input.subjectName ?? '').trim())
      .input('class_type_id', sql.Int, classTypeId)
      .input('hours_per_week', sql.Decimal(8, 2), hoursPerWeek)
      .input('weeks_count', sql.Int, weeksCount)
      .input('year_enter', sql.Int, normalizedLoads[0].yearEnter)
      .input('num_term', sql.Int, normalizedLoads[0].numTerm)
      .input('academic_year_start', sql.Int, academicYearStart)
      .input('kurs', sql.Int, kurs)
      .input('prepod_id', sql.Int, positiveInt(input.prepodId))
      .input('prepod_name', sql.NVarChar(255), String(input.prepodName ?? '').trim() || null)
      .input('series_name', sql.NVarChar(200), `${String(input.subjectName ?? '').trim()} - ${String(input.classTypeName ?? '').trim()}`)

    const valueRows: string[] = []
    normalizedLoads.forEach((load, index) => {
      const prefix = `pl_${index}`
      request
        .input(`${prefix}_nfirm`, sql.Int, load.nfirm)
        .input(`${prefix}_subplan`, sql.Int, load.subPlanId)
        .input(`${prefix}_compterm`, sql.Int, load.compTermId)
        .input(`${prefix}_codorder`, sql.Int, load.codOrderId)
        .input(`${prefix}_subject`, sql.Int, load.subjectId)
        .input(`${prefix}_classtype`, sql.Int, load.classTypeId)
        .input(`${prefix}_yearenter`, sql.Int, load.yearEnter)
        .input(`${prefix}_numterm`, sql.Int, load.numTerm)
        .input(`${prefix}_hours`, sql.Decimal(8, 2), load.hoursPerWeek)
        .input(`${prefix}_weeks`, sql.Int, load.weeksCount)
        .input(`${prefix}_specialtreatment`, sql.Int, load.specialTreatmentId)
        .input(`${prefix}_audience`, sql.Int, load.audienceId)
      valueRows.push(`(
        @${prefix}_nfirm, @${prefix}_subplan, @${prefix}_compterm,
        @${prefix}_codorder, @${prefix}_subject, @${prefix}_classtype,
        @${prefix}_yearenter, @${prefix}_numterm, @${prefix}_hours,
        @${prefix}_weeks, @${prefix}_specialtreatment, @${prefix}_audience
      )`)
    })

    const query = createCommonSeriesSql.replace('/*PLAN_LOAD_VALUES*/', valueRows.join(',\n'))
    const result = await request.query(query)
    const seriesId = positiveInt(result.recordset?.[0]?.series_id)
    if (!seriesId) throw new Error('База не вернула ID созданного занятия.')

    await syncSeriesAudiencesFromPlanLoads(transaction, seriesId)
    await transaction.commit()
    revalidatePath('/schedule/series')
    revalidatePath(`/schedule/timetable/${timetableId}/flows`)
    return { success: true, message: 'Общее занятие создано.', seriesId }
  } catch (error) {
    await transaction.rollback()
    console.error('createCommonSeriesAction error:', error)
    return {
      success: false,
      message: error instanceof Error ? error.message : 'Не удалось создать общее занятие.'
    }
  }
}
