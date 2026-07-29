import { NextResponse } from 'next/server'
import { getDbPool, sql } from '@/lib/db'

const MSU_SCHED = 'msu_sched.dbo'

type RouteContext = {
  params: Promise<{ audienceId: string }>
}

export async function GET(_request: Request, context: RouteContext) {
  const { audienceId: rawAudienceId } = await context.params
  const audienceId = Number.parseInt(rawAudienceId, 10)

  if (!Number.isFinite(audienceId) || audienceId <= 0) {
    return NextResponse.json({ error: 'Некорректный идентификатор состава' }, { status: 400 })
  }

  try {
    const pool = await getDbPool()
    const result = await pool.request()
      .input('audience_id', sql.Int, audienceId)
      .query(`
        WITH effective_members AS (
          SELECT am.audience_id, am.student_id
          FROM ${MSU_SCHED}.AudienceMember am

          UNION

          SELECT ap.parent_audience_id AS audience_id, am.student_id
          FROM ${MSU_SCHED}.AudiencePart ap
          JOIN ${MSU_SCHED}.AudienceMember am
            ON am.audience_id = ap.child_audience_id
        ),
        current_members AS (
          SELECT DISTINCT student_id
          FROM effective_members
          WHERE audience_id = @audience_id
        ),
        audience_counts AS (
          SELECT audience_id, COUNT(DISTINCT student_id) AS member_count
          FROM effective_members
          GROUP BY audience_id
        ),
        overlaps AS (
          SELECT
            em.audience_id,
            COUNT(DISTINCT em.student_id) AS common_member_count
          FROM effective_members em
          JOIN current_members current_member
            ON current_member.student_id = em.student_id
          WHERE em.audience_id <> @audience_id
          GROUP BY em.audience_id
        )
        SELECT TOP (20)
          a.id AS audience_id,
          a.[Name] AS audience_name,
          a.[AudienceType] AS audience_type,
          a.is_active,
          overlaps.common_member_count,
          ISNULL(other_count.member_count, 0) AS other_member_count,
          ISNULL(current_count.member_count, 0) AS current_member_count,
          CAST(
            CASE
              WHEN ISNULL(current_count.member_count, 0) = 0 THEN 0
              ELSE 100.0 * overlaps.common_member_count / current_count.member_count
            END
            AS DECIMAL(5, 1)
          ) AS overlap_percent,
          CASE
            WHEN overlaps.common_member_count = ISNULL(current_count.member_count, 0)
             AND overlaps.common_member_count = ISNULL(other_count.member_count, 0)
              THEN N'exact'
            WHEN overlaps.common_member_count * 2 >=
                 CASE
                   WHEN ISNULL(current_count.member_count, 0) < ISNULL(other_count.member_count, 0)
                     THEN ISNULL(current_count.member_count, 0)
                   ELSE ISNULL(other_count.member_count, 0)
                 END
              THEN N'strong'
            ELSE N'partial'
          END AS overlap_kind
        FROM overlaps
        JOIN ${MSU_SCHED}.Audience a
          ON a.id = overlaps.audience_id
        LEFT JOIN audience_counts other_count
          ON other_count.audience_id = overlaps.audience_id
        LEFT JOIN audience_counts current_count
          ON current_count.audience_id = @audience_id
        ORDER BY
          overlaps.common_member_count DESC,
          overlap_percent DESC,
          a.[Name]

        SELECT COUNT(DISTINCT series_id) AS series_count
        FROM ${MSU_SCHED}.x_Series_Audience
        WHERE audience_id = @audience_id
      `)

    const overlaps = (result.recordsets?.[0] ?? []).map((row: any) => ({
      audienceId: Number(row.audience_id),
      name: String(row.audience_name ?? '').trim(),
      type: String(row.audience_type ?? '').trim(),
      isActive: Boolean(row.is_active),
      commonMemberCount: Number(row.common_member_count) || 0,
      otherMemberCount: Number(row.other_member_count) || 0,
      currentMemberCount: Number(row.current_member_count) || 0,
      overlapPercent: Number(row.overlap_percent) || 0,
      kind: String(row.overlap_kind ?? 'partial')
    }))
    const seriesCount = Number(result.recordsets?.[1]?.[0]?.series_count) || 0

    return NextResponse.json({ seriesCount, overlaps })
  } catch (error) {
    console.error('Failed to load audience relations', error)
    return NextResponse.json({ error: 'Не удалось загрузить связи состава' }, { status: 500 })
  }
}
