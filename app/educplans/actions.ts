'use server'

import { getDbPool } from '@/lib/db'
import { readFile } from 'fs/promises'
import sql from 'mssql'
import path from 'path'

export type SemesterOption = 1 | 2

export interface StudyPlanRow {
  planId: number
  planName: string
  educLevelId: number | null
  educLevelName: string | null
  educLevelShortName: string | null
  typeId: number | null
  typeName: string | null
  typeShortName: string | null
  formId: number | null
  formName: string | null
  formShortName: string | null
  formNameEn: string | null
  formNameGenitive: string | null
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
  educLevelId?: number | null
}

let fetchActiveEducPlansSql: string | null = null

async function getFetchActiveEducPlansSql(): Promise<string> {
  if (!fetchActiveEducPlansSql) {
    fetchActiveEducPlansSql = await readFile(
      path.join(process.cwd(), 'sql', 'fetch_active_educ_plans.sql'),
      'utf8'
    )
  }

  return fetchActiveEducPlansSql
}

export async function fetchActivePlans(params: FetchPlansParams): Promise<StudyPlanRow[]> {
  const { nFirm, yearStart, numTerm } = params
  if (!Number.isFinite(nFirm) || nFirm <= 0) return []
  if (!Number.isFinite(yearStart) || yearStart < 1950) return []
  if (!Number.isFinite(numTerm) || numTerm < 1) return []

  console.log('[fetchActivePlans] Running fetch_active_educ_plans.sql with params:', {
    Nfirm: nFirm,
    Year_Study: yearStart,
    Num_Term: numTerm,
    Fk_Form_Educ: params.fkFormEduc,
    Educ_Level: params.educLevelId
  })

  try {
    const pool = await getDbPool()
    const req = pool.request()
      .input('Nfirm', sql.Int, nFirm)
      .input('Year_Study', sql.Int, yearStart)
      .input('Num_Term', sql.Int, numTerm)

    // Запрос использует 0 для фильтра "любой", а не NULL.
    req.input('Fk_Form_Educ', sql.Int, params.fkFormEduc ?? 0)
    req.input('Educ_Level', sql.Int, params.educLevelId ?? params.fkType ?? 0)

    const result = await req.query(await getFetchActiveEducPlansSql())

    console.log('[fetchActivePlans] Received recordset count:', result.recordset?.length || 0)
    if (result.recordset?.length > 0) {
      console.log('[fetchActivePlans] First row sample:', result.recordset[0])
    }

    return (result.recordset || []).map((row: any) => {
      const educLevelId = row.Educ_Level_ID == null ? null : Number(row.Educ_Level_ID)
      const educLevelName = row.Educ_Level_Name == null ? null : String(row.Educ_Level_Name)
      const educLevelShortName = row.Educ_Level_Short_Name == null ? null : String(row.Educ_Level_Short_Name)

      return {
        planId: Number(row.Plan_ID),
        planName: String(row.Plan_Name ?? ''),
        educLevelId,
        educLevelName,
        educLevelShortName,
        // Backward-compatible aliases for existing consumers.
        typeId: educLevelId,
        typeName: educLevelName,
        typeShortName: educLevelShortName,
        formId: row.Fk_Form_Educ == null ? null : Number(row.Fk_Form_Educ),
        formName: row.Form_Name == null ? null : String(row.Form_Name),
        formShortName: row.Form_Short_Name == null ? null : String(row.Form_Short_Name),
        formNameEn: row.Form_Name_En == null ? null : String(row.Form_Name_En),
        formNameGenitive: row.Form_Name_Genitive == null ? null : String(row.Form_Name_Genitive),
        standartGeneration: row.Standart_Generation == null ? null : Number(row.Standart_Generation),
        standartName: row.Standart_Name == null ? null : String(row.Standart_Name),
        activeStudentsCnt: row.ActiveStudentsCnt == null ? 0 : Number(row.ActiveStudentsCnt)
      }
    })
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
