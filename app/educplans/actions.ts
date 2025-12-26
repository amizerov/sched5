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
}

export interface StandartGenerationOption {
  value: number
  label: string
}

export interface FetchPlansParams {
  nFirm: number
  yearStart: number
  semester: SemesterOption
  fkType?: number | null
  standartGeneration?: number | null
}

export async function fetchActivePlans(params: FetchPlansParams): Promise<StudyPlanRow[]> {
  const { nFirm, yearStart, semester } = params
  if (!Number.isFinite(nFirm) || nFirm <= 0) return []
  if (!Number.isFinite(yearStart) || yearStart < 1950) return []
  if (semester !== 1 && semester !== 2) return []

  try {
    const pool = await getDbPool()
    const req = pool.request()
      .input('Nfirm', sql.Int, nFirm)
      .input('Year_Study', sql.Int, yearStart)
      .input('Semester', sql.Int, semester)

    if (params.fkType == null) {
      req.input('Fk_Type', sql.Int, null)
    } else {
      req.input('Fk_Type', sql.Int, params.fkType)
    }

    if (params.standartGeneration == null) {
      req.input('Standart_Generation', sql.Int, null)
    } else {
      req.input('Standart_Generation', sql.Int, params.standartGeneration)
    }

    const result = await req.execute('am_GetActivePlansForStudyYear_v3')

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
      standartName: row.Standart_Name == null ? null : String(row.Standart_Name)
    }))
  } catch (error) {
    console.error('fetchActivePlans error', error)
    return []
  }
}

export async function fetchStandartGenerations(): Promise<StandartGenerationOption[]> {
  try {
    const pool = await getDbPool()
    const res = await pool
      .request()
      .query(`
        SELECT DISTINCT
          Standart_Generation AS value,
          COALESCE(Name_Standart, CONCAT(N'Стандарт ', Standart_Generation)) AS label
        FROM dbo.Standart
        WHERE Standart_Generation IS NOT NULL
        ORDER BY Standart_Generation ASC
      `)

    return (res.recordset || []).map((row: any) => ({
      value: Number(row.value),
      label: String(row.label ?? '')
    }))
  } catch (error) {
    console.error('fetchStandartGenerations error', error)
    return []
  }
}
