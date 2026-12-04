# Поиск свободной аудитории

**Статус:** рабочий диалог отчёта «Загруженность аудиторий». Актуализировано 12 сентября 2026 года.

## Назначение

Диалог помогает подобрать свободное активное помещение из справочника аудиторного фонда для регулярного или разового занятия. Он открывается кнопкой «Поиск» на странице [«Загруженность аудиторий»](room-occupancy-report.md).

Поиск ничего не записывает в базу данных. Запись появляется только после выбора результата, заполнения открывшегося редактора занятия и отдельного нажатия «Сохранить».

Кнопка со знаком вопроса в правой части заголовка открывает эту справку. Крестик, кнопка «Закрыть» и щелчок по затемнённой области закрывают диалог без изменений.

## Параметры

- **Кампус** ограничивает список зданий. Смена кампуса сбрасывает ранее выбранное здание.
- **Здание** ограничивает помещения конкретным зданием.
- **Тип аудитории** использует активные типы вместимости `lk.room_capacity_type_pivot`. Вариант «Любой тип» использует основную вместимость помещения.
- **Вместимость** задаётся независимыми нижней и верхней границами. Несовместимая противоположная граница сбрасывается автоматически.
- **День недели**, **начало** и **окончание** задают временной интервал. Граничные интервалы не пересекаются: помещение свободно, если предыдущее занятие заканчивается точно к началу искомого.

## Регулярный режим

В режиме «Регулярное» доступны периодичность «Каждую нед.», «Верхняя нед.» или «Нижняя нед.» и необязательные поля начальной и конечной учебной недели.

Пустая начальная неделя означает начало периода, пустая конечная — конец периода. Верхняя и нижняя недели не конфликтуют друг с другом; вариант «Каждую нед.» пересекается с обеими периодичностями.

## Разовый режим

В режиме «Разовое» поле точной даты открывает отдельное окно календаря. Окно можно перетаскивать за шапку с заголовком «Выбор даты»; курсор над шапкой остаётся обычным, а последнее положение сохраняется в браузере. Выбрать можно любую дату внутри периода активного `LoadPools`. Цветом выделены даты текущего значения «День недели», но это только подсказка и не ограничение.

Границы периода передаются из SQL Server как календарные строки `YYYY-MM-DD` без преобразования в UTC. Поэтому даты `LoadPools.date_from` и `LoadPools.date_to` отображаются в календаре без сдвига на предыдущий день независимо от часового пояса сервера приложения.

После выбора даты клиент вычисляет:

1. фактический день недели от понедельника до воскресенья;
2. номер учебной недели относительно понедельника недели, содержащей `LoadPools.date_from`;
3. одинаковые `start_week` и `end_week`;
4. `week_parity = 0`.

Поэтому разовое занятие хранится в существующей недельной модели как занятие одного дня одной учебной недели. Отдельного столбца календарной даты в `sched_tmp.dbo.Lessons` нет.

## Результаты

Кнопка «Найти» заменяет форму отдельным экраном результатов в том же окне. Форма одновременно со списком не показывается. Результаты сортируются по подходящей вместимости, затем по номеру аудитории; неизвестная вместимость располагается после известных значений.

Для каждого помещения показываются аудитория, кампус, здание, тип мест и вместимость. Кнопка «Назад к поиску» возвращает форму с сохранёнными параметрами. Кнопка «Создать» закрывает поиск и открывает редактор нового занятия с выбранной аудиторией, временем и периодом.

Окончательное сохранение выполняет повторную серверную проверку пересечений. При конфликте пользователь должен отдельно подтвердить сохранение.

## Ограничения

- Поиск работает только с текущим активным пулом `sched_tmp.dbo.LoadPools`; пул определяется сервером автоматически по текущей дате и признаку активности.
- Помещения берутся из активных записей MySQL `lk.room` и `lk.building`.
- Занятость проверяется по `sched_tmp.dbo.Lessons` текущего пула.
- Поиск не создаёт `msu_sched.dbo.Schedule` и не изменяет шаблоны `Series`.
- Создание занятия после выбора результата требует разрешения `schedule.edit` на уровне университета.
- Дата разового занятия должна находиться между `LoadPools.date_from` и `LoadPools.date_to`.

## Технический поток

```text
FreeRoomSearchDialog
  ← LoadPools.date_from/date_to как строки YYYY-MM-DD без UTC-сдвига
  → уже загруженные lk.room + building + capacity_type
  → уже загруженные sched_tmp Lessons текущего LoadPools
  → фильтрация кампуса, здания, типа и вместимости
  → проверка времени, периодичности и диапазона недель
  → экран FreeRoomSearchResults
  → «Создать»
  → LessonEditorDialog
  → saveRoomOccupancyLesson(...)
  → повторная проверка пересечений
  → транзакция sched_tmp.dbo.Lessons + LessonGroups
```

Нажатие «Найти» не вызывает отдельный серверный запрос: фильтрация выполняется на клиенте по данным активного пула и справочника помещений, уже полученным страницей. При выборе разовой даты `roomOccupancyDateDayOfWeek()` определяет день, а `roomOccupancyAcademicWeek()` — учебную неделю.

## Схема данных

| Источник | Поля и назначение |
|---|---|
| `sched_tmp.dbo.LoadPools` | `id`, `date_from`, `date_to`, `status` — активный период поиска |
| `sched_tmp.dbo.Loads` | `id`, `load_pool_id` — принадлежность занятия пулу |
| `sched_tmp.dbo.Lessons` | `load_id`, `day_of_week`, `start_time`, `end_time`, `room_id`, `week_parity`, `start_week`, `end_week` — занятость помещения |
| `sched_tmp.dbo.LessonGroups` | группы создаваемого занятия после сохранения редактора |
| `lk.room` | помещение, здание и активность |
| `lk.building` | название здания и кампус |
| `lk.room_capacity_type_pivot` | тип и число мест, основной тип |
| `lk.capacity_type` | название типа вместимости |

Связи: `LoadPools.id → Loads.load_pool_id → Lessons.load_id`; `Lessons.room_id → lk.room.room_id` является прикладной межбазовой связью без внешнего ключа.

## Проверка разовой даты в SSMS

Пример вычисляет те же день и учебную неделю, что и клиент. Значения следует заменить на ID активного пула и проверяемую дату.

```sql
USE sched_tmp;
GO

SET DATEFIRST 1;

DECLARE @load_pool_id BIGINT = 1;
DECLARE @exact_date DATE = CONVERT(DATE, '2026-09-17', 23);
DECLARE @pool_date_from DATE;
DECLARE @pool_date_to DATE;
DECLARE @pool_monday DATE;

SELECT
    @pool_date_from = date_from,
    @pool_date_to = date_to
FROM dbo.LoadPools
WHERE id = @load_pool_id;

SET @pool_monday = DATEADD(DAY, 1 - DATEPART(WEEKDAY, @pool_date_from), @pool_date_from);

SELECT
    @exact_date AS exact_date,
    DATEPART(WEEKDAY, @exact_date) AS day_of_week,
    DATEDIFF(DAY, @pool_monday, @exact_date) / 7 + 1 AS academic_week,
    @pool_date_from AS pool_date_from,
    @pool_date_to AS pool_date_to,
    CASE WHEN @exact_date BETWEEN @pool_date_from AND @pool_date_to THEN 1 ELSE 0 END AS is_inside_pool;
```

## Проверка пересечений в SSMS

Запрос повторяет основные условия поиска для конкретной аудитории.

```sql
USE sched_tmp;
GO

DECLARE @load_pool_id BIGINT = 1;
DECLARE @room_id INT = 1;
DECLARE @day_of_week TINYINT = 4;
DECLARE @start_time TIME(0) = CONVERT(TIME(0), '10:45');
DECLARE @end_time TIME(0) = CONVERT(TIME(0), '12:20');
DECLARE @week_parity TINYINT = 0;
DECLARE @start_week TINYINT = 3;
DECLARE @end_week TINYINT = 3;

SELECT
    lesson.id,
    lesson.day_of_week,
    lesson.start_time,
    lesson.end_time,
    lesson.week_parity,
    lesson.start_week,
    lesson.end_week,
    lesson.subject_text
FROM dbo.Lessons AS lesson
INNER JOIN dbo.Loads AS load_item ON load_item.id = lesson.load_id
WHERE load_item.load_pool_id = @load_pool_id
  AND lesson.room_id = @room_id
  AND lesson.day_of_week = @day_of_week
  AND lesson.start_time < @end_time
  AND lesson.end_time > @start_time
  AND (lesson.week_parity = 0 OR @week_parity = 0 OR lesson.week_parity = @week_parity)
  AND ISNULL(lesson.start_week, 1) <= ISNULL(@end_week, 255)
  AND ISNULL(lesson.end_week, 255) >= ISNULL(@start_week, 1)
ORDER BY lesson.start_time, lesson.id;
```

## Связанные страницы

- [Загруженность аудиторий](room-occupancy-report.md)
- [Добавление и редактирование отдельного занятия](lesson-editor.md)
