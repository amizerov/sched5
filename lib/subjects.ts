'use server'

import { getDbPool } from './db';
import sql from 'mssql';

// Интерфейс для предмета из БД
export interface Subject {
  Subject_ID: number
  Subject_Name: string
  Num_Term: number
  Lect_Hours: number
  Sem_Hours: number
  Lab_Hours: number
  Pract_Hours: number
  Plan_ID?: number
  Plan_Name?: string
  Sub_Plan_ID?: number
  Sub_Plan_Name?: string
  Sub_Plan_Names?: string // Подпланы через запятую (из объединенных данных)
  Group_Names?: string // Группы через запятую
  Display_Name?: string // Для отображения с программой
}

async function resolveEffectiveSubPlanId(
  pool: sql.ConnectionPool,
  yearEnter: number,
  yearStudy: number,
  subPlanId?: number
): Promise<number | null> {
  const course = yearStudy - yearEnter + 1
  if (Number.isFinite(course) && course <= 1) {
    return null
  }

  const normalizedSubPlanId = Number(subPlanId)

  if (!Number.isFinite(normalizedSubPlanId) || normalizedSubPlanId <= 0) {
    return null
  }

  try {
    const subPlanMeta = await pool.request()
      .input('Sub_Plan_ID', sql.Int, normalizedSubPlanId)
      .query(`
        SELECT TOP 1 Sub_Plan_Num
        FROM dbo.Sub_Plan
        WHERE PrK_Sub_Plan = @Sub_Plan_ID
      `)

    const subPlanNumber = Number(subPlanMeta.recordset?.[0]?.Sub_Plan_Num)
    return subPlanNumber === 0 ? null : normalizedSubPlanId
  } catch (error) {
    console.error('Не удалось определить номер подплана для фильтра предметов:', error)
    return normalizedSubPlanId
  }
}

// Функция для получения предметов из БД через процедуру am_GetSubjLoadsWithGroups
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
    console.log('Вызов getSubjects с параметрами:', {
      facultyId,
      yearEnter,
      yearStudy,
      semester,
      typeBusinessId,
      formEducId,
      subPlanId,
      planId
    });

    const pool = await getDbPool();
    const effectiveSubPlanId = await resolveEffectiveSubPlanId(pool, yearEnter, yearStudy, subPlanId)

    const request = pool.request();
    request.input('Nfirm', sql.Int, facultyId);
    request.input('Year_Enter', sql.Int, yearEnter);
    request.input('Year_Study', sql.Int, yearStudy);
    request.input('Semester', sql.Int, semester);
    request.input('Fk_Type', sql.Int, typeBusinessId);
    request.input('Fk_Form_Educ', sql.Int, Number.isFinite(Number(formEducId)) && Number(formEducId) > 0 ? Number(formEducId) : null);
    request.input('Sub_Plan_ID', sql.Int, effectiveSubPlanId);

    const result = await request.execute('am_GetSubjLoadsWithGroups');
    const subjects = (result.recordset || []) as Subject[];
    const normalizedPlanId = Number(planId)
    const filteredSubjects = Number.isFinite(normalizedPlanId) && normalizedPlanId > 0
      ? subjects.filter((subject) => Number(subject.Plan_ID) === normalizedPlanId)
      : subjects
    
    return {
      success: true,
      subjects: filteredSubjects
    };
  } catch (error) {
    console.error('Ошибка получения предметов:', error);
    return {
      success: false,
      error: `Не удалось загрузить предметы из базы данных: ${error instanceof Error ? error.message : 'Unknown error'}`
    };
  }
}