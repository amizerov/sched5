/* Diagnostic domain classification for plan components. */
SET NOCOUNT ON;

SELECT
    ct.Nfirm,
    ct.PrK_Comp_Term,
    ct.CodOrderID,
    sno.FK_Subject_Name,
    LTRIM(RTRIM(sn.Full_Subject_Name)) AS subject_name,
    ct.Substitute,
    ct.Fk_Spec_Treat,
    sno.Subst AS subject_order_subst,
    sno.Sup_Property,
    CASE
        WHEN ISNULL(sno.Sup_Property, 0) = 55 THEN 'technical_placeholder'
        WHEN ct.Substitute = 1 THEN 'student_choice'
        WHEN ct.Substitute = 2 THEN 'functional_replacement'
        WHEN ISNULL(sno.Subst, 0) <> 0 THEN 'replacement'
        ELSE 'schedulable'
    END AS resolution_state,
    CONVERT(bit, CASE
        WHEN ISNULL(sno.Sup_Property, 0) = 55
          OR ISNULL(ct.Substitute, 0) IN (1, 2)
          OR ISNULL(sno.Subst, 0) <> 0
        THEN 0 ELSE 1
    END) AS is_schedulable
FROM dbo.Comp_Term AS ct
INNER JOIN dbo.Subject_Name_Order AS sno
    ON sno.NFirm = ct.Nfirm
   AND sno.PrK_Subject_Order = ct.CodOrderID
INNER JOIN dbo.Subject_Name AS sn
    ON sn.NFirm = sno.Sub_NFirm
   AND sn.PrK_Subject_Name = sno.FK_Subject_Name
WHERE
    (ct.Nfirm = 1 AND ct.PrK_Comp_Term IN (126655, 313))
    OR (ct.Nfirm = 35 AND ct.PrK_Comp_Term = 313)
ORDER BY ct.Nfirm, ct.PrK_Comp_Term;
