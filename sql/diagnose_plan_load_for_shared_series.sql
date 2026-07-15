SET NOCOUNT ON;

SELECT
    ct.PrK_Comp_Term AS comp_term_id,
    sno.FK_Subject_Name AS subject_id,
    sp.PrK_Sub_Plan AS sub_plan_id,
    sp.Sub_Plan_Num AS sub_plan_num,
    sp.FK_Plan AS educ_plan_id,
    ct.Lect_Load,
    ct.Sem_Load,
    ct.Lab_Load,
    ct.Pract_Load,
    ct.Quan_Week
FROM dbo.Comp_Term AS ct
INNER JOIN dbo.Subject_Name_Order AS sno
    ON sno.NFirm = ct.NFirm
   AND sno.Prk_Subject_Order = ct.CodOrderID
INNER JOIN dbo.Sub_Plan AS sp
    ON sp.NFirm = ct.NFirm
   AND sp.PrK_Sub_Plan = ct.FK_Sub_Plan
WHERE ct.NFirm = @nfirm
  AND ct.PrK_Comp_Term = @comp_term_id;
