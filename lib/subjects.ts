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

    const normalizedSubPlanId = Number(subPlanId);
    const shouldFilterBySubPlan = Number.isFinite(normalizedSubPlanId) && normalizedSubPlanId > 0;

    const result = shouldFilterBySubPlan
      ? await request
          .input('Sub_Plan_ID', sql.Int, normalizedSubPlanId)
          .query(`
            WITH SubjectData AS (
              SELECT
                cu.FK_Subject                          AS Subject_ID,
                sn.Name_Subject                       AS Subject_Name,
                cu.Num_Term                           AS Num_Term,
                ct.FK_Plan                            AS Plan_ID,
                ep.Name_Plan                          AS Plan_Name,
                ct.FK_Sub_Plan                        AS Sub_Plan_ID,
                sp.Sub_Plan_Name                      AS Sub_Plan_Name,
                CAST(ISNULL(cu.Quan_Week, 0) * ISNULL(sn.Lect_Load, 0) AS INT)  AS Lect_Hours,
                CAST(ISNULL(cu.Quan_Week, 0) * ISNULL(sn.Sem_Load, 0) AS INT)   AS Sem_Hours,
                CAST(ISNULL(cu.Quan_Week, 0) * ISNULL(sn.Lab_Load, 0) AS INT)   AS Lab_Hours,
                CAST(ISNULL(cu.Quan_Week, 0) * ISNULL(sn.Pract_Load, 0) AS INT) AS Pract_Hours
              FROM dbo.Curriculum ct
              JOIN dbo.CurrSubjects cu ON cu.PK_Curriculum = ct.PrK_Curriculum
              JOIN dbo.Subject_Name sn ON sn.PrK_Subject_Name = cu.FK_Subject
              LEFT JOIN dbo.Educ_Plan ep ON ep.PrK_Plan = ct.FK_Plan
              LEFT JOIN dbo.Sub_Plan sp ON sp.PrK_Sub_Plan = ct.FK_Sub_Plan
              WHERE ct.NFirm = @Nfirm
                AND ct.Year_Enter = @Year_Enter
                AND cu.Num_Term = @Semester
                AND (@Fk_Type = 0 OR ct.FK_Type_Business = @Fk_Type)
                AND ct.FK_Sub_Plan = @Sub_Plan_ID
            )
            SELECT
              Subject_ID,
              Subject_Name,
              Num_Term,
              SUM(Lect_Hours)  AS Lect_Hours,
              SUM(Sem_Hours)   AS Sem_Hours,
              SUM(Lab_Hours)   AS Lab_Hours,
              SUM(Pract_Hours) AS Pract_Hours,
              MAX(Plan_ID)     AS Plan_ID,
              MAX(Plan_Name)   AS Plan_Name,
              MAX(Sub_Plan_ID) AS Sub_Plan_ID,
              MAX(Sub_Plan_Name) AS Sub_Plan_Name,
              CAST(NULL AS NVARCHAR(MAX)) AS Group_Names
            FROM SubjectData
            GROUP BY Subject_ID, Subject_Name, Num_Term
            ORDER BY Subject_Name
          `)
      : await request.execute('am_GetSubjLoadsWithGroups');
    
    return {
      success: true,
      subjects: result.recordset || []
    };
  } catch (error) {
    console.error('Ошибка получения предметов:', error);
    return {
      success: false,
      error: `Не удалось загрузить предметы из базы данных: ${error instanceof Error ? error.message : 'Unknown error'}`
    };
  }
}