/*
  Создание первого администратора выполняет единая миграция
  sql/update_authorization_roles.sql.

  Она переносит профиль admin из msu_sched.dbo.Users в dbo.AppUser,
  задаёт начальный пароль 123 только при отсутствии пароля и назначает
  роль system_admin. Пароль хранится только как PBKDF2-SHA512 хеш.
*/
THROW 51210, N'Выполните sql/update_authorization_roles.sql в базе msu_sched.', 1;
