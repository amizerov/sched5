# Аудиторный фонд

**Статус:** действующее чтение внешнего каталога. Актуализировано 7 сентября 2026 года.

## Назначение страницы

Страница `/audfond` показывает здания и аудитории внешнего фонда. Экран только читает данные: редактирования здания, помещения, вместимости, оборудования или доступности в АИС «Расписание» сейчас нет.

Пользователь выбирает здание, просматривает адрес, кампус, связанные факультеты и список помещений. Сортировка и разбиение списка зданий на страницы выполняются в браузере над уже загруженными строками.

В верхней шапке раздела доступны вкладки «Аудиторный фонд» и «Загруженность аудиторий». Вторая вкладка открывает демонстрационный аналитический экран по адресу `/reports/room-occupancy`; в разделе «Отчёты» этой вкладки нет.

Поле «Поиск по зданиям и аудиториям» выполняет серверный поиск во всём доступном аудиторном фонде. Поиск учитывает номер и название аудитории, название, короткое название и адрес здания, кампус, название и сокращение факультета. При выбранном факультете результаты ограничиваются его аудиториями; значение «Все факультеты» снимает это ограничение.

Выбор факультета на странице аудиторного фонда хранится отдельно от факультета рабочего расписания. При первом открытии, пока пользователь ещё не выбирал факультет на этой странице, используется факультет из контекста расписания. После самостоятельного выбора аудиторный фонд запоминает его независимо. Нажатие «Все» также запоминается как самостоятельный выбор и не заменяется факультетом расписания.

Найденные аудитории группируются по зданиям. Для каждой группы показываются здание, кампус, адрес и аудитории с этажом, вместимостью, факультетом и доступностью. Нажатие на заголовок группы или строку аудитории открывает страницу здания. Кнопка «Назад» в панели поиска очищает запрос и возвращает обычный список зданий.

В списке зданий, результатах общего поиска и таблице аудиторий здания в поле «Показать» доступны размеры страницы `5`, `6`, `7`, `8`, `9`, `10`, `20`, `30`, `40` и `50` записей.

## Откуда берутся данные

Текущий источник — база `lk` в MySQL/MariaDB, заданная подключением `lib/mysql.ts`.

| Данные | Источник `lk` |
|---|---|
| Кампус, здание и адрес | `campus`, `building` |
| Аудитория, номер, этаж, площадь и доступность | `room` |
| Факультет аудитории | `room.msu_faculty_id` → `msu_faculty` |
| Вместимость и виды мест | `room_capacity_type_pivot`, `capacity_type` |

Основная вместимость — `seats_number` строки, где `is_primary = 1`. Остальные активные типы объединяются для отображения. Если основной строки нет, вместимость остаётся неизвестной.

## Как аудитория участвует в расписании

Во внутреннее состояние `msu_sched` сохраняется внешний числовой `room_id` из `lk` и читаемое имя аудитории. Роли полей различаются:

| Поле | Значение |
|---|---|
| `Series.room_id` | Аудитория серии по умолчанию; серия может быть сохранена без регулярного положения |
| `SeriesSlot.room_id` | Аудитория конкретного регулярного положения; имеет приоритет над умолчанием серии |
| `Schedule.room_id` | Фактическая аудитория конкретного занятия |

При создании занятий из слота используется аудитория слота, а при её отсутствии — умолчание серии. Первичное размещение нераспределённой серии в шахматке требует конкретную аудиторию, потому что действующая схема `Schedule.room_id` не допускает `NULL`.

Для уже существующего занятия проверка может быть вызвана без `room_id`: тогда конфликт аудитории и проверка вместимости не выполняются, но преподаватели и составы продолжают проверяться. Это техническая возможность `checkPlacement()`, а не подтверждение того, что новый `Schedule` можно записать без аудитории.

## Проверка вместимости

`checkPlacement()` определяет число слушателей по фактическим `AudienceMember`, затем по `Audience.expected_count`, затем по переданному fallback. Вместимость берётся из переданного значения, подписи вида `(32 мест)` либо каталога `lk`.

Если известны и численность, и положительная вместимость, превышение является жёстким нарушением `ROOM_CAPACITY`. Если вместимость неизвестна или каталог временно недоступен, проверка вместимости пропускается; размещение может быть разрешено при отсутствии других конфликтов. В автопланировщике v1 неизвестная вместимость не исключает аудиторию, но получает штраф.

## Ограничения текущего контура

Площадь, этаж, типы мест и признак доступности сейчас отображаются, но не образуют жёстких правил размещения. Не реализованы:

- требования вида занятия к типу помещения;
- проверка оборудования;
- централизованная доступность и предпочтения;
- резервирование;
- время перехода между зданиями;
- редактирование или согласование фонда внутри sched5.

Целевое направление — заменить прямое чтение `lk` импортируемым внутренним представлением со стабильными внешними ID, версией пакета, журналом импорта и контролем деактивации. Это [целевая архитектура импорта](../integrations/import-principles.md), а не текущая реализация.

## Технический поток

1. `app/audfond/actions.ts` читает здания, детали здания и результаты общего поиска через параметризованные MySQL-запросы.
2. `lib/audfond-faculty-preference.ts` читает отдельную настройку `sched5.audfond.faculty.v1` из `localStorage`; при её отсутствии используется общий факультет расписания.
3. `app/audfond/BuildingsTable.tsx` задерживает отправку поискового запроса на 300 мс и переключает экран между списком зданий и результатами поиска.
4. `app/audfond/RoomSearchResults.tsx` группирует полученную страницу аудиторий по зданиям и управляет серверной пагинацией.
5. `lib/rooms.ts` выполняет `sql/fetch_room_options.sql` на одном соединении после установки параметра `@pfid`.
6. Редакторы серии и шахматка получают `RoomOption` с внешним ID, подписью и вместимостью.
7. `lib/schedule-placement-db.ts` объединяет данные SQL Server о конфликтах с вместимостью из `lk`.
8. `lib/schedule-placement.ts` формирует структурированные причины запрета.

## SQL для ручной проверки в MySQL

```sql
SET @building_id := 12;

SELECT
    r.room_id,
    r.room_number,
    r.name AS room_name,
    r.floor_min,
    r.floor_max,
    r.area,
    r.is_fit_for_disabled,
    mf.name AS faculty_name,
    MAX(CASE WHEN rctp.is_primary = 1 THEN rctp.seats_number END) AS capacity,
    GROUP_CONCAT(DISTINCT ct.name_short ORDER BY ct.name_short SEPARATOR ', ') AS capacity_types
FROM room AS r
LEFT JOIN msu_faculty AS mf
  ON mf.msu_faculty_id = r.msu_faculty_id
 AND mf.is_deleted = 0
LEFT JOIN room_capacity_type_pivot AS rctp
  ON rctp.room_id = r.room_id
 AND rctp.is_deleted = 0
LEFT JOIN capacity_type AS ct
  ON ct.capacity_type_id = rctp.capacity_type_id
WHERE r.is_deleted = 0
  AND r.building_id = @building_id
GROUP BY r.room_id, r.room_number, r.name, r.floor_min, r.floor_max,
         r.area, r.is_fit_for_disabled, mf.name
ORDER BY COALESCE(r.floor_min, 999), COALESCE(r.room_number, r.name, '');
```

Пример предназначен только для чтения. Фактический справочник выбора находится в `sql/fetch_room_options.sql`.

## SQL для проверки общего поиска в MySQL

Запрос ниже воспроизводит поиск аудитории по всем факультетам. Чтобы ограничить выдачу факультетом, задайте `@faculty_id` числовым идентификатором.

```sql
SET @query := '%П-5%';
SET @faculty_id := NULL;

SELECT
    r.room_id,
    r.room_number,
    r.name AS room_name,
    r.floor_min,
    r.floor_max,
    mf.name AS faculty_name,
    MAX(CASE WHEN rctp.is_primary = 1 THEN rctp.seats_number END) AS capacity,
    b.building_id,
    b.name AS building_name,
    b.name_short AS building_name_short,
    b.address AS building_address,
    c.name AS campus_name
FROM room AS r
INNER JOIN building AS b
  ON b.building_id = r.building_id
 AND b.is_deleted = 0
LEFT JOIN campus AS c
  ON c.campus_id = b.campus_id
LEFT JOIN msu_faculty AS mf
  ON mf.msu_faculty_id = r.msu_faculty_id
 AND mf.is_deleted = 0
LEFT JOIN room_capacity_type_pivot AS rctp
  ON rctp.room_id = r.room_id
 AND rctp.is_deleted = 0
WHERE r.is_deleted = 0
  AND (@faculty_id IS NULL OR r.msu_faculty_id = @faculty_id)
  AND (
       r.room_number LIKE @query
    OR r.name LIKE @query
    OR b.name LIKE @query
    OR b.name_short LIKE @query
    OR b.address LIKE @query
    OR c.name LIKE @query
    OR mf.name LIKE @query
    OR mf.abbreviation LIKE @query
  )
GROUP BY
    r.room_id, r.room_number, r.name, r.floor_min, r.floor_max,
    mf.name, b.building_id, b.name, b.name_short, b.address, c.name
ORDER BY
    COALESCE(c.name, ''),
    COALESCE(b.name, b.name_short, ''),
    COALESCE(r.room_number, r.name, '')
LIMIT 20 OFFSET 0;
```

## Связанные документы и файлы

- [Шахматка](schedule-board.md);
- [Редактор серии](series-editor.md);
- [Автопланирование v1](../architecture/autoscheduling-v1.md);
- `app/audfond/actions.ts`;
- `app/audfond/BuildingsTable.tsx`, `app/audfond/RoomSearchResults.tsx`;
- `lib/audfond-faculty-preference.ts`;
- `lib/mysql.ts`, `lib/rooms.ts`;
- `lib/schedule-placement-db.ts`, `lib/schedule-placement.ts`;
- `sql/fetch_room_options.sql`, `sql/check_schedule_placement.sql`.
