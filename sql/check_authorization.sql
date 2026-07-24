USE [msu_sched];
GO

/*
  Диагностический запуск в SSMS.
  Приложение передаёт те же параметры и исполняет часть после APP_QUERY_START.
*/
DECLARE @actor_user_id nvarchar(255) = N'local:1';
DECLARE @actor_login nvarchar(255) = N'admin';
DECLARE @permission_code nvarchar(100) = N'schedule.edit';
DECLARE @resource_type nvarchar(30) = N'timetable';
DECLARE @resource_id int = 2204;

-- APP_QUERY_START
SET NOCOUNT ON;

IF OBJECT_ID(N'dbo.AppUser', N'U') IS NULL
   OR OBJECT_ID(N'dbo.UserRoleScope', N'U') IS NULL
   OR OBJECT_ID(N'dbo.RolePermission', N'U') IS NULL
BEGIN
  THROW 51201, N'Не установлена модель ролей. Выполните sql/update_authorization_roles.sql в базе msu_sched.', 1;
END;

DECLARE @faculty_id int = NULL;
DECLARE @timetable_id int = NULL;
DECLARE @lifecycle_status nvarchar(20) = NULL;
DECLARE @resource_found bit = 0;

IF @resource_type = N'university'
BEGIN
  SET @resource_found = 1;
END
ELSE IF @resource_type = N'faculty'
BEGIN
  SELECT
    @faculty_id = faculty.id,
    @resource_found = 1
  FROM dbo.Facultet faculty
  WHERE faculty.id = @resource_id;
END
ELSE IF @resource_type = N'timetable'
BEGIN
  SELECT
    @faculty_id = timetable.facultet_id,
    @timetable_id = timetable.id,
    @lifecycle_status = timetable.status,
    @resource_found = 1
  FROM dbo.Timetable timetable
  WHERE timetable.id = @resource_id;
END
ELSE IF @resource_type = N'series'
BEGIN
  SELECT
    @faculty_id = timetable.facultet_id,
    @timetable_id = timetable.id,
    @lifecycle_status = timetable.status,
    @resource_found = 1
  FROM dbo.Series series
  INNER JOIN dbo.Timetable timetable
    ON timetable.id = series.timetable_id
  WHERE series.id = @resource_id;
END
ELSE IF @resource_type = N'schedule'
BEGIN
  SELECT
    @faculty_id = timetable.facultet_id,
    @timetable_id = timetable.id,
    @lifecycle_status = timetable.status,
    @resource_found = 1
  FROM dbo.Schedule lesson
  INNER JOIN dbo.Series series
    ON series.id = lesson.series_id
  INNER JOIN dbo.Timetable timetable
    ON timetable.id = series.timetable_id
  WHERE lesson.id = @resource_id;
END
ELSE IF @resource_type = N'room_pool'
BEGIN
  SET @resource_found = 1;
END;

IF @resource_found = 0
BEGIN
  THROW 51202, N'Ресурс авторизации не найден или не принадлежит расписанию.', 1;
END;

;WITH Actor AS
(
  SELECT TOP (1) app_user.*
  FROM dbo.AppUser app_user
  WHERE app_user.is_active = 1
    AND
    (
      app_user.external_subject = @actor_user_id
      OR app_user.login = @actor_login
    )
  ORDER BY
    CASE WHEN app_user.external_subject = @actor_user_id THEN 0 ELSE 1 END,
    app_user.id
)
SELECT
  app_user.id AS app_user_id,
  app_user.login,
  role_row.code AS role_code,
  scope.scope_type,
  scope.scope_id,
  @resource_type AS resource_type,
  @resource_id AS resource_id,
  @faculty_id AS faculty_id,
  @timetable_id AS timetable_id,
  @lifecycle_status AS lifecycle_status
FROM Actor app_user
INNER JOIN dbo.UserRoleScope scope
  ON scope.user_id = app_user.id
INNER JOIN dbo.[Role] role_row
  ON role_row.id = scope.role_id
 AND role_row.is_active = 1
INNER JOIN dbo.RolePermission role_permission
  ON role_permission.role_id = role_row.id
INNER JOIN dbo.Permission permission_row
  ON permission_row.id = role_permission.permission_id
WHERE permission_row.code = @permission_code
  AND (scope.valid_from IS NULL OR scope.valid_from <= SYSUTCDATETIME())
  AND (scope.valid_to IS NULL OR scope.valid_to > SYSUTCDATETIME());
