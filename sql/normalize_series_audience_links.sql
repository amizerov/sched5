SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRANSACTION;

UPDATE planLoadLink
SET audience_id = audience.parent_audience_id,
    updated_at = SYSDATETIME()
FROM msu_sched.dbo.x_Series_PlanLoad AS planLoadLink
INNER JOIN msu_sched.dbo.Audience AS audience
    ON audience.id = planLoadLink.audience_id
WHERE audience.parent_audience_id IS NOT NULL
  AND audience.parent_audience_id <> planLoadLink.audience_id;

SELECT DISTINCT link.series_id
INTO #PlanLoadSeries
FROM msu_sched.dbo.x_Series_PlanLoad AS link
WHERE link.audience_id IS NOT NULL;

DELETE audienceCheck
FROM msu_sched.dbo.SeriesAudienceCheck AS audienceCheck
INNER JOIN #PlanLoadSeries AS target ON target.series_id = audienceCheck.series_id;

DELETE seriesAudience
FROM msu_sched.dbo.x_Series_Audience AS seriesAudience
INNER JOIN #PlanLoadSeries AS target ON target.series_id = seriesAudience.series_id;

;WITH CanonicalAudiences AS
(
    SELECT DISTINCT
        link.series_id,
        COALESCE(audience.parent_audience_id, link.audience_id) AS audience_id
    FROM msu_sched.dbo.x_Series_PlanLoad AS link
    INNER JOIN #PlanLoadSeries AS target ON target.series_id = link.series_id
    INNER JOIN msu_sched.dbo.Audience AS audience ON audience.id = link.audience_id
),
OrderedAudiences AS
(
    SELECT
        series_id,
        audience_id,
        ROW_NUMBER() OVER (PARTITION BY series_id ORDER BY audience_id) AS audience_order
    FROM CanonicalAudiences
)
INSERT INTO msu_sched.dbo.x_Series_Audience (series_id, audience_id, role_type)
SELECT
    series_id,
    audience_id,
    CASE WHEN audience_order = 1 THEN N'primary' ELSE N'secondary' END
FROM OrderedAudiences;

DELETE technicalAudience
FROM msu_sched.dbo.Audience AS technicalAudience
WHERE technicalAudience.source_system = N'plan_load_split'
  AND NOT EXISTS
  (
      SELECT 1
      FROM msu_sched.dbo.x_Series_PlanLoad AS planLoadLink
      WHERE planLoadLink.audience_id = technicalAudience.id
  )
  AND NOT EXISTS
  (
      SELECT 1
      FROM msu_sched.dbo.x_Series_Audience AS seriesAudience
      WHERE seriesAudience.audience_id = technicalAudience.id
  )
  AND NOT EXISTS
  (
      SELECT 1
      FROM msu_sched.dbo.AudiencePart AS part
      WHERE part.parent_audience_id = technicalAudience.id
         OR part.child_audience_id = technicalAudience.id
  );

COMMIT TRANSACTION;
