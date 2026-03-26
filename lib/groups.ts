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

async function loadPlanGroupsFallback(pool: Awaited<ReturnType<typeof getDbPool>>, params: GetGroupsParams): Promise<GroupData[]> {
  if (!Number.isFinite(Number(params.planId)) || Number(params.planId) <= 0) return [];
  if (!Number.isFinite(Number(params.yearEnter)) || Number(params.yearEnter) <= 0) return [];

  const queryPlanGroups = async (onlyActive: boolean): Promise<GroupData[]> => {
    const result = await pool.request()
      .input('Nfirm', sql.Int, params.facultyId)
      .input('Plan_ID', sql.Int, Number(params.planId))
      .input('Year_Enter', sql.Int, Number(params.yearEnter))
      .input('OnlyActive', sql.Bit, onlyActive ? 1 : 0)
      .query(`
      WITH LatestStatus AS (
        SELECT
          s.FK_Entrant,
          s.NFirm,
          s.FK_Status_Type,
          ROW_NUMBER() OVER (
            PARTITION BY s.FK_Entrant
            ORDER BY s.Status_Date DESC, s.PrK_Status DESC
          ) AS rn
        FROM dbo.Status s
        WHERE s.NFirm = @Nfirm
      )
      SELECT
        py.FK_Plan AS Plan_ID,
        ep.Name_Plan AS Plan_Name,
        gs.FK_Sub_Plan AS Sub_Plan_ID,
        sp.Sub_Plan_Name AS Sub_Plan_Name,
        gs.PrK_Group_Stud AS Group_ID,
        gs.Group_Name,
        py.Year_Enter,
        CAST(NULL AS INT) AS Num_Term,
        Active_Students = SUM(CASE WHEN ls.FK_Status_Type IN (1,2,3,4,5,9) THEN 1 ELSE 0 END)
      FROM dbo.Plan_Year_Enter py
      JOIN dbo.Educ_Plan ep
        ON ep.Nfirm = py.Nfirm
       AND ep.PrK_Plan = py.FK_Plan
      JOIN dbo.Group_Stud gs
        ON gs.Nfirm = py.Nfirm
       AND gs.FK_Plan_Year = py.PrK_Plan_Year
      LEFT JOIN dbo.Sub_Plan sp
        ON sp.Nfirm = gs.Nfirm
       AND sp.PrK_Sub_Plan = gs.FK_Sub_Plan
      LEFT JOIN dbo.Entrant en
        ON en.Nfirm = gs.Nfirm
       AND en.FK_Group_Stud = gs.PrK_Group_Stud
       AND en.Owner_Group = gs.Owner
      LEFT JOIN LatestStatus ls
        ON ls.FK_Entrant = en.PrK_Entrant
       AND ls.rn = 1
      WHERE py.Nfirm = @Nfirm
        AND py.FK_Plan = @Plan_ID
        AND py.Year_Enter = @Year_Enter
      GROUP BY
        py.FK_Plan,
        ep.Name_Plan,
        gs.FK_Sub_Plan,
        sp.Sub_Plan_Name,
        gs.PrK_Group_Stud,
        gs.Group_Name,
        py.Year_Enter
      HAVING (@OnlyActive = 0)
         OR (SUM(CASE WHEN ls.FK_Status_Type IN (1,2,3,4,5,9) THEN 1 ELSE 0 END) > 0)
      ORDER BY gs.Group_Name
    `);

    return dedupeGroups(result.recordset as GroupData[]);
  };

  const strictGroups = await queryPlanGroups(params.onlyActive !== false);
  if (strictGroups.length > 0 || params.onlyActive === false) {
    return strictGroups;
  }

  return queryPlanGroups(false);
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

    const normalizedSubjectId = Number(params.subjectId);
    if ((!Number.isFinite(normalizedSubjectId) || normalizedSubjectId <= 0) && Number.isFinite(Number(params.planId)) && Number(params.planId) > 0) {
      const fallbackGroups = await loadPlanGroupsFallback(pool, params);
      return {
        success: true,
        groups: fallbackGroups
      };
    }
    
    const request = pool.request()
      .input('Nfirm', sql.Int, params.facultyId)
      .input('Subject_ID', sql.Int, normalizedSubjectId)
      .input('Year_Enter', sql.Int, params.yearEnter || null)
      .input('Plan_ID', sql.Int, params.planId || null)
      .input('Num_Term', sql.Int, params.numTerm || null)
      .input('OnlyActive', sql.Bit, params.onlyActive !== false ? 1 : 0);
    
    console.log('[lib/groups] SQL параметры:', {
      Nfirm: params.facultyId,
      Subject_ID: normalizedSubjectId,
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
        groups = await loadPlanGroupsFallback(pool, params);
      } else {
        const fallbackGroups = await loadPlanGroupsFallback(pool, params);
        groups = fallbackGroups.filter((group) => Number(group.Sub_Plan_ID) === normalizedSubPlanId);

        if (groups.length === 0) {
          groups = fallbackGroups;
        }
      }
    } else if (groups.length === 0) {
      groups = await loadPlanGroupsFallback(pool, params);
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
