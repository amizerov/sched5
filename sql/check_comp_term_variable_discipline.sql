SET NOCOUNT ON;

SELECT TOP (1)
    ct.PrK_Comp_Term AS Component_ID,
    ct.Substitute AS Substitute,
    sno.Subst AS SubjectOrderSubst,
    ct.Fk_Spec_Treat AS SpecialTreatmentId,
    sno.Sup_Property AS SupProperty,
    sno.FK_Subject_Name AS SubjectId,
    sno.PrK_Subject_Order AS SubjectOrderId,
    CONVERT(bit, CASE
        WHEN ISNULL(ct.Substitute, 0) IN (1, 2) THEN 1
        ELSE 0
    END) AS RequiresClarification,
    CONVERT(bit, CASE
        WHEN ISNULL(ct.Substitute, 0) IN (1, 2)
          OR ISNULL(sno.Subst, 0) <> 0
        THEN 1
        ELSE 0
    END) AS IsVariableDiscipline,
    CASE
        WHEN ISNULL(sno.Sup_Property, 0) = 55 THEN 'TECHNICAL_PLACEHOLDER'
        WHEN ct.Substitute = 1 AND ct.Fk_Spec_Treat = 9 THEN 'MFK_CHOICE'
        WHEN ct.Substitute = 1 THEN 'STUDENT_CHOICE'
        WHEN ct.Substitute = 2 THEN 'FUNCTIONAL_REPLACEMENT'
        WHEN ISNULL(sno.Subst, 0) <> 0 THEN 'REPLACEMENT'
        ELSE 'NONE'
    END AS ReplacementKind
FROM dbo.Comp_Term ct
INNER JOIN dbo.Subject_Name_Order sno
    ON sno.NFirm = ct.NFirm
   AND sno.PrK_Subject_Order = ct.CodOrderID
WHERE ct.NFirm = @NFirm
  AND ct.PrK_Comp_Term = @Component_ID
  AND (@Plan_ID IS NULL OR sno.FK_Plan = @Plan_ID);
