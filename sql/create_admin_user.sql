-- Создание/обновление пользователя admin с паролем 123
USE [NewStud];
GO

-- Проверяем существование пользователя в Firm_Manager
IF EXISTS (SELECT 1 FROM dbo.Firm_Manager WHERE User_Login = 'admin')
BEGIN
    -- Обновляем пароль
    UPDATE dbo.Firm_Manager
    SET Password = '123'
    WHERE User_Login = 'admin';
    PRINT 'Пароль для admin в Firm_Manager обновлен на 123';
END
ELSE
BEGIN
    -- Создаем нового пользователя
    INSERT INTO dbo.Firm_Manager (User_Login, Password, Union_Name, Nfirm)
    VALUES ('admin', '123', 'admin', 0);
    PRINT 'Пользователь admin создан в Firm_Manager с паролем 123';
END

GO
