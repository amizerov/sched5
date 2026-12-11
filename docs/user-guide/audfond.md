# Аудиторный фонд

Аудиторный фонд требует разрешение раздела `section.audfond.view`.

**Статус:** просмотр и административное редактирование внешнего каталога. Актуализировано 7 сентября 2026 года.

## Назначение страницы

Страница `/audfond` показывает здания и аудитории внешнего фонда. Здания остаются доступными только для просмотра. Пользователь с разрешением `room.manage` может добавлять аудитории в выбранном здании и редактировать их основные свойства непосредственно в источнике `lk`.

Пользователь выбирает здание, просматривает адрес, кампус, связанные факультеты и список помещений. Сортировка и разбиение списка зданий на страницы выполняются в браузере над уже загруженными строками.

В верхней шапке раздела доступны вкладки «Аудиторный фонд» и «Загруженность аудиторий». Вторая вкладка открывает рабочий экран по адресу `/reports/room-occupancy`; в разделе «Отчёты» этой вкладки нет. Текущая вкладка выделяется сдержанной плашкой с очень мягким вертикальным градиентом: сверху фон почти нейтральный, а у нижнего края точно совпадает с общим фоном страниц `var(--app-bg)`. Едва заметная полупрозрачная серо-бежевая рамка растворяется кверху и не имеет отдельной верхней грани; для активной вкладки устанавливается `aria-current="page"`.

Поле «Поиск по зданиям и аудиториям» выполняет серверный поиск во всём доступном аудиторном фонде. Поиск учитывает номер и название аудитории, название, короткое название и адрес здания, кампус, название и сокращение факультета. При выбранном факультете результаты ограничиваются его аудиториями; значение «Все факультеты» снимает это ограничение.

Выбор факультета на странице аудиторного фонда хранится отдельно от факультета рабочего расписания. При первом открытии, пока пользователь ещё не выбирал факультет на этой странице, используется факультет из контекста расписания. После самостоятельного выбора аудиторный фонд запоминает его независимо. Нажатие «Все» также запоминается как самостоятельный выбор и не заменяется факультетом расписания.

Найденные аудитории группируются по зданиям. Для каждой группы показываются здание, кампус, адрес и аудитории с этажом, вместимостью и факультетом. Нажатие на заголовок группы открывает страницу здания, нажатие на строку аудитории — отдельный диалог её редактирования. Кнопка «Назад» в панели поиска очищает запрос и возвращает обычный список зданий.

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

## Редактор аудитории

Нажатие на строку аудитории в общем поиске или на странице здания открывает отдельный модальный диалог. В нём доступны:

- кампус и здание выбираются двумя зависимыми списками; после смены кампуса список зданий ограничивается этим кампусом и автоматически выбирает первое доступное здание;
- номер и название аудитории;
- площадь, этаж и вместимость расположены в одной строке; площадь показывается на сером фоне только для чтения и в редакторе не изменяется;
- факультет;
- комментарий;
- тип мест и вместимость;
- кнопка «Оборудование» справа от типа мест.

Кнопка «Оборудование» открывает редактор оснащения выбранной аудитории из внешнего фонда. Наличие видно до открытия: зелёная метка «Есть · N» показывает количество позиций, серая метка «Нет» — отсутствие оборудования. Для каждой позиции показываются название (например, проектор или лингафонное оборудование, если оно заведено в справочнике), тип, количество, состояние и комментарий. В редакторе можно:

- добавить позицию, выбрав оборудование, количество, статус и комментарий;
- изменить все поля существующей позиции;
- удалить позицию после отдельного подтверждения.

Одинаковое оборудование нельзя добавить в аудиторию дважды: его количество и состояние нужно изменить в существующей строке. При создании аудитории кнопка доступна сразу: выбранные позиции временно хранятся только в открытой форме и ещё не записываются в базу. По кнопке «Добавить» сервер создаёт `room`, получает новый `room_id`, создаёт основную вместимость и затем записывает все подготовленные позиции в `room_equipment_pivot` с этим ID. Все операции выполняются одной транзакцией: если оборудование сохранить не удалось, создание аудитории и вместимости также откатывается. Если пользователь отменяет создание, временный список просто отбрасывается. Если оснащение не заведено, показывается пустое состояние.

Список факультетов в редакторе читается из основного справочника подразделений `NewStud.dbo.Firm`. Показываются строки типа «факультет» (`FK_Type_Firm = 3`), включая новые записи, например факультет искусственного интеллекта с `NFirm = 41`; список отсортирован по `NFirm`:

```sql
SELECT
    f.NFirm,
    LTRIM(RTRIM(f.Firm_Name)) AS Firm_Name,
    LEFT(LTRIM(RTRIM(ISNULL(f.Short_Name, N''))), 20) AS Short_Name
FROM NewStud.dbo.Firm AS f
WHERE f.FK_Type_Firm = 3
ORDER BY f.NFirm;
```

Диалог при первом открытии имеет размер `600 × 544 px`. Его можно перемещать за заголовок и изменять размер за края или углы; выбранные размер и положение сохраняются локально в браузере и восстанавливаются при следующем открытии редактора или формы создания аудитории. Минимальный размер — `600 × 544 px`.

Новую аудиторию можно добавить после открытия конкретного здания кнопкой «Добавить аудиторию». Тот же редактор вызывается из диалога сопоставления неопределённой аудитории на странице «Загруженность аудиторий»: пользователь сначала выбирает кампус и здание, затем нажимает «Создать аудиторию». Исходные кампус и здание подставляются автоматически, но до сохранения их можно изменить двумя зависимыми списками в форме. В этой же форме можно заранее подготовить оборудование. После сохранения созданное помещение автоматически выбирается для последующей привязки уже в фактически выбранном здании. Сервер фиксирует `building_id`, начальный рабочий статус `room_status_id = 1`, тип помещения `room_type_id = 1`, создаёт основную строку вместимости и позиции оборудования. Если факультет не выбран, записываются `msu_faculty_id = NULL` и `is_unassigned = 1`; при выборе факультета — `is_unassigned = 0`.

Сохранение требует разрешение `room.manage` для выбранного корпуса. При переносе существующей аудитории дополнительно проверяется право управления исходным корпусом. Дубликат номера проверяется уже внутри целевого корпуса; после успешного переноса строка исчезает со страницы прежнего здания и страницы перечитываются. Выбранный `NFirm` повторно проверяется параметризованным запросом в `NewStud`. Затем в той же MySQL-транзакции приложение создаёт или актуализирует строку с этим ID в `lk.msu_faculty` и только после этого записывает `room.msu_faculty_id`; так новый факультет не нарушает внешний ключ `room_fk_6`. Если последующая запись аудитории или вместимости завершается ошибкой, синхронизация факультета также откатывается. Поле `room.version` защищает существующую аудиторию от незаметной перезаписи параллельных изменений; при несовпадении версии пользователь должен закрыть и открыть редактор заново.

Проверка конкретного факультета в SQL Server выполняется так:

```sql
DECLARE @faculty_id INT = 41;

SELECT TOP (1)
    f.NFirm,
    LTRIM(RTRIM(f.Firm_Name)) AS Firm_Name,
    LEFT(LTRIM(RTRIM(ISNULL(f.Short_Name, N''))), 20) AS Short_Name
FROM NewStud.dbo.Firm AS f
WHERE f.NFirm = @faculty_id
  AND f.FK_Type_Firm = 3;
```

Эквивалент синхронизации строки справочника в MySQL приведён ниже. Это изменяющий запрос; вручную его следует выполнять только при намеренном обновлении `lk`.

```sql
SET @faculty_id := 41;
SET @faculty_name := 'ФАКУЛЬТЕТ ИСКУССТВЕННОГО ИНТЕЛЛЕКТА';
SET @faculty_abbreviation := 'фии';

INSERT INTO msu_faculty (msu_faculty_id, name, abbreviation, is_deleted)
VALUES (@faculty_id, @faculty_name, @faculty_abbreviation, 0)
ON DUPLICATE KEY UPDATE
    name = @faculty_name,
    abbreviation = @faculty_abbreviation,
    is_deleted = 0;
```

## Как аудитория участвует в расписании

Во внутреннее состояние `msu_sched` сохраняется внешний числовой `room_id` из `lk` и читаемое имя аудитории. Роли полей различаются:

| Поле | Значение |
|---|---|
| `Series.room_id` | Аудитория серии по умолчанию; серия может быть сохранена без регулярного положения |
| `SeriesSlot.room_id` | Аудитория конкретного регулярного положения; имеет приоритет над умолчанием серии |
| `Schedule.room_id` | Фактическая аудитория конкретного занятия |

При создании занятий из слота используется аудитория слота, а при её отсутствии — умолчание серии. Первичное размещение нераспределённой серии в сетке расписания требует конкретную аудиторию, потому что действующая схема `Schedule.room_id` не допускает `NULL`.

Для уже существующего занятия проверка может быть вызвана без `room_id`: тогда конфликт аудитории и проверка вместимости не выполняются, но преподаватели и составы продолжают проверяться. Это техническая возможность `checkPlacement()`, а не подтверждение того, что новый `Schedule` можно записать без аудитории.

## Проверка вместимости

`checkPlacement()` определяет число слушателей по фактическим `AudienceMember`, затем по `Audience.expected_count`, затем по переданному fallback. Вместимость берётся из переданного значения, подписи вида `(32 мест)` либо каталога `lk`.

Если известны и численность, и положительная вместимость, превышение является жёстким нарушением `ROOM_CAPACITY`. Если вместимость неизвестна или каталог временно недоступен, проверка вместимости пропускается; размещение может быть разрешено при отсутствии других конфликтов. В автопланировщике v1 неизвестная вместимость не исключает аудиторию, но получает штраф.

## Ограничения текущего контура

Площадь, этаж и типы мест отображаются, но не образуют жёстких правил размещения. Признак доступности временно не показывается на странице. Не реализованы:

- требования вида занятия к типу помещения;
- проверка оборудования;
- централизованная доступность и предпочтения;
- резервирование;
- время перехода между зданиями;
- удаление аудиторий, редактирование зданий и справочника типов мест;
- согласование изменений фонда внутри sched5.

Целевое направление — заменить прямое чтение `lk` импортируемым внутренним представлением со стабильными внешними ID, версией пакета, журналом импорта и контролем деактивации. Это [целевая архитектура импорта](../integrations/import-principles.md), а не текущая реализация.

## Технический поток

1. `app/audfond/actions.ts` читает здания, детали здания и результаты общего поиска через параметризованные MySQL-запросы.
2. `lib/audfond-faculty-preference.ts` читает отдельную настройку `sched5.audfond.faculty.v1` из `localStorage`; при её отсутствии используется общий факультет расписания.
3. `app/audfond/BuildingsTable.tsx` задерживает отправку поискового запроса на 300 мс и переключает экран между списком зданий и результатами поиска.
4. `app/audfond/RoomSearchResults.tsx` группирует полученную страницу аудиторий по зданиям, управляет серверной пагинацией и открывает редактор выбранной строки.
5. `app/audfond/RoomEditorDialog.tsx` загружает актуальную карточку вместе со списком и справочниками оборудования, а операции добавления, изменения и удаления передаёт в `app/audfond/roomActions.ts`; этот же компонент открывается для создания из `RoomBindingDialog` отчёта загруженности.
6. `saveRoomEditorData()` проверяет `room.manage` для целевого и, при переносе, исходного корпуса, подтверждает выбранный факультет в `NewStud` и одной MySQL-транзакцией синхронизирует `lk.msu_faculty`, добавляет или обновляет `room.building_id` и остальные поля помещения, а также основную вместимость. Обновление существующего `room` выполняется только при совпадении `version`.
7. `lib/rooms.ts` выполняет `sql/fetch_room_options.sql` на одном соединении после установки параметра `@pfid`.
8. Редакторы серии и сетка расписания получают `RoomOption` с внешним ID, подписью и вместимостью.
9. `lib/schedule-placement-db.ts` объединяет данные SQL Server о конфликтах с вместимостью из `lk`.
10. `lib/schedule-placement.ts` формирует структурированные причины запрета.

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

### Оборудование аудитории

Запрос воспроизводит список в диалоге «Оборудование»:

```sql
SET @room_id := 1012;

SELECT
    e.name AS equipment_name,
    et.name AS equipment_type_name,
    rep.quantity,
    es.name AS equipment_status_name,
    rep.comment
FROM room_equipment_pivot AS rep
INNER JOIN equipment AS e
  ON e.equipment_id = rep.equipment_id
 AND e.is_deleted = 0
LEFT JOIN equipment_type AS et
  ON et.equipment_type_id = e.equipment_type_id
 AND et.is_deleted = 0
LEFT JOIN equipment_status AS es
  ON es.equipment_status_id = rep.equipment_status_id
WHERE rep.room_id = @room_id
  AND rep.is_deleted = 0
ORDER BY et.name, e.name, rep.room_equipment_pivot_id;
```

Добавление, изменение и мягкое удаление выполняются параметризованными запросами приложения после проверки `room.manage` для корпуса аудитории. Эквивалентная схема запросов:

```sql
SET @room_id := 1012;
SET @pivot_id := NULL;
SET @equipment_id := 1;
SET @quantity := 1;
SET @comment := '';
SET @equipment_status_id := 1;

INSERT INTO room_equipment_pivot
    (equipment_id, room_id, quantity, comment, equipment_status_id, is_deleted, is_2020)
VALUES
    (@equipment_id, @room_id, @quantity, @comment, @equipment_status_id, 0, 0);

UPDATE room_equipment_pivot
SET equipment_id = @equipment_id,
    quantity = @quantity,
    comment = @comment,
    equipment_status_id = @equipment_status_id
WHERE room_equipment_pivot_id = @pivot_id
  AND room_id = @room_id
  AND is_deleted = 0;

UPDATE room_equipment_pivot
SET is_deleted = 1
WHERE room_equipment_pivot_id = @pivot_id
  AND room_id = @room_id
  AND is_deleted = 0;
```

Эти запросы изменяют данные и приведены для проверки потока. Вручную их следует выполнять только для тестовой аудитории и при наличии полномочий.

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

## SQL сохранения аудитории в MySQL

Проверочный пример ниже изменяет данные. Выполняйте его только для тестовой аудитории и при наличии полномочий на изменение внешнего каталога.

```sql
SET @room_id := 1;
SET @expected_version := 0;
SET @building_id := 2;
SET @room_number := '101';
SET @room_name := NULL;
SET @floor := 1;
SET @area := 42.50;
SET @faculty_id := NULL;
SET @comment := NULL;
SET @primary_capacity_pivot_id := 1;
SET @capacity_type_id := 1;
SET @capacity := 36;

START TRANSACTION;

UPDATE room
SET building_id = @building_id,
    room_number = @room_number,
    name = @room_name,
    floor_min = @floor,
    floor_max = @floor,
    area = @area,
    msu_faculty_id = @faculty_id,
    is_unassigned = CASE WHEN @faculty_id IS NULL THEN 1 ELSE 0 END,
    comment = @comment,
    updated_at = UNIX_TIMESTAMP(),
    version = version + 1
WHERE room_id = @room_id
  AND is_deleted = 0
  AND version = @expected_version;

SELECT ROW_COUNT() AS updated_room_count;

UPDATE room_capacity_type_pivot
SET capacity_type_id = @capacity_type_id,
    seats_number = @capacity
WHERE room_capacity_type_pivot_id = @primary_capacity_pivot_id
  AND room_id = @room_id
  AND is_primary = 1
  AND is_deleted = 0;

COMMIT;
```

При добавлении исходный корпус подставляется из места открытия редактора, но форма может передать другой выбранный `@building_id`:

```sql
SET @building_id := 1;
SET @room_number := '01';
SET @room_name := NULL;
SET @floor := 1;
SET @area := 20.00;
SET @faculty_id := NULL;
SET @comment := NULL;
SET @capacity_type_id := 2;
SET @capacity := 20;

START TRANSACTION;

INSERT INTO room
    (building_id, room_number, name, floor_min, floor_max, room_status_id, comment, is_unassigned,
     is_fit_for_disabled, is_deleted, created_at, updated_at, version,
     area, msu_faculty_id, room_type_id)
VALUES
    (@building_id, @room_number, @room_name, @floor, @floor, 1, @comment,
     CASE WHEN @faculty_id IS NULL THEN 1 ELSE 0 END,
     0, 0, UNIX_TIMESTAMP(), UNIX_TIMESTAMP(), 0,
     @area, @faculty_id, 1);

SET @new_room_id := LAST_INSERT_ID();

INSERT INTO room_capacity_type_pivot
    (capacity_type_id, room_id, seats_number, is_deleted, is_primary)
VALUES
    (@capacity_type_id, @new_room_id, @capacity, 0, 1);

COMMIT;
```

Схема таблиц не менялась. Редактор использует существующие `room`, `msu_faculty`, `room_capacity_type_pivot` и `capacity_type`.

## Пакетная загрузка аудиторий химического факультета за 2026 год

Для первого раздела файла «аудиторный фонд_2026.xlsx» подготовлен отдельный
повторно запускаемый скрипт `sql/import_chemistry_faculty_rooms_2026.sql`. Он
загружает 54 аудитории в здание химического факультета (`building_id = 14`) на
кампусе «Воробьевы горы» (`campus_id = 1`) и связывает их с химическим
факультетом (`msu_faculty_id = 4`). Остальные разделы файла относятся к другим
корпусам и этим импортом не затрагиваются. В начале скрипт явно выполняет
`USE lk`, поэтому предварительно выбирать схему по умолчанию в MySQL Workbench
не требуется.

Скрипт сначала проверяет целевой корпус, факультет, справочники типов и
отсутствие неоднозначных активных дублей. Если проверка не пройдена,
`@preflight_ok` получает значение `0`, а изменяющие запросы ничего не записывают.
При успешной проверке новые аудитории добавляются, у существующих совпавших по
номеру записей актуализируется принадлежность, а основная вместимость и ее тип
синхронизируются с файлом. Записи вне исходного списка не удаляются. Мягко
удаленные аудитории не восстанавливаются автоматически.

Исходный файл не содержит этажей, площадей и отдельных названий помещений.
Поэтому импорт сохраняет эти атрибуты существующих строк, а для новых аудиторий
оставляет их `NULL`; этаж не вычисляется из номера аудитории.

После выполнения итоговый запрос должен вернуть `imported_active_rooms = 54`,
`rooms_without_primary_capacity = 0` и `missing_source_rows = 0`. Запускать
скрипт следует только после резервного копирования и с учетной записью, имеющей
право записи в `lk`; приложение автоматически этот импорт не выполняет.

Оставшиеся разделы того же файла загружаются отдельным повторно запускаемым
скриптом `sql/import_remaining_chemistry_rooms_2026.sql`. Он обрабатывает корпус
радиохимии, корпус химической технологии, корпус химической энзимологии и
Лабораторный корпус А: создает отсутствующие активные корпуса на кампусе
«Воробьевы горы» и загружает в них суммарно 23 аудитории. Существующий
Лабораторный корпус А используется повторно и не дублируется.

Для типа из файла «лекционно-семинарская» создаются две активные строки в
`room_capacity_type_pivot` с одинаковым числом мест: лекционная как основная и
семинарская как дополнительная. Итоговая сверка второго импорта должна вернуть
`imported_active_buildings = 4`, `imported_active_rooms = 23`,
`imported_active_capacities = 31`, `missing_source_rooms = 0` и
`missing_source_capacities = 0`. Адреса, этажи и площади из номера помещения не
вычисляются, поскольку этих сведений нет в исходном файле. Перед транзакцией
скрипт запоминает сессионное значение `SQL_SAFE_UPDATES`, временно отключает
режим для многотабличных `UPDATE ... JOIN`, а сразу после `COMMIT` восстанавливает
исходное значение. Если выполнение было прервано ошибкой внутри транзакции, в
той же вкладке MySQL Workbench нужно выполнить `ROLLBACK` перед повторным полным
запуском скрипта.

Для файла «Список аудиторий факультета ИИ.docx» подготовлен повторно
запускаемый скрипт `sql/import_ai_faculty_rooms_2026.sql`. Он создает при
отсутствии факультет искусственного интеллекта (`msu_faculty_id = 41`), тип
вместимости «Мультимедийная аудитория» (`capacity_type_id = 25`) и корпус ФИИ
на кампусе «Воробьевы горы» по адресу «119234, г. Москва, Ленинские Горы,
д. 1, стр. 54». Затем в корпус загружаются аудитории `101`, `102`, `103`, `202`,
`206` и `207` с указанным в документе числом мест.

Импорт не вычисляет этажи из номеров и не создает сведения об оборудовании,
поскольку документ их не содержит. Итоговая сверка должна вернуть
`imported_active_buildings = 1`, `imported_active_rooms = 6`,
`imported_primary_capacities = 6`, `missing_source_rooms = 0` и
`missing_primary_capacities = 0`. Как и импорт химического факультета, скрипт
временно отключает сессионный `SQL_SAFE_UPDATES` и восстанавливает исходное
значение после `COMMIT`.

## Публичная сводка аудиторного фонда

Статическая страница `/report/audfond.html` публикует сводку аудиторного фонда
на 2 октября 2026 года: количество активных аудиторий, общее число мест,
известную суммарную площадь и обнаруженные пропуски данных. Страница доступна
без обращения к базе данных во время просмотра и приспособлена для телефона и
печати.

Кнопки на странице скачивают две зафиксированные книги Excel:

- `/report/data/faculty_room_summary_2026-10-02.xlsx` — итоги по факультетам;
- `/report/data/faculty_rooms_2026-10-02.xlsx` — поаудиторная детализация.

Исходные файлы отчета находятся в `reports/`. Скрипт
`scripts/export-faculty-room-summary.mjs` читает только активные `room` и
`building`, берет основное число мест из активной строки
`room_capacity_type_pivot`, формирует обе таблицы и одновременно обновляет их
публичные CSV-источники. Затем `scripts/format-faculty-room-xlsx.ps1` создает
из них книги Excel с сортировкой по числовому ID факультета, фильтрами и
закрепленной строкой заголовков. Колонка номера аудитории имеет текстовый
формат, поэтому значения вида `13-02` не преобразуются в даты. Аудитории без
`msu_faculty_id` остаются в детализации, но не
включаются в общий итог по факультетам. Площадь с `NULL` не заменяется нулем.
Повторная выгрузка и форматирование выполняются командами:

```powershell
node --env-file=.env scripts/export-faculty-room-summary.mjs
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/format-faculty-room-xlsx.ps1
```

Страница является снимком данных, поэтому после повторной выгрузки ее дату и
числовые показатели в `public/report/audfond.html` нужно актуализировать вместе
с CSV. Схема таблиц для публикации не менялась; используются существующие
`room`, `building`, `campus`, `msu_faculty` и `room_capacity_type_pivot`.

## Связанные документы и файлы

- [Сетка расписания](schedule-board.md);
- [Редактор серии](series-editor.md);
- [Автопланирование v1](../architecture/autoscheduling-v1.md);
- `app/audfond/actions.ts`;
- `app/audfond/BuildingsTable.tsx`, `app/audfond/RoomSearchResults.tsx`;
- `app/audfond/RoomEditorDialog.tsx`, `app/audfond/roomActions.ts`;
- `lib/audfond-faculty-preference.ts`;
- `lib/mysql.ts`, `lib/rooms.ts`;
- `lib/schedule-placement-db.ts`, `lib/schedule-placement.ts`;
- `sql/fetch_room_options.sql`, `sql/check_schedule_placement.sql`.
