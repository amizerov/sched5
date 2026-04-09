USE [newstud];
GO

DECLARE 
    @NFirm        INT = 5,      -- БИОЛОГИЧЕСКИЙ ФАКУЛЬТЕТ
    @Fk_Plan      INT = 656,    -- ИБ_БИОЛОГИЯ_ин.ст
    @Fk_Sub_Plan  INT = 2453,   -- бак_биология_ин (4)
    @Year_Enter   INT = 2025,   -- 2025-2026, 1 курс => год набора 2025
    @Fk_Type      INT = 1,      -- основное отделение
    @Fk_Form_Educ INT = 1;      -- очная форма

SELECT
    gs.PrK_Group_Stud,
    gs.Group_Name,
    gs.NFirm,
    gs.Owner,
    gs.FK_Sub_Plan,
    sp.Sub_Plan_Name,
    gs.FK_Plan_Year,
    pye.Year_Enter,
    pye.Num_Term_Ready,
    pye.FK_Plan,
    ep.Name_Plan,
    ep.Fk_Type,
    ep.Fk_Form_Educ
FROM dbo.Group_Stud gs
INNER JOIN dbo.Plan_Year_Enter pye
    ON pye.PrK_Plan_Year = gs.FK_Plan_Year
   AND pye.NFirm         = gs.NFirm
INNER JOIN dbo.Educ_Plan ep
    ON ep.PrK_Plan = pye.FK_Plan
   AND ep.NFirm    = pye.NFirm
LEFT JOIN dbo.Sub_Plan sp
    ON sp.PrK_Sub_Plan = gs.FK_Sub_Plan
   AND sp.NFirm        = gs.NFirm
WHERE gs.NFirm        = @NFirm
  AND pye.FK_Plan     = @Fk_Plan
  AND gs.FK_Sub_Plan  = @Fk_Sub_Plan
  AND pye.Year_Enter  = @Year_Enter
  AND ep.Fk_Type      = @Fk_Type
  AND ep.Fk_Form_Educ = @Fk_Form_Educ
ORDER BY gs.Group_Name;
GO