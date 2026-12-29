/*
  Сохранённый состав и его совместимость с выбранной компонентой нагрузки.

  Проверка выполняется по единому фактическому набору AudienceMember,
  рекурсивно раскрывая AudiencePart.
  Для ручной проверки замените параметры и XML фактическими значениями.
*/

DECLARE @faculty_id int = 5;
DECLARE @educ_plan_id int = 866;
DECLARE @year_enter int = 2023;
DECLARE @num_term int = 1;
DECLARE @allow_any_subplan bit = 0;
DECLARE @check_compatibility bit = 1;
DECLARE @draft_member_ids_xml nvarchar(max) = NULL;
DECLARE @draft_audience_id int = NULL;
DECLARE @audience_ids_xml nvarchar(max) = N'<ids><id value="158"/><id value="159"/></ids>';
DECLARE @allowed_subplan_ids_xml nvarchar(max) = N'<ids><id value="2863"/><id value="2868"/></ids>';

-- APP_QUERY_BEGIN
SET NOCOUNT ON;

DROP TABLE IF EXISTS #Compatibility;
DROP TABLE IF EXISTS #LatestStatus;
DROP TABLE IF EXISTS #CandidateStatusRows;
DROP TABLE IF EXISTS #StudentIds;
DROP TABLE IF EXISTS #AudienceStudents;
DROP TABLE IF EXISTS #ChildGroupCounts;
DROP TABLE IF EXISTS #AudienceTree;
DROP TABLE IF EXISTS #AllowedSubplans;
DROP TABLE IF EXISTS #AudienceIds;

DECLARE @validation_time datetime2(7) = SYSUTCDATETIME();
DECLARE @audience_document xml = CONVERT(xml, @audience_ids_xml);
DECLARE @subplan_document xml = CONVERT(xml, @allowed_subplan_ids_xml);
DECLARE @draft_member_document xml = CONVERT(xml, @draft_member_ids_xml);

CREATE TABLE #AudienceIds
(
  audience_id int NOT NULL PRIMARY KEY CLUSTERED
);

IF @draft_member_document IS NULL
BEGIN
  INSERT INTO #AudienceIds (audience_id)
  SELECT DISTINCT CONVERT(int, node.value('(@value)[1]', 'nvarchar(20)'))
  FROM @audience_document.nodes('/ids/id') AS payload(node);
END
ELSE
BEGIN
  INSERT INTO #AudienceIds (audience_id) VALUES (0);
END;

CREATE TABLE #AllowedSubplans
(
  subplan_id int NOT NULL PRIMARY KEY CLUSTERED
);

INSERT INTO #AllowedSubplans (subplan_id)
SELECT DISTINCT CONVERT(int, node.value('(@value)[1]', 'nvarchar(20)'))
FROM @subplan_document.nodes('/ids/id') AS payload(node);

CREATE TABLE #AudienceStudents
(
  audience_id int NOT NULL,
  student_id int NOT NULL,
  PRIMARY KEY CLUSTERED (audience_id, student_id)
);

CREATE TABLE #AudienceTree
(
  root_audience_id int NOT NULL,
  audience_id int NOT NULL,
  PRIMARY KEY CLUSTERED (root_audience_id, audience_id)
);

INSERT INTO #AudienceTree (root_audience_id, audience_id)
SELECT audience_id, audience_id FROM #AudienceIds;

IF @draft_member_document IS NOT NULL
BEGIN
  INSERT INTO #AudienceTree (root_audience_id, audience_id)
  SELECT DISTINCT 0, draft.audience_id
  FROM @audience_document.nodes('/ids/id') AS payload(node)
  CROSS APPLY (SELECT CONVERT(int, node.value('(@value)[1]', 'nvarchar(20)')) AS audience_id) AS draft
  WHERE @draft_audience_id IS NULL OR draft.audience_id <> @draft_audience_id;
END;

DECLARE @new_nodes int = 1;
WHILE @new_nodes > 0
BEGIN
  INSERT INTO #AudienceTree (root_audience_id, audience_id)
  SELECT DISTINCT tree.root_audience_id, part.child_audience_id
  FROM #AudienceTree AS tree
  INNER JOIN msu_sched.dbo.AudiencePart AS part
    ON part.parent_audience_id = tree.audience_id
  WHERE (@draft_audience_id IS NULL OR part.child_audience_id <> @draft_audience_id)
    AND NOT EXISTS
  (
    SELECT 1 FROM #AudienceTree AS visited
    WHERE visited.root_audience_id = tree.root_audience_id
      AND visited.audience_id = part.child_audience_id
  );
  SET @new_nodes = @@ROWCOUNT;
END;

SELECT tree.root_audience_id AS audience_id,
       COUNT(*) AS group_count,
       SUM(ISNULL(child.expected_count, 0)) AS expected_count
INTO #ChildGroupCounts
FROM #AudienceTree AS tree
INNER JOIN msu_sched.dbo.Audience AS child
  ON child.id = tree.audience_id
 AND child.AudienceType = N'group'
 AND ISNULL(child.is_active, 1) = 1
WHERE tree.audience_id <> tree.root_audience_id
GROUP BY tree.root_audience_id;

CREATE UNIQUE CLUSTERED INDEX IX_ChildGroupCounts ON #ChildGroupCounts(audience_id);

INSERT INTO #AudienceStudents (audience_id, student_id)
SELECT DISTINCT tree.root_audience_id, member.student_id
FROM #AudienceTree AS tree
INNER JOIN msu_sched.dbo.AudienceMember AS member
  ON member.audience_id = tree.audience_id
 AND (member.valid_from IS NULL OR member.valid_from <= @validation_time)
 AND (member.valid_to IS NULL OR member.valid_to >= @validation_time);

IF @draft_member_document IS NOT NULL
BEGIN
  INSERT INTO #AudienceStudents (audience_id, student_id)
  SELECT DISTINCT 0, draft.student_id
  FROM @draft_member_document.nodes('/ids/id') AS payload(node)
  CROSS APPLY (SELECT CONVERT(int, node.value('(@value)[1]', 'nvarchar(20)')) AS student_id) AS draft
  WHERE NOT EXISTS
  (
    SELECT 1 FROM #AudienceStudents AS student WHERE student.audience_id = 0 AND student.student_id = draft.student_id
  );
END;

SELECT roots.audience_id,
       ISNULL(children.group_count, 0) AS child_group_count,
       ISNULL(children.expected_count, 0) AS child_expected_count,
       (SELECT COUNT(*) FROM #AudienceStudents AS student WHERE student.audience_id = roots.audience_id) AS member_count,
       (SELECT COUNT(DISTINCT member.student_id)
        FROM msu_sched.dbo.AudienceMember AS member
        WHERE member.audience_id = roots.audience_id
          AND COALESCE(member.membership_type, N'manual') <> N'source_group'
          AND (member.valid_from IS NULL OR member.valid_from <= @validation_time)
          AND (member.valid_to IS NULL OR member.valid_to >= @validation_time)) AS manual_member_count
FROM #AudienceIds AS roots
LEFT JOIN #ChildGroupCounts AS children ON children.audience_id = roots.audience_id
ORDER BY roots.audience_id;

DROP TABLE #AudienceTree;

IF @check_compatibility = 0
BEGIN
  DROP TABLE #AudienceStudents;
  DROP TABLE #ChildGroupCounts;
  DROP TABLE #AllowedSubplans;
  DROP TABLE #AudienceIds;
  RETURN;
END;

CREATE TABLE #StudentIds
(
  student_id int NOT NULL PRIMARY KEY CLUSTERED
);

INSERT INTO #StudentIds (student_id)
SELECT DISTINCT student_id
FROM #AudienceStudents;

CREATE TABLE #CandidateStatusRows
(
  student_id int NOT NULL,
  status_type_id int NOT NULL,
  status_date datetime NOT NULL,
  status_id int NOT NULL
);

INSERT INTO #CandidateStatusRows
(
  student_id,
  status_type_id,
  status_date,
  status_id
)
SELECT
  statusRow.FK_Entrant,
  statusRow.FK_Status_Type,
  statusRow.Status_Date,
  statusRow.PrK_Status
FROM #StudentIds AS candidate
INNER HASH JOIN newstud.dbo.Status AS statusRow
  ON statusRow.NFirm = @faculty_id
 AND statusRow.FK_Entrant = candidate.student_id
OPTION (RECOMPILE);

CREATE CLUSTERED INDEX IX_CandidateStatusRows_Last
  ON #CandidateStatusRows (student_id, status_date DESC, status_id DESC);

CREATE TABLE #LatestStatus
(
  student_id int NOT NULL PRIMARY KEY CLUSTERED,
  status_type_id int NOT NULL
);

;WITH RankedStatus AS
(
  SELECT
    statusRow.student_id,
    statusRow.status_type_id,
    ROW_NUMBER() OVER
    (
      PARTITION BY statusRow.student_id
      ORDER BY statusRow.status_date DESC, statusRow.status_id DESC
    ) AS rn
  FROM #CandidateStatusRows AS statusRow
)
INSERT INTO #LatestStatus (student_id, status_type_id)
SELECT student_id, status_type_id
FROM RankedStatus
WHERE rn = 1;

CREATE TABLE #Compatibility
(
  audience_id int NOT NULL PRIMARY KEY CLUSTERED,
  audience_count int NOT NULL,
  unknown_plan_count int NOT NULL,
  different_plan_count int NOT NULL,
  eligible_count int NOT NULL
);

INSERT INTO #Compatibility
(
  audience_id,
  audience_count,
  unknown_plan_count,
  different_plan_count,
  eligible_count
)
SELECT
  selected.audience_id,
  COUNT(member.student_id),
  SUM(CASE WHEN member.student_id IS NOT NULL AND context.has_any_plan = 0 THEN 1 ELSE 0 END),
  SUM(CASE WHEN member.student_id IS NOT NULL AND context.has_any_plan = 1 AND context.has_current_plan = 0 THEN 1 ELSE 0 END),
  SUM(CASE WHEN member.student_id IS NOT NULL AND context.is_eligible = 1 THEN 1 ELSE 0 END)
FROM #AudienceIds AS selected
LEFT JOIN #AudienceStudents AS member
  ON member.audience_id = selected.audience_id
OUTER APPLY
(
  SELECT
    CASE WHEN EXISTS
    (
      SELECT 1
      FROM newstud.dbo.Entrant AS entrant
      INNER JOIN newstud.dbo.Group_Stud AS studentGroup
        ON studentGroup.NFirm = entrant.NFirm
       AND studentGroup.PrK_Group_Stud = entrant.FK_Group_Stud
       AND studentGroup.Owner = entrant.Owner_Group
      INNER JOIN newstud.dbo.Plan_Year_Enter AS planYear
        ON planYear.NFirm = studentGroup.NFirm
       AND planYear.PrK_Plan_Year = studentGroup.FK_Plan_Year
      WHERE entrant.NFirm = @faculty_id
        AND entrant.PrK_Entrant = member.student_id
    ) THEN 1 ELSE 0 END AS has_any_plan,
    CASE WHEN EXISTS
    (
      SELECT 1
      FROM newstud.dbo.Entrant AS entrant
      INNER JOIN newstud.dbo.Group_Stud AS studentGroup
        ON studentGroup.NFirm = entrant.NFirm
       AND studentGroup.PrK_Group_Stud = entrant.FK_Group_Stud
       AND studentGroup.Owner = entrant.Owner_Group
      INNER JOIN newstud.dbo.Plan_Year_Enter AS planYear
        ON planYear.NFirm = studentGroup.NFirm
       AND planYear.PrK_Plan_Year = studentGroup.FK_Plan_Year
      WHERE entrant.NFirm = @faculty_id
        AND entrant.PrK_Entrant = member.student_id
        AND planYear.FK_Plan = @educ_plan_id
        AND planYear.Year_Enter = @year_enter
    ) THEN 1 ELSE 0 END AS has_current_plan,
    CASE WHEN EXISTS
    (
      SELECT 1
      FROM newstud.dbo.Entrant AS entrant
      INNER JOIN newstud.dbo.Group_Stud AS studentGroup
        ON studentGroup.NFirm = entrant.NFirm
       AND studentGroup.PrK_Group_Stud = entrant.FK_Group_Stud
       AND studentGroup.Owner = entrant.Owner_Group
      INNER JOIN newstud.dbo.Plan_Year_Enter AS planYear
        ON planYear.NFirm = studentGroup.NFirm
       AND planYear.PrK_Plan_Year = studentGroup.FK_Plan_Year
      WHERE entrant.NFirm = @faculty_id
        AND entrant.PrK_Entrant = member.student_id
        AND planYear.FK_Plan = @educ_plan_id
        AND planYear.Year_Enter = @year_enter
        AND EXISTS
        (
          SELECT 1
          FROM #LatestStatus AS latestStatus
          WHERE latestStatus.student_id = entrant.PrK_Entrant
            AND latestStatus.status_type_id IN (1, 2, 3, 4, 5, 9)
        )
        AND
        (
          @allow_any_subplan = 1
          OR EXISTS
          (
            SELECT 1
            FROM #AllowedSubplans AS allowed
            INNER JOIN newstud.dbo.Sub_Plan AS subPlan
              ON subPlan.NFirm = entrant.NFirm
             AND subPlan.PrK_Sub_Plan = allowed.subplan_id
             AND subPlan.FK_Plan = @educ_plan_id
             AND ISNULL(subPlan.IsExt, 0) <> 55
            WHERE subPlan.Sub_Plan_Num = 0
               OR studentGroup.FK_Sub_Plan = allowed.subplan_id
               OR EXISTS
               (
                 SELECT 1
                 FROM newstud.dbo.Entrant_Subplan AS entrantSubplan
                 WHERE entrantSubplan.Nfirm = entrant.NFirm
                   AND entrantSubplan.FK_Entrant = entrant.PrK_Entrant
                   AND entrantSubplan.FK_Sub_Plan = allowed.subplan_id
               )
          )
        )
    ) THEN 1 ELSE 0 END AS is_eligible
) AS context
GROUP BY selected.audience_id;

SELECT
  compatibility.audience_id,
  CASE
    WHEN audience.AudienceType = N'subgroup' AND subgroupContext.is_eligible = 0 THEN 0
    WHEN compatibility.audience_count <= 0 AND plannedComposition.is_planned_composition = 1 THEN 1
    WHEN compatibility.audience_count <= 0 THEN 0
    WHEN audience.AudienceType = N'stream' AND compatibility.eligible_count > 0 THEN 1
    WHEN compatibility.unknown_plan_count > 0 THEN 0
    WHEN compatibility.different_plan_count > 0 THEN 0
    WHEN compatibility.eligible_count <> compatibility.audience_count THEN 0
    ELSE 1
  END AS is_compatible,
  CASE
    WHEN audience.AudienceType = N'subgroup' AND subgroupContext.is_eligible = 0 THEN
      CASE
        WHEN parent_group.id IS NULL THEN N'не найдена активная родительская группа'
        WHEN plannedContext.has_current_plan = 0 THEN N'другой учебный план'
        WHEN plannedContext.has_current_period = 0 THEN N'не подходит год набора или семестр'
        ELSE N'не подходит подплан'
      END
    WHEN compatibility.audience_count <= 0 AND plannedComposition.is_planned_composition = 1 THEN N'Контингент не распределён'
    WHEN compatibility.audience_count <= 0 AND audience.AudienceType = N'stream'
      AND ISNULL(children.group_count, 0) = 0 THEN N'в поток не добавлены группы'
    WHEN compatibility.audience_count <= 0 AND audience.AudienceType IN (N'group', N'stream') THEN
      CASE
        WHEN plannedContext.has_current_plan = 0 THEN N'другой учебный план'
        WHEN plannedContext.has_current_period = 0 THEN N'не подходит год набора или семестр'
        ELSE N'не подходит подплан'
      END
    WHEN compatibility.audience_count <= 0 THEN N'в составе нет участников'
    WHEN audience.AudienceType = N'stream' AND compatibility.eligible_count > 0 THEN N'поток содержит участников текущей нагрузки'
    WHEN compatibility.unknown_plan_count > 0 THEN N'не удалось определить план студента'
    WHEN compatibility.different_plan_count > 0 THEN N'другой учебный план'
    WHEN compatibility.eligible_count = 0 THEN N'не подходит подплан'
    WHEN compatibility.eligible_count <> compatibility.audience_count THEN N'часть студентов не изучает компоненту'
    ELSE N'совместим с текущей серией'
  END AS compatibility_reason
FROM #Compatibility AS compatibility
INNER JOIN msu_sched.dbo.Audience AS audience ON audience.id = compatibility.audience_id
LEFT JOIN #ChildGroupCounts AS children ON children.audience_id = audience.id
LEFT JOIN msu_sched.dbo.Audience AS parent_group
  ON audience.AudienceType = N'subgroup'
 AND parent_group.id = audience.parent_audience_id
 AND parent_group.AudienceType = N'group'
 AND parent_group.is_active = 1
 AND parent_group.faculty_id = audience.faculty_id
 AND (parent_group.timetable_id = audience.timetable_id
      OR (parent_group.timetable_id IS NULL AND audience.timetable_id IS NULL))
CROSS APPLY
(
  SELECT CASE WHEN parent_group.id IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM msu_sched.dbo.AudiencePlan WHERE audience_id = audience.id)
    AND NOT EXISTS (SELECT 1 FROM msu_sched.dbo.AudienceSubplan WHERE audience_id = audience.id)
    AND NOT EXISTS (SELECT 1 FROM msu_sched.dbo.AudienceGroup WHERE audience_id = audience.id)
    THEN parent_group.id ELSE audience.id END AS audience_id
) AS studyContext
OUTER APPLY
(
  SELECT
    CASE WHEN audience.faculty_id = @faculty_id AND EXISTS
    (
      SELECT 1
      FROM msu_sched.dbo.AudiencePlan AS planLink
      WHERE planLink.audience_id = studyContext.audience_id
        AND planLink.nfirm = @faculty_id
        AND planLink.plan_id = @educ_plan_id
    ) THEN 1 ELSE 0 END AS has_current_plan,
    CASE WHEN audience.year_enter = @year_enter AND audience.num_term = @num_term
      THEN 1 ELSE 0 END AS has_current_period,
    CASE WHEN
    (
      (@allow_any_subplan = 1
       AND (audience.AudienceType <> N'subgroup' OR NOT EXISTS (SELECT 1 FROM #AllowedSubplans))
       AND EXISTS
      (
        SELECT 1
        FROM msu_sched.dbo.AudienceSubplan AS subplanLink
        INNER JOIN newstud.dbo.Sub_Plan AS subPlan
          ON subPlan.NFirm = subplanLink.nfirm
         AND subPlan.PrK_Sub_Plan = subplanLink.subplan_id
         AND subPlan.FK_Plan = @educ_plan_id
         AND ISNULL(subPlan.IsExt, 0) <> 55
        WHERE subplanLink.audience_id = studyContext.audience_id
          AND subplanLink.nfirm = @faculty_id
          AND (studyContext.audience_id = audience.id OR subPlan.Sub_Plan_Num = 0)
      ))
      OR EXISTS
      (
        SELECT 1
        FROM msu_sched.dbo.AudienceSubplan AS subplanLink
        INNER JOIN #AllowedSubplans AS allowed
          ON allowed.subplan_id = subplanLink.subplan_id
        LEFT JOIN newstud.dbo.Sub_Plan AS subPlan
          ON subPlan.NFirm = subplanLink.nfirm AND subPlan.PrK_Sub_Plan = subplanLink.subplan_id
        WHERE subplanLink.audience_id = studyContext.audience_id
          AND subplanLink.nfirm = @faculty_id
          AND (studyContext.audience_id = audience.id
               OR (subPlan.FK_Plan = @educ_plan_id AND subPlan.Sub_Plan_Num = 0))
      )
    ) THEN 1 ELSE 0 END AS has_allowed_subplan
) AS plannedContext
CROSS APPLY
(
  SELECT CASE WHEN parent_group.id IS NOT NULL
    AND plannedContext.has_current_plan = 1
    AND plannedContext.has_current_period = 1
    AND plannedContext.has_allowed_subplan = 1
    THEN 1 ELSE 0 END AS is_eligible
) AS subgroupContext
OUTER APPLY
(
  SELECT CASE WHEN plannedContext.has_current_plan = 1
    AND plannedContext.has_current_period = 1
    AND plannedContext.has_allowed_subplan = 1
    AND (audience.AudienceType = N'group'
      OR (audience.AudienceType = N'subgroup' AND subgroupContext.is_eligible = 1 AND audience.expected_count > 0)
      OR (audience.AudienceType = N'stream' AND ISNULL(children.group_count, 0) > 0))
    THEN 1 ELSE 0 END AS is_planned_composition
) AS plannedComposition
ORDER BY compatibility.audience_id
OPTION (RECOMPILE);

DROP TABLE IF EXISTS #Compatibility;
DROP TABLE IF EXISTS #LatestStatus;
DROP TABLE IF EXISTS #CandidateStatusRows;
DROP TABLE IF EXISTS #StudentIds;
DROP TABLE IF EXISTS #AudienceStudents;
DROP TABLE IF EXISTS #ChildGroupCounts;
DROP TABLE IF EXISTS #AllowedSubplans;
DROP TABLE IF EXISTS #AudienceIds;
