import { getDbPool, sql } from './db';

export interface GroupData {
  Plan_ID: number;
  Plan_Name: string;
  Sub_Plan_ID: number;
  Sub_Plan_Name: string;
  Group_ID: number;
  Group_Name: string;
  Year_Enter: number;
  Num_Term: number;
  Active_Students: number;
}

export interface GetGroupsParams {
  facultyId: number;      // NFirm
  subjectId: number;      // PrK_Subject_Name
  yearEnter?: number;     // год набора
  planId?: number;        // PrK_Plan
  subPlanId?: number;     // FK_Sub_Plan
  numTerm?: number;       // семестр (1..12)
  onlyActive?: boolean;   // только активные студенты
}

export async function getGroupsBySubject(params: GetGroupsParams): Promise<{
  success: boolean;
  groups?: GroupData[];
  error?: string;
}> {
  console.log('[lib/groups] getGroupsBySubject вызван с параметрами:', params);
  
  try {
    const pool = await getDbPool();
    console.log('[lib/groups] подключение к БД получено');
    
    const request = pool.request()
      .input('Nfirm', sql.Int, params.facultyId)
      .input('Subject_ID', sql.Int, params.subjectId)
      .input('Year_Enter', sql.Int, params.yearEnter || null)
      .input('Plan_ID', sql.Int, params.planId || null)
      .input('Num_Term', sql.Int, params.numTerm || null)
      .input('OnlyActive', sql.Bit, params.onlyActive !== false ? 1 : 0);
    
    console.log('[lib/groups] SQL параметры:', {
      Nfirm: params.facultyId,
      Subject_ID: params.subjectId,
      Year_Enter: params.yearEnter || null,
      Plan_ID: params.planId || null,
      Sub_Plan_ID: params.subPlanId || null,
      Num_Term: params.numTerm || null,
      OnlyActive: params.onlyActive !== false ? 1 : 0
    });
    
    const result = await request.execute('dbo.am_GetGroupsBySubject');
    
    console.log('[lib/groups] SQL выполнен, получено записей:', result.recordset.length);
    console.log('[lib/groups] Данные групп:', result.recordset);

    const allGroups = result.recordset as GroupData[];
    const normalizedSubPlanId = Number(params.subPlanId);
    const groups = Number.isFinite(normalizedSubPlanId) && normalizedSubPlanId > 0
      ? allGroups.filter((group) => Number(group.Sub_Plan_ID) === normalizedSubPlanId)
      : allGroups;

    return {
      success: true,
      groups: groups || []
    };
  } catch (error) {
    console.error('[lib/groups] Ошибка при получении групп:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Неизвестная ошибка'
    };
  }
}
