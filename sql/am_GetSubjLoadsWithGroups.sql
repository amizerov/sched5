-- Процедура для получения предметов с нагрузкой и группами
-- Объединяет одинаковые предметы и показывает подпланы и группы через запятую
-- ВАЖНО: Если STRING_AGG не работает, проверьте уровень совместимости базы:
-- SELECT compatibility_level FROM sys.databases WHERE name = DB_NAME();
-- Для STRING_AGG нужен уровень >= 140 (SQL Server 2017)
-- Установите: ALTER DATABASE [ваша_база] SET COMPATIBILITY_LEVEL = 170;
CREATE OR ALTER PROC [dbo].[am_GetSubjLoadsWithGroups]
    @Nfirm        INT,   -- факультет
    @Year_Enter   INT,   -- год поступления (набор)
    @Year_Study   INT,   -- год НАЧАЛА учебного года (например, 2024 для 2024/25)
    @Semester     INT,   -- 1 = осенний, 2 = весенний
    @Fk_Type      INT = NULL, -- фильтр по Type_Business.PrK_Type; NULL = все типы
    @Fk_Form_Educ INT = NULL, -- фильтр по форме обучения; NULL = все формы
    @Sub_Plan_ID  INT = NULL  -- фильтр по подплану; NULL = все подпланы
AS
BEGIN
    SET NOCOUNT ON;

    -- курс и номер семестра по плану
    DECLARE @Kurs INT = @Year_Study - @Year_Enter + 1;
    IF @Kurs < 1 SET @Kurs = 1;
    IF @Semester NOT IN (1,2) THROW 50001, N'Semester must be 1 or 2', 1;

    DECLARE @NumTerm INT = (@Kurs - 1) * 2 + @Semester;

    -- Нагрузку считаем отдельно от групп, иначе JOIN на Group_Stud раздувает часы.
    WITH LoadRows AS (
        SELECT
            ep.PrK_Plan                 AS Plan_ID,
            ep.Name_Plan                AS Plan_Name,
            sp.PrK_Sub_Plan             AS Sub_Plan_ID,
            sp.Sub_Plan_Name            AS Sub_Plan_Name,
            sn.PrK_Subject_Name         AS Subject_ID,
            sn.Full_Subject_Name        AS Subject_Name,
            ct.Num_Term,
            ISNULL(ct.Quan_Week, 0) * ISNULL(ct.Lect_Load, 0)  AS Lect_Hours,
            ISNULL(ct.Quan_Week, 0) * ISNULL(ct.Sem_Load, 0)   AS Sem_Hours,
            ISNULL(ct.Quan_Week, 0) * ISNULL(ct.Lab_Load, 0)   AS Lab_Hours,
            ISNULL(ct.Quan_Week, 0) * ISNULL(ct.Pract_Load, 0) AS Pract_Hours
        FROM Plan_Year_Enter    AS pye
        JOIN Educ_Plan          AS ep  ON ep.PrK_Plan = pye.FK_Plan
                                      AND ep.Nfirm    = pye.Nfirm
        JOIN Subject_Name_Order AS sno ON sno.FK_Plan = ep.PrK_Plan
                                      AND sno.Nfirm   = ep.Nfirm
        JOIN Comp_Term          AS ct  ON ct.Nfirm      = sno.Nfirm
                                      AND ct.CodOrderID = sno.PrK_Subject_Order
                                      AND ct.Num_Term   = @NumTerm
                                      AND ct.Beg_Act   <= @Year_Enter
                                      AND (ct.End_Act = 0 OR ct.End_Act >= @Year_Enter)
        JOIN Sub_Plan           AS sp  ON sp.PrK_Sub_Plan = ct.FK_Sub_Plan
                                      AND sp.Nfirm        = ct.Nfirm
        JOIN Subject_Name       AS sn  ON sn.PrK_Subject_Name = sno.FK_Subject_Name
                                      AND sn.Nfirm            = sno.Sub_NFirm
        WHERE pye.Nfirm      = @Nfirm
          AND pye.Year_Enter = @Year_Enter
          AND (sno.Sup_Property IS NULL OR sno.Sup_Property <> 55)
          AND sp.IsExt <> 55
          AND (@Fk_Type IS NULL OR ep.Fk_Type = @Fk_Type)
                    AND (@Fk_Form_Educ IS NULL OR ep.Fk_Form_Educ = @Fk_Form_Educ)
          AND (@Sub_Plan_ID IS NULL OR sp.PrK_Sub_Plan = @Sub_Plan_ID)
    ),
    AggregatedLoads AS (
        SELECT
            Plan_ID,
            Plan_Name,
            Sub_Plan_ID,
            Sub_Plan_Name,
            Subject_ID,
            Subject_Name,
            Num_Term,
            SUM(Lect_Hours)  AS Lect_Hours,
            SUM(Sem_Hours)   AS Sem_Hours,
            SUM(Lab_Hours)   AS Lab_Hours,
            SUM(Pract_Hours) AS Pract_Hours
        FROM LoadRows
        GROUP BY
            Plan_ID,
            Plan_Name,
            Sub_Plan_ID,
            Sub_Plan_Name,
            Subject_ID,
            Subject_Name,
            Num_Term
    ),
    GroupRows AS (
        SELECT DISTINCT
            sp.PrK_Sub_Plan      AS Sub_Plan_ID,
            sn.PrK_Subject_Name  AS Subject_ID,
            ct.Num_Term,
            gs.Group_Name
        FROM Plan_Year_Enter    AS pye
        JOIN Educ_Plan          AS ep  ON ep.PrK_Plan = pye.FK_Plan
                                      AND ep.Nfirm    = pye.Nfirm
        JOIN Subject_Name_Order AS sno ON sno.FK_Plan = ep.PrK_Plan
                                      AND sno.Nfirm   = ep.Nfirm
        JOIN Comp_Term          AS ct  ON ct.Nfirm      = sno.Nfirm
                                      AND ct.CodOrderID = sno.PrK_Subject_Order
                                      AND ct.Num_Term   = @NumTerm
                                      AND ct.Beg_Act   <= @Year_Enter
                                      AND (ct.End_Act = 0 OR ct.End_Act >= @Year_Enter)
        JOIN Sub_Plan           AS sp  ON sp.PrK_Sub_Plan = ct.FK_Sub_Plan
                                      AND sp.Nfirm        = ct.Nfirm
        JOIN Subject_Name       AS sn  ON sn.PrK_Subject_Name = sno.FK_Subject_Name
                                      AND sn.Nfirm            = sno.Sub_NFirm
        JOIN Group_Stud         AS gs  ON gs.FK_Sub_Plan = sp.PrK_Sub_Plan
                                      AND gs.NFirm       = sp.NFirm
        JOIN Plan_Year_Enter    AS pye2 ON pye2.PrK_Plan_Year = gs.FK_Plan_Year
                                       AND pye2.NFirm         = gs.NFirm
                                       AND pye2.Year_Enter    = @Year_Enter
        WHERE pye.Nfirm      = @Nfirm
          AND pye.Year_Enter = @Year_Enter
          AND (sno.Sup_Property IS NULL OR sno.Sup_Property <> 55)
          AND sp.IsExt <> 55
          AND (@Fk_Type IS NULL OR ep.Fk_Type = @Fk_Type)
                    AND (@Fk_Form_Educ IS NULL OR ep.Fk_Form_Educ = @Fk_Form_Educ)
          AND (@Sub_Plan_ID IS NULL OR sp.PrK_Sub_Plan = @Sub_Plan_ID)
          AND gs.Group_Name IS NOT NULL
    )
    SELECT
        @Kurs AS Kurs,
        MAX(al.Plan_ID) AS Plan_ID,
        MAX(al.Plan_Name) AS Plan_Name,
        CASE WHEN COUNT(DISTINCT al.Sub_Plan_ID) = 1 THEN MAX(al.Sub_Plan_ID) ELSE NULL END AS Sub_Plan_ID,
        CASE WHEN COUNT(DISTINCT al.Sub_Plan_ID) = 1 THEN MAX(al.Sub_Plan_Name) ELSE NULL END AS Sub_Plan_Name,
        STUFF((
            SELECT DISTINCT ', ' + al2.Sub_Plan_Name
            FROM AggregatedLoads al2
            WHERE al2.Subject_ID = al.Subject_ID
              AND al2.Num_Term = al.Num_Term
              AND al2.Sub_Plan_Name IS NOT NULL
            ORDER BY ', ' + al2.Sub_Plan_Name
            FOR XML PATH(''), TYPE
        ).value('.', 'NVARCHAR(MAX)'), 1, 2, '') AS Sub_Plan_Names,
        STUFF((
            SELECT DISTINCT ', ' + gr.Group_Name
            FROM GroupRows gr
            WHERE gr.Subject_ID = al.Subject_ID
              AND gr.Num_Term = al.Num_Term
            ORDER BY ', ' + gr.Group_Name
            FOR XML PATH(''), TYPE
        ).value('.', 'NVARCHAR(MAX)'), 1, 2, '') AS Group_Names,
        al.Subject_ID,
        al.Subject_Name,
        al.Num_Term,
        SUM(al.Lect_Hours) AS Lect_Hours,
        SUM(al.Sem_Hours) AS Sem_Hours,
        SUM(al.Lab_Hours) AS Lab_Hours,
        SUM(al.Pract_Hours) AS Pract_Hours
    FROM AggregatedLoads al
    GROUP BY
        al.Subject_ID,
        al.Subject_Name,
        al.Num_Term
    ORDER BY al.Subject_Name;
END
GO
