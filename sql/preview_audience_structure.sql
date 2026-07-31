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
SELECT DISTINCT
    entrant.NFirm,
    eplan.PrK_Plan,
    eplan.Name_Plan,
    eplan.Fk_Form_Educ,
    COALESCE(scheduleForm.[name], sourceForm.Name_Form_Educ),
    scheduleLevel.id,
    scheduleLevel.[name]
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
   AND planYear.PrK_Plan_Year = studentGroup.FK_Plan_Year
INNER JOIN dbo.Educ_Plan AS eplan
    ON eplan.Nfirm = planYear.NFirm
   AND eplan.PrK_Plan = planYear.FK_Plan
LEFT JOIN dbo.Form_Education AS sourceForm
    ON sourceForm.PrK_Form_Educ = eplan.Fk_Form_Educ
LEFT JOIN msu_sched.dbo.Educ_Form AS scheduleForm
    ON scheduleForm.id = eplan.Fk_Form_Educ
LEFT JOIN msu_sched.dbo.Educ_Level AS scheduleLevel
    ON scheduleLevel.code_1c = eplan.FK_Type;

INSERT INTO #StudentPlans
(
    nfirm, plan_id, plan_name, form_id, form_name, level_id, level_name
)
SELECT DISTINCT
    entrantSubplan.Nfirm,
    eplan.PrK_Plan,
    eplan.Name_Plan,
    eplan.Fk_Form_Educ,
    COALESCE(scheduleForm.[name], sourceForm.Name_Form_Educ),
    scheduleLevel.id,
    scheduleLevel.[name]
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
LEFT JOIN dbo.Form_Education AS sourceForm
    ON sourceForm.PrK_Form_Educ = eplan.Fk_Form_Educ
LEFT JOIN msu_sched.dbo.Educ_Form AS scheduleForm
    ON scheduleForm.id = eplan.Fk_Form_Educ
LEFT JOIN msu_sched.dbo.Educ_Level AS scheduleLevel
    ON scheduleLevel.code_1c = eplan.FK_Type
WHERE NOT EXISTS
(
    SELECT 1
    FROM #StudentPlans AS existing
    WHERE existing.nfirm = entrantSubplan.Nfirm
      AND existing.plan_id = eplan.PrK_Plan
);

CREATE TABLE #StudentSubplans
(
    nfirm int NOT NULL,
    subplan_id int NOT NULL,
    subplan_name nvarchar(500) NULL,
    plan_id int NOT NULL,
    plan_name nvarchar(500) NULL,
    PRIMARY KEY (nfirm, subplan_id)
);

INSERT INTO #StudentSubplans (nfirm, subplan_id, subplan_name, plan_id, plan_name)
SELECT DISTINCT
    entrant.NFirm,
    subplan.PrK_Sub_Plan,
    subplan.Sub_Plan_Name,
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

INSERT INTO #StudentSubplans (nfirm, subplan_id, subplan_name, plan_id, plan_name)
SELECT DISTINCT
    entrantSubplan.Nfirm,
    subplan.PrK_Sub_Plan,
    subplan.Sub_Plan_Name,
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

/* 1. Канонический контекст текущего учебного плана, без AudienceSubplan. */
SELECT
    eplan.Nfirm AS nfirm,
    eplan.PrK_Plan AS plan_id,
    eplan.Name_Plan AS plan_name,
    eplan.Fk_Form_Educ AS form_id,
    COALESCE(scheduleForm.[name], sourceForm.Name_Form_Educ) AS form_name,
    scheduleLevel.id AS level_id,
    scheduleLevel.[name] AS level_name
FROM dbo.Educ_Plan AS eplan
LEFT JOIN dbo.Form_Education AS sourceForm
    ON sourceForm.PrK_Form_Educ = eplan.Fk_Form_Educ
LEFT JOIN msu_sched.dbo.Educ_Form AS scheduleForm
    ON scheduleForm.id = eplan.Fk_Form_Educ
LEFT JOIN msu_sched.dbo.Educ_Level AS scheduleLevel
    ON scheduleLevel.code_1c = eplan.FK_Type
WHERE eplan.Nfirm = @nfirm
  AND eplan.PrK_Plan = @educ_plan_id;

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
