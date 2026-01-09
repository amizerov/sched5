'use server'

import { getDbPool } from '@/lib/db'
import sql from 'mssql'

export type SemesterOption = 1 | 2

export interface StudyPlanRow {
  planId: number
  planName: string
  typeId: number | null
  typeName: string | null
  typeShortName: string | null
  formId: number | null
  formName: string | null
  formShortName: string | null
  standartGeneration: number | null
  standartName: string | null
  activeStudentsCnt: number
}

export interface SubPlanRow {
  subPlanId: number
  subPlanNumber: string | null
  subPlanName: string
  activeStudents: number
}

export interface FetchPlansParams {
  nFirm: number
  yearStart: number
  numTerm: number
  fkFormEduc?: number | null
  fkType?: number | null
}

export async function fetchActivePlans(params: FetchPlansParams): Promise<StudyPlanRow[]> {
  const { nFirm, yearStart, numTerm } = params
  if (!Number.isFinite(nFirm) || nFirm <= 0) return []
  if (!Number.isFinite(yearStart) || yearStart < 1950) return []
  if (!Number.isFinite(numTerm) || numTerm < 1) return []

  console.log('[fetchActivePlans] Calling am_GetEducPlans with params:', {
    Nfirm: nFirm,
    Year_Study: yearStart,
    Num_Term: numTerm,
    Fk_Form_Educ: params.fkFormEduc,
    Fk_Type: params.fkType
  })

  try {
    const pool = await getDbPool()
    const req = pool.request()
      .input('Nfirm', sql.Int, nFirm)
      .input('Year_Study', sql.Int, yearStart)
      .input('Num_Term', sql.Int, numTerm)

    // Процедура использует 0 для фильтра "любой", а не NULL
    req.input('Fk_Form_Educ', sql.Int, params.fkFormEduc ?? 0)
    req.input('Fk_Type', sql.Int, params.fkType ?? 0)

    const result = await req.execute('am_GetEducPlans')

    console.log('[fetchActivePlans] Received recordset count:', result.recordset?.length || 0)
    if (result.recordset?.length > 0) {
      console.log('[fetchActivePlans] First row sample:', result.recordset[0])
    }

    return (result.recordset || []).map((row: any) => ({
      planId: Number(row.Plan_ID),
      planName: String(row.Plan_Name ?? ''),
      typeId: row.Fk_Type == null ? null : Number(row.Fk_Type),
      typeName: row.Type_Name == null ? null : String(row.Type_Name),
      typeShortName: row.Type_Short_Name == null ? null : String(row.Type_Short_Name),
      formId: row.Fk_Form_Educ == null ? null : Number(row.Fk_Form_Educ),
      formName: row.Form_Name == null ? null : String(row.Form_Name),
      formShortName: row.Form_Short_Name == null ? null : String(row.Form_Short_Name),
      standartGeneration: row.Standart_Generation == null ? null : Number(row.Standart_Generation),
      standartName: row.Standart_Name == null ? null : String(row.Standart_Name),
      activeStudentsCnt: row.ActiveStudentsCnt == null ? 0 : Number(row.ActiveStudentsCnt)
    }))
  } catch (error) {
    console.error('fetchActivePlans error', error)
    return []
  }
}

export async function fetchSubplans(planId: number, yearStart: number, course: number): Promise<SubPlanRow[]> {
  if (!Number.isFinite(planId) || planId <= 0) return []
  if (!Number.isFinite(yearStart) || !Number.isFinite(course)) return []

  // Calculate YearEnter = YearStart - Course + 1
  const yearEnter = yearStart - course + 1

  try {
    const pool = await getDbPool()
    const result = await pool
      .request()
      .input('PrK_Plan', sql.Int, planId)
      .input('YearEnter', sql.Int, yearEnter)
      .execute('am_GetActiveSubplans_v4')

    return (result.recordset || []).map((row: any) => ({
      subPlanId: Number(row.Sub_Plan_ID),
      subPlanNumber: row.Sub_Plan_Num == null ? null : String(row.Sub_Plan_Num),
      subPlanName: row.Sub_Plan_Name == null ? 'Без названия' : String(row.Sub_Plan_Name),
      activeStudents: row.Active_Students == null ? 0 : Number(row.Active_Students)
    }))
  } catch (error) {
    console.error('fetchSubplans error', error)
    return []
  }
}
