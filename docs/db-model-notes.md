# Заметки о модели данных

**Статус:** начальная навигационная справка; полный каталог таблиц ещё не сформирован.

Общая модель данных приведена в разделах «Предметная модель расписания» и «Данные и транзакционная целостность» файла `docs/system-overview.md`.

Основные группы таблиц:

- расписания: `Timetable`, `Series`, `SeriesSlot`, `Schedule`;
- преподаватели: `Prepod`, `x_Prepod_Series`, `x_Schedule_Prepod`;
- составы: `Audience`, `AudienceMember`, `AudiencePart`, `AudiencePlan`, `AudienceSubplan`;
- связи расписания с составами: `x_Series_Audience`, `x_Schedule_Audience`;
- безопасность и аудит: `AppUser`, `Role`, `Permission`, `UserRoleScope`, `ScheduleAuditEvent`.

Проверяемые определения и миграции находятся в `sql/`. Перед документированием поля необходимо сверять его с действующей схемой `msu_sched`; этот файл не является заменой миграции или SQL-диагностики.
