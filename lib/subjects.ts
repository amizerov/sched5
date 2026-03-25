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

// Функция для получения предметов из БД через процедуру am_GetSubjLoadsWithGroups
export async function getSubjects(
  facultyId: number,
  yearEnter: number,
  yearStudy: number,
  semester: number,
  typeBusinessId: number = 1,
  subPlanId?: number
): Promise<{ success: boolean; subjects?: Subject[]; error?: string }> {
  try {
    console.log('Вызов getSubjects с параметрами:', {
      facultyId,
      yearEnter,
      yearStudy,
      semester,
      typeBusinessId,
      subPlanId
    });

    const pool = await getDbPool();

    const request = pool.request();
    request.input('Nfirm', sql.Int, facultyId);
    request.input('Year_Enter', sql.Int, yearEnter);
    request.input('Year_Study', sql.Int, yearStudy);
    request.input('Semester', sql.Int, semester);
    request.input('Fk_Type', sql.Int, typeBusinessId);

    const result = await request.execute('am_GetSubjLoadsWithGroups');
    let subjects = (result.recordset || []) as Subject[];

    const normalizedSubPlanId = Number(subPlanId);
    if (Number.isFinite(normalizedSubPlanId) && normalizedSubPlanId > 0 && subjects.length > 0) {
      try {
        const subPlanRes = await pool
          .request()
          .input('subPlanId', sql.Int, normalizedSubPlanId)
          .query(`
            SELECT TOP 1 Sub_Plan_Name AS subPlanName
            FROM dbo.Sub_Plan
            WHERE PrK_Sub_Plan = @subPlanId
          `);

        const subPlanName = String(subPlanRes.recordset?.[0]?.subPlanName ?? '').trim();
        if (subPlanName) {
          subjects = subjects.filter((subject) => {
            const subjectSubPlanId = Number(subject.Sub_Plan_ID);
            if (Number.isFinite(subjectSubPlanId) && subjectSubPlanId === normalizedSubPlanId) {
              return true;
            }

            const singleName = String(subject.Sub_Plan_Name ?? '').trim();
            if (singleName && singleName === subPlanName) {
              return true;
            }

            const combinedNames = String(subject.Sub_Plan_Names ?? '');
            if (!combinedNames) return false;

            return combinedNames
              .split(',')
              .map((value) => value.trim())
              .includes(subPlanName);
          });
        }
      } catch (subPlanError) {
        console.error('Ошибка фильтрации предметов по подплану:', subPlanError);
      }
    }
    
    return {
      success: true,
      subjects
    };
  } catch (error) {
    console.error('Ошибка получения предметов:', error);
    return {
      success: false,
      error: `Не удалось загрузить предметы из базы данных: ${error instanceof Error ? error.message : 'Unknown error'}`
    };
  }
}