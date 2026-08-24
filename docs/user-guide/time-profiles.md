# Профили времени расписания

Страница `/schedule/timetable/[id]/time-profiles` настраивает нормативные схемы звонков для конкретного расписания. Она открывается кнопкой **«Профили времени»** на странице учебных планов выбранного `Timetable`.

Профили пока не меняют размещения серий и фактические занятия. Редактор серии продолжает использовать собственный текущий выбор схемы звонков. Подключение профилей к редактору будет отдельным shadow-mode этапом.

## Работа с профилями

Слева показаны сохранённые профили, справа — выбранный профиль или форма нового. Для каждого профиля задаются название, область действия, схема звонков по умолчанию и исключения по дням недели.

Область действия бывает двух видов:

- **По умолчанию для расписания** — уровень образования, курс и форма обучения отсутствуют. У одного расписания может быть только один такой профиль.
- **Уровень + курс + форма** — все три значения обязательны. Два профиля с одинаковыми расписанием, уровнем, курсом и формой создать нельзя.

Уровни образования читаются из `msu_sched.dbo.Educ_Level`, формы — из `NewStud.dbo.Form_Education`, схемы звонков — из `msu_sched.dbo.BellSchema`. Названия справочников не зашиты в интерфейс.

Курс выбирается в диапазоне 1–6. Частично заполненный точный scope сервер отклоняет до обращения к SQL записи.

## Настройки дней

Для понедельника–субботы доступны три варианта:

- **По умолчанию** — отдельная строка `TimetableTimeProfileDay` отсутствует, используется `default_bell_schema_id` профиля;
- конкретная схема — создаётся или обновляется дневное переопределение с её `bell_schema_id`;
- **Без нормативной сетки** — строка дня существует, но `bell_schema_id = NULL`.

«Без нормативной сетки» означает только отсутствие нормативных направляющих пар. Это не запрещает создавать занятия в этот день.

## Совместное редактирование

При загрузке профиль получает `row_version`. Изменение и удаление выполняются только при совпадении ожидаемой версии. Если профиль уже сохранён в другой вкладке или другим пользователем, устаревшее действие отклоняется сообщением с предложением загрузить актуальные данные.

Удаление профиля каскадно удаляет только его строки `TimetableTimeProfileDay`. Расписания, схемы звонков, серии и занятия не удаляются и не изменяются.

## Доступ и ограничения

Чтение и изменение страницы требуют `schedule.edit` в области конкретного `Timetable`. Архивное расписание защищено общим правилом жизненного цикла и не позволяет открыть редактор для изменения.

Перед сохранением сервер независимо от браузера проверяет:

- существование `Timetable`;
- существование `Educ_Level` для точного профиля;
- существование формы в `NewStud.dbo.Form_Education`;
- существование схемы по умолчанию и всех дневных схем;
- полный exact/default scope;
- отсутствие дубликата default или exact профиля.

Filtered UNIQUE индексы базы остаются окончательной защитой от гонки параллельного создания.

Журнал расписания пока поддерживает только сущности `Timetable` и `Series`. Аудит профилей времени не добавлялся в этот короткий CRUD-этап, чтобы не записывать их под ложным типом и не расширять одновременно модель и представление журнала.

## Технический поток

1. Серверная страница загружает `Timetable` и проверяет `schedule.edit`.
2. `getTimeProfiles(timetableId)` читает профили, дневные строки и человекочитаемые названия справочников.
3. `createTimeProfile()` и `updateTimeProfile()` нормализуют scope и все шесть дней, затем проверяют внешние ссылки.
4. Настройки дней передаются в SQL XML-пакетом, совместимым с текущим уровнем SQL Server.
5. Profile и его day rows записываются одной транзакцией с уровнем `SERIALIZABLE`.
6. `deleteTimeProfile(profileId, rowVersion)` удаляет только строку профиля; FK с `ON DELETE CASCADE` очищает её дни.

React-компонент SQL не содержит. Производственные запросы находятся в `sql/fetch_timetable_time_profiles.sql`, `sql/create_timetable_time_profile.sql`, `sql/update_timetable_time_profile.sql` и `sql/delete_timetable_time_profile.sql`.

## Проверка в SSMS

### Загрузка профилей

```sql
USE [msu_sched];
GO

DECLARE @timetable_id INT = 2204;
DECLARE @profile_id INT = NULL;

SELECT
    profile.id,
    profile.[name],
    profile.education_level_id,
    educationLevel.[name] AS education_level_name,
    profile.course_no,
    profile.education_form_id,
    educationForm.Name_Form_Educ AS education_form_name,
    profile.default_bell_schema_id,
    defaultSchema.[Name] AS default_bell_schema_name,
    profileDay.day_of_week,
    profileDay.bell_schema_id,
    profile.row_version
FROM dbo.TimetableTimeProfile AS profile
LEFT JOIN dbo.Educ_Level AS educationLevel
  ON educationLevel.id = profile.education_level_id
LEFT JOIN NewStud.dbo.Form_Education AS educationForm
  ON educationForm.PrK_Form_Educ = profile.education_form_id
LEFT JOIN dbo.BellSchema AS defaultSchema
  ON defaultSchema.id = profile.default_bell_schema_id
LEFT JOIN dbo.TimetableTimeProfileDay AS profileDay
  ON profileDay.profile_id = profile.id
WHERE profile.timetable_id = @timetable_id
  AND (@profile_id IS NULL OR profile.id = @profile_id)
ORDER BY profile.id, profileDay.day_of_week;
```

### Диагностика дневной семантики

```sql
USE [msu_sched];
GO

DECLARE @profile_id INT = 1;

SELECT
    dayNumber.day_of_week,
    CASE
        WHEN profileDay.profile_id IS NULL THEN N'profile_default'
        WHEN profileDay.bell_schema_id IS NULL THEN N'explicit_no_guides'
        ELSE N'day_override'
    END AS resolution_source,
    CASE
        WHEN profileDay.profile_id IS NULL THEN profile.default_bell_schema_id
        ELSE profileDay.bell_schema_id
    END AS effective_bell_schema_id
FROM dbo.TimetableTimeProfile AS profile
CROSS JOIN
(
    SELECT 0 AS day_of_week UNION ALL SELECT 1 UNION ALL SELECT 2
    UNION ALL SELECT 3 UNION ALL SELECT 4 UNION ALL SELECT 5
) AS dayNumber
LEFT JOIN dbo.TimetableTimeProfileDay AS profileDay
  ON profileDay.profile_id = profile.id
 AND profileDay.day_of_week = dayNumber.day_of_week
WHERE profile.id = @profile_id
ORDER BY dayNumber.day_of_week;
```

## Участвующие таблицы

> **Схема.** **Timetable** 1→N **TimetableTimeProfile** 1→N **TimetableTimeProfileDay**; **Educ_Level** 1→N **TimetableTimeProfile**; **BellSchema** 1→N profile default/day override; `education_form_id` логически ссылается на **NewStud.Form_Education**, но cross-database FK отсутствует и заменён серверной проверкой.

## Связанные страницы

- [Учебные планы и свойства расписания](timetable-editor.md)
- [Схемы звонков](bell-schemes.md)
- [Редактор серии](series-editor.md)
