USE [msu_sched];
GO

DECLARE @profile_id INT = 1;
DECLARE @timetable_id INT = 2204;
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

DELETE FROM dbo.TimetableTimeProfile
OUTPUT DELETED.id
WHERE id = @profile_id
  AND timetable_id = @timetable_id
  AND row_version = @expected_row_version;

IF @@ROWCOUNT = 0
    THROW 51113, N'Профиль уже изменён другим пользователем. Загрузите актуальные данные.', 1;

