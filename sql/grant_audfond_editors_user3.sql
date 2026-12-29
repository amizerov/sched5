-- SQL Server. Set the approved expiration time in UTC before running.
USE msu_sched;
GO

DECLARE @login NVARCHAR(255) = N'user3';
DECLARE @valid_to DATETIME2(3) = NULL;
DECLARE @now DATETIME2(3) = SYSUTCDATETIME();

IF @valid_to IS NULL OR @valid_to <= @now
  THROW 50001, N'Укажите согласованный срок окончания доступа в UTC.', 1;

SET XACT_ABORT ON;
BEGIN TRANSACTION;

DECLARE @user_id BIGINT;
SELECT @user_id = id FROM dbo.AppUser WITH (UPDLOCK, HOLDLOCK) WHERE login = @login AND is_active = 1;
IF @user_id IS NULL
  THROW 50002, N'Активная учётная запись не найдена.', 1;

DECLARE @editor_roles TABLE (id INT NOT NULL PRIMARY KEY);
INSERT INTO @editor_roles (id)
SELECT id FROM dbo.[Role] WHERE code IN (N'building_editor', N'room_editor') AND is_active = 1;

IF (SELECT COUNT(*) FROM @editor_roles) <> 2
  THROW 50003, N'Сначала установите обе роли редакторов аудиторного фонда.', 1;

UPDATE grant_row
SET valid_from = @now, valid_to = @valid_to
FROM dbo.UserRoleScope AS grant_row
JOIN @editor_roles AS role_row ON role_row.id = grant_row.role_id
WHERE grant_row.user_id = @user_id AND grant_row.scope_type = N'university'
  AND grant_row.valid_to <= @now;

INSERT INTO dbo.UserRoleScope (user_id, role_id, scope_type, scope_id, valid_from, valid_to)
SELECT @user_id, role_row.id, N'university', NULL, @now, @valid_to
FROM @editor_roles AS role_row
WHERE NOT EXISTS (
  SELECT 1 FROM dbo.UserRoleScope AS grant_row WITH (UPDLOCK, HOLDLOCK)
  WHERE grant_row.user_id = @user_id AND grant_row.role_id = role_row.id
    AND grant_row.scope_type = N'university'
);

COMMIT TRANSACTION;

SELECT role_row.code, grant_row.valid_from, grant_row.valid_to
FROM dbo.UserRoleScope AS grant_row
JOIN dbo.[Role] AS role_row ON role_row.id = grant_row.role_id
JOIN @editor_roles AS editor_role ON editor_role.id = grant_row.role_id
WHERE grant_row.user_id = @user_id AND grant_row.scope_type = N'university';
