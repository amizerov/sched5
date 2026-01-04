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
    @Fk_Type      INT = NULL  -- фильтр по Type_Business.PrK_Type; NULL = все типы
AS
BEGIN
    SET NOCOUNT ON;

    -- курс и номер семестра по плану
    DECLARE @Kurs INT = @Year_Study - @Year_Enter + 1;
    IF @Kurs < 1 SET @Kurs = 1;
    IF @Semester NOT IN (1,2) THROW 50001, N'Semester must be 1 or 2', 1;

    DECLARE @NumTerm INT = (@Kurs - 1) * 2 + @Semester;

    -- Сначала собираем все данные во временную таблицу
    WITH SubjectData AS (
        SELECT
            ep.PrK_Plan                 AS Plan_ID,
            ep.Name_Plan                AS Plan_Name,
            sp.PrK_Sub_Plan             AS Sub_Plan_ID,
            sp.Sub_Plan_Name            AS Sub_Plan_Name,
            gs.Group_Name               AS Group_Name,
            sn.PrK_Subject_Name         AS Subject_ID,
            sn.Full_Subject_Name        AS Subject_Name,
            ct.Num_Term,
            -- нагрузки за семестр (академические часы)
            ct.Quan_Week * ct.Lect_Load   AS Lect_Hours,
            ct.Quan_Week * ct.Sem_Load    AS Sem_Hours,
            ct.Quan_Week * ct.Lab_Load    AS Lab_Hours,
            ct.Quan_Week * ct.Pract_Load  AS Pract_Hours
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
        -- Добавляем JOIN с Group_Stud для получения групп
        LEFT JOIN Group_Stud    AS gs  ON gs.FK_Sub_Plan = sp.PrK_Sub_Plan
                                      AND gs.NFirm = sp.NFirm
        LEFT JOIN Plan_Year_Enter AS pye2 ON gs.FK_Plan_Year = pye2.PrK_Plan_Year
                                         AND gs.NFirm = pye2.NFirm
                                         AND pye2.Year_Enter = @Year_Enter
        WHERE pye.Nfirm      = @Nfirm
          AND pye.Year_Enter = @Year_Enter
          AND (sno.Sup_Property IS NULL OR sno.Sup_Property <> 55)
          AND sp.IsExt <> 55
          AND (@Fk_Type IS NULL OR ep.Fk_Type = @Fk_Type)
    )
    -- Теперь группируем по предметам и объединяем подпланы и группы
    SELECT
        @Kurs AS Kurs,
        MAX(Plan_ID) AS Plan_ID,
        MAX(Plan_Name) AS Plan_Name,
        -- Используем FOR XML PATH для конкатенации подпланов (для SQL Server < 2017)
        STUFF((
            SELECT DISTINCT ', ' + Sub_Plan_Name
            FROM SubjectData sd2
            WHERE sd2.Subject_ID = sd.Subject_ID 
              AND sd2.Num_Term = sd.Num_Term
              AND sd2.Sub_Plan_Name IS NOT NULL
            ORDER BY ', ' + Sub_Plan_Name
            FOR XML PATH(''), TYPE
        ).value('.', 'NVARCHAR(MAX)'), 1, 2, '') AS Sub_Plan_Names,
        -- Используем FOR XML PATH для конкатенации групп
        STUFF((
            SELECT DISTINCT ', ' + Group_Name
            FROM SubjectData sd3
            WHERE sd3.Subject_ID = sd.Subject_ID 
              AND sd3.Num_Term = sd.Num_Term
              AND sd3.Group_Name IS NOT NULL
            ORDER BY ', ' + Group_Name
            FOR XML PATH(''), TYPE
        ).value('.', 'NVARCHAR(MAX)'), 1, 2, '') AS Group_Names,
        Subject_ID,
        Subject_Name,
        Num_Term,
        SUM(Lect_Hours) AS Lect_Hours,
        SUM(Sem_Hours) AS Sem_Hours,
        SUM(Lab_Hours) AS Lab_Hours,
        SUM(Pract_Hours) AS Pract_Hours
    FROM SubjectData sd
    GROUP BY
        Subject_ID,
        Subject_Name,
        Num_Term
    ORDER BY Subject_Name;
END
GO
