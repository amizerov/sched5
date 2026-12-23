-- Parameters: @timetable_id, @faculty_nfirm, @workload_teacher_id, @workload_department_id,
-- @prepod_id, @linked_by, @local_name, @workload_name.
SET XACT_ABORT ON;
BEGIN TRANSACTION;

IF NOT EXISTS (
    SELECT 1
    FROM dbo.Timetable AS timetable WITH (HOLDLOCK)
    INNER JOIN dbo.Facultet AS faculty WITH (HOLDLOCK) ON faculty.id = timetable.facultet_id
    INNER JOIN dbo.Prepod AS prepod WITH (HOLDLOCK) ON prepod.id = @prepod_id
    INNER JOIN nagruzka.dbo.Teacher AS teacher WITH (HOLDLOCK)
      ON teacher.Prk_Teacher = @workload_teacher_id AND teacher.Dept_Num = @workload_department_id
    WHERE timetable.id = @timetable_id
      AND timetable.status <> N'archived'
      AND faculty.NFirm = @faculty_nfirm
      AND CONVERT(varbinary(8000), prepod.[Name]) = CONVERT(varbinary(8000), @local_name)
      AND CONVERT(varbinary(8000), CONVERT(nvarchar(4000), CONCAT(
          RTRIM(teacher.Last_Name), N' ', RTRIM(teacher.First_Name), N' ', RTRIM(teacher.Second_Name)
      ))) = CONVERT(varbinary(8000), @workload_name)
)
    THROW 51021, N'Расписание или данные преподавателя изменились. Обновите поиск.', 1;

DECLARE @existing_prepod_id int;

SELECT @existing_prepod_id = prepod_id
FROM dbo.TeacherWorkloadLink WITH (UPDLOCK, HOLDLOCK)
WHERE faculty_nfirm = @faculty_nfirm
  AND workload_teacher_id = @workload_teacher_id
  AND workload_department_id = @workload_department_id;

IF @existing_prepod_id IS NOT NULL AND @existing_prepod_id <> @prepod_id
    THROW 51020, N'Эта запись нагрузки уже связана с другим преподавателем расписания.', 1;

IF @existing_prepod_id IS NULL
    INSERT INTO dbo.TeacherWorkloadLink
        (faculty_nfirm, workload_teacher_id, workload_department_id, prepod_id, linked_by)
    VALUES (@faculty_nfirm, @workload_teacher_id, @workload_department_id, @prepod_id, @linked_by);

COMMIT;
