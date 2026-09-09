# Загруженность аудиторий

**Статус:** рабочий экран чтения загрузок из `sched_tmp`, схем звонков из `msu_sched` и зданий из MySQL `lk`. Актуализировано 8 сентября 2026 года.

## Назначение

Страница `/reports/room-occupancy` показывает недельный разрез занятий по аудиториям сразу для всех факультетских загрузок выбранного пула. Экран предназначен прежде всего для ректората: крупные аудитории располагаются слева, мелкие можно скрыть порогом вместимости, а остальные аудитории доступны горизонтальной прокруткой.

Страница открывается вкладкой «Загруженность аудиторий» в разделе «Аудиторный фонд».

## Фильтры

- **Пул загрузки** — запись `sched_tmp.dbo.LoadPools`. При первом открытии выбирается последний пул по учебному году, периоду и ID.
- **Схема звонков** — независимая разметка поля. Список всех схем и их названия читаются из `msu_sched.dbo.BellSchema`, а номера пар и интервалы — из `msu_sched.dbo.x_BellSchema_ParaNum` и `ParaNum`. В комбобоксе показывается только название схемы без её внутреннего ID. Выбор схемы меняет только горизонтальные направляющие, номера пар и подписи времени; он не фильтрует занятия, здания или аудитории выбранного пула. Схема обязательна, поэтому после загрузки автоматически выбирается первая доступная.
- **Здание** — связь `sched_tmp.dbo.Lessons.building_id → lk.building.building_id`. В фильтре и заголовках аудиторий показываются кампус, полное и короткое название из MySQL `lk`. Вариант «Не определено» используется для занятий без `building_id`; отсутствующий в `lk` идентификатор явно помечается как не найденный.
- **Аудитория** — объединение по `room_id`, а при его отсутствии по нормализованному `room_text`.
- **Минимальная вместимость** — скрывает известные значения `room_capacity` ниже порога. Аудитории с неизвестной вместимостью остаются видимыми, поскольку среди них может находиться крупная аудитория с незавершённой привязкой.

При смене пула или здания зависимые фильтры сбрасываются. Смена схемы звонков сохраняет выбранные здание и аудиторию, поскольку схема влияет только на разметку времени. Кнопка «Обновить» повторно читает выбранный пул из базы. Экспорт пока показывает информационное сообщение и не формирует файл.

Отдельный заголовок страницы и служебная строка с периодом, количеством загрузок, текущей сеткой и счётчиками не выводятся. Все пять фильтров, полноэкранный режим, «Экспорт» и «Обновить» расположены в одной строке начиная со стандартной ширины `xl`. Ширина каждого `select` подстраивается под выбранное значение через `field-sizing: content`, но ограничена собственными минимальным и максимальным размерами; короткое значение не оставляет пустое поле, длинное не раздвигает всю панель. На `xl` полноэкранный режим показан компактной кнопкой-иконкой с подсказкой, на `2xl` появляется подпись. На более узких экранах фильтры переносятся по два. Полноэкранный режим разворачивает отчёт без бокового меню и верхней шапки; выйти можно той же кнопкой или клавишей `Esc`.

## Недельная сетка

Каждый день занимает единое непрерывное временное полотно. Название дня показывается вертикально в закреплённой узкой колонке шириной `56 px`; рядом закреплена колонка времени шириной `100 px`. В каждом интервале этой колонки номер пары расположен по центру, время начала прижато к верхней границе, время окончания — к нижней. Горизонтальные направляющие и подписи строятся по интервалам выбранной схемы звонков. Карточка занятия размещается по фактическим `Lessons.start_time` и `Lessons.end_time`, а не по номеру пары: нестандартное начало, окончание или занятие между парами сохраняет правильное вертикальное положение. Если фактическое занятие выходит за пределы схемы, временное полотно расширяется, чтобы не скрыть его.

Каждая аудитория занимает фиксированную колонку шириной `230 px`: колонки не сжимаются при большом числе помещений. Сортировка всегда выполняется по `room_capacity` по убыванию, затем по названию; неизвестная вместимость находится после известных значений. Страница зафиксирована по высоте рабочей области браузера и не создаёт внешний скролл документа. Единственная область прокрутки находится внутри таблицы: горизонтальная прокрутка открывает остальные аудитории, вертикальная — остальные дни недели. Заголовки аудиторий, день и время закреплены при этой внутренней прокрутке.

В карточке показываются дисциплина, курс из `Loads.kurs`, тип занятия, группы и преподаватель. Курс и тип выводятся одной строкой, например «1 курс · Лекция». Пересекающиеся занятия в одной аудитории располагаются рядом. Нажатие на занятие открывает детализацию из `Loads`, `Lessons` и `LessonGroups`, где курс также показан отдельным полем.

`Lessons.week_parity` определяет вид карточки: `0` — обычное занятие каждую неделю, `1` — занятие верхней недели в верхнем треугольнике, `2` — занятие нижней недели в нижнем треугольнике. Занятия верхней и нижней недели с одинаковым временем в одной аудитории объединяются в одну карточку и разделяются диагональю из левого нижнего угла в правый верхний. Слова «Верхняя» и «Нижняя» внутри карточки не выводятся: чётность читается по расположению занятия. Такие занятия не считаются одновременным визуальным конфликтом. Если заполнена только одна чётность, вторая половина карточки остаётся пустой. Каждая половина открывает детализацию своего занятия.

## Ограничения данных

Экран не обращается к прежнему демонстрационному CSV и не рассчитывает случайные показатели. Занятия и свойства аудиторий берутся из `sched_tmp`, схемы звонков — из `msu_sched`, справочник зданий и кампусов — из MySQL `lk`.

Текущий импорт может оставлять `room_id`, `building_id` и `room_capacity` пустыми. В таком случае экран использует `room_text`, показывает неизвестные здание и вместимость и не пытается домыслить значения. Названия зданий в `sched_tmp` не дублируются: приложение сопоставляет их со справочником `lk.building` по ID.

Численность — сумма непустых `LessonGroups.students_count`. Если импорт не заполнил численность, показывается «—».

## Технический поток

```text
/reports/room-occupancy
  → loadRoomOccupancyData(loadPoolId)
  → проверка schedule.view на уровне университета
  → getSchedTmpDbPool()
  → sql/fetch_room_occupancy.sql
  → sched_tmp: LoadPools + Loads + Lessons + LessonGroups
  → msu_sched: BellSchema + x_BellSchema_ParaNum + ParaNum
  → MySQL lk: building + campus
  → клиентские фильтры
  → сортировка аудиторий по вместимости
  → недельная сетка
```

Отдельное подключение `getSchedTmpDbPool()` использует ту же учётную запись SQL Server, но базу `SCHED_TMP_DB_NAME` или `sched_tmp` по умолчанию. Подключение `lib/mysql.ts` использует `MYSQL_HOST`, `MYSQL_PORT` (по умолчанию `3306`), `MYSQL_DATABASE`, `MYSQL_USER` и `MYSQL_PASSWORD`. Оба запроса страницы выполняют только `SELECT`.

## Схема данных

| Таблица | Используемые поля |
|---|---|
| `LoadPools` | `id`, `name`, `academic_year`, `period`, `date_from`, `date_to`, `status`, `note` |
| `Loads` | `id`, `load_pool_id`, `faculty_id`, `kurs`, `bell_schema_id` |
| `Lessons` | день, время, номер пары, аудитория, вместимость, здание, дисциплина, тип занятия, преподаватель, группы, недели |
| `LessonGroups` | `lesson_id`, `group_name`, `students_count` |
| `msu_sched.dbo.BellSchema` | `id`, `Name`, `Description`, `building_id` |
| `msu_sched.dbo.x_BellSchema_ParaNum` | `bellSchema_id`, `paraNum_id`, `startTime`, `endTime` |
| `msu_sched.dbo.ParaNum` | `id`, `Number` |
| `lk.building` | `building_id`, `campus_id`, `name`, `name_short`, `address`, `is_deleted` |
| `lk.campus` | `campus_id`, `name` |

Связи: `LoadPools.id → Loads.load_pool_id → Lessons.load_id`; `Lessons.id → LessonGroups.lesson_id`; `sched_tmp.dbo.Loads.bell_schema_id → msu_sched.dbo.BellSchema.id → x_BellSchema_ParaNum.bellSchema_id`; `x_BellSchema_ParaNum.paraNum_id → ParaNum.id`; прикладное сопоставление `sched_tmp.dbo.Lessons.building_id → lk.building.building_id`; `lk.building.campus_id → lk.campus.campus_id`.

## Проверка в SSMS

Выбор пулов:

```sql
USE sched_tmp;
GO

DECLARE @load_pool_id BIGINT = NULL;

SELECT
    pool.id,
    pool.[name],
    pool.academic_year,
    pool.period,
    pool.date_from,
    pool.date_to,
    pool.status,
    (SELECT COUNT(*) FROM dbo.Loads AS load_item WHERE load_item.load_pool_id = pool.id) AS loads_count
FROM dbo.LoadPools AS pool
WHERE @load_pool_id IS NULL OR pool.id = @load_pool_id
ORDER BY pool.academic_year DESC, pool.period DESC, pool.id DESC;
```

Все доступные схемы звонков для разметки:

```sql
USE sched_tmp;
GO

SELECT
    schema_item.id,
    schema_item.[Name],
    schema_item.[Description],
    schema_item.building_id,
    schema_slot.paraNum_id,
    para.[Number] AS para_number,
    CONVERT(CHAR(5), schema_slot.startTime, 108) AS start_time,
    CONVERT(CHAR(5), schema_slot.endTime, 108) AS end_time
FROM msu_sched.dbo.BellSchema AS schema_item
LEFT JOIN msu_sched.dbo.x_BellSchema_ParaNum AS schema_slot
    ON schema_slot.bellSchema_id = schema_item.id
LEFT JOIN msu_sched.dbo.ParaNum AS para
    ON para.id = schema_slot.paraNum_id
ORDER BY [Name], schema_item.id, para_number, start_time;
```

Занятия и суммарная численность:

```sql
USE sched_tmp;
GO

DECLARE @load_pool_id BIGINT = 1;

SELECT
    lesson.id,
    load_item.faculty_id,
    load_item.kurs AS course,
    load_item.bell_schema_id,
    lesson.day_of_week,
    CONVERT(CHAR(5), lesson.start_time, 108) AS start_time,
    CONVERT(CHAR(5), lesson.end_time, 108) AS end_time,
    lesson.pair_no,
    lesson.room_id,
    lesson.room_text,
    lesson.room_capacity,
    lesson.building_id,
    lesson.subject_text,
    lesson.class_type_text,
    lesson.teacher_text,
    lesson.groups_text,
    lesson.week_parity,
    (SELECT SUM(group_item.students_count)
     FROM dbo.LessonGroups AS group_item
     WHERE group_item.lesson_id = lesson.id) AS students_count
FROM dbo.Lessons AS lesson
INNER JOIN dbo.Loads AS load_item ON load_item.id = lesson.load_id
WHERE load_item.load_pool_id = @load_pool_id
ORDER BY lesson.day_of_week, lesson.start_time, lesson.room_capacity DESC, lesson.room_text;
```

Справочник зданий в MySQL `lk`:

```sql
SELECT
    b.building_id,
    b.name,
    b.name_short,
    b.address,
    c.name AS campus_name
FROM building AS b
LEFT JOIN campus AS c ON c.campus_id = b.campus_id
WHERE b.is_deleted = 0
ORDER BY c.name, b.name, b.building_id;
```

## Связанные документы

- [Аудиторный фонд](audfond.md)
- [Шахматка расписания](schedule-board.md)
