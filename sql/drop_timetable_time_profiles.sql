/*
  Ручная идемпотентная очистка больше не используемой модели TimeProfile.
  Скрипт не запускается приложением. Перед выполнением сделайте резервную копию.
*/

IF OBJECT_ID(N'dbo.TimetableTimeProfileDay', N'U') IS NOT NULL
BEGIN
    DROP TABLE dbo.TimetableTimeProfileDay;
END;

IF OBJECT_ID(N'dbo.TimetableTimeProfile', N'U') IS NOT NULL
BEGIN
    DROP TABLE dbo.TimetableTimeProfile;
END;
