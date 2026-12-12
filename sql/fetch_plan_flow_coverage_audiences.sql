/* Run in msu_sched. Both plan-flow loaders append the application query. */
DECLARE @timetable_id int = 2204;
DECLARE @nfirm int = 5;
DECLARE @educ_plan_id int = 866;
DECLARE @year_enter int = 2025;
DECLARE @num_term int = 1;

-- APP_QUERY_BEGIN

SELECT DISTINCT audience.id AS audience_id, subplanLink.subplan_id
INTO #PlanFlowNormativeAudiences
FROM dbo.Audience AS audience
INNER JOIN dbo.AudiencePlan AS planLink
    ON planLink.audience_id = audience.id
   AND planLink.nfirm = @nfirm
   AND planLink.plan_id = @educ_plan_id
INNER JOIN dbo.AudienceSubplan AS subplanLink
    ON subplanLink.audience_id = audience.id
   AND subplanLink.nfirm = @nfirm
WHERE audience.timetable_id = @timetable_id
  AND audience.year_enter = @year_enter
  AND audience.num_term = @num_term
  AND audience.AudienceType IN (N'group', N'subgroup')
  AND (audience.scope_type IS NULL OR audience.scope_type <> N'series')
  AND ISNULL(audience.is_active, 1) = 1;

SELECT DISTINCT link.series_id
INTO #PlanFlowCoverageSeries
FROM dbo.x_Series_PlanLoad AS link
INNER JOIN dbo.Series AS series ON series.id = link.series_id
WHERE series.timetable_id = @timetable_id
  AND link.nfirm = @nfirm
  AND link.educ_plan_id = @educ_plan_id
  AND link.year_enter = @year_enter
  AND link.num_term = @num_term;

SELECT root.audience_id
INTO #PlanFlowCoverageRoots
FROM (
    SELECT audience_id FROM #PlanFlowNormativeAudiences
    UNION
    SELECT link.audience_id
    FROM #PlanFlowCoverageSeries AS series
    INNER JOIN dbo.x_Series_PlanLoad AS link ON link.series_id = series.series_id
    WHERE link.audience_id IS NOT NULL
      AND link.nfirm = @nfirm
      AND link.educ_plan_id = @educ_plan_id
      AND link.year_enter = @year_enter
      AND link.num_term = @num_term
    UNION
    SELECT link.audience_id
    FROM #PlanFlowCoverageSeries AS series
    INNER JOIN dbo.x_Series_Audience AS link ON link.series_id = series.series_id
    UNION
    SELECT link.audience_id
    FROM #PlanFlowCoverageSeries AS series
    INNER JOIN dbo.Schedule AS lesson ON lesson.series_id = series.series_id
    INNER JOIN dbo.x_Schedule_Audience AS link ON link.schedule_id = lesson.id
    WHERE ISNULL(lesson.is_cancelled, 0) = 0
) AS root;

SELECT scope.audience_id
INTO #PlanFlowCoverageAudiences
FROM (
    SELECT audience_id FROM #PlanFlowCoverageRoots
    UNION
    SELECT part.child_audience_id
    FROM #PlanFlowCoverageRoots AS root
    INNER JOIN dbo.AudiencePart AS part ON part.parent_audience_id = root.audience_id
    UNION
    SELECT audience.parent_audience_id
    FROM #PlanFlowCoverageRoots AS root
    INNER JOIN dbo.Audience AS audience ON audience.id = root.audience_id
    WHERE audience.AudienceType = N'subgroup' AND audience.parent_audience_id IS NOT NULL
    UNION
    SELECT localGroup.id
    FROM #PlanFlowCoverageRoots AS root
    INNER JOIN dbo.Audience AS stream ON stream.id = root.audience_id AND stream.AudienceType = N'stream'
    INNER JOIN dbo.AudienceGroup AS sourceGroup ON sourceGroup.audience_id = stream.id
    INNER JOIN dbo.AudienceGroup AS binding
        ON binding.nfirm = sourceGroup.nfirm
       AND LTRIM(RTRIM(binding.group_owner)) COLLATE Latin1_General_100_BIN2
         = LTRIM(RTRIM(sourceGroup.group_owner)) COLLATE Latin1_General_100_BIN2
       AND binding.group_id = sourceGroup.group_id
    INNER JOIN dbo.Audience AS localGroup ON localGroup.id = binding.audience_id
        AND localGroup.AudienceType = N'group'
        AND localGroup.timetable_id = @timetable_id
        AND ISNULL(localGroup.is_active, 1) = 1
) AS scope;

SELECT audience.id AS audience_id, audience.AudienceType AS audience_type,
    audience.parent_audience_id, audience.scope_type, audience.subject_id, norm.subplan_id,
    COALESCE(NULLIF(LTRIM(RTRIM(audience.[Name])), N''), audience.ShortName) AS audience_name,
    sourceGroup.nfirm AS group_nfirm, sourceGroup.group_owner, sourceGroup.group_id
FROM #PlanFlowCoverageAudiences AS scope
INNER JOIN dbo.Audience AS audience ON audience.id = scope.audience_id
LEFT JOIN #PlanFlowNormativeAudiences AS norm ON norm.audience_id = audience.id
LEFT JOIN dbo.AudienceGroup AS sourceGroup ON sourceGroup.audience_id = audience.id
WHERE ISNULL(audience.is_active, 1) = 1;

SELECT part.parent_audience_id, part.child_audience_id
FROM #PlanFlowCoverageRoots AS root
INNER JOIN dbo.AudiencePart AS part ON part.parent_audience_id = root.audience_id
INNER JOIN dbo.Audience AS child ON child.id = part.child_audience_id
    AND child.AudienceType = N'group' AND ISNULL(child.is_active, 1) = 1;

DROP TABLE #PlanFlowCoverageAudiences;
DROP TABLE #PlanFlowCoverageRoots;
DROP TABLE #PlanFlowCoverageSeries;
DROP TABLE #PlanFlowNormativeAudiences;
