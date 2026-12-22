/* Справочники ФИО без условий по факультету, дисциплине и нагрузке. */
SELECT
    prepod.id,
    LTRIM(RTRIM(prepod.[Name])) COLLATE DATABASE_DEFAULT AS full_name,
    CAST(NULL AS int) AS department_id,
    CAST(NULL AS nvarchar(255)) AS department_name
FROM msu_sched.dbo.Prepod AS prepod
WHERE NULLIF(LTRIM(RTRIM(prepod.[Name])), N'') IS NOT NULL;

SELECT
    teacher.Prk_Teacher AS id,
    LTRIM(RTRIM(CONCAT(RTRIM(teacher.Last_Name), N' ',
        RTRIM(teacher.First_Name), N' ', RTRIM(teacher.Second_Name)))) AS full_name,
    teacher.Dept_Num AS department_id,
    COALESCE(RTRIM(firm.Firm_Name), RTRIM(department.Dept_Name)) AS department_name
FROM nagruzka.dbo.Teacher AS teacher
LEFT JOIN NewStud.dbo.Firm AS firm ON firm.NFirm = teacher.Dept_Num
LEFT JOIN nagruzka.dbo.Department AS department ON department.Dept_Num = teacher.Dept_Num
WHERE NULLIF(LTRIM(RTRIM(teacher.Last_Name)), N'') IS NOT NULL;
