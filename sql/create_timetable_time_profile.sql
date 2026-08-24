USE [msu_sched];
GO

DECLARE @timetable_id INT = 2204;
DECLARE @name NVARCHAR(255) = N'Бакалавриат · 1 курс · очная';
DECLARE @education_level_id INT = 2;
DECLARE @course_no INT = 1;
DECLARE @education_form_id INT = 1;
DECLARE @default_bell_schema_id INT = 1;
DECLARE @days_xml NVARCHAR(MAX) = N'<days><day dayOfWeek="2" mode="schema" bellSchemaId="2" /><day dayOfWeek="5" mode="no_guides" /></days>';

-- APP_QUERY_BEGIN
IF @education_level_id IS NULL
   AND @course_no IS NULL
   AND @education_form_id IS NULL
   AND EXISTS
   (
       SELECT 1
       FROM dbo.TimetableTimeProfile WITH (UPDLOCK, HOLDLOCK)
       WHERE timetable_id = @timetable_id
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
         AND education_level_id = @education_level_id
         AND course_no = @course_no
         AND education_form_id = @education_form_id
   )
    THROW 51111, N'Для этого расписания, уровня, курса и формы профиль уже существует.', 1;

INSERT INTO dbo.TimetableTimeProfile
(
    timetable_id,
    [name],
    education_level_id,
    course_no,
    education_form_id,
    default_bell_schema_id
)
VALUES
(
    @timetable_id,
    @name,
    @education_level_id,
    @course_no,
    @education_form_id,
    @default_bell_schema_id
);

DECLARE @profile_id INT = CONVERT(INT, SCOPE_IDENTITY());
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

SELECT id, row_version
FROM dbo.TimetableTimeProfile
WHERE id = @profile_id;

