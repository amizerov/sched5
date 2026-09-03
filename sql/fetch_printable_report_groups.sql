/*
  Run in NewStud.

  DECLARE @faculty_nfirm INT = 270;
  DECLARE @academic_year_start INT = 2026;
  DECLARE @course_no INT = 1;
  DECLARE @educ_plan_id INT = 1;
*/
-- APP_QUERY_START
DECLARE @year_enter INT = @academic_year_start - (@course_no - 1);

WITH relevant_groups AS (
  SELECT
    gs.NFirm AS nfirm,
    gs.PrK_Group_Stud AS group_id,
    gs.Owner AS group_owner,
    COALESCE(NULLIF(LTRIM(RTRIM(gs.Group_Name)), N''), CONVERT(NVARCHAR(30), gs.PrK_Group_Stud)) AS group_name
  FROM dbo.Plan_Year_Enter AS pye
  INNER JOIN dbo.Group_Stud AS gs
    ON gs.NFirm = pye.NFirm
   AND gs.FK_Plan_Year = pye.PrK_Plan_Year
  WHERE pye.NFirm = @faculty_nfirm
    AND pye.FK_Plan = @educ_plan_id
    AND pye.Year_Enter = @year_enter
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
HAVING COUNT(DISTINCT CASE WHEN ls.FK_Status_Type IN (1,2,3,4,5,9) THEN en.PrK_Entrant END) > 0
ORDER BY MAX(rg.group_name), rg.group_id
