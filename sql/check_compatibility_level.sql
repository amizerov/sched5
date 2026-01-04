-- Проверка уровня совместимости базы данных
SELECT name, compatibility_level, version_name = 
    CASE compatibility_level
        WHEN 80 THEN 'SQL Server 2000'
        WHEN 90 THEN 'SQL Server 2005'
        WHEN 100 THEN 'SQL Server 2008/2008R2'
        WHEN 110 THEN 'SQL Server 2012'
        WHEN 120 THEN 'SQL Server 2014'
        WHEN 130 THEN 'SQL Server 2016'
        WHEN 140 THEN 'SQL Server 2017'
        WHEN 150 THEN 'SQL Server 2019'
        WHEN 160 THEN 'SQL Server 2022'
        WHEN 170 THEN 'SQL Server 2025'
        ELSE 'Unknown'
    END
FROM sys.databases
WHERE name = DB_NAME();

-- Если уровень совместимости < 140 (SQL Server 2017), выполните:
-- ALTER DATABASE [ваша_база] SET COMPATIBILITY_LEVEL = 170;

-- STRING_AGG доступна начиная с уровня 140 (SQL Server 2017)
