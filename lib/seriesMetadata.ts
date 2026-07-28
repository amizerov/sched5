import { getDbPool } from '@/lib/db';

export type SeriesMetadataColumns = {
  kurs: boolean;
  typeBusinessId: boolean;
  formEducId: boolean;
  educYearStart: boolean;
  subPlanId: boolean;
  weeksCount: boolean;
  roomId: boolean;
  roomName: boolean;
};

let seriesMetadataColumnsPromise: Promise<SeriesMetadataColumns> | null = null;

export async function getSeriesMetadataColumns(): Promise<SeriesMetadataColumns> {
  if (!seriesMetadataColumnsPromise) {
    seriesMetadataColumnsPromise = (async () => {
      try {
        const pool = await getDbPool();
        const res = await pool.request().query(`
          SELECT
            CASE WHEN COL_LENGTH(N'msu_sched.dbo.Series', N'kurs') IS NOT NULL THEN 1 ELSE 0 END AS has_kurs,
            CASE WHEN COL_LENGTH(N'msu_sched.dbo.Series', N'type_business_id') IS NOT NULL THEN 1 ELSE 0 END AS has_type_business_id,
            CASE WHEN COL_LENGTH(N'msu_sched.dbo.Series', N'form_educ_id') IS NOT NULL THEN 1 ELSE 0 END AS has_form_educ_id,
            CASE WHEN COL_LENGTH(N'msu_sched.dbo.Series', N'educ_year_start') IS NOT NULL THEN 1 ELSE 0 END AS has_educ_year_start,
            CASE WHEN COL_LENGTH(N'msu_sched.dbo.Series', N'subplan_id') IS NOT NULL THEN 1 ELSE 0 END AS has_subplan_id,
            CASE WHEN COL_LENGTH(N'msu_sched.dbo.Series', N'weeks_count') IS NOT NULL THEN 1 ELSE 0 END AS has_weeks_count,
            CASE WHEN COL_LENGTH(N'msu_sched.dbo.Series', N'room_id') IS NOT NULL THEN 1 ELSE 0 END AS has_room_id,
            CASE WHEN COL_LENGTH(N'msu_sched.dbo.Series', N'room_name') IS NOT NULL THEN 1 ELSE 0 END AS has_room_name
        `);

        const row: any = res.recordset?.[0] ?? {};
        return {
          kurs: Number(row.has_kurs) === 1,
          typeBusinessId: Number(row.has_type_business_id) === 1,
          formEducId: Number(row.has_form_educ_id) === 1,
          educYearStart: Number(row.has_educ_year_start) === 1,
          subPlanId: Number(row.has_subplan_id) === 1,
          weeksCount: Number(row.has_weeks_count) === 1,
          roomId: Number(row.has_room_id) === 1,
          roomName: Number(row.has_room_name) === 1
        } satisfies SeriesMetadataColumns;
      } catch (error) {
        console.error('Failed to inspect Series metadata columns', error);
        return {
          kurs: false,
          typeBusinessId: false,
          formEducId: false,
          educYearStart: false,
          subPlanId: false,
          weeksCount: false,
          roomId: false,
          roomName: false
        } satisfies SeriesMetadataColumns;
      }
    })();
  }

  return seriesMetadataColumnsPromise;
}
