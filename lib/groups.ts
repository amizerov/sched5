import { readFileSync } from 'fs';
import path from 'path';
import { getDbPool, sql } from './db';

export interface GroupData {
  Plan_ID: number;
  Plan_Name: string;
  Sub_Plan_ID: number | null;
  Sub_Plan_Name: string | null;
  Sub_Plan_Num?: number | null;
  Group_ID: number;
  Group_Name: string;
  Year_Enter: number;
  Num_Term: number;
  Active_Students: number;
  Speciality_Name?: string | null;
  Speciality_Count?: number | null;
  Specialization_Name?: string | null;
  Specialization_Count?: number | null;
  Source_Label?: string | null;
}

export interface GetGroupsParams {
  facultyId: number;
  subjectId?: number;
  yearEnter?: number;
  planId?: number;
  subPlanId?: number;
  numTerm?: number;
  onlyActive?: boolean;
}

let fetchStudentGroupsForSubplanSql: string | null = null;

function getFetchStudentGroupsForSubplanSql(): string {
  if (!fetchStudentGroupsForSubplanSql) {
    fetchStudentGroupsForSubplanSql = readFileSync(
      path.join(process.cwd(), 'sql', 'fetch_student_groups_for_subplan.sql'),
      'utf8'
    );
  }

  return fetchStudentGroupsForSubplanSql;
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

function hasSeriesGroupContext(params: GetGroupsParams): boolean {
  return (
    Number.isFinite(Number(params.facultyId)) &&
    Number(params.facultyId) > 0 &&
    Number.isFinite(Number(params.planId)) &&
    Number(params.planId) > 0 &&
    Number.isFinite(Number(params.subPlanId)) &&
    Number(params.subPlanId) > 0 &&
    Number.isFinite(Number(params.yearEnter)) &&
    Number(params.yearEnter) > 0
  );
}

export async function getStudentGroupsForSubplan(params: GetGroupsParams): Promise<{
  success: boolean;
  groups?: GroupData[];
  error?: string;
}> {
  console.log('[lib/groups] getStudentGroupsForSubplan params:', {
    facultyId: params.facultyId,
    planId: params.planId,
    subPlanId: params.subPlanId,
    yearEnter: params.yearEnter,
    onlyActive: params.onlyActive
  });

  try {
    const facultyId = Number(params.facultyId);
    const planId = Number(params.planId);
    const subPlanId = Number(params.subPlanId);
    const yearEnter = Number(params.yearEnter);

    if (
      !Number.isFinite(facultyId) ||
      facultyId <= 0 ||
      !Number.isFinite(planId) ||
      planId <= 0 ||
      !Number.isFinite(subPlanId) ||
      subPlanId <= 0 ||
      !Number.isFinite(yearEnter) ||
      yearEnter <= 0
    ) {
      return { success: true, groups: [] };
    }

    const pool = await getDbPool();
    const result = await pool.request()
      .input('p_nfirm', sql.Int, facultyId)
      .input('p_plan_id', sql.Int, planId)
      .input('p_sub_plan_id', sql.Int, subPlanId)
      .input('p_year_enter', sql.Int, yearEnter)
      .input('p_only_active', sql.Bit, params.onlyActive !== false ? 1 : 0)
      .query(getFetchStudentGroupsForSubplanSql());

    console.log('[lib/groups] fetch_student_groups_for_subplan rows:', result.recordset.length);

    return {
      success: true,
      groups: dedupeGroups(result.recordset as GroupData[])
    };
  } catch (error) {
    console.error('[lib/groups] Failed to fetch subplan groups:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error'
    };
  }
}

async function loadPlanGroupsFallback(
  pool: Awaited<ReturnType<typeof getDbPool>>,
  params: GetGroupsParams
): Promise<GroupData[]> {
  if (!Number.isFinite(Number(params.planId)) || Number(params.planId) <= 0) return [];

  const normalizedYearEnter = Number(params.yearEnter);
  const requestedYearEnter = Number.isFinite(normalizedYearEnter) && normalizedYearEnter > 0 ? normalizedYearEnter : null;
  const normalizedSubPlanId = Number(params.subPlanId);
  const requestedSubPlanId = Number.isFinite(normalizedSubPlanId) && normalizedSubPlanId > 0 ? normalizedSubPlanId : null;

  const queryPlanGroups = async (onlyActive: boolean, yearEnter: number | null): Promise<GroupData[]> => {
    const result = await pool.request()
      .input('Nfirm', sql.Int, params.facultyId)
      .input('Plan_ID', sql.Int, Number(params.planId))
      .input('Year_Enter', sql.Int, yearEnter)
      .input('Sub_Plan_ID', sql.Int, requestedSubPlanId)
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
          AND (@Year_Enter IS NULL OR py.Year_Enter = @Year_Enter)
          AND (
            @Sub_Plan_ID IS NULL
            OR gs.FK_Sub_Plan = @Sub_Plan_ID
            OR EXISTS (
              SELECT 1
              FROM dbo.Entrant en_sub
              JOIN dbo.Entrant_Subplan esp
                ON esp.FK_Entrant = en_sub.PrK_Entrant
               AND esp.Nfirm = en_sub.NFirm
              WHERE en_sub.Nfirm = gs.Nfirm
                AND en_sub.FK_Group_Stud = gs.PrK_Group_Stud
                AND en_sub.Owner_Group = gs.Owner
                AND esp.FK_Sub_Plan = @Sub_Plan_ID
            )
          )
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

  const strictGroups = await queryPlanGroups(params.onlyActive !== false, requestedYearEnter);
  if (strictGroups.length > 0 || params.onlyActive === false) return strictGroups;

  const relaxedGroups = await queryPlanGroups(false, requestedYearEnter);
  if (relaxedGroups.length > 0) return relaxedGroups;

  return queryPlanGroups(false, null);
}

export async function getGroupsBySubject(params: GetGroupsParams): Promise<{
  success: boolean;
  groups?: GroupData[];
  error?: string;
}> {
  console.log('[lib/groups] getGroupsBySubject params:', params);

  try {
    const pool = await getDbPool();
    console.log('[lib/groups] DB connection acquired');

    if (hasSeriesGroupContext(params)) {
      return getStudentGroupsForSubplan(params);
    }

    const normalizedSubjectId = Number(params.subjectId);
    if ((!Number.isFinite(normalizedSubjectId) || normalizedSubjectId <= 0) && Number.isFinite(Number(params.planId)) && Number(params.planId) > 0) {
      const fallbackGroups = await loadPlanGroupsFallback(pool, params);
      return {
        success: true,
        groups: fallbackGroups.length > 0 ? fallbackGroups : await loadPlanGroupsFallback(pool, { ...params, subPlanId: undefined })
      };
    }

    const fallbackGroups = await loadPlanGroupsFallback(pool, params);
    return {
      success: true,
      groups: fallbackGroups
    };
  } catch (error) {
    console.error('[lib/groups] Failed to fetch groups:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error'
    };
  }
}
