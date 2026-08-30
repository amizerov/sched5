/*
  Run in NewStud.

  DECLARE @faculty_nfirm INT = 270;
  DECLARE @timetable_id INT = 2204;
  DECLARE @education_level_id INT = 1;
  DECLARE @education_form_id INT = 1;
  DECLARE @course_no INT = 1;
  DECLARE @educ_plan_id INT = 1;
*/
-- APP_QUERY_START
WITH audience_tree AS (
  SELECT
    sc.id AS schedule_id,
    xsa.audience_id AS root_audience_id,
    xsa.audience_id,
    CAST(N',' + CONVERT(NVARCHAR(20), xsa.audience_id) + N',' AS NVARCHAR(MAX)) AS visited_path
  FROM msu_sched.dbo.Schedule AS sc
  INNER JOIN msu_sched.dbo.Series AS s ON s.id = sc.series_id
  INNER JOIN msu_sched.dbo.Timetable AS t ON t.id = s.timetable_id
  INNER JOIN msu_sched.dbo.x_Schedule_Audience AS xsa ON xsa.schedule_id = sc.id
  WHERE t.id = @timetable_id
    AND ISNULL(sc.is_cancelled, 0) = 0

  UNION ALL

  SELECT
    tree.schedule_id,
    tree.root_audience_id,
    part.child_audience_id,
    CAST(tree.visited_path + CONVERT(NVARCHAR(20), part.child_audience_id) + N',' AS NVARCHAR(MAX))
  FROM audience_tree AS tree
  INNER JOIN msu_sched.dbo.AudiencePart AS part ON part.parent_audience_id = tree.audience_id
  WHERE CHARINDEX(N',' + CONVERT(NVARCHAR(20), part.child_audience_id) + N',', tree.visited_path) = 0
),
relevant_groups AS (
  SELECT DISTINCT
    ag.group_id,
    ag.nfirm,
    gs.Owner AS group_owner,
    COALESCE(NULLIF(LTRIM(RTRIM(gs.Group_Name)), N''), CONVERT(NVARCHAR(30), ag.group_id)) AS group_name
  FROM audience_tree AS tree
  INNER JOIN msu_sched.dbo.Audience AS a ON a.id = tree.audience_id
  INNER JOIN msu_sched.dbo.AudiencePlan AS ap
    ON ap.audience_id = a.id
   AND ap.nfirm = @faculty_nfirm
   AND ap.plan_id = @educ_plan_id
  INNER JOIN msu_sched.dbo.AudienceGroup AS ag ON ag.audience_id = tree.audience_id
  LEFT JOIN dbo.Group_Stud AS gs
    ON gs.Nfirm = ag.nfirm
   AND gs.PrK_Group_Stud = ag.group_id
   AND (
     ag.group_owner IS NULL
     OR LTRIM(RTRIM(ag.group_owner)) = N''
     OR CONVERT(NVARCHAR(40), gs.Owner) = LTRIM(RTRIM(ag.group_owner))
   )
  WHERE ag.nfirm = @faculty_nfirm
    AND a.education_level_id = @education_level_id
    AND a.education_form_id = @education_form_id
    AND a.course_no = @course_no
    AND ISNULL(a.is_active, 1) = 1
),
latest_status AS (
  SELECT
    st.FK_Entrant,
    st.NFirm,
    st.FK_Status_Type,
    ROW_NUMBER() OVER (
      PARTITION BY st.NFirm, st.FK_Entrant
      ORDER BY st.Status_Date DESC, st.PrK_Status DESC
    ) AS rn
  FROM dbo.Status AS st
  WHERE EXISTS (
    SELECT 1
    FROM relevant_groups AS rg
    WHERE rg.nfirm = st.NFirm
  )
)
SELECT
  rg.group_id,
  MAX(rg.group_name) AS group_name,
  COUNT(DISTINCT CASE WHEN ls.FK_Status_Type IN (1,2,3,4,5,9) THEN en.PrK_Entrant END) AS student_count
FROM relevant_groups AS rg
LEFT JOIN dbo.Entrant AS en
  ON en.NFirm = rg.nfirm
 AND en.FK_Group_Stud = rg.group_id
 AND (rg.group_owner IS NULL OR en.Owner_Group = rg.group_owner)
LEFT JOIN latest_status AS ls
  ON ls.NFirm = en.NFirm
 AND ls.FK_Entrant = en.PrK_Entrant
 AND ls.rn = 1
GROUP BY rg.group_id
ORDER BY MAX(rg.group_name), rg.group_id
OPTION (MAXRECURSION 50);
