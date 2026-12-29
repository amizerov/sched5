USE [msu_sched];
GO

/*
  Идемпотентная миграция локальной модели пользователей и доступа АИС «Расписание».

  dbo.AppUser становится основной таблицей учётных записей.
  Старую dbo.Users скрипт не изменяет и не удаляет: она используется только как
  источник профиля при первом переносе.

  Первый bootstrap переносит профиль admin из dbo.Users, назначает ему
  system_admin и, только если в AppUser ещё нет пароля, задаёт пароль 123
  в виде PBKDF2-SHA512 хеша. Повторный запуск пароль не сбрасывает.
*/
DECLARE @bootstrap_login nvarchar(255) = N'admin';
DECLARE @bootstrap_password_hash nvarchar(255) =
  N'pbkdf2_sha512$210000$RGbiZ4yytBFOdbhnjkPMjQ==$FuuiQEz1q9XrfB39W8u88EyWTcCGXoYM6okBE4NgOZ8dQ4kGxBnBOfCEONvz0QA/HQUG1lUC44VxJYwo+lbflQ==';
EXEC sys.sp_set_session_context
  @key = N'authorization_bootstrap_login',
  @value = @bootstrap_login;
EXEC sys.sp_set_session_context
  @key = N'authorization_bootstrap_password_hash',
  @value = @bootstrap_password_hash;

IF OBJECT_ID(N'dbo.AppUser', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.AppUser
  (
    id bigint IDENTITY(1, 1) NOT NULL
      CONSTRAINT PK_AppUser PRIMARY KEY,
    external_subject nvarchar(255) NULL,
    login nvarchar(255) NOT NULL,
    password_hash nvarchar(255) NULL,
    display_name nvarchar(255) NULL,
    fio nvarchar(255) NULL,
    email nvarchar(320) NULL,
    phone nvarchar(32) NULL,
    avatar varbinary(max) NULL,
    auth_key nvarchar(32) NULL,
    faculty_id int NULL,
    legacy_user_id int NULL,
    is_active bit NOT NULL
      CONSTRAINT DF_AppUser_is_active DEFAULT (1),
    legacy_source nvarchar(50) NULL,
    created_at datetime2(3) NOT NULL
      CONSTRAINT DF_AppUser_created_at DEFAULT (SYSUTCDATETIME()),
    updated_at datetime2(3) NOT NULL
      CONSTRAINT DF_AppUser_updated_at DEFAULT (SYSUTCDATETIME()),
    CONSTRAINT UQ_AppUser_login UNIQUE (login)
  );

  CREATE UNIQUE INDEX UX_AppUser_external_subject
    ON dbo.AppUser(external_subject)
    WHERE external_subject IS NOT NULL;
END;
GO

/* Поддержка повторного запуска поверх ранней версии AppUser. */
IF COL_LENGTH(N'dbo.AppUser', N'password_hash') IS NULL
  ALTER TABLE dbo.AppUser ADD password_hash nvarchar(255) NULL;
IF COL_LENGTH(N'dbo.AppUser', N'fio') IS NULL
  ALTER TABLE dbo.AppUser ADD fio nvarchar(255) NULL;
IF COL_LENGTH(N'dbo.AppUser', N'phone') IS NULL
  ALTER TABLE dbo.AppUser ADD phone nvarchar(32) NULL;
IF COL_LENGTH(N'dbo.AppUser', N'avatar') IS NULL
  ALTER TABLE dbo.AppUser ADD avatar varbinary(max) NULL;
IF COL_LENGTH(N'dbo.AppUser', N'auth_key') IS NULL
  ALTER TABLE dbo.AppUser ADD auth_key nvarchar(32) NULL;
IF COL_LENGTH(N'dbo.AppUser', N'faculty_id') IS NULL
  ALTER TABLE dbo.AppUser ADD faculty_id int NULL;
IF COL_LENGTH(N'dbo.AppUser', N'legacy_user_id') IS NULL
  ALTER TABLE dbo.AppUser ADD legacy_user_id int NULL;
GO

IF OBJECT_ID(N'dbo.[Role]', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.[Role]
  (
    id int IDENTITY(1, 1) NOT NULL
      CONSTRAINT PK_Role PRIMARY KEY,
    code nvarchar(80) NOT NULL,
    name nvarchar(160) NOT NULL,
    description nvarchar(1000) NULL,
    is_active bit NOT NULL
      CONSTRAINT DF_Role_is_active DEFAULT (1),
    CONSTRAINT UQ_Role_code UNIQUE (code)
  );
END;
GO

IF OBJECT_ID(N'dbo.Permission', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.Permission
  (
    id int IDENTITY(1, 1) NOT NULL
      CONSTRAINT PK_Permission PRIMARY KEY,
    code nvarchar(100) NOT NULL,
    name nvarchar(200) NOT NULL,
    description nvarchar(1000) NULL,
    CONSTRAINT UQ_Permission_code UNIQUE (code)
  );
END;
GO

IF OBJECT_ID(N'dbo.RolePermission', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.RolePermission
  (
    role_id int NOT NULL,
    permission_id int NOT NULL,
    CONSTRAINT PK_RolePermission PRIMARY KEY (role_id, permission_id),
    CONSTRAINT FK_RolePermission_Role
      FOREIGN KEY (role_id) REFERENCES dbo.[Role](id),
    CONSTRAINT FK_RolePermission_Permission
      FOREIGN KEY (permission_id) REFERENCES dbo.Permission(id)
  );
END;
GO

IF OBJECT_ID(N'dbo.UserRoleScope', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.UserRoleScope
  (
    id bigint IDENTITY(1, 1) NOT NULL
      CONSTRAINT PK_UserRoleScope PRIMARY KEY,
    user_id bigint NOT NULL,
    role_id int NOT NULL,
    scope_type nvarchar(30) NOT NULL,
    scope_id int NULL,
    valid_from datetime2(3) NULL,
    valid_to datetime2(3) NULL,
    granted_by bigint NULL,
    granted_at datetime2(3) NOT NULL
      CONSTRAINT DF_UserRoleScope_granted_at DEFAULT (SYSUTCDATETIME()),
    CONSTRAINT FK_UserRoleScope_User
      FOREIGN KEY (user_id) REFERENCES dbo.AppUser(id),
    CONSTRAINT FK_UserRoleScope_Role
      FOREIGN KEY (role_id) REFERENCES dbo.[Role](id),
    CONSTRAINT FK_UserRoleScope_GrantedBy
      FOREIGN KEY (granted_by) REFERENCES dbo.AppUser(id),
    CONSTRAINT CK_UserRoleScope_type
      CHECK (scope_type IN (N'university', N'faculty', N'timetable', N'room_pool')),
    CONSTRAINT CK_UserRoleScope_id
      CHECK (
        (scope_type = N'university' AND scope_id IS NULL)
        OR
        (scope_type <> N'university' AND scope_id IS NOT NULL)
      )
  );

  CREATE UNIQUE INDEX UX_UserRoleScope_assignment
    ON dbo.UserRoleScope(user_id, role_id, scope_type, scope_id);
END;
GO

IF OBJECT_ID(N'dbo.AuthSession', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.AuthSession
  (
    id uniqueidentifier NOT NULL
      CONSTRAINT DF_AuthSession_id DEFAULT (NEWSEQUENTIALID())
      CONSTRAINT PK_AuthSession PRIMARY KEY,
    user_id bigint NOT NULL,
    token_hash binary(32) NOT NULL,
    created_at datetime2(3) NOT NULL
      CONSTRAINT DF_AuthSession_created_at DEFAULT (SYSUTCDATETIME()),
    expires_at datetime2(3) NOT NULL,
    revoked_at datetime2(3) NULL,
    last_seen_at datetime2(3) NULL,
    ip_hash binary(32) NULL,
    user_agent nvarchar(500) NULL,
    CONSTRAINT FK_AuthSession_User
      FOREIGN KEY (user_id) REFERENCES dbo.AppUser(id),
    CONSTRAINT UQ_AuthSession_token_hash UNIQUE (token_hash)
  );
END;
GO

DECLARE @permissions TABLE
(
  code nvarchar(100) NOT NULL,
  name nvarchar(200) NOT NULL,
  description nvarchar(1000) NULL
);

INSERT INTO @permissions(code, name, description)
VALUES
  (N'schedule.view', N'Просмотр расписания', N'Просмотр рабочего контекста, серий и занятий.'),
  (N'schedule.edit', N'Редактирование расписания', N'Создание и изменение черновиков, серий и занятий.'),
  (N'schedule.override', N'Ручные изменения занятий', N'Изменение отдельного фактического занятия с защитой ручной правки.'),
  (N'schedule.set_working', N'Выбор рабочего расписания', N'Назначение рабочего расписания факультета.'),
  (N'schedule.validate', N'Проверка расписания', N'Запуск полной проверки ограничений.'),
  (N'schedule.publish', N'Публикация расписания', N'Публикация проверенной неизменяемой ревизии.'),
  (N'schedule.rollback', N'Откат публикации', N'Возврат указателя опубликованной ревизии.'),
  (N'room.manage', N'Управление аудиториями', N'Изменение фонда и характеристик помещений.'),
  (N'building.create', N'Создание корпусов', N'Добавление корпусов в аудиторный фонд.'),
  (N'room.reserve', N'Резервирование аудиторий', N'Назначение и резервирование помещений.'),
  (N'rules.manage', N'Управление правилами', N'Изменение ограничений и настроек планирования.'),
  (N'audit.view', N'Просмотр аудита', N'Просмотр истории значимых действий.'),
  (N'users.manage', N'Управление доступом', N'Управление пользователями, ролями и областями ответственности.'),
  (N'section.schedule.view', N'Раздел расписания', N'Вход в расписания, шахматку и редакторы серий и занятий.'),
  (N'section.educplans.view', N'Раздел учебных планов', N'Вход в просмотр учебных планов.'),
  (N'section.groups.view', N'Раздел составов', N'Вход в группы и составы слушателей.'),
  (N'section.audfond.view', N'Раздел аудиторного фонда', N'Вход в аудитории, корпуса и загруженность аудиторий.'),
  (N'section.reports.view', N'Раздел отчётов', N'Вход в печатные формы и отчёты расписания.'),
  (N'section.settings.view', N'Раздел настроек', N'Вход в административные настройки приложения.');

MERGE dbo.Permission AS target
USING @permissions AS source
  ON source.code = target.code
WHEN MATCHED THEN
  UPDATE SET
    name = source.name,
    description = source.description
WHEN NOT MATCHED THEN
  INSERT(code, name, description)
  VALUES(source.code, source.name, source.description);

DECLARE @roles TABLE
(
  code nvarchar(80) NOT NULL,
  name nvarchar(160) NOT NULL,
  description nvarchar(1000) NULL
);

INSERT INTO @roles(code, name, description)
VALUES
  (N'system_admin', N'Системный администратор', N'Полный доступ на уровне университета.'),
  (N'faculty_dispatcher', N'Диспетчер факультета', N'Работа с расписаниями назначенного факультета.'),
  (N'schedule_publisher', N'Публикатор расписания', N'Проверка и публикация ревизий расписания.'),
  (N'room_manager', N'Ответственный за аудитории', N'Управление фондом и резервированием аудиторий.'),
  (N'building_editor', N'Редактор корпусов', N'Создание корпусов аудиторного фонда.'),
  (N'room_editor', N'Редактор аудиторий', N'Создание и редактирование аудиторий.'),
  (N'auditor', N'Аудитор', N'Просмотр расписаний и истории изменений.'),
  (N'teacher', N'Преподаватель', N'Просмотр доступного расписания.');

MERGE dbo.[Role] AS target
USING @roles AS source
  ON source.code = target.code
WHEN MATCHED THEN
  UPDATE SET
    name = source.name,
    description = source.description,
    is_active = 1
WHEN NOT MATCHED THEN
  INSERT(code, name, description)
  VALUES(source.code, source.name, source.description);

DECLARE @role_permissions TABLE
(
  role_code nvarchar(80) NOT NULL,
  permission_code nvarchar(100) NOT NULL
);

INSERT INTO @role_permissions(role_code, permission_code)
SELECT N'system_admin', code FROM @permissions
UNION ALL SELECT N'faculty_dispatcher', N'schedule.view'
UNION ALL SELECT N'faculty_dispatcher', N'schedule.edit'
UNION ALL SELECT N'faculty_dispatcher', N'schedule.override'
UNION ALL SELECT N'faculty_dispatcher', N'schedule.set_working'
UNION ALL SELECT N'faculty_dispatcher', N'schedule.validate'
UNION ALL SELECT N'faculty_dispatcher', N'room.reserve'
UNION ALL SELECT N'faculty_dispatcher', N'audit.view'
UNION ALL SELECT N'faculty_dispatcher', N'section.schedule.view'
UNION ALL SELECT N'faculty_dispatcher', N'section.educplans.view'
UNION ALL SELECT N'faculty_dispatcher', N'section.groups.view'
UNION ALL SELECT N'faculty_dispatcher', N'section.audfond.view'
UNION ALL SELECT N'faculty_dispatcher', N'section.reports.view'
UNION ALL SELECT N'schedule_publisher', N'schedule.view'
UNION ALL SELECT N'schedule_publisher', N'schedule.validate'
UNION ALL SELECT N'schedule_publisher', N'schedule.publish'
UNION ALL SELECT N'schedule_publisher', N'schedule.rollback'
UNION ALL SELECT N'schedule_publisher', N'audit.view'
UNION ALL SELECT N'schedule_publisher', N'section.schedule.view'
UNION ALL SELECT N'schedule_publisher', N'section.reports.view'
UNION ALL SELECT N'room_manager', N'schedule.view'
UNION ALL SELECT N'room_manager', N'room.manage'
UNION ALL SELECT N'room_manager', N'room.reserve'
UNION ALL SELECT N'room_manager', N'section.audfond.view'
UNION ALL SELECT N'building_editor', N'building.create'
UNION ALL SELECT N'building_editor', N'section.audfond.view'
UNION ALL SELECT N'room_editor', N'room.manage'
UNION ALL SELECT N'room_editor', N'section.audfond.view'
UNION ALL SELECT N'auditor', N'schedule.view'
UNION ALL SELECT N'auditor', N'audit.view'
UNION ALL SELECT N'auditor', N'section.schedule.view'
UNION ALL SELECT N'auditor', N'section.reports.view'
UNION ALL SELECT N'teacher', N'schedule.view'
UNION ALL SELECT N'teacher', N'section.schedule.view';

INSERT INTO dbo.RolePermission(role_id, permission_id)
SELECT role_row.id, permission_row.id
FROM @role_permissions mapping
INNER JOIN dbo.[Role] role_row
  ON role_row.code = mapping.role_code
INNER JOIN dbo.Permission permission_row
  ON permission_row.code = mapping.permission_code
WHERE NOT EXISTS
(
  SELECT 1
  FROM dbo.RolePermission existing
  WHERE existing.role_id = role_row.id
    AND existing.permission_id = permission_row.id
);

/*
  Однократный перенос локальных профилей из старой dbo.Users.
  NewStud в авторизации не участвует.

  MERGE не удаляет строки Users и не перезаписывает уже установленный пароль AppUser.
*/
IF OBJECT_ID(N'dbo.Users', N'U') IS NULL
BEGIN
  ;THROW 51200, N'Не найдена исходная таблица msu_sched.dbo.Users.', 1;
END;

DECLARE @bootstrap_login_for_import nvarchar(255) =
  CONVERT(nvarchar(255), SESSION_CONTEXT(N'authorization_bootstrap_login'));
DECLARE @bootstrap_hash_for_import nvarchar(255) =
  CONVERT(nvarchar(255), SESSION_CONTEXT(N'authorization_bootstrap_password_hash'));

MERGE dbo.AppUser AS target
USING
(
  SELECT
    legacy.id AS legacy_user_id,
    LTRIM(RTRIM(legacy.username)) AS login,
    NULLIF(LTRIM(RTRIM(legacy.fio)), N'') AS fio,
    NULLIF(LTRIM(RTRIM(legacy.email)), N'') AS email,
    NULLIF(LTRIM(RTRIM(legacy.phone)), N'') AS phone,
    CONVERT(varbinary(max), legacy.avatar) AS avatar,
    NULLIF(LTRIM(RTRIM(legacy.auth_key)), N'') AS auth_key,
    legacy.facultet_id AS faculty_id,
    CONVERT(bit, CASE
      WHEN LTRIM(RTRIM(legacy.username)) = LTRIM(RTRIM(@bootstrap_login_for_import)) THEN 1
      WHEN legacy.status IN (1, 10) THEN 1
      ELSE 0
    END) AS is_active,
    CASE
      WHEN LTRIM(RTRIM(legacy.username)) = LTRIM(RTRIM(@bootstrap_login_for_import))
        THEN @bootstrap_hash_for_import
      ELSE NULL
    END AS initial_password_hash
  FROM dbo.Users legacy
  WHERE NULLIF(LTRIM(RTRIM(legacy.username)), N'') IS NOT NULL
) AS source
  ON target.login = source.login
WHEN MATCHED THEN
  UPDATE SET
    target.legacy_user_id = COALESCE(target.legacy_user_id, source.legacy_user_id),
    target.display_name = COALESCE(NULLIF(target.display_name, N''), source.fio, source.login),
    target.fio = COALESCE(NULLIF(target.fio, N''), source.fio),
    target.email = COALESCE(NULLIF(target.email, N''), source.email),
    target.phone = COALESCE(NULLIF(target.phone, N''), source.phone),
    target.avatar = COALESCE(target.avatar, source.avatar),
    target.auth_key = COALESCE(NULLIF(target.auth_key, N''), source.auth_key),
    target.faculty_id = COALESCE(target.faculty_id, source.faculty_id),
    target.password_hash =
      COALESCE(NULLIF(target.password_hash, N''), source.initial_password_hash),
    target.is_active = source.is_active,
    target.legacy_source = N'Users',
    target.updated_at = SYSUTCDATETIME()
WHEN NOT MATCHED THEN
  INSERT
  (
    login, password_hash, display_name, fio, email, phone, avatar, auth_key,
    faculty_id, legacy_user_id, is_active, legacy_source
  )
  VALUES
  (
    source.login, source.initial_password_hash, COALESCE(source.fio, source.login),
    source.fio, source.email, source.phone, source.avatar, source.auth_key,
    source.faculty_id, source.legacy_user_id, source.is_active, N'Users'
  );

/* Локальный subject строится от нового AppUser.id и больше не зависит от внешней БД. */
UPDATE dbo.AppUser
SET external_subject = CONCAT(N'local:', id),
    updated_at = SYSUTCDATETIME()
WHERE external_subject IS NULL
   OR legacy_source = N'Users';

/* Bootstrap не может оказаться выключенным из-за различий старых кодов status. */
UPDATE dbo.AppUser
SET is_active = 1,
    updated_at = SYSUTCDATETIME()
WHERE login = LTRIM(RTRIM(@bootstrap_login_for_import));

DECLARE @bootstrap_login_effective nvarchar(255) =
  CONVERT(nvarchar(255), SESSION_CONTEXT(N'authorization_bootstrap_login'));

IF NULLIF(LTRIM(RTRIM(@bootstrap_login_effective)), N'') IS NOT NULL
BEGIN
  IF NOT EXISTS
  (
    SELECT 1
    FROM dbo.AppUser
    WHERE login = LTRIM(RTRIM(@bootstrap_login_effective))
  )
  BEGIN
    ;THROW 51201, N'Bootstrap-логин отсутствует в dbo.Users и не был перенесён в AppUser.', 1;
  END;

  IF NOT EXISTS
  (
    SELECT 1
    FROM dbo.AppUser
    WHERE login = LTRIM(RTRIM(@bootstrap_login_effective))
      AND NULLIF(password_hash, N'') IS NOT NULL
  )
  BEGIN
    ;THROW 51202, N'Bootstrap-пользователь перенесён без пароля.', 1;
  END;

  INSERT INTO dbo.UserRoleScope(user_id, role_id, scope_type, scope_id)
  SELECT app_user.id, role_row.id, N'university', NULL
  FROM dbo.AppUser app_user
  CROSS JOIN dbo.[Role] role_row
  WHERE app_user.login = LTRIM(RTRIM(@bootstrap_login_effective))
    AND role_row.code = N'system_admin'
    AND NOT EXISTS
    (
      SELECT 1
      FROM dbo.UserRoleScope existing
      WHERE existing.user_id = app_user.id
        AND existing.role_id = role_row.id
        AND existing.scope_type = N'university'
        AND existing.scope_id IS NULL
    );
END;

SELECT
  app_user.login,
  app_user.display_name,
  role_row.code AS role_code,
  scope.scope_type,
  scope.scope_id,
  scope.valid_from,
  scope.valid_to
FROM dbo.UserRoleScope scope
INNER JOIN dbo.AppUser app_user ON app_user.id = scope.user_id
INNER JOIN dbo.[Role] role_row ON role_row.id = scope.role_id
ORDER BY app_user.login, role_row.code, scope.scope_type, scope.scope_id;
GO
