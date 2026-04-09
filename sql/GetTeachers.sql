USE [msu_sched]
GO

SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO

ALTER PROC [dbo].[GetTeachers]
    @Nfirm INT,                  -- факультет / подразделение, для которого ищем преподавателей
    @Subj NVARCHAR(200),         -- точное название дисциплины
    @YearsBack INT = 10          -- глубина поиска по годам назад
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @MinYear INT = YEAR(GETDATE()) - @YearsBack;

    -------------------------------------------------------------------------
    -- 1. Все учебные годы, когда преподаватель вел указанную дисциплину
    -------------------------------------------------------------------------
    IF OBJECT_ID('tempdb..#SubjectYears') IS NOT NULL
        DROP TABLE #SubjectYears;

    SELECT
        ta.Fk_Teacher,
        ey.Start_Year
    INTO #SubjectYears
    FROM nagruzka..Teacher_Activity ta
    INNER JOIN nagruzka..Subject_Name sn
        ON sn.Prk_Subject_Id = ta.Fk_Subject_Id
    INNER JOIN nagruzka..Educ_Year ey
        ON ey.Prk_Educ_Year = ta.Fk_Educ_Year
    WHERE
        sn.Full_Subject_Name = @Subj
        AND ey.Start_Year > @MinYear
    GROUP BY
        ta.Fk_Teacher,
        ey.Start_Year;

    -------------------------------------------------------------------------
    -- 2. Проверяем, есть ли среди найденных преподавателей те,
    --    кто сейчас числится на запрошенном факультете.
    --    Если нет, включаем fallback.
    -------------------------------------------------------------------------
    DECLARE @UseFallback BIT = 0;

    IF NOT EXISTS
    (
        SELECT 1
        FROM #SubjectYears sy
        INNER JOIN nagruzka..Teacher_Position tp
            ON tp.Fk_Teacher = sy.Fk_Teacher
           AND ISNULL(tp.Is_Current, 0) = 1
           AND tp.Dept_Num = @Nfirm
    )
    BEGIN
        SET @UseFallback = 1;
    END;

    ;WITH
    -------------------------------------------------------------------------
    -- 3. Статистика преподавания предмета по преподавателю
    -------------------------------------------------------------------------
    TeacherStats AS
    (
        SELECT
            sy.Fk_Teacher,
            MIN(sy.Start_Year) AS First_Year,
            MAX(sy.Start_Year) AS Last_Year,
            COUNT(*) AS Count_Years
        FROM #SubjectYears sy
        GROUP BY
            sy.Fk_Teacher
    ),

    -------------------------------------------------------------------------
    -- 4. Кандидаты на текущую должность преподавателя
    -------------------------------------------------------------------------
    CurrentPositionCandidates AS
    (
        SELECT
            tp.Fk_Teacher,
            tp.Dept_Num,
            LTRIM(RTRIM(p.Name_Post)) AS Post_Name,
            CASE
                WHEN tp.Dept_Num = @Nfirm THEN 'requested'
                ELSE 'fallback'
            END AS Dept_Source,
            ROW_NUMBER() OVER
            (
                PARTITION BY tp.Fk_Teacher
                ORDER BY
                    CASE WHEN tp.Dept_Num = @Nfirm THEN 0 ELSE 1 END,
                    ISNULL(tp.Date_Post, '19000101') DESC,
                    tp.Rec_No DESC
            ) AS rn
        FROM nagruzka..Teacher_Position tp
        INNER JOIN nagruzka..Post p
            ON p.Prk_Post = tp.Fk_Post
        WHERE
            ISNULL(tp.Is_Current, 0) = 1
            AND
            (
                (@UseFallback = 0 AND tp.Dept_Num = @Nfirm)
                OR
                (@UseFallback = 1)
            )
    ),

    -------------------------------------------------------------------------
    -- 5. Выбранная текущая должность преподавателя
    -------------------------------------------------------------------------
    CurrentPosition AS
    (
        SELECT
            c.Fk_Teacher,
            c.Dept_Num,
            c.Post_Name,
            c.Dept_Source
        FROM CurrentPositionCandidates c
        WHERE c.rn = 1
    ),

    -------------------------------------------------------------------------
    -- 6. Текущий факультет преподавателя
    --    Dept_Num соответствует newstud..Firm.NFirm
    -------------------------------------------------------------------------
    CurrentFaculty AS
    (
        SELECT
            cp.Fk_Teacher,
            d.Dept_Num AS Current_Faculty_Id,
            COALESCE(f.Name_Firm, d.Dept_Name) AS Current_Faculty_Name
        FROM CurrentPosition cp
        LEFT JOIN nagruzka..Department d
            ON d.Dept_Num = cp.Dept_Num
        LEFT JOIN newstud..Firm f
            ON f.NFirm = d.Dept_Num
    ),

    -------------------------------------------------------------------------
    -- 7. Кандидаты на "последний факультет, где преподаватель вел предмет"
    --
    -- Предполагается, что в Teacher_Activity есть поле Dept_Num.
    -- Если оно у вас называется иначе, замените только ta.Dept_Num ниже.
    -------------------------------------------------------------------------
    LastSubjectFacultyCandidates AS
    (
        SELECT
            ta.Fk_Teacher,
            ey.Start_Year,
            ta.Dept_Num,
            ROW_NUMBER() OVER
            (
                PARTITION BY ta.Fk_Teacher
                ORDER BY
                    ey.Start_Year DESC,
                    ta.Rec_No DESC
            ) AS rn
        FROM nagruzka..Teacher_Activity ta
        INNER JOIN nagruzka..Subject_Name sn
            ON sn.Prk_Subject_Id = ta.Fk_Subject_Id
        INNER JOIN nagruzka..Educ_Year ey
            ON ey.Prk_Educ_Year = ta.Fk_Educ_Year
        WHERE
            sn.Full_Subject_Name = @Subj
            AND ey.Start_Year > @MinYear
    ),

    -------------------------------------------------------------------------
    -- 8. Последний факультет, где преподаватель вел предмет
    -------------------------------------------------------------------------
    LastSubjectFaculty AS
    (
        SELECT
            l.Fk_Teacher,
            l.Start_Year AS Last_Subject_Faculty_Year,
            d.Dept_Num AS Last_Subject_Faculty_Id,
            COALESCE(f.Name_Firm, d.Dept_Name) AS Last_Subject_Faculty_Name
        FROM LastSubjectFacultyCandidates l
        LEFT JOIN nagruzka..Department d
            ON d.Dept_Num = l.Dept_Num
        LEFT JOIN newstud..Firm f
            ON f.NFirm = d.Dept_Num
        WHERE l.rn = 1
    )

    -------------------------------------------------------------------------
    -- 9. Финальный результат
    -------------------------------------------------------------------------
    SELECT
        t.Prk_Teacher AS prepod_id,
        t.Last_Name,
        t.First_Name,
        t.Second_Name,

        ts.First_Year,
        ts.Last_Year,
        ts.Count_Years,

        cp.Post_Name,
        cp.Dept_Num AS current_dept_num,
        cp.Dept_Source,

        cf.Current_Faculty_Id,
        cf.Current_Faculty_Name,

        lsf.Last_Subject_Faculty_Year,
        lsf.Last_Subject_Faculty_Id,
        lsf.Last_Subject_Faculty_Name
    FROM TeacherStats ts
    INNER JOIN nagruzka..Teacher t
        ON t.Prk_Teacher = ts.Fk_Teacher
    INNER JOIN CurrentPosition cp
        ON cp.Fk_Teacher = ts.Fk_Teacher
    LEFT JOIN CurrentFaculty cf
        ON cf.Fk_Teacher = ts.Fk_Teacher
    LEFT JOIN LastSubjectFaculty lsf
        ON lsf.Fk_Teacher = ts.Fk_Teacher
    ORDER BY
        ts.Count_Years DESC,
        ts.Last_Year DESC,
        t.Last_Name,
        t.First_Name,
        t.Second_Name;

    DROP TABLE #SubjectYears;
END
GO