-- Значения для самостоятельной проверки в SSMS:
DECLARE @faculty_nfirm INT = 5;
DECLARE @timetable_id INT = 2204;

-- APP_QUERY_START
SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRANSACTION;

DECLARE @target_facultet_id INT = NULL;
DECLARE @target_status NVARCHAR(20) = NULL;

SELECT
    @target_facultet_id = timetable.facultet_id,
    @target_status = timetable.status
FROM msu_sched.dbo.Timetable AS timetable WITH (UPDLOCK, HOLDLOCK)
INNER JOIN msu_sched.dbo.Facultet AS faculty
    ON faculty.id = timetable.facultet_id
WHERE timetable.id = @timetable_id
  AND faculty.NFirm = @faculty_nfirm;

IF @target_facultet_id IS NULL
BEGIN
    THROW 51000, N'Расписание не найдено в выбранном факультете.', 1;
END;

IF @target_status = N'archived'
BEGIN
    THROW 51001, N'Архивное расписание нельзя назначить рабочим. Сначала верните его в черновики.', 1;
END;

UPDATE msu_sched.dbo.Timetable
SET
    is_working = 0,
    working_selected_at = NULL,
    updated_at = GETDATE()
WHERE facultet_id = @target_facultet_id
  AND is_working = 1
  AND id <> @timetable_id;

UPDATE msu_sched.dbo.Timetable
SET
    is_working = 1,
    working_selected_at = SYSUTCDATETIME(),
    updated_at = GETDATE()
WHERE id = @timetable_id;

COMMIT TRANSACTION;

SELECT
    timetable.id,
    timetable.name,
    timetable.academic_year,
    timetable.period_name,
    timetable.status,
    timetable.is_working,
    timetable.working_selected_at
FROM msu_sched.dbo.Timetable AS timetable
WHERE timetable.id = @timetable_id;
