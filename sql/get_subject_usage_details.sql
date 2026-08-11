SET NOCOUNT ON;

SELECT
    activity.Fk_Subject_Id AS subject_id,
    activity.NFirm AS subject_nfirm,

    NULLIF(LTRIM(RTRIM(CONVERT(nvarchar(200), subject_name.Full_Subject_Name))), N'') AS subject_name,

    educ_year.Prk_Educ_Year AS educ_year_id,
    NULLIF(LTRIM(RTRIM(educ_year.Educ_Year)), N'') AS educ_year,
    educ_year.Start_Year AS start_year,

    teacher.Prk_Teacher AS teacher_id,
    NULLIF(LTRIM(RTRIM(
        COALESCE(teacher.Last_Name, N'') + N' ' +
        COALESCE(teacher.First_Name, N'') + N' ' +
        COALESCE(teacher.Second_Name, N'')
    )), N'') AS teacher_name,

    activity.Dept_Num AS source_faculty_id,
    NULLIF(LTRIM(RTRIM(source_department.Dept_Name)), N'') AS source_faculty_name,

    activity.Target_Dept_Num AS target_faculty_id,
    NULLIF(LTRIM(RTRIM(target_department.Dept_Name)), N'') AS target_faculty_name,

    activity.Fk_Activity_Type AS activity_type_id,
    NULLIF(LTRIM(RTRIM(activity_type.Activity_Name)), N'') AS activity_name,

    activity.Course,
    activity.Term,

    activity.Quan_Hour_Week,
    activity.Quan_Hour_Term,

    activity.Quan_Budget_Stud,
    activity.Quan_Pay_Stud,
    activity.Quan_Group,

    activity.Plan_Fact
FROM nagruzka.dbo.Teacher_Activity AS activity
INNER JOIN nagruzka.dbo.Subject_Name AS subject_name
    ON subject_name.Prk_Subject_Id = activity.Fk_Subject_Id
   AND subject_name.NFirm = activity.NFirm
INNER JOIN nagruzka.dbo.Teacher AS teacher
    ON teacher.Prk_Teacher = activity.Fk_Teacher
   AND teacher.Dept_Num = activity.Dept_Num
LEFT JOIN nagruzka.dbo.Educ_Year AS educ_year
    ON educ_year.Prk_Educ_Year = activity.Fk_Educ_Year
LEFT JOIN nagruzka.dbo.Department AS source_department
    ON source_department.Dept_Num = activity.Dept_Num
LEFT JOIN nagruzka.dbo.Department AS target_department
    ON target_department.Dept_Num = activity.Target_Dept_Num
LEFT JOIN nagruzka.dbo.Activity_Type AS activity_type
    ON activity_type.Prk_Activity_Type = activity.Fk_Activity_Type
WHERE activity.Fk_Subject_Id = @subject_id
  AND activity.NFirm = @nfirm
ORDER BY
    educ_year.Start_Year DESC,
    target_department.Dept_Name,
    teacher.Last_Name,
    teacher.First_Name,
    teacher.Second_Name;
