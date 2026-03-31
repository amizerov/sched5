USE [msu_sched]
GO

SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO

ALTER PROC [dbo].[GetTeachers]
    @Nfirm INT,
    @Subj NVARCHAR(200),
    @YearsBack INT = 15
AS
BEGIN
    SET NOCOUNT ON;

    ;WITH SubjectYears AS (
        SELECT
            ta.Fk_Teacher,
            ey.Start_Year
        FROM nagruzka..Teacher_Activity ta
        JOIN nagruzka..Subject_Name sn
            ON sn.Prk_Subject_Id = ta.Fk_Subject_Id
        JOIN nagruzka..Educ_Year ey
            ON ey.Prk_Educ_Year = ta.Fk_Educ_Year
        WHERE sn.Full_Subject_Name = @Subj
          AND ey.Start_Year > YEAR(GETDATE()) - @YearsBack
        GROUP BY
            ta.Fk_Teacher,
            ey.Start_Year
    )
    SELECT
        t.Prk_Teacher AS prepod_id,
        t.Last_Name,
        t.First_Name,
        t.Second_Name,
        MIN(sy.Start_Year) AS First_Year,
        MAX(sy.Start_Year) AS Last_Year,
        COUNT(*) AS Count_Years,
        cp.Post_Name
    FROM SubjectYears sy
    JOIN nagruzka..Teacher t
        ON t.Prk_Teacher = sy.Fk_Teacher
    OUTER APPLY (
        SELECT TOP (1)
            LTRIM(RTRIM(p.Name_Post)) AS Post_Name
        FROM nagruzka..Teacher_Position tp
        JOIN nagruzka..Post p
            ON p.Prk_Post = tp.Fk_Post
        WHERE tp.Fk_Teacher = t.Prk_Teacher
          AND tp.Dept_Num = @Nfirm
          AND ISNULL(tp.Is_Current, 0) = 1
        ORDER BY
            ISNULL(tp.Date_Post, '19000101') DESC,
            tp.Rec_No DESC
    ) cp
    WHERE cp.Post_Name IS NOT NULL
    GROUP BY
        t.Prk_Teacher,
        t.Last_Name,
        t.First_Name,
        t.Second_Name,
        cp.Post_Name
    ORDER BY
        Count_Years DESC,
        MAX(sy.Start_Year) DESC,
        t.Last_Name,
        t.First_Name,
        t.Second_Name;
END
GO