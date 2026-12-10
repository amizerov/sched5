import sql from 'mssql'

type QueryResult = {
  recordset?: Array<Record<string, unknown>>
}

type SubjectReferenceRequest = {
  input(name: string, type: unknown, value: unknown): SubjectReferenceRequest
  query(command: string): Promise<QueryResult>
}

export type SubjectReferenceRequestSource = {
  request(): SubjectReferenceRequest
}

export interface EnsuredLocalSubject {
  id: number
  name: string
  created: boolean
}

export function assertSeriesSubjectConsistency(
  seriesSubjectId: unknown,
  planLoadSubjectIds: unknown[] = []
): number {
  const normalizedSeriesSubjectId = Number(seriesSubjectId)
  if (!Number.isInteger(normalizedSeriesSubjectId) || normalizedSeriesSubjectId <= 0) {
    throw new Error(`Некорректный канонический ID дисциплины занятия: ${String(seriesSubjectId)}.`)
  }

  const normalizedPlanLoadSubjectIds = planLoadSubjectIds.map((subjectId) => Number(subjectId))
  if (normalizedPlanLoadSubjectIds.some((subjectId) => !Number.isInteger(subjectId) || subjectId <= 0)) {
    throw new Error(
      `Некорректный канонический ID дисциплины плановой нагрузки: ${planLoadSubjectIds.map(String).join(', ')}.`
    )
  }
  const canonicalPlanLoadSubjectIds = Array.from(new Set(normalizedPlanLoadSubjectIds))

  if (canonicalPlanLoadSubjectIds.length > 1) {
    throw new Error(
      `Несогласованные канонические ID дисциплины плановых нагрузок: ${canonicalPlanLoadSubjectIds.join(', ')}.`
    )
  }

  const canonicalPlanLoadSubjectId = canonicalPlanLoadSubjectIds[0]
  if (canonicalPlanLoadSubjectId != null && normalizedSeriesSubjectId !== canonicalPlanLoadSubjectId) {
    throw new Error(
      `Несогласованный или устаревший контекст дисциплины: seriesData.subjectId=${normalizedSeriesSubjectId}, planLoad.subjectId=${canonicalPlanLoadSubjectId}. Обновите страницу и повторите создание занятия.`
    )
  }

  return normalizedSeriesSubjectId
}

export async function ensureLocalSubjectFromNewStud(
  source: SubjectReferenceRequestSource,
  subjectId: number
): Promise<EnsuredLocalSubject> {
  if (!Number.isInteger(subjectId) || subjectId <= 0) {
    throw new Error(`Некорректный канонический ID дисциплины NewStud: ${String(subjectId)}.`)
  }

  const result = await source.request()
    .input('subject_id', sql.Int, subjectId)
    .query(`
      SET NOCOUNT ON;

      DECLARE @canonical_name NVARCHAR(200);
      DECLARE @created BIT = 0;

      SELECT @canonical_name = sn.Full_Subject_Name
      FROM NewStud.dbo.Subject_Name AS sn
      WHERE sn.PrK_Subject_Name = @subject_id;

      IF @canonical_name IS NULL
      BEGIN
        RAISERROR(N'Каноническая дисциплина subject_id=%d не найдена в NewStud.dbo.Subject_Name.', 16, 1, @subject_id);
        RETURN;
      END;

      IF NOT EXISTS (
        SELECT 1
        FROM msu_sched.dbo.Subject WITH (UPDLOCK, HOLDLOCK)
        WHERE id = @subject_id
      )
      BEGIN
        INSERT INTO msu_sched.dbo.Subject (id, [Name])
        VALUES (@subject_id, @canonical_name);
        SET @created = 1;
      END;

      SELECT
        s.id AS local_subject_id,
        s.[Name] AS local_subject_name,
        @created AS was_created
      FROM msu_sched.dbo.Subject AS s
      WHERE s.id = @subject_id;
    `)

  const row = result.recordset?.[0]
  const localSubjectId = Number(row?.local_subject_id)
  const localSubjectName = String(row?.local_subject_name ?? '').trim()
  if (localSubjectId !== subjectId || !localSubjectName) {
    throw new Error(
      `Не удалось синхронизировать дисциплину NewStud subject_id=${subjectId} с msu_sched.dbo.Subject.`
    )
  }

  return {
    id: localSubjectId,
    name: localSubjectName,
    created: Boolean(row?.was_created)
  }
}
