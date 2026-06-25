SET NOCOUNT ON;

DECLARE @YearEnter INT = @AcademicYear - @Course + 1;
DECLARE @NumTerm INT = (@Course - 1) * 2 + @SemesterInCourse;

;WITH PlanYear AS
(
    SELECT TOP 1
        pye.PrK_Plan_Year,
        pye.NFirm,
        pye.FK_Plan,
        pye.Year_Enter
    FROM dbo.Plan_Year_Enter pye
    WHERE pye.NFirm = @NFirm
      AND pye.FK_Plan = @PrK_Plan
      AND pye.Year_Enter = @YearEnter
    ORDER BY pye.PrK_Plan_Year DESC
),
Components AS
(
    SELECT
        ct.PrK_Comp_Term,
        ct.NFirm,
        ct.CodOrderID,
        ct.FK_Sub_Plan,
        ct.Num_Term,
        ct.Beg_Act,
        ct.End_Act,
        ct.Quan_Week,
        ct.Lect_Load,
        ct.Sem_Load,
        ct.Lab_Load,
        ct.Pract_Load,

        sno.PrK_Subject_Order,
        sno.Order_Plan,
        sno.FK_Bloc,

        b.Short_Name_Bloc,
        b.Name_Bloc,

        sn.Full_Subject_Name,

        sp.PrK_Sub_Plan,
        sp.Sub_Plan_Num,
        sp.Sub_Plan_Name
    FROM dbo.Comp_Term ct
    INNER JOIN dbo.Subject_Name_Order sno
        ON sno.NFirm = ct.NFirm
       AND sno.PrK_Subject_Order = ct.CodOrderID
       AND sno.FK_Plan = @PrK_Plan
    INNER JOIN dbo.Subject_Name sn
        ON sn.NFirm = sno.Sub_NFirm
       AND sn.PrK_Subject_Name = sno.FK_Subject_Name
    INNER JOIN dbo.Bloc b
        ON b.PrK_Bloc = sno.FK_Bloc
    INNER JOIN dbo.Sub_Plan sp
        ON sp.NFirm = ct.NFirm
       AND sp.PrK_Sub_Plan = ct.FK_Sub_Plan
       AND sp.FK_Plan = @PrK_Plan
    WHERE ct.NFirm = @NFirm
      AND ct.Num_Term = @NumTerm
      AND ct.Beg_Act <= @YearEnter
      AND (ct.End_Act = 0 OR ct.End_Act >= @YearEnter)
      AND ISNULL(sp.IsExt, 0) <> 55
      AND ISNULL(sno.Sup_Property, 0) <> 55
),
ComponentRows AS
(
    SELECT
        c.PrK_Comp_Term,
        c.NFirm,
        c.PrK_Subject_Order,
        c.Order_Plan,
        c.Num_Term,

        c.Short_Name_Bloc,
        c.Name_Bloc,
        c.Full_Subject_Name,

        c.PrK_Sub_Plan,
        c.Sub_Plan_Num,
        c.Sub_Plan_Name,

        v.Activity_Type,
        v.Hours_Per_Week,

        c.Quan_Week,

        CASE
            WHEN c.Quan_Week IS NULL THEN NULL
            ELSE c.Quan_Week * v.Hours_Per_Week
        END AS Total_Hours
    FROM Components c
    CROSS APPLY
    (
        VALUES
            (N'Лекция', c.Lect_Load),
            (N'Семинар', c.Sem_Load),
            (N'Лабораторная', c.Lab_Load),
            (N'Практика', c.Pract_Load)
    ) v(Activity_Type, Hours_Per_Week)
    WHERE ISNULL(v.Hours_Per_Week, 0) > 0
)
SELECT
    cr.Short_Name_Bloc AS Block_Name,
    cr.Full_Subject_Name AS Discipline_Name,
    cr.Activity_Type AS Activity_Type,
    cr.Hours_Per_Week AS Hours_Per_Week,
    CASE
        WHEN specNames.Specialization_Names IS NOT NULL
             AND LTRIM(RTRIM(specNames.Specialization_Names)) <> N''
            THEN cr.Sub_Plan_Name + N' / ' + specNames.Specialization_Names
        ELSE cr.Sub_Plan_Name
    END AS Subplan_Specialization,
    kaf.Kafedra_Name AS Kafedra_Name,
    cr.PrK_Comp_Term AS Component_ID,
    cr.PrK_Subject_Order AS Subject_Order_ID,
    cr.PrK_Sub_Plan AS Sub_Plan_ID,
    cr.Num_Term AS Num_Term,
    cr.Quan_Week AS Weeks_Count,
    cr.Total_Hours AS Audience_Hours
FROM ComponentRows cr
OUTER APPLY
(
    SELECT
        STUFF
        (
            (
                SELECT DISTINCT
                    N', ' + nspec.Name_Special
                FROM dbo.Special_Sub_Plan ssp
                INNER JOIN dbo.Specialist specialist
                    ON specialist.PrK_Special = ssp.FK_Special
                INNER JOIN dbo.Name_Special nspec
                    ON nspec.PrK_Name_Special = specialist.FK_Name_Special
                WHERE ssp.NFirm = cr.NFirm
                  AND ssp.FK_Sub_Plan = cr.PrK_Sub_Plan
                FOR XML PATH(''), TYPE
            ).value('.', 'nvarchar(max)'),
            1,
            2,
            N''
        ) AS Specialization_Names
) specNames
OUTER APPLY
(
    SELECT TOP 1
        f.Short_Name AS Kafedra_Name
    FROM dbo.Subject_Order_Kaf sok
    INNER JOIN dbo.Firm f
        ON f.NFirm = sok.NFirm_Kaf
    LEFT JOIN PlanYear py
        ON py.NFirm = sok.NFirm
    WHERE sok.NFirm = cr.NFirm
      AND sok.Fk_Subject_Order = cr.PrK_Subject_Order
      AND
      (
          sok.Fk_Plan_Year = py.PrK_Plan_Year
          OR sok.Fk_Plan_Year IS NULL
      )
    ORDER BY
        CASE
            WHEN sok.Fk_Plan_Year IS NOT NULL THEN 0
            ELSE 1
        END,
        f.Short_Name
) kaf
ORDER BY
    cr.Sub_Plan_Num,
    cr.Sub_Plan_Name,
    cr.Order_Plan,
    cr.Full_Subject_Name,
    CASE cr.Activity_Type
        WHEN N'Лекция' THEN 1
        WHEN N'Семинар' THEN 2
        WHEN N'Лабораторная' THEN 3
        WHEN N'Практика' THEN 4
        ELSE 9
    END;
