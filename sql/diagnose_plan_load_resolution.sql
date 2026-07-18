/*
  Read-only diagnostic sample for the domain meaning of substitution flags.
  Returns one real component for every requested discipline category.
*/
SET NOCOUNT ON;

;WITH SourceRows AS
(
    SELECT
        ct.PrK_Comp_Term,
        ct.CodOrderID,
        sno.FK_Subject_Name,
        LTRIM(RTRIM(sn.Full_Subject_Name)) AS Full_Subject_Name,
        ct.Substitute,
        ct.Fk_Spec_Treat,
        sno.Subst AS Subject_Order_Subst,
        sno.Sup_Property,
        CASE
            WHEN LTRIM(RTRIM(sn.Full_Subject_Name)) LIKE N'%Межфакультетск%' THEN N'Межфакультетские курсы'
            WHEN LTRIM(RTRIM(sn.Full_Subject_Name)) = N'Иностранный язык'
              OR LTRIM(RTRIM(sn.Full_Subject_Name)) LIKE N'Иностранный язык (%' THEN N'Иностранный язык'
            WHEN LTRIM(RTRIM(sn.Full_Subject_Name)) LIKE N'%Английский язык%' THEN N'Английский язык'
            WHEN LTRIM(RTRIM(sn.Full_Subject_Name)) LIKE N'%Французский язык%' THEN N'Французский язык'
            WHEN ISNULL(ct.Substitute, 0) = 0
             AND ISNULL(sno.Subst, 0) = 0
             AND ISNULL(sno.Sup_Property, 0) <> 55 THEN N'Обычная дисциплина'
            ELSE NULL
        END AS sample_kind,
        CASE
            WHEN ISNULL(sno.Sup_Property, 0) = 55 THEN 'technical_placeholder'
            WHEN ct.Substitute = 1 THEN 'student_choice'
            WHEN ct.Substitute = 2 THEN 'functional_replacement'
            WHEN ISNULL(sno.Subst, 0) <> 0 THEN 'replacement'
            ELSE 'schedulable'
        END AS resolutionState,
        CONVERT(bit, CASE
            WHEN ISNULL(sno.Sup_Property, 0) = 55
              OR ISNULL(ct.Substitute, 0) IN (1, 2)
              OR ISNULL(sno.Subst, 0) <> 0
            THEN 0 ELSE 1
        END) AS isSchedulable
    FROM dbo.Comp_Term AS ct
    INNER JOIN dbo.Subject_Name_Order AS sno
        ON sno.NFirm = ct.NFirm
       AND sno.PrK_Subject_Order = ct.CodOrderID
    INNER JOIN dbo.Subject_Name AS sn
        ON sn.NFirm = sno.Sub_NFirm
       AND sn.PrK_Subject_Name = sno.FK_Subject_Name
    WHERE ISNULL(ct.Lect_Load, 0) > 0
       OR ISNULL(ct.Sem_Load, 0) > 0
       OR ISNULL(ct.Lab_Load, 0) > 0
       OR ISNULL(ct.Pract_Load, 0) > 0
),
Ranked AS
(
    SELECT
        *,
        ROW_NUMBER() OVER
        (
            PARTITION BY sample_kind
            ORDER BY PrK_Comp_Term DESC
        ) AS sample_number
    FROM SourceRows
    WHERE sample_kind IS NOT NULL
)
SELECT
    sample_kind,
    PrK_Comp_Term,
    CodOrderID,
    FK_Subject_Name,
    Full_Subject_Name,
    Substitute,
    Fk_Spec_Treat,
    Subject_Order_Subst AS [Subject_Name_Order.Subst],
    Sup_Property,
    resolutionState,
    isSchedulable
FROM Ranked
WHERE sample_number = 1
ORDER BY CASE sample_kind
    WHEN N'Межфакультетские курсы' THEN 1
    WHEN N'Иностранный язык' THEN 2
    WHEN N'Английский язык' THEN 3
    WHEN N'Французский язык' THEN 4
    ELSE 5
END;
