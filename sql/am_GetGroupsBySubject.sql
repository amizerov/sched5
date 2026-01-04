-- =============================================
-- Процедура: am_GetGroupsBySubject
-- Описание: Получает список групп студентов по предмету
-- Дата создания: 2025-12-29
-- =============================================
USE [NewStud];
GO

SET ANSI_NULLS ON;
GO

SET QUOTED_IDENTIFIER ON;
GO

CREATE OR ALTER PROC dbo.am_GetGroupsBySubject
    @Nfirm      INT,              -- факультет (Firm.NFirm)
    @Subject_ID INT,              -- Subject_Name.PrK_Subject_Name
    @Year_Enter INT       = NULL, -- год набора (опционально)
    @Plan_ID    INT       = NULL, -- Educ_Plan.PrK_Plan (опционально)
    @Num_Term   INT       = NULL, -- семестр в терминах плана (1..12), опционально
    @OnlyActive BIT       = 1     -- 1 = только группы с активными студентами, 0 = все
AS
BEGIN
    SET NOCOUNT ON;

    /* Последний статус по каждому студенту */
    WITH LatestStatus AS (
        SELECT
            s.FK_Entrant,
            s.NFirm,
            s.FK_Status_Type,
            s.Status_Date,
            ROW_NUMBER() OVER (
                PARTITION BY s.FK_Entrant
                ORDER BY s.Status_Date DESC, s.PrK_Status DESC
            ) AS rn
        FROM dbo.Status s
    ),
    Cand AS (
        SELECT
            ep.PrK_Plan            AS Plan_ID,
            ep.Name_Plan           AS Plan_Name,
            sp.PrK_Sub_Plan        AS Sub_Plan_ID,
            sp.Sub_Plan_Name,
            gs.PrK_Group_Stud      AS Group_ID,
            gs.Owner,
            gs.Group_Name,
            pye.Year_Enter,
            ct.Num_Term
        FROM dbo.Subject_Name_Order sno
        JOIN dbo.Educ_Plan ep
          ON ep.PrK_Plan = sno.FK_Plan
         AND ep.Nfirm    = sno.Nfirm
        JOIN dbo.Comp_Term ct
          ON ct.Nfirm      = sno.Nfirm
         AND ct.CodOrderID = sno.PrK_Subject_Order
        JOIN dbo.Sub_Plan sp
          ON sp.Nfirm        = ct.Nfirm
         AND sp.PrK_Sub_Plan = ct.FK_Sub_Plan
        JOIN dbo.Group_Stud gs
          ON gs.Nfirm       = sp.Nfirm
         AND gs.FK_Sub_Plan = sp.PrK_Sub_Plan
        JOIN dbo.Plan_Year_Enter pye
          ON pye.Nfirm         = gs.Nfirm
         AND pye.PrK_Plan_Year = gs.FK_Plan_Year
        JOIN dbo.Subject_Name sn
          ON sn.PrK_Subject_Name = sno.FK_Subject_Name
         AND sn.Nfirm            = sno.Sub_Nfirm
        WHERE ep.Nfirm = @Nfirm
          AND sn.PrK_Subject_Name = @Subject_ID
          AND (@Plan_ID  IS NULL OR ep.PrK_Plan  = @Plan_ID)
          AND (@Num_Term IS NULL OR ct.Num_Term  = @Num_Term)
          AND (@Year_Enter IS NULL OR pye.Year_Enter = @Year_Enter)
          AND (sno.Sup_Property IS NULL OR sno.Sup_Property <> 55)
          AND sp.IsExt <> 55
          AND (
                @Year_Enter IS NULL
                OR (ct.Beg_Act <= @Year_Enter AND (ct.End_Act = 0 OR ct.End_Act >= @Year_Enter))
              )
    )
    SELECT
        c.Plan_ID,
        c.Plan_Name,
        c.Sub_Plan_ID,
        c.Sub_Plan_Name,
        c.Group_ID,
        c.Group_Name,
        c.Year_Enter,
        c.Num_Term,
        Active_Students = SUM(CASE WHEN ls.FK_Status_Type IN (1,2,3,4,5,9) THEN 1 ELSE 0 END)
    FROM Cand c
    LEFT JOIN dbo.Entrant en
      ON en.Nfirm         = @Nfirm
     AND en.FK_Group_Stud = c.Group_ID
     AND en.Owner_Group   = c.Owner
    LEFT JOIN LatestStatus ls
      ON ls.FK_Entrant = en.PrK_Entrant
     AND ls.rn = 1
    GROUP BY
        c.Plan_ID, c.Plan_Name,
        c.Sub_Plan_ID, c.Sub_Plan_Name,
        c.Group_ID, c.Group_Name,
        c.Year_Enter, c.Num_Term
    HAVING (@OnlyActive = 0)
        OR (SUM(CASE WHEN ls.FK_Status_Type IN (1,2,3,4,5,9) THEN 1 ELSE 0 END) > 0)
    ORDER BY c.Year_Enter DESC, c.Sub_Plan_Name, c.Group_Name;
END
GO

-- Примеры использования:

-- 1. Получить все группы для предмета на факультете
-- EXEC dbo.am_GetGroupsBySubject @Nfirm = 1, @Subject_ID = 123;

-- 2. Получить группы для предмета с фильтром по году набора
-- EXEC dbo.am_GetGroupsBySubject @Nfirm = 1, @Subject_ID = 123, @Year_Enter = 2023;

-- 3. Получить группы для предмета по конкретному плану
-- EXEC dbo.am_GetGroupsBySubject @Nfirm = 1, @Subject_ID = 123, @Plan_ID = 5;

-- 4. Получить группы для предмета по семестру
-- EXEC dbo.am_GetGroupsBySubject @Nfirm = 1, @Subject_ID = 123, @Num_Term = 1;

-- 5. Получить все группы (включая без активных студентов)
-- EXEC dbo.am_GetGroupsBySubject @Nfirm = 1, @Subject_ID = 123, @OnlyActive = 0;

-- 6. Комбинация всех параметров
-- EXEC dbo.am_GetGroupsBySubject 
--     @Nfirm = 1, 
--     @Subject_ID = 123, 
--     @Year_Enter = 2023, 
--     @Plan_ID = 5, 
--     @Num_Term = 1, 
--     @OnlyActive = 1;
