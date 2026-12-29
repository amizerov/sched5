-- SQL Server. Requires the existing authorization schema.
USE msu_sched;
GO

SET XACT_ABORT ON;
BEGIN TRANSACTION;

IF COL_LENGTH(N'dbo.Building', N'audfond_building_id') IS NULL
  ALTER TABLE dbo.Building ADD audfond_building_id INT NULL;

IF NOT EXISTS (
  SELECT 1 FROM sys.indexes
  WHERE object_id = OBJECT_ID(N'dbo.Building') AND name = N'UX_Building_AudfondId'
)
  EXEC(N'CREATE UNIQUE INDEX UX_Building_AudfondId ON dbo.Building(audfond_building_id)
         WHERE audfond_building_id IS NOT NULL;');

INSERT INTO dbo.Permission (code, name, description)
SELECT N'building.create', N'Создание корпусов', N'Добавление корпусов в аудиторный фонд.'
WHERE NOT EXISTS (SELECT 1 FROM dbo.Permission WITH (UPDLOCK, HOLDLOCK) WHERE code = N'building.create');

INSERT INTO dbo.[Role] (code, name, description)
SELECT source.code, source.name, source.description
FROM (VALUES
  (N'building_editor', N'Редактор корпусов', N'Создание корпусов аудиторного фонда.'),
  (N'room_editor', N'Редактор аудиторий', N'Создание и редактирование аудиторий.')
) AS source(code, name, description)
WHERE NOT EXISTS (SELECT 1 FROM dbo.[Role] WITH (UPDLOCK, HOLDLOCK) WHERE code = source.code);

INSERT INTO dbo.RolePermission (role_id, permission_id)
SELECT role_row.id, permission.id
FROM (VALUES
  (N'building_editor', N'building.create'),
  (N'building_editor', N'section.audfond.view'),
  (N'room_editor', N'room.manage'),
  (N'room_editor', N'section.audfond.view'),
  (N'system_admin', N'building.create')
) AS source(role_code, permission_code)
JOIN dbo.[Role] AS role_row ON role_row.code = source.role_code
JOIN dbo.Permission AS permission ON permission.code = source.permission_code
WHERE NOT EXISTS (
  SELECT 1 FROM dbo.RolePermission WITH (UPDLOCK, HOLDLOCK)
  WHERE role_id = role_row.id AND permission_id = permission.id
);

DECLARE @admin_id BIGINT;
SELECT @admin_id = id
FROM dbo.AppUser WITH (UPDLOCK, HOLDLOCK)
WHERE login = N'admin' AND is_active = 1;

IF @admin_id IS NOT NULL
BEGIN
  UPDATE grant_row
  SET valid_from = NULL, valid_to = NULL
  FROM dbo.UserRoleScope AS grant_row
  JOIN dbo.[Role] AS role_row ON role_row.id = grant_row.role_id
  WHERE grant_row.user_id = @admin_id
    AND grant_row.scope_type = N'university' AND grant_row.scope_id IS NULL
    AND role_row.code IN (N'building_editor', N'room_editor')
    AND (grant_row.valid_from IS NOT NULL OR grant_row.valid_to IS NOT NULL);

  INSERT INTO dbo.UserRoleScope (user_id, role_id, scope_type, scope_id)
  SELECT @admin_id, role_row.id, N'university', NULL
  FROM dbo.[Role] AS role_row
  WHERE role_row.code IN (N'building_editor', N'room_editor')
    AND NOT EXISTS (
      SELECT 1 FROM dbo.UserRoleScope AS grant_row WITH (UPDLOCK, HOLDLOCK)
      WHERE grant_row.user_id = @admin_id AND grant_row.role_id = role_row.id
        AND grant_row.scope_type = N'university' AND grant_row.scope_id IS NULL
    );
END;

COMMIT TRANSACTION;
