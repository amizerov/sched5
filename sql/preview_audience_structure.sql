/*
  Предварительная структура создаваемого состава слушателей.
  Запрос выполняется из базы newstud и читает связи расписания из msu_sched.
  Списки ID передаются XML-параметрами для совместимости со старым SQL Server.
*/

DECLARE @nfirm int = @p_nfirm;
DECLARE @timetable_id int = @p_timetable_id;
DECLARE @educ_plan_id int = @p_educ_plan_id;
DECLARE @exclude_audience_id int = @p_exclude_audience_id;
DECLARE @member_ids xml = @p_member_ids_xml;
DECLARE @part_audience_ids xml = @p_part_audience_ids_xml;

CREATE TABLE #SelectedStudents
(
    student_id int NOT NULL PRIMARY KEY
);

INSERT INTO #SelectedStudents (student_id)
SELECT DISTINCT node.value('.', 'int')
FROM @member_ids.nodes('/ids/id') AS source(node)
WHERE node.value('.', 'int') > 0;

CREATE TABLE #AudienceTree
(
    audience_id int NOT NULL PRIMARY KEY,
    processed bit NOT NULL DEFAULT (0)
);

INSERT INTO #AudienceTree (audience_id)
SELECT DISTINCT node.value('.', 'int')
FROM @part_audience_ids.nodes('/ids/id') AS source(node)
WHERE node.value('.', 'int') > 0;

WHILE EXISTS (SELECT 1 FROM #AudienceTree WHERE processed = 0)
BEGIN
    DECLARE @part_id int;
    SELECT TOP (1) @part_id = audience_id
    FROM #AudienceTree
    WHERE processed = 0
    ORDER BY audience_id;

    UPDATE #AudienceTree SET processed = 1 WHERE audience_id = @part_id;

    INSERT INTO #AudienceTree (audience_id)
    SELECT part.child_audience_id
    FROM msu_sched.dbo.AudiencePart AS part
    WHERE part.parent_audience_id = @part_id
      AND NOT EXISTS
      (
          SELECT 1
          FROM #AudienceTree AS existing
          WHERE existing.audience_id = part.child_audience_id
      );
END;

INSERT INTO #SelectedStudents (student_id)
SELECT DISTINCT member.student_id
FROM msu_sched.dbo.AudienceMember AS member
INNER JOIN #AudienceTree AS tree
    ON tree.audience_id = member.audience_id
WHERE NOT EXISTS
(
    SELECT 1
    FROM #SelectedStudents AS existing
    WHERE existing.student_id = member.student_id
);

CREATE TABLE #StudentPlanKeys
(
    nfirm int NOT NULL,
    plan_id int NOT NULL,
    PRIMARY KEY (nfirm, plan_id)
);

INSERT INTO #StudentPlanKeys (nfirm, plan_id)
SELECT DISTINCT entrant.NFirm, planYear.FK_Plan
FROM #SelectedStudents AS selected
INNER JOIN dbo.Entrant AS entrant
    ON entrant.NFirm = @nfirm
   AND entrant.PrK_Entrant = selected.student_id
INNER JOIN dbo.Group_Stud AS studentGroup
    ON studentGroup.Nfirm = entrant.NFirm
   AND studentGroup.PrK_Group_Stud = entrant.FK_Group_Stud
   AND studentGroup.Owner = entrant.Owner_Group
INNER JOIN dbo.Plan_Year_Enter AS planYear
    ON planYear.NFirm = studentGroup.Nfirm
   AND planYear.PrK_Plan_Year = studentGroup.FK_Plan_Year;

INSERT INTO #StudentPlanKeys (nfirm, plan_id)
SELECT DISTINCT entrantSubplan.Nfirm, subplan.FK_Plan
FROM #SelectedStudents AS selected
INNER JOIN dbo.Entrant_Subplan AS entrantSubplan
    ON entrantSubplan.Nfirm = @nfirm
   AND entrantSubplan.FK_Entrant = selected.student_id
INNER JOIN dbo.Sub_Plan AS subplan
    ON subplan.NFirm = entrantSubplan.Nfirm
   AND subplan.PrK_Sub_Plan = entrantSubplan.FK_Sub_Plan
WHERE NOT EXISTS
(
    SELECT 1
    FROM #StudentPlanKeys AS existing
    WHERE existing.nfirm = entrantSubplan.Nfirm
      AND existing.plan_id = subplan.FK_Plan
);

CREATE TABLE #RelevantPlans
(
    nfirm int NOT NULL,
    plan_id int NOT NULL,
    PRIMARY KEY (nfirm, plan_id)
);

INSERT INTO #RelevantPlans (nfirm, plan_id)
VALUES (@nfirm, @educ_plan_id);

INSERT INTO #RelevantPlans (nfirm, plan_id)
SELECT studentPlan.nfirm, studentPlan.plan_id
FROM #StudentPlanKeys AS studentPlan
WHERE NOT EXISTS
(
    SELECT 1
    FROM #RelevantPlans AS existing
    WHERE existing.nfirm = studentPlan.nfirm
      AND existing.plan_id = studentPlan.plan_id
);

CREATE TABLE #PlanLevelCandidates
(
    nfirm int NOT NULL,
    plan_id int NOT NULL,
    education_level_id int NULL
);

INSERT INTO #PlanLevelCandidates (nfirm, plan_id, education_level_id)
SELECT
    relevant.nfirm,
    relevant.plan_id,
    CASE
        WHEN eplan.FK_Type IN (1, 3)
         AND spec.FK_Type_Spec = 1 THEN 1
        WHEN eplan.FK_Type IN (1, 3)
         AND spec.FK_Type_Spec = 2 THEN 2
        WHEN eplan.FK_Type = 2
         AND spec.FK_Type_Spec = 2 THEN 3
        ELSE NULL
    END
FROM #RelevantPlans AS relevant
INNER JOIN dbo.Educ_Plan AS eplan
    ON eplan.Nfirm = relevant.nfirm
   AND eplan.PrK_Plan = relevant.plan_id
LEFT JOIN dbo.Sub_Plan AS mainSubplan
    ON mainSubplan.NFirm = eplan.Nfirm
   AND mainSubplan.FK_Plan = eplan.PrK_Plan
   AND mainSubplan.Sub_Plan_Num = 0
LEFT JOIN dbo.Sub_Plan_Spec AS subplanSpecialty
    ON subplanSpecialty.NFirm = mainSubplan.NFirm
   AND subplanSpecialty.FK_Sub_Plan = mainSubplan.PrK_Sub_Plan
LEFT JOIN dbo.Spec AS spec
    ON spec.PrK_Spec = subplanSpecialty.FK_Spec;

CREATE TABLE #ResolvedPlanLevels
(
    nfirm int NOT NULL,
    plan_id int NOT NULL,
    education_level_id int NULL,
    PRIMARY KEY (nfirm, plan_id)
);

INSERT INTO #ResolvedPlanLevels (nfirm, plan_id, education_level_id)
SELECT
    candidate.nfirm,
    candidate.plan_id,
    CASE
        WHEN COUNT(*) = COUNT(candidate.education_level_id)
         AND COUNT(DISTINCT candidate.education_level_id) = 1
            THEN MAX(candidate.education_level_id)
        ELSE NULL
    END
FROM #PlanLevelCandidates AS candidate
GROUP BY candidate.nfirm, candidate.plan_id;

CREATE TABLE #CanonicalPlans
(
    nfirm int NOT NULL,
    plan_id int NOT NULL,
    plan_name nvarchar(500) NULL,
    form_id int NULL,
    form_name nvarchar(200) NULL,
    level_id int NULL,
    level_name nvarchar(200) NULL,
    PRIMARY KEY (nfirm, plan_id)
);

INSERT INTO #CanonicalPlans
(
    nfirm, plan_id, plan_name, form_id, form_name, level_id, level_name
)
SELECT
    relevant.nfirm,
    relevant.plan_id,
    eplan.Name_Plan,
    eplan.Fk_Form_Educ,
    COALESCE(scheduleForm.[name], sourceForm.Name_Form_Educ),
    resolvedLevel.education_level_id,
    scheduleLevel.[name]
FROM #RelevantPlans AS relevant
INNER JOIN dbo.Educ_Plan AS eplan
    ON eplan.Nfirm = relevant.nfirm
   AND eplan.PrK_Plan = relevant.plan_id
LEFT JOIN dbo.Form_Education AS sourceForm
    ON sourceForm.PrK_Form_Educ = eplan.Fk_Form_Educ
LEFT JOIN msu_sched.dbo.Educ_Form AS scheduleForm
    ON scheduleForm.id = eplan.Fk_Form_Educ
LEFT JOIN #ResolvedPlanLevels AS resolvedLevel
    ON resolvedLevel.nfirm = relevant.nfirm
   AND resolvedLevel.plan_id = relevant.plan_id
LEFT JOIN msu_sched.dbo.Educ_Level AS scheduleLevel
    ON scheduleLevel.id = resolvedLevel.education_level_id;

CREATE TABLE #StudentPlans
(
    nfirm int NOT NULL,
    plan_id int NOT NULL,
    plan_name nvarchar(500) NULL,
    form_id int NULL,
    form_name nvarchar(200) NULL,
    level_id int NULL,
    level_name nvarchar(200) NULL,
    PRIMARY KEY (nfirm, plan_id)
);

INSERT INTO #StudentPlans
(
    nfirm, plan_id, plan_name, form_id, form_name, level_id, level_name
)
SELECT
    canonical.nfirm,
    canonical.plan_id,
    canonical.plan_name,
    canonical.form_id,
    canonical.form_name,
    canonical.level_id,
    canonical.level_name
FROM #CanonicalPlans AS canonical
INNER JOIN #StudentPlanKeys AS studentPlan
    ON studentPlan.nfirm = canonical.nfirm
   AND studentPlan.plan_id = canonical.plan_id;

CREATE TABLE #StudentSubplans
(
    nfirm int NOT NULL,
    subplan_id int NOT NULL,
    subplan_name nvarchar(500) NULL,
    subplan_num int NULL,
    plan_id int NOT NULL,
    plan_name nvarchar(500) NULL,
    PRIMARY KEY (nfirm, subplan_id)
);

INSERT INTO #StudentSubplans (nfirm, subplan_id, subplan_name, subplan_num, plan_id, plan_name)
SELECT DISTINCT
    entrant.NFirm,
    subplan.PrK_Sub_Plan,
    subplan.Sub_Plan_Name,
    subplan.Sub_Plan_Num,
    subplan.FK_Plan,
    eplan.Name_Plan
FROM #SelectedStudents AS selected
INNER JOIN dbo.Entrant AS entrant
    ON entrant.NFirm = @nfirm
   AND entrant.PrK_Entrant = selected.student_id
INNER JOIN dbo.Group_Stud AS studentGroup
    ON studentGroup.Nfirm = entrant.NFirm
   AND studentGroup.PrK_Group_Stud = entrant.FK_Group_Stud
   AND studentGroup.Owner = entrant.Owner_Group
INNER JOIN dbo.Sub_Plan AS subplan
    ON subplan.NFirm = studentGroup.Nfirm
   AND subplan.PrK_Sub_Plan = studentGroup.FK_Sub_Plan
INNER JOIN dbo.Educ_Plan AS eplan
    ON eplan.Nfirm = subplan.NFirm
   AND eplan.PrK_Plan = subplan.FK_Plan;

INSERT INTO #StudentSubplans (nfirm, subplan_id, subplan_name, subplan_num, plan_id, plan_name)
SELECT DISTINCT
    entrantSubplan.Nfirm,
    subplan.PrK_Sub_Plan,
    subplan.Sub_Plan_Name,
    subplan.Sub_Plan_Num,
    subplan.FK_Plan,
    eplan.Name_Plan
FROM #SelectedStudents AS selected
INNER JOIN dbo.Entrant_Subplan AS entrantSubplan
    ON entrantSubplan.Nfirm = @nfirm
   AND entrantSubplan.FK_Entrant = selected.student_id
INNER JOIN dbo.Sub_Plan AS subplan
    ON subplan.NFirm = entrantSubplan.Nfirm
   AND subplan.PrK_Sub_Plan = entrantSubplan.FK_Sub_Plan
INNER JOIN dbo.Educ_Plan AS eplan
    ON eplan.Nfirm = subplan.NFirm
   AND eplan.PrK_Plan = subplan.FK_Plan
WHERE NOT EXISTS
(
    SELECT 1
    FROM #StudentSubplans AS existing
    WHERE existing.nfirm = entrantSubplan.Nfirm
      AND existing.subplan_id = entrantSubplan.FK_Sub_Plan
);

/* Основной подплан является обязательной связью каждого найденного плана. */
INSERT INTO #StudentSubplans
(
    nfirm,
    subplan_id,
    subplan_name,
    subplan_num,
    plan_id,
    plan_name
)
SELECT DISTINCT
    studentPlan.nfirm,
    mainSubplan.PrK_Sub_Plan,
    mainSubplan.Sub_Plan_Name,
    mainSubplan.Sub_Plan_Num,
    studentPlan.plan_id,
    studentPlan.plan_name
FROM #StudentPlans AS studentPlan
INNER JOIN dbo.Sub_Plan AS mainSubplan
    ON mainSubplan.NFirm = studentPlan.nfirm
   AND mainSubplan.FK_Plan = studentPlan.plan_id
   AND mainSubplan.Sub_Plan_Num = 0
WHERE NOT EXISTS
(
    SELECT 1
    FROM #StudentSubplans AS existing
    WHERE existing.nfirm = studentPlan.nfirm
      AND existing.subplan_id = mainSubplan.PrK_Sub_Plan
);

/* 1. Канонический контекст текущего учебного плана, без AudienceSubplan. */
SELECT
    canonical.nfirm,
    canonical.plan_id,
    canonical.plan_name,
    canonical.form_id,
    canonical.form_name,
    canonical.level_id,
    canonical.level_name
FROM #CanonicalPlans AS canonical
WHERE canonical.nfirm = @nfirm
  AND canonical.plan_id = @educ_plan_id;

/* 2. Уникальные пары (nfirm, plan_id). */
SELECT * FROM #StudentPlans ORDER BY plan_name, plan_id;

/* 3. Уникальные пары (nfirm, subplan_id). */
SELECT * FROM #StudentSubplans ORDER BY plan_name, subplan_name, subplan_id;

/* 4. Серии текущего расписания с количеством общих студентов. */
;WITH SeriesAudienceTree AS
(
    SELECT link.series_id, link.audience_id
    FROM msu_sched.dbo.x_Series_Audience AS link
    INNER JOIN msu_sched.dbo.Series AS series
        ON series.id = link.series_id
       AND series.timetable_id = @timetable_id

    UNION ALL

    SELECT tree.series_id, part.child_audience_id
    FROM SeriesAudienceTree AS tree
    INNER JOIN msu_sched.dbo.AudiencePart AS part
        ON part.parent_audience_id = tree.audience_id
)
SELECT
    series.id AS series_id,
    series.Name AS series_name,
    COUNT(DISTINCT selected.student_id) AS common_student_count
FROM SeriesAudienceTree AS tree
INNER JOIN msu_sched.dbo.Series AS series
    ON series.id = tree.series_id
INNER JOIN msu_sched.dbo.AudienceMember AS member
    ON member.audience_id = tree.audience_id
INNER JOIN #SelectedStudents AS selected
    ON selected.student_id = member.student_id
GROUP BY series.id, series.Name
ORDER BY series.Name, series.id
OPTION (MAXRECURSION 50);

/* 5. Фактическое число участников с учётом вложенных составов. */
SELECT COUNT(*) AS member_count FROM #SelectedStudents;

/* 6. Существующие составы текущего расписания с общими студентами. */
;WITH ExistingAudienceTree AS
(
    SELECT audience.id AS root_audience_id, audience.id AS audience_id
    FROM msu_sched.dbo.Audience AS audience
    WHERE (@exclude_audience_id IS NULL OR audience.id <> @exclude_audience_id)
      AND EXISTS
      (
          SELECT 1
          FROM msu_sched.dbo.x_Series_Audience AS link
          INNER JOIN msu_sched.dbo.Series AS series
              ON series.id = link.series_id
             AND series.timetable_id = @timetable_id
          WHERE link.audience_id = audience.id
      )

    UNION ALL

    SELECT tree.root_audience_id, part.child_audience_id
    FROM ExistingAudienceTree AS tree
    INNER JOIN msu_sched.dbo.AudiencePart AS part
        ON part.parent_audience_id = tree.audience_id
),
ExistingMembers AS
(
    SELECT DISTINCT tree.root_audience_id, member.student_id
    FROM ExistingAudienceTree AS tree
    INNER JOIN msu_sched.dbo.AudienceMember AS member
        ON member.audience_id = tree.audience_id
)
SELECT
    audience.id AS audience_id,
    audience.Name AS audience_name,
    audience.AudienceType AS audience_type,
    audience.is_active,
    COUNT(DISTINCT selected.student_id) AS common_student_count,
    (
        SELECT COUNT(*)
        FROM ExistingMembers AS totalMembers
        WHERE totalMembers.root_audience_id = audience.id
    ) AS other_member_count
FROM msu_sched.dbo.Audience AS audience
INNER JOIN ExistingMembers AS allMembers
    ON allMembers.root_audience_id = audience.id
INNER JOIN #SelectedStudents AS selected
    ON selected.student_id = allMembers.student_id
WHERE (@exclude_audience_id IS NULL OR audience.id <> @exclude_audience_id)
GROUP BY audience.id, audience.Name, audience.AudienceType, audience.is_active
ORDER BY audience.Name, audience.id
OPTION (MAXRECURSION 50);
