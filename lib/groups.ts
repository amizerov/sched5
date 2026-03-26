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

function dedupeGroups(groups: GroupData[]): GroupData[] {
  const seen = new Set<string>();
  const result: GroupData[] = [];

  for (const group of groups) {
    const key = `${group.Group_ID}|${group.Group_Name}|${group.Year_Enter}|${group.Num_Term}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(group);
  }

  return result;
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

    const allGroups = dedupeGroups(result.recordset as GroupData[]);
    const normalizedSubPlanId = Number(params.subPlanId);
    let groups = Number.isFinite(normalizedSubPlanId) && normalizedSubPlanId > 0
      ? allGroups.filter((group) => Number(group.Sub_Plan_ID) === normalizedSubPlanId)
      : allGroups;

    if (Number.isFinite(normalizedSubPlanId) && normalizedSubPlanId > 0 && groups.length === 0) {
      const subPlanMeta = await pool.request()
        .input('Sub_Plan_ID', sql.Int, normalizedSubPlanId)
        .query(`
          SELECT TOP 1 Sub_Plan_Num
          FROM dbo.Sub_Plan
          WHERE PrK_Sub_Plan = @Sub_Plan_ID
        `);

      const subPlanNumber = Number(subPlanMeta.recordset?.[0]?.Sub_Plan_Num);
      if (subPlanNumber === 0) {
        groups = allGroups;
      }
    }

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
