SET NOCOUNT ON;

IF @Num_Term < 1 OR @Num_Term > 13
    THROW 50001, N'@Num_Term должен быть в диапазоне 1..13', 1;

DECLARE @Course INT = ((@Num_Term - 1) / 2) + 1;
DECLARE @Year_Enter INT = @Year_Study - (@Course - 1);

;WITH LastStatus AS
(
    SELECT
        s.FK_Entrant,
        s.FK_Status_Type,
        ROW_NUMBER() OVER
        (
            PARTITION BY s.FK_Entrant
            ORDER BY s.Status_Date DESC, s.PrK_Status DESC
        ) AS rn
    FROM dbo.Status s
    WHERE s.NFirm = @Nfirm
),
ActiveEntrants AS
(
    SELECT FK_Entrant
    FROM LastStatus
    WHERE rn = 1
      AND FK_Status_Type IN (1, 2, 3, 4, 5, 9)
),
PYE AS
(
    SELECT
        Nfirm,
        FK_Plan,
        PrK_Plan_Year
    FROM dbo.Plan_Year_Enter
    WHERE Nfirm = @Nfirm
      AND Year_Enter = @Year_Enter
),
ActiveCnt AS
(
    SELECT
        pye.FK_Plan AS Plan_ID,
        COUNT(DISTINCT en.PrK_Entrant) AS ActiveStudentsCnt
    FROM PYE pye
    JOIN dbo.Group_Stud gs
      ON gs.NFirm = pye.Nfirm
     AND gs.FK_Plan_Year = pye.PrK_Plan_Year
    JOIN dbo.Entrant en
      ON en.NFirm = gs.NFirm
     AND en.FK_Group_Stud = gs.PrK_Group_Stud
     AND en.Owner_Group = gs.Owner
    JOIN ActiveEntrants ae
      ON ae.FK_Entrant = en.PrK_Entrant
    GROUP BY pye.FK_Plan
),
PlansToExport AS
(
    SELECT
        ep.PrK_Plan,
        ep.NFirm
    FROM dbo.Educ_Plan ep
    JOIN ActiveCnt ac
      ON ac.Plan_ID = ep.PrK_Plan
    WHERE ep.NFirm = @Nfirm
      AND (@Fk_Form_Educ = 0 OR ep.Fk_Form_Educ = @Fk_Form_Educ)
      AND ac.ActiveStudentsCnt > 0
      AND EXISTS
      (
          SELECT 1
          FROM dbo.Subject_Name_Order sno
          JOIN dbo.Comp_Term ct
            ON ct.NFirm = sno.NFirm
           AND ct.CodOrderID = sno.PrK_Subject_Order
          WHERE sno.FK_Plan = ep.PrK_Plan
            AND sno.NFirm = ep.Nfirm
            AND ct.Num_Term = @Num_Term
            AND ct.Beg_Act <= @Year_Enter
            AND (ct.End_Act = 0 OR ct.End_Act >= @Year_Enter)
      )
),
MainSubPlans AS
(
    SELECT
        sp.PrK_Sub_Plan,
        sp.FK_Plan,
        sp.NFirm
    FROM dbo.Sub_Plan sp
    INNER JOIN PlansToExport pte
        ON pte.PrK_Plan = sp.FK_Plan
       AND pte.NFirm = sp.NFirm
    WHERE sp.Sub_Plan_Num = 0
),
PlanSpecRows AS
(
    SELECT DISTINCT
        msp.FK_Plan,
        msp.NFirm,
        spec.PrK_Spec,
        spec.FK_Type_Spec,
        CASE
            WHEN ep.FK_Type IN (1, 3)
             AND spec.FK_Type_Spec = 1 THEN 1
            WHEN ep.FK_Type IN (1, 3)
             AND spec.FK_Type_Spec = 2 THEN 2
            WHEN ep.FK_Type = 2
             AND spec.FK_Type_Spec = 2 THEN 3
            ELSE NULL
        END AS EducLevelCode
    FROM MainSubPlans msp
    INNER JOIN dbo.Educ_Plan ep
        ON ep.PrK_Plan = msp.FK_Plan
       AND ep.NFirm = msp.NFirm
    INNER JOIN dbo.Sub_Plan_Spec sps
        ON sps.FK_Sub_Plan = msp.PrK_Sub_Plan
       AND sps.NFirm = msp.NFirm
    INNER JOIN dbo.Spec spec
        ON spec.PrK_Spec = sps.FK_Spec
),
ValidPlanLevels AS
(
    SELECT
        psr.FK_Plan,
        psr.NFirm,
        MAX(psr.EducLevelCode) AS EducLevelCode
    FROM PlanSpecRows psr
    GROUP BY
        psr.FK_Plan,
        psr.NFirm
    HAVING COUNT(*) = COUNT(psr.EducLevelCode)
       AND COUNT(DISTINCT psr.EducLevelCode) = 1
)
SELECT
    ep.PrK_Plan AS Plan_ID,
    ep.Name_Plan AS Plan_Name,
    ep.Nfirm,
    ep.Fk_Type,
    vpl.EducLevelCode AS Educ_Level_ID,
    COALESCE(el.[name],
        CASE vpl.EducLevelCode
            WHEN 1 THEN N'специалитет'
            WHEN 2 THEN N'бакалавриат'
            WHEN 3 THEN N'магистратура'
        END
    ) AS Educ_Level_Name,
    COALESCE(el.short_name,
        CASE vpl.EducLevelCode
            WHEN 1 THEN N'спец'
            WHEN 2 THEN N'бак'
            WHEN 3 THEN N'маг'
        END
    ) AS Educ_Level_Short_Name,
    ep.Fk_Form_Educ,
    COALESCE(ef.[name], fe.Name_Form_Educ) AS Form_Name,
    COALESCE(ef.short_name, fe.Short_Name_Form) AS Form_Short_Name,
    el.[name] AS Sched_Educ_Level_Name,
    el.short_name AS Sched_Educ_Level_Short_Name,
    ef.[name] AS Sched_Form_Name,
    ef.short_name AS Sched_Form_Short_Name,
    ef.name_en AS Form_Name_En,
    ef.name_genitive AS Form_Name_Genitive,
    ep.Fk_Standart,
    st.Name_Standart AS Standart_Name,
    st.Short_Name_Standart AS Standart_Name_Short,
    st.Standart_Generation AS Standart_Generation,
    ep.God,
    ep.Engl_Name_Plan AS Engl_Plan,
    ep.FK_Unit_Time,
    ut.Name_Time AS Unit_Time_Name,
    ut.Les_Minuten AS Unit_Time_Minutes,
    lastUsage.Last_Usage_Year,
    ac.ActiveStudentsCnt
FROM dbo.Educ_Plan ep
JOIN ActiveCnt ac
  ON ac.Plan_ID = ep.PrK_Plan
JOIN dbo.Form_Education fe
  ON fe.PrK_Form_Educ = ep.Fk_Form_Educ
LEFT JOIN dbo.Standart st
  ON st.PrK_Standart = ep.Fk_Standart
LEFT JOIN dbo.Unit_Time ut
  ON ut.PrK_Unit_Time = ep.FK_Unit_Time
INNER JOIN ValidPlanLevels vpl
  ON vpl.FK_Plan = ep.PrK_Plan
 AND vpl.NFirm = ep.NFirm
LEFT JOIN msu_sched.dbo.Educ_Level el
  ON el.id = vpl.EducLevelCode
LEFT JOIN msu_sched.dbo.Educ_Form ef
  ON ef.id = ep.Fk_Form_Educ
OUTER APPLY
(
    SELECT MAX(pye.Year_Enter) AS Last_Usage_Year
    FROM dbo.Plan_Year_Enter pye
    WHERE pye.Nfirm = ep.NFirm
      AND pye.FK_Plan = ep.PrK_Plan
) lastUsage
WHERE ep.Nfirm = @Nfirm
  AND (@Fk_Form_Educ = 0 OR ep.Fk_Form_Educ = @Fk_Form_Educ)
  AND (@Educ_Level = 0 OR vpl.EducLevelCode = @Educ_Level)
ORDER BY ep.Name_Plan;
