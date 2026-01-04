-- База данных NewStud работает в режиме совместимости SQL Server 2008/2008R2 (уровень 100)
-- STRING_AGG доступна только начиная с уровня 140 (SQL Server 2017)

-- Решение 1: Обновить уровень совместимости до 170 (SQL Server 2025)
-- Это безопасно, т.к. у вас установлен SQL Server 2025
ALTER DATABASE [NewStud] SET COMPATIBILITY_LEVEL = 170;
GO

-- После выполнения этой команды можно использовать STRING_AGG

-- Проверка после изменения:
SELECT name, compatibility_level, version_name = 
    CASE compatibility_level
        WHEN 100 THEN 'SQL Server 2008/2008R2'
        WHEN 140 THEN 'SQL Server 2017'
        WHEN 170 THEN 'SQL Server 2025'
        ELSE CAST(compatibility_level AS VARCHAR(10))
    END
FROM sys.databases
WHERE name = 'NewStud';
