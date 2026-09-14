USE [msu_sched];
GO

/*
  Проверка видимости разделов для меню и серверных layout.
  Область назначения роли ограничивает данные внутри раздела, но не скрывает
  сам раздел: точные ресурсы повторно проверяются прикладными authorize().
*/
DECLARE @actor_user_id nvarchar(255) = N'local:1';
DECLARE @actor_login nvarchar(255) = N'admin';

-- APP_QUERY_START
SET NOCOUNT ON;

;WITH Actor AS
(
  SELECT TOP (1) app_user.id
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
SELECT DISTINCT permission_row.code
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
WHERE permission_row.code LIKE N'section.%'
  AND (scope.valid_from IS NULL OR scope.valid_from <= SYSUTCDATETIME())
  AND (scope.valid_to IS NULL OR scope.valid_to > SYSUTCDATETIME())
ORDER BY permission_row.code;
