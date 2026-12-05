USE [msu_sched];
GO

/*
  Диагностический запуск в SSMS.
  Запрос не принимает решение о доступе к изменению: он формирует подпись роли
  и признак университетской области для интерфейса.
*/
DECLARE @actor_user_id nvarchar(255) = N'local:1';
DECLARE @actor_login nvarchar(255) = N'admin';

-- APP_QUERY_START
SET NOCOUNT ON;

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
SELECT DISTINCT
  role_row.code AS role_code,
  role_row.name AS role_name,
  scope.scope_type,
  CONVERT(bit, CASE WHEN EXISTS
  (
    SELECT 1
    FROM dbo.RolePermission role_permission
    INNER JOIN dbo.Permission permission_row
      ON permission_row.id = role_permission.permission_id
    WHERE role_permission.role_id = role_row.id
      AND permission_row.code = N'schedule.edit'
  )
  AND scope.scope_type = N'university'
  AND role_row.code <> N'faculty_dispatcher'
  THEN 1 ELSE 0 END) AS can_select_any_faculty
FROM Actor app_user
INNER JOIN dbo.UserRoleScope scope
  ON scope.user_id = app_user.id
INNER JOIN dbo.[Role] role_row
  ON role_row.id = scope.role_id
 AND role_row.is_active = 1
WHERE (scope.valid_from IS NULL OR scope.valid_from <= SYSUTCDATETIME())
  AND (scope.valid_to IS NULL OR scope.valid_to > SYSUTCDATETIME())
ORDER BY role_row.name;
