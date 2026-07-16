'use server'

import { getDbPool } from './db'
import { readFile } from 'fs/promises'
import path from 'path'
import sql from 'mssql'
import { classifyPlanLoadResolution, type PlanLoadResolutionState } from './plan-load-resolution'

export type ReplacementKind =
  | 'NONE'
  | 'MFK_CHOICE'
  | 'STUDENT_CHOICE'
  | 'FUNCTIONAL_REPLACEMENT'
  | 'REPLACEMENT'
  | 'TECHNICAL_PLACEHOLDER'

export interface Subject {
  Subject_ID: number
  Subject_Order_ID?: number
  Subject_Name: string
  Num_Term: number
  Lect_Hours: number
  Sem_Hours: number
  Lab_Hours: number
  Pract_Hours: number
  Activity_Type?: string
  Hours_Per_Week?: number
  hoursPerWeek?: number
  Component_ID?: number
  substitute: number | null
  subjectOrderSubst: number | null
  specialTreatmentId: number | null
  supProperty: number | null
  requiresClarification: boolean
  isVariableDiscipline: boolean
  replacementKind: ReplacementKind
  resolutionState: PlanLoadResolutionState
  resolutionReason: string | null
  isSchedulable: boolean
  Plan_ID?: number
  Plan_Name?: string
  Sub_Plan_ID?: number
  Sub_Plan_Num?: number
  Sub_Plan_Name?: string
  Specialization_Names?: string
  SubPlanSpecializationText?: string
  Subplan_Specialization?: string
  Group_Count?: number
  Student_Count?: number
  Weeks_Count?: number
  weeksCount?: number
  Total_Hours?: number
  totalHours?: number
  Sub_Plan_Names?: string
  Group_Names?: string
  Display_Name?: string
}

function normalizeReplacementKind(value: unknown): ReplacementKind {
  switch (String(value ?? '').trim()) {
    case 'MFK_CHOICE':
    case 'STUDENT_CHOICE':
    case 'FUNCTIONAL_REPLACEMENT':
    case 'REPLACEMENT':
    case 'TECHNICAL_PLACEHOLDER':
      return String(value).trim() as ReplacementKind
    default:
      return 'NONE'
  }
}

let fetchPlanDisciplinesSql: string | null = null

async function getFetchPlanDisciplinesSql(): Promise<string> {
  if (process.env.NODE_ENV !== 'production') {
    return readFile(path.join(process.cwd(), 'sql', 'fetch_plan_disciplines.sql'), 'utf8')
  }

  if (!fetchPlanDisciplinesSql) {
    fetchPlanDisciplinesSql = await readFile(path.join(process.cwd(), 'sql', 'fetch_plan_disciplines.sql'), 'utf8')
  }

  return fetchPlanDisciplinesSql
}

function normalizePositiveInt(value: unknown): number | null {
  const numeric = Number(value)
  return Number.isFinite(numeric) && numeric > 0 ? Math.trunc(numeric) : null
}

function buildHoursForActivity(activityType: string, hoursPerWeek: number): Pick<Subject, 'Lect_Hours' | 'Sem_Hours' | 'Lab_Hours' | 'Pract_Hours'> {
  const activity = activityType.trim().toLowerCase()
  const hours = Number.isFinite(hoursPerWeek) && hoursPerWeek > 0 ? hoursPerWeek : 0

  return {
    Lect_Hours: activity.includes('\u043b\u0435\u043a') ? hours : 0,
    Sem_Hours: activity.includes('\u0441\u0435\u043c') ? hours : 0,
    Lab_Hours: activity.includes('\u043b\u0430\u0431') ? hours : 0,
    Pract_Hours: activity.includes('\u043f\u0440\u0430\u043a') ? hours : 0
  }
}

export async function getSubjects(
  facultyId: number,
  yearEnter: number,
  yearStudy: number,
  semester: number,
  typeBusinessId: number = 1,
  formEducId?: number,
  subPlanId?: number,
  planId?: number
): Promise<{ success: boolean; subjects?: Subject[]; error?: string }> {
  try {
    console.log('getSubjects params:', {
      facultyId,
      yearEnter,
      yearStudy,
      semester,
      typeBusinessId,
      formEducId,
      subPlanId,
      planId
    })

    const normalizedPlanId = normalizePositiveInt(planId)
    if (!normalizedPlanId) {
      return {
        success: false,
        error: 'PlanId is required to load subjects'
      }
    }

    const course = yearStudy - yearEnter + 1
    if (!Number.isFinite(course) || course < 1) {
      return {
        success: false,
        error: 'Invalid course parameters'
      }
    }

    const pool = await getDbPool()
    const result = await pool.request()
      .input('NFirm', sql.Int, facultyId)
      .input('PrK_Plan', sql.Int, normalizedPlanId)
      .input('AcademicYear', sql.Int, yearStudy)
      .input('Course', sql.Int, course)
      .input('SemesterInCourse', sql.Int, semester)
      .input('Sub_Plan_ID', sql.Int, normalizePositiveInt(subPlanId))
      .query(await getFetchPlanDisciplinesSql())

    const subjects = (result.recordset || []).map((row: any): Subject => {
      const activityType = row.Activity_Type == null ? '' : String(row.Activity_Type).trim()
      const hoursPerWeek = row.Hours_Per_Week == null && row.hoursPerWeek == null
        ? 0
        : Number(row.Hours_Per_Week ?? row.hoursPerWeek)
      const weeksCount = row.Weeks_Count == null && row.weeksCount == null
        ? undefined
        : Number(row.Weeks_Count ?? row.weeksCount)
      const totalHours = row.Total_Hours == null && row.totalHours == null
        ? undefined
        : Number(row.Total_Hours ?? row.totalHours)
      const subjectName = row.Subject_Name ?? row.Discipline_Name ?? ''
      const subPlanText = row.SubPlanSpecializationText ?? row.Subplan_Specialization
      const substitute = row.Substitute == null ? null : Number(row.Substitute)
      const subjectOrderSubst = row.SubjectOrderSubst == null ? null : Number(row.SubjectOrderSubst)
      const specialTreatmentId = row.SpecialTreatmentId == null ? null : Number(row.SpecialTreatmentId)
      const supProperty = row.SupProperty == null ? null : Number(row.SupProperty)
      const resolution = classifyPlanLoadResolution({ substitute, subjectOrderSubst, specialTreatmentId, supProperty, subjectId: row.Subject_ID })

      return {
        Subject_ID: row.Subject_ID == null ? 0 : Number(row.Subject_ID),
        Subject_Order_ID: row.Subject_Order_ID == null ? undefined : Number(row.Subject_Order_ID),
        Subject_Name: String(subjectName).trim(),
        Num_Term: row.Num_Term == null ? (course - 1) * 2 + semester : Number(row.Num_Term),
        ...buildHoursForActivity(activityType, hoursPerWeek),
        Activity_Type: activityType,
        Hours_Per_Week: hoursPerWeek,
        hoursPerWeek,
        Component_ID: row.Component_ID == null ? undefined : Number(row.Component_ID),
        substitute,
        subjectOrderSubst,
        specialTreatmentId,
        supProperty,
        requiresClarification: resolution.requiresClarification,
        isVariableDiscipline: row.IsVariableDiscipline === true || Number(row.IsVariableDiscipline) === 1,
        replacementKind: normalizeReplacementKind(row.ReplacementKind),
        resolutionState: resolution.state,
        resolutionReason: resolution.reason,
        isSchedulable: resolution.isSchedulable,
        Plan_ID: normalizedPlanId,
        Sub_Plan_ID: row.Sub_Plan_ID == null ? undefined : Number(row.Sub_Plan_ID),
        Sub_Plan_Num: row.Sub_Plan_Num == null ? undefined : Number(row.Sub_Plan_Num),
        Sub_Plan_Name: row.Sub_Plan_Name == null ? undefined : String(row.Sub_Plan_Name).trim(),
        Specialization_Names: row.Specialization_Names == null ? undefined : String(row.Specialization_Names).trim(),
        SubPlanSpecializationText: subPlanText == null ? undefined : String(subPlanText).trim(),
        Subplan_Specialization: row.Subplan_Specialization == null ? undefined : String(row.Subplan_Specialization).trim(),
        Group_Count: row.Group_Count == null ? undefined : Number(row.Group_Count),
        Student_Count: row.Student_Count == null ? undefined : Number(row.Student_Count),
        Weeks_Count: weeksCount,
        weeksCount,
        Total_Hours: totalHours,
        totalHours,
        Display_Name: String(subjectName).trim()
      }
    })

    return {
      success: true,
      subjects
    }
  } catch (error) {
    console.error('getSubjects error:', error)
    return {
      success: false,
      error: `Failed to load subjects: ${error instanceof Error ? error.message : 'Unknown error'}`
    }
  }
}
