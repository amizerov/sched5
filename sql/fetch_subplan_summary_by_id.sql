SET NOCOUNT ON;

;WITH SelectedSubPlan AS
(
    SELECT TOP (1)
        sp.PrK_Sub_Plan AS subplan_id,
        sp.Sub_Plan_Name AS subplan_name,
        sp.Sub_Plan_Num AS subplan_number,
        sp.FK_Plan AS plan_id,
        sp.NFirm AS faculty_id
    FROM dbo.Sub_Plan AS sp
    WHERE sp.NFirm = @faculty_id
      AND sp.FK_Plan = @plan_id
      AND sp.PrK_Sub_Plan = @subplan_id
),
CandidateEntrants AS
(
    SELECT DISTINCT
        en.NFirm,
        en.PrK_Entrant
    FROM SelectedSubPlan AS sp
    INNER JOIN dbo.Plan_Year_Enter AS pye
        ON pye.NFirm = sp.faculty_id
       AND pye.FK_Plan = sp.plan_id
       AND pye.Year_Enter = @year_enter
    INNER JOIN dbo.Group_Stud AS gs
        ON gs.NFirm = pye.NFirm
       AND gs.FK_Plan_Year = pye.PrK_Plan_Year
       AND (
            ISNULL(sp.subplan_number, -1) = 0
            OR gs.FK_Sub_Plan = sp.subplan_id
       )
    INNER JOIN dbo.Entrant AS en
        ON en.NFirm = gs.NFirm
       AND en.Owner_Group = gs.Owner
       AND en.FK_Group_Stud = gs.PrK_Group_Stud
    OUTER APPLY
    (
        SELECT TOP (1) st.FK_Status_Type
        FROM dbo.Status AS st
        WHERE st.NFirm = en.NFirm
          AND st.FK_Entrant = en.PrK_Entrant
        ORDER BY st.Status_Date DESC, st.PrK_Status DESC
    ) AS latest_status
    WHERE latest_status.FK_Status_Type IN (1, 2, 3, 4, 5, 9)
)
SELECT
    sp.subplan_id,
    sp.subplan_name,
    CONVERT(NVARCHAR(20), sp.subplan_number) AS subplan_number,
    COUNT(DISTINCT ce.PrK_Entrant) AS student_count
FROM SelectedSubPlan AS sp
LEFT JOIN CandidateEntrants AS ce
    ON ce.NFirm = sp.faculty_id
GROUP BY
    sp.subplan_id,
    sp.subplan_name,
    sp.subplan_number;
