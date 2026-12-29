/*
  Проверка назначений «плановая нагрузка -> состав слушателей».

  Запрос выполняется из базы NewStud и читает составы из msu_sched.
  Для ручного запуска замените значения в XML на фактические данные серии.
  Можно передать несколько элементов <load /> с rowNumber от 0 и далее.
*/

DECLARE @educ_plan_id int = 866;
DECLARE @plan_loads_xml nvarchar(max) = N'
<loads>
  <load
    rowNumber="0"
    nfirm="5"
    subPlanId="0"
    compTermId="0"
    yearEnter="2023"
    numTerm="1"
    audienceId="0"
  />
</loads>';

-- APP_QUERY_BEGIN
SET NOCOUNT ON;

/*
  Очистка нужна на случай повторного вызова валидатора в том же соединении:
  локальные временные таблицы живут до конца SQL-сессии, если предыдущий batch
  завершился ошибкой до явного DROP.
*/
DROP TABLE IF EXISTS #InvalidStudentIds;
DROP TABLE IF EXISTS #InvalidCounts;
DROP TABLE IF EXISTS #InvalidStudents;
DROP TABLE IF EXISTS #AudienceTargetStudents;
DROP TABLE IF EXISTS #IntersectionCounts;
DROP TABLE IF EXISTS #AudienceCounts;
DROP TABLE IF EXISTS #AudienceStudents;
DROP TABLE IF EXISTS #AudienceTree;
DROP TABLE IF EXISTS #AudienceIds;
DROP TABLE IF EXISTS #TargetCounts;
DROP TABLE IF EXISTS #TargetStudents;
DROP TABLE IF EXISTS #LatestStatus;
DROP TABLE IF EXISTS #CandidateStatusRows;
DROP TABLE IF EXISTS #CandidateEntrants;
DROP TABLE IF EXISTS #CandidateStudents;
DROP TABLE IF EXISTS #TargetScopes;
DROP TABLE IF EXISTS #Incoming;

DECLARE @document xml = CONVERT(xml, @plan_loads_xml);
DECLARE @validation_time datetime2(7) = SYSUTCDATETIME();

CREATE TABLE #Incoming
(
  row_number int NOT NULL,
  nfirm int NOT NULL,
  sub_plan_id int NOT NULL,
  comp_term_id int NOT NULL,
  year_enter int NOT NULL,
  num_term int NOT NULL,
  audience_id int NOT NULL,
  PRIMARY KEY CLUSTERED (row_number)
);

INSERT INTO #Incoming
(
  row_number,
  nfirm,
  sub_plan_id,
  comp_term_id,
  year_enter,
  num_term,
  audience_id
)
SELECT
  CONVERT(int, node.value('(@rowNumber)[1]', 'nvarchar(20)')),
  CONVERT(int, node.value('(@nfirm)[1]', 'nvarchar(20)')),
  CONVERT(int, node.value('(@subPlanId)[1]', 'nvarchar(20)')),
  CONVERT(int, node.value('(@compTermId)[1]', 'nvarchar(20)')),
  CONVERT(int, node.value('(@yearEnter)[1]', 'nvarchar(20)')),
  CONVERT(int, node.value('(@numTerm)[1]', 'nvarchar(20)')),
  CONVERT(int, node.value('(@audienceId)[1]', 'nvarchar(20)'))
FROM @document.nodes('/loads/load') AS payload(node);

CREATE NONCLUSTERED INDEX IX_Incoming_Audience
  ON #Incoming (audience_id, row_number)
  INCLUDE (nfirm, sub_plan_id, comp_term_id, year_enter, num_term);

CREATE NONCLUSTERED INDEX IX_Incoming_TargetScope
  ON #Incoming (nfirm, sub_plan_id, year_enter, row_number)
  INCLUDE (audience_id, comp_term_id);

/*
  Одинаковая плановая нагрузка может быть развёрнута на несколько составов.
  Для поиска студентов достаточно уникального набора
  (факультет, подплан, год поступления), а не каждой строки назначения.
*/
CREATE TABLE #TargetScopes
(
  nfirm int NOT NULL,
  sub_plan_id int NOT NULL,
  year_enter int NOT NULL,
  PRIMARY KEY CLUSTERED
  (
    nfirm,
    sub_plan_id,
    year_enter
  )
);

INSERT INTO #TargetScopes (nfirm, sub_plan_id, year_enter)
SELECT DISTINCT nfirm, sub_plan_id, year_enter
FROM #Incoming;

/*
  Сначала отбираются только студенты нужного плана, года и подплана.
  Таблица Status на этом этапе вообще не участвует.
*/
CREATE TABLE #CandidateStudents
(
  nfirm int NOT NULL,
  sub_plan_id int NOT NULL,
  year_enter int NOT NULL,
  student_id int NOT NULL,
  PRIMARY KEY CLUSTERED
  (
    nfirm,
    sub_plan_id,
    year_enter,
    student_id
  )
);

INSERT INTO #CandidateStudents
(
  nfirm,
  sub_plan_id,
  year_enter,
  student_id
)
SELECT DISTINCT
  scope.nfirm,
  scope.sub_plan_id,
  scope.year_enter,
  entrant.PrK_Entrant
FROM #TargetScopes AS scope
INNER JOIN newstud.dbo.Sub_Plan AS subPlan
  ON subPlan.NFirm = scope.nfirm
 AND subPlan.PrK_Sub_Plan = scope.sub_plan_id
 AND subPlan.FK_Plan = @educ_plan_id
 AND ISNULL(subPlan.IsExt, 0) <> 55
INNER JOIN newstud.dbo.Plan_Year_Enter AS planYear
  ON planYear.NFirm = scope.nfirm
 AND planYear.FK_Plan = @educ_plan_id
 AND planYear.Year_Enter = scope.year_enter
INNER JOIN newstud.dbo.Group_Stud AS studentGroup
  ON studentGroup.NFirm = planYear.NFirm
 AND studentGroup.FK_Plan_Year = planYear.PrK_Plan_Year
INNER JOIN newstud.dbo.Entrant AS entrant
  ON entrant.NFirm = studentGroup.NFirm
 AND entrant.FK_Group_Stud = studentGroup.PrK_Group_Stud
 AND entrant.Owner_Group = studentGroup.Owner
WHERE subPlan.Sub_Plan_Num = 0
   OR studentGroup.FK_Sub_Plan = scope.sub_plan_id
   OR EXISTS
   (
     SELECT 1
     FROM newstud.dbo.Entrant_Subplan AS entrantSubPlan
     WHERE entrantSubPlan.Nfirm = scope.nfirm
       AND entrantSubPlan.FK_Entrant = entrant.PrK_Entrant
       AND entrantSubPlan.FK_Sub_Plan = scope.sub_plan_id
   )
OPTION (RECOMPILE);

/*
  Один студент может входить в несколько выбранных подпланов. Для Status он
  должен проверяться только один раз.
*/
CREATE TABLE #CandidateEntrants
(
  nfirm int NOT NULL,
  student_id int NOT NULL,
  PRIMARY KEY CLUSTERED (nfirm, student_id)
);

INSERT INTO #CandidateEntrants (nfirm, student_id)
SELECT DISTINCT nfirm, student_id
FROM #CandidateStudents;

/*
  Критическое исправление: Status соединяется только с уже найденными
  кандидатами. Старая версия размножала всю Status на каждую строку #Incoming.
  HASH JOIN гарантирует один проход по Status даже при отсутствии полезного
  индекса в legacy-базе.
*/
CREATE TABLE #CandidateStatusRows
(
  nfirm int NOT NULL,
  student_id int NOT NULL,
  status_type_id int NOT NULL,
  status_date datetime NOT NULL,
  status_id int NOT NULL
);

INSERT INTO #CandidateStatusRows
(
  nfirm,
  student_id,
  status_type_id,
  status_date,
  status_id
)
SELECT
  statusRow.NFirm,
  statusRow.FK_Entrant,
  statusRow.FK_Status_Type,
  statusRow.Status_Date,
  statusRow.PrK_Status
FROM #CandidateEntrants AS candidate
INNER HASH JOIN newstud.dbo.Status AS statusRow
  ON statusRow.NFirm = candidate.nfirm
 AND statusRow.FK_Entrant = candidate.student_id
OPTION (RECOMPILE);

CREATE CLUSTERED INDEX IX_CandidateStatusRows_Last
  ON #CandidateStatusRows
  (
    nfirm,
    student_id,
    status_date DESC,
    status_id DESC
  );

CREATE TABLE #LatestStatus
(
  nfirm int NOT NULL,
  student_id int NOT NULL,
  status_type_id int NOT NULL,
  PRIMARY KEY CLUSTERED (nfirm, student_id)
);

;WITH RankedStatus AS
(
  SELECT
    statusRow.nfirm,
    statusRow.student_id,
    statusRow.status_type_id,
    ROW_NUMBER() OVER
    (
      PARTITION BY statusRow.nfirm, statusRow.student_id
      ORDER BY statusRow.status_date DESC, statusRow.status_id DESC
    ) AS rn
  FROM #CandidateStatusRows AS statusRow
)
INSERT INTO #LatestStatus (nfirm, student_id, status_type_id)
SELECT nfirm, student_id, status_type_id
FROM RankedStatus
WHERE rn = 1;

/* Активные целевые студенты каждого уникального подплана. */
CREATE TABLE #TargetStudents
(
  nfirm int NOT NULL,
  sub_plan_id int NOT NULL,
  year_enter int NOT NULL,
  student_id int NOT NULL,
  PRIMARY KEY CLUSTERED
  (
    nfirm,
    sub_plan_id,
    year_enter,
    student_id
  )
);

INSERT INTO #TargetStudents
(
  nfirm,
  sub_plan_id,
  year_enter,
  student_id
)
SELECT
  candidate.nfirm,
  candidate.sub_plan_id,
  candidate.year_enter,
  candidate.student_id
FROM #CandidateStudents AS candidate
INNER JOIN #LatestStatus AS latest
  ON latest.nfirm = candidate.nfirm
 AND latest.student_id = candidate.student_id
WHERE latest.status_type_id IN (1, 2, 3, 4, 5, 9);

CREATE TABLE #TargetCounts
(
  nfirm int NOT NULL,
  sub_plan_id int NOT NULL,
  year_enter int NOT NULL,
  target_count int NOT NULL,
  PRIMARY KEY CLUSTERED
  (
    nfirm,
    sub_plan_id,
    year_enter
  )
);

INSERT INTO #TargetCounts
(
  nfirm,
  sub_plan_id,
  year_enter,
  target_count
)
SELECT
  target.nfirm,
  target.sub_plan_id,
  target.year_enter,
  COUNT(*)
FROM #TargetStudents AS target
GROUP BY target.nfirm, target.sub_plan_id, target.year_enter;

/* Уникальный список выбранных составов. */
CREATE TABLE #AudienceIds
(
  audience_id int NOT NULL,
  PRIMARY KEY CLUSTERED (audience_id)
);

INSERT INTO #AudienceIds (audience_id)
SELECT DISTINCT audience_id
FROM #Incoming;

/*
  Участники хранятся один раз на состав, а не повторяются для каждой нагрузки.
  AudiencePart раскрывается рекурсивно тем же способом, что и в остальных
  проверках фактического состава.
*/
CREATE TABLE #AudienceStudents
(
  audience_id int NOT NULL,
  student_id int NOT NULL,
  PRIMARY KEY CLUSTERED
  (
    audience_id,
    student_id
  )
);

CREATE TABLE #AudienceTree
(
  root_audience_id int NOT NULL,
  audience_id int NOT NULL,
  PRIMARY KEY CLUSTERED (root_audience_id, audience_id)
);

INSERT INTO #AudienceTree (root_audience_id, audience_id)
SELECT audience_id, audience_id FROM #AudienceIds;

DECLARE @new_nodes int = 1;
WHILE @new_nodes > 0
BEGIN
  INSERT INTO #AudienceTree (root_audience_id, audience_id)
  SELECT DISTINCT tree.root_audience_id, part.child_audience_id
  FROM #AudienceTree AS tree
  INNER JOIN msu_sched.dbo.AudiencePart AS part
    ON part.parent_audience_id = tree.audience_id
  WHERE NOT EXISTS
  (
    SELECT 1 FROM #AudienceTree AS visited
    WHERE visited.root_audience_id = tree.root_audience_id
      AND visited.audience_id = part.child_audience_id
  );
  SET @new_nodes = @@ROWCOUNT;
END;

INSERT INTO #AudienceStudents (audience_id, student_id)
SELECT DISTINCT tree.root_audience_id, member.student_id
FROM #AudienceTree AS tree
INNER JOIN msu_sched.dbo.AudienceMember AS member
  ON member.audience_id = tree.audience_id
 AND (member.valid_from IS NULL OR member.valid_from <= @validation_time)
 AND (member.valid_to IS NULL OR member.valid_to >= @validation_time);

CREATE TABLE #AudienceCounts
(
  audience_id int NOT NULL,
  audience_count int NOT NULL,
  PRIMARY KEY CLUSTERED (audience_id)
);

INSERT INTO #AudienceCounts (audience_id, audience_count)
SELECT audience_id, COUNT(*)
FROM #AudienceStudents
GROUP BY audience_id;

/* Пересечение конкретной нагрузки с назначенным ей составом. */
CREATE TABLE #IntersectionCounts
(
  row_number int NOT NULL,
  intersection_count int NOT NULL,
  PRIMARY KEY CLUSTERED (row_number)
);

INSERT INTO #IntersectionCounts (row_number, intersection_count)
SELECT
  incoming.row_number,
  COUNT(*)
FROM #Incoming AS incoming
INNER JOIN #TargetStudents AS target
  ON target.nfirm = incoming.nfirm
 AND target.sub_plan_id = incoming.sub_plan_id
 AND target.year_enter = incoming.year_enter
INNER JOIN #AudienceStudents AS member
  ON member.audience_id = incoming.audience_id
 AND member.student_id = target.student_id
GROUP BY incoming.row_number;

/*
  Допустимые студенты общего состава — объединение целевых студентов всех
  нагрузок, которым назначен этот audience_id. Это сохраняет прежнюю семантику.
*/
CREATE TABLE #AudienceTargetStudents
(
  audience_id int NOT NULL,
  student_id int NOT NULL,
  PRIMARY KEY CLUSTERED
  (
    audience_id,
    student_id
  )
);

INSERT INTO #AudienceTargetStudents (audience_id, student_id)
SELECT DISTINCT
  incoming.audience_id,
  target.student_id
FROM #Incoming AS incoming
INNER JOIN #TargetStudents AS target
  ON target.nfirm = incoming.nfirm
 AND target.sub_plan_id = incoming.sub_plan_id
 AND target.year_enter = incoming.year_enter;

CREATE TABLE #InvalidStudents
(
  audience_id int NOT NULL,
  student_id int NOT NULL,
  PRIMARY KEY CLUSTERED
  (
    audience_id,
    student_id
  )
);

INSERT INTO #InvalidStudents (audience_id, student_id)
SELECT member.audience_id, member.student_id
FROM #AudienceStudents AS member
INNER JOIN msu_sched.dbo.Audience AS audience ON audience.id = member.audience_id
WHERE NOT EXISTS
(
  SELECT 1
  FROM #AudienceTargetStudents AS target
  WHERE target.audience_id = member.audience_id
    AND target.student_id = member.student_id
)
  -- Поток является общим фактическим составом и может включать студентов
  -- других планов. Для него обязательна непустая целевая часть каждой
  -- нагрузки, но посторонние для одной нагрузки участники не являются ошибкой.
  AND audience.AudienceType <> N'stream';

CREATE TABLE #InvalidCounts
(
  audience_id int NOT NULL,
  invalid_count int NOT NULL,
  PRIMARY KEY CLUSTERED (audience_id)
);

INSERT INTO #InvalidCounts (audience_id, invalid_count)
SELECT audience_id, COUNT(*)
FROM #InvalidStudents
GROUP BY audience_id;

CREATE TABLE #InvalidStudentIds
(
  audience_id int NOT NULL,
  invalid_student_ids nvarchar(max) NULL,
  PRIMARY KEY CLUSTERED (audience_id)
);

INSERT INTO #InvalidStudentIds (audience_id, invalid_student_ids)
SELECT
  selected.audience_id,
  STUFF
  (
    (
      SELECT N',' + CONVERT(nvarchar(20), invalid.student_id)
      FROM #InvalidStudents AS invalid
      WHERE invalid.audience_id = selected.audience_id
      ORDER BY invalid.student_id
      FOR XML PATH(''), TYPE
    ).value('.', 'nvarchar(max)'),
    1,
    1,
    N''
  )
FROM #AudienceIds AS selected
WHERE EXISTS
(
  SELECT 1
  FROM #InvalidStudents AS invalid
  WHERE invalid.audience_id = selected.audience_id
);

/* Результирующий набор полностью совместим с прежним валидатором TypeScript. */
SELECT
  incoming.row_number,
  incoming.comp_term_id,
  incoming.audience_id,
  audience.[Name] AS audience_name,
  audience.AudienceType AS audience_type,
  audience.expected_count,
  CASE WHEN parent_group.id IS NOT NULL THEN 1 ELSE 0 END AS has_valid_subgroup_parent,
  CASE WHEN EXISTS
  (
    SELECT 1
    FROM #AudienceTree AS tree
    INNER JOIN msu_sched.dbo.Audience AS child
      ON child.id = tree.audience_id
     AND child.AudienceType = N'group'
     AND ISNULL(child.is_active, 1) = 1
    WHERE tree.root_audience_id = incoming.audience_id AND tree.audience_id <> tree.root_audience_id
  ) THEN 1 ELSE 0 END AS has_group_parts,
  audience.year_enter AS audience_year_enter,
  audience.num_term AS audience_num_term,
  audience.is_active,
  CASE WHEN EXISTS
  (
    SELECT 1
    FROM msu_sched.dbo.AudiencePlan AS planLink
    WHERE planLink.audience_id = studyContext.audience_id
      AND planLink.nfirm = incoming.nfirm
      AND planLink.plan_id = @educ_plan_id
  ) THEN 1 ELSE 0 END AS has_plan_link,
  CASE WHEN EXISTS
  (
    SELECT 1
    FROM msu_sched.dbo.AudienceSubplan AS subplanLink
    LEFT JOIN newstud.dbo.Sub_Plan AS subplan
      ON subplan.NFirm = subplanLink.nfirm AND subplan.PrK_Sub_Plan = subplanLink.subplan_id
    WHERE subplanLink.audience_id = studyContext.audience_id
      AND subplanLink.nfirm = incoming.nfirm
      AND subplanLink.subplan_id = incoming.sub_plan_id
      AND (studyContext.audience_id = incoming.audience_id
           OR (subplan.FK_Plan = @educ_plan_id AND subplan.Sub_Plan_Num = 0))
  ) THEN 1 ELSE 0 END AS has_subplan_link,
  ISNULL(targetCount.target_count, 0) AS target_count,
  ISNULL(audienceCount.audience_count, 0) AS audience_count,
  ISNULL(intersectionCount.intersection_count, 0) AS intersection_count,
  ISNULL(invalidCount.invalid_count, 0) AS invalid_count,
  invalidIds.invalid_student_ids
FROM #Incoming AS incoming
LEFT JOIN msu_sched.dbo.Audience AS audience WITH (UPDLOCK, HOLDLOCK)
  ON audience.id = incoming.audience_id
LEFT JOIN msu_sched.dbo.Audience AS parent_group WITH (HOLDLOCK)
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
    THEN parent_group.id ELSE incoming.audience_id END AS audience_id
) AS studyContext
LEFT JOIN #TargetCounts AS targetCount
  ON targetCount.nfirm = incoming.nfirm
 AND targetCount.sub_plan_id = incoming.sub_plan_id
 AND targetCount.year_enter = incoming.year_enter
LEFT JOIN #AudienceCounts AS audienceCount
  ON audienceCount.audience_id = incoming.audience_id
LEFT JOIN #IntersectionCounts AS intersectionCount
  ON intersectionCount.row_number = incoming.row_number
LEFT JOIN #InvalidCounts AS invalidCount
  ON invalidCount.audience_id = incoming.audience_id
LEFT JOIN #InvalidStudentIds AS invalidIds
  ON invalidIds.audience_id = incoming.audience_id
ORDER BY incoming.row_number
OPTION (RECOMPILE);

/* Явная очистка важна, если валидатор повторно вызывается в той же транзакции. */
DROP TABLE IF EXISTS #InvalidStudentIds;
DROP TABLE IF EXISTS #InvalidCounts;
DROP TABLE IF EXISTS #InvalidStudents;
DROP TABLE IF EXISTS #AudienceTargetStudents;
DROP TABLE IF EXISTS #IntersectionCounts;
DROP TABLE IF EXISTS #AudienceCounts;
DROP TABLE IF EXISTS #AudienceStudents;
DROP TABLE IF EXISTS #AudienceTree;
DROP TABLE IF EXISTS #AudienceIds;
DROP TABLE IF EXISTS #TargetCounts;
DROP TABLE IF EXISTS #TargetStudents;
DROP TABLE IF EXISTS #LatestStatus;
DROP TABLE IF EXISTS #CandidateStatusRows;
DROP TABLE IF EXISTS #CandidateEntrants;
DROP TABLE IF EXISTS #CandidateStudents;
DROP TABLE IF EXISTS #TargetScopes;
DROP TABLE IF EXISTS #Incoming;
