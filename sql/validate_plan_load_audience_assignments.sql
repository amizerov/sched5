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
    audienceId="0"
  />
</loads>';

-- APP_QUERY_BEGIN
SET NOCOUNT ON;

DECLARE @Incoming TABLE
(
  row_number INT NOT NULL PRIMARY KEY,
  nfirm INT NOT NULL,
  sub_plan_id INT NOT NULL,
  comp_term_id INT NOT NULL,
  year_enter INT NOT NULL,
  audience_id INT NOT NULL
);

DECLARE @document XML = CONVERT(XML, @plan_loads_xml);
INSERT INTO @Incoming (row_number, nfirm, sub_plan_id, comp_term_id, year_enter, audience_id)
SELECT
  CONVERT(INT, node.value('(@rowNumber)[1]', 'NVARCHAR(20)')),
  CONVERT(INT, node.value('(@nfirm)[1]', 'NVARCHAR(20)')),
  CONVERT(INT, node.value('(@subPlanId)[1]', 'NVARCHAR(20)')),
  CONVERT(INT, node.value('(@compTermId)[1]', 'NVARCHAR(20)')),
  CONVERT(INT, node.value('(@yearEnter)[1]', 'NVARCHAR(20)')),
  CONVERT(INT, node.value('(@audienceId)[1]', 'NVARCHAR(20)'))
FROM @document.nodes('/loads/load') AS payload(node);

;WITH LastStatus AS
(
  SELECT
    incoming.row_number,
    statusRow.NFirm,
    statusRow.FK_Entrant,
    statusRow.FK_Status_Type,
    ROW_NUMBER() OVER
    (
      PARTITION BY incoming.row_number, statusRow.NFirm, statusRow.FK_Entrant
      ORDER BY statusRow.Status_Date DESC, statusRow.PrK_Status DESC
    ) AS rn
  FROM @Incoming AS incoming
  INNER JOIN newstud.dbo.Status AS statusRow
    ON statusRow.NFirm = incoming.nfirm
),
TargetStudents AS
(
  SELECT DISTINCT incoming.row_number, entrant.PrK_Entrant AS student_id
  FROM @Incoming AS incoming
  INNER JOIN newstud.dbo.Sub_Plan AS subPlan
    ON subPlan.NFirm = incoming.nfirm
   AND subPlan.PrK_Sub_Plan = incoming.sub_plan_id
   AND subPlan.FK_Plan = @educ_plan_id
   AND ISNULL(subPlan.IsExt, 0) <> 55
  INNER JOIN newstud.dbo.Plan_Year_Enter AS planYear
    ON planYear.NFirm = incoming.nfirm
   AND planYear.FK_Plan = @educ_plan_id
   AND planYear.Year_Enter = incoming.year_enter
  INNER JOIN newstud.dbo.Group_Stud AS studentGroup
    ON studentGroup.NFirm = planYear.NFirm
   AND studentGroup.FK_Plan_Year = planYear.PrK_Plan_Year
  INNER JOIN newstud.dbo.Entrant AS entrant
    ON entrant.NFirm = studentGroup.NFirm
   AND entrant.FK_Group_Stud = studentGroup.PrK_Group_Stud
   AND entrant.Owner_Group = studentGroup.Owner
  INNER JOIN LastStatus AS activeStatus
    ON activeStatus.row_number = incoming.row_number
   AND activeStatus.NFirm = entrant.NFirm
   AND activeStatus.FK_Entrant = entrant.PrK_Entrant
   AND activeStatus.rn = 1
   AND activeStatus.FK_Status_Type IN (1, 2, 3, 4, 5, 9)
  WHERE subPlan.Sub_Plan_Num = 0
     OR studentGroup.FK_Sub_Plan = incoming.sub_plan_id
     OR EXISTS
     (
       SELECT 1
       FROM newstud.dbo.Entrant_Subplan AS entrantSubPlan
       WHERE entrantSubPlan.Nfirm = incoming.nfirm
         AND entrantSubPlan.FK_Entrant = entrant.PrK_Entrant
         AND entrantSubPlan.FK_Sub_Plan = incoming.sub_plan_id
     )
),
AudienceStudents AS
(
  SELECT DISTINCT incoming.row_number, member.student_id
  FROM @Incoming AS incoming
  INNER JOIN msu_sched.dbo.AudienceMember AS member
    ON member.audience_id = incoming.audience_id
   AND (member.valid_from IS NULL OR member.valid_from <= SYSUTCDATETIME())
   AND (member.valid_to IS NULL OR member.valid_to >= SYSUTCDATETIME())

  UNION

  SELECT DISTINCT incoming.row_number, childMember.student_id
  FROM @Incoming AS incoming
  INNER JOIN msu_sched.dbo.AudiencePart AS part
    ON part.parent_audience_id = incoming.audience_id
  INNER JOIN msu_sched.dbo.AudienceMember AS childMember
    ON childMember.audience_id = part.child_audience_id
   AND (childMember.valid_from IS NULL OR childMember.valid_from <= SYSUTCDATETIME())
   AND (childMember.valid_to IS NULL OR childMember.valid_to >= SYSUTCDATETIME())
)
SELECT
  incoming.row_number,
  incoming.comp_term_id,
  incoming.audience_id,
  audience.[Name] AS audience_name,
  audience.is_active,
  CASE WHEN EXISTS
  (
    SELECT 1
    FROM msu_sched.dbo.AudiencePlan AS planLink
    WHERE planLink.audience_id = incoming.audience_id
      AND planLink.nfirm = incoming.nfirm
      AND planLink.plan_id = @educ_plan_id
  ) THEN 1 ELSE 0 END AS has_plan_link,
  CASE WHEN EXISTS
  (
    SELECT 1
    FROM msu_sched.dbo.AudienceSubplan AS subplanLink
    WHERE subplanLink.audience_id = incoming.audience_id
      AND subplanLink.nfirm = incoming.nfirm
      AND subplanLink.subplan_id = incoming.sub_plan_id
  ) THEN 1 ELSE 0 END AS has_subplan_link,
  (SELECT COUNT(*) FROM TargetStudents AS target WHERE target.row_number = incoming.row_number) AS target_count,
  (SELECT COUNT(*) FROM AudienceStudents AS member WHERE member.row_number = incoming.row_number) AS audience_count,
  (
    SELECT COUNT(*)
    FROM AudienceStudents AS member
    INNER JOIN TargetStudents AS target
      ON target.row_number = incoming.row_number
     AND target.student_id = member.student_id
    WHERE member.row_number = incoming.row_number
  ) AS intersection_count,
  (
    SELECT COUNT(*)
    FROM AudienceStudents AS member
    WHERE member.row_number = incoming.row_number
      AND NOT EXISTS
      (
        SELECT 1
        FROM TargetStudents AS target
        INNER JOIN @Incoming AS targetLoad
          ON targetLoad.row_number = target.row_number
         AND targetLoad.audience_id = incoming.audience_id
        WHERE target.student_id = member.student_id
      )
  ) AS invalid_count,
  STUFF
  (
    (
      SELECT N',' + CONVERT(NVARCHAR(20), member.student_id)
      FROM AudienceStudents AS member
      WHERE member.row_number = incoming.row_number
        AND NOT EXISTS
        (
          SELECT 1
          FROM TargetStudents AS target
          INNER JOIN @Incoming AS targetLoad
            ON targetLoad.row_number = target.row_number
           AND targetLoad.audience_id = incoming.audience_id
          WHERE target.student_id = member.student_id
        )
      ORDER BY member.student_id
      FOR XML PATH(''), TYPE
    ).value('.', 'nvarchar(max)'),
    1, 1, N''
  ) AS invalid_student_ids
FROM @Incoming AS incoming
LEFT JOIN msu_sched.dbo.Audience AS audience WITH (UPDLOCK, HOLDLOCK)
  ON audience.id = incoming.audience_id
ORDER BY incoming.row_number;
