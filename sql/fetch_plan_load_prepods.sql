SET NOCOUNT ON;

IF OBJECT_ID(N'dbo.PlanLoadPrepod', N'U') IS NULL
BEGIN
    SELECT
        CAST(NULL AS INT) AS comp_term_id,
        CAST(NULL AS INT) AS class_type_id,
        CAST(NULL AS INT) AS prepod_id,
        CAST(NULL AS NVARCHAR(255)) AS prepod_name
    WHERE 1 = 0;
    RETURN;
END;

SELECT
    assignment.comp_term_id,
    assignment.class_type_id,
    assignment.prepod_id,
    COALESCE(
        NULLIF(LTRIM(RTRIM(prepod.[Name])), N''),
        NULLIF(LTRIM(RTRIM(assignment.prepod_name)), N'')
    ) AS prepod_name
FROM dbo.PlanLoadPrepod AS assignment
LEFT JOIN dbo.Prepod AS prepod
    ON prepod.id = assignment.prepod_id
WHERE assignment.timetable_id = @timetable_id
  AND assignment.educ_plan_id = @educ_plan_id
  AND assignment.sub_plan_id = @sub_plan_id;
