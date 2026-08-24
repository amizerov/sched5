USE [msu_sched];
GO

DECLARE @profile_id INT = 1;
DECLARE @timetable_id INT = 2204;
DECLARE @name NVARCHAR(255) = N'Бакалавриат · 1 курс · очная';
DECLARE @education_level_id INT = 2;
DECLARE @course_no INT = 1;
DECLARE @education_form_id INT = 1;
DECLARE @default_bell_schema_id INT = 1;
DECLARE @days_xml NVARCHAR(MAX) = N'<days />';
DECLARE @expected_row_version BINARY(8) = 0x0000000000000001;

-- APP_QUERY_BEGIN
IF NOT EXISTS
(
    SELECT 1
    FROM dbo.TimetableTimeProfile WITH (UPDLOCK, HOLDLOCK)
    WHERE id = @profile_id
      AND timetable_id = @timetable_id
)
    THROW 51112, N'Профиль времени не найден.', 1;

IF NOT EXISTS
(
    SELECT 1
    FROM dbo.TimetableTimeProfile WITH (UPDLOCK, HOLDLOCK)
    WHERE id = @profile_id
      AND timetable_id = @timetable_id
      AND row_version = @expected_row_version
)
    THROW 51113, N'Профиль уже изменён другим пользователем. Загрузите актуальные данные.', 1;

IF @education_level_id IS NULL
   AND @course_no IS NULL
   AND @education_form_id IS NULL
   AND EXISTS
   (
       SELECT 1
       FROM dbo.TimetableTimeProfile WITH (UPDLOCK, HOLDLOCK)
       WHERE timetable_id = @timetable_id
         AND id <> @profile_id
         AND education_level_id IS NULL
         AND course_no IS NULL
         AND education_form_id IS NULL
   )
    THROW 51110, N'У расписания уже есть профиль по умолчанию.', 1;

IF @education_level_id IS NOT NULL
   AND EXISTS
   (
       SELECT 1
       FROM dbo.TimetableTimeProfile WITH (UPDLOCK, HOLDLOCK)
       WHERE timetable_id = @timetable_id
         AND id <> @profile_id
         AND education_level_id = @education_level_id
         AND course_no = @course_no
         AND education_form_id = @education_form_id
   )
    THROW 51111, N'Для этого расписания, уровня, курса и формы профиль уже существует.', 1;

DECLARE @updated TABLE (id INT NOT NULL, row_version BINARY(8) NOT NULL);

UPDATE dbo.TimetableTimeProfile
SET [name] = @name,
    education_level_id = @education_level_id,
    course_no = @course_no,
    education_form_id = @education_form_id,
    default_bell_schema_id = @default_bell_schema_id
OUTPUT INSERTED.id, INSERTED.row_version INTO @updated (id, row_version)
WHERE id = @profile_id
  AND timetable_id = @timetable_id
  AND row_version = @expected_row_version;

IF NOT EXISTS (SELECT 1 FROM @updated)
    THROW 51113, N'Профиль уже изменён другим пользователем. Загрузите актуальные данные.', 1;

DELETE FROM dbo.TimetableTimeProfileDay
WHERE profile_id = @profile_id;

DECLARE @days XML = CONVERT(XML, ISNULL(@days_xml, N'<days />'));

INSERT INTO dbo.TimetableTimeProfileDay (profile_id, day_of_week, bell_schema_id)
SELECT
    @profile_id,
    CONVERT(TINYINT, item.node.value('(@dayOfWeek)[1]', 'INT')),
    CASE
        WHEN item.node.value('(@mode)[1]', 'NVARCHAR(20)') = N'no_guides' THEN NULL
        ELSE CONVERT(INT, item.node.value('(@bellSchemaId)[1]', 'INT'))
    END
FROM @days.nodes('/days/day') AS item(node);

SELECT id, row_version FROM @updated;

