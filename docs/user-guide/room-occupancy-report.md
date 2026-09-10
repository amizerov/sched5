# Загруженность аудиторий

**Статус:** рабочий экран просмотра и ручного редактирования загрузок в `sched_tmp`, схем звонков из `msu_sched` и зданий из MySQL `lk`. Актуализировано 9 сентября 2026 года.

## Назначение

Страница `/reports/room-occupancy` показывает недельный разрез занятий по аудиториям сразу для всех факультетских загрузок активного пула. Активным считается `sched_tmp.dbo.LoadPools` со `status = 1`. Экран предназначен прежде всего для ректората: крупные аудитории располагаются слева, мелкие можно скрыть порогом вместимости, а остальные аудитории доступны горизонтальной прокруткой.

Страница открывается вкладкой «Загруженность аудиторий» в разделе «Аудиторный фонд». Текущая из двух вкладок выделяется сдержанной плашкой с очень мягким вертикальным градиентом: сверху фон почти нейтральный, а у нижнего края точно совпадает с общим фоном страниц `var(--app-bg)`. Едва заметная полупрозрачная серо-бежевая рамка растворяется кверху и не имеет отдельной верхней грани; активная ссылка получает `aria-current="page"`.

## Фильтры

Поле выбора пула загрузки отсутствует. Сервер всегда выбирает `LoadPools.status = 1`; если активных записей несколько, используется самая новая по учебному году, периоду и ID. Если активного пула нет, страница показывает ошибку и не подменяет его архивным или последним пулом.
- **Схема звонков** — независимая разметка поля. Список всех схем и их названия читаются из `msu_sched.dbo.BellSchema`, а номера пар и интервалы — из `msu_sched.dbo.x_BellSchema_ParaNum` и `ParaNum`. В комбобоксе показывается только название схемы без её внутреннего ID. Выбор схемы меняет только горизонтальные направляющие, номера пар и подписи времени; он не фильтрует занятия, здания или аудитории выбранного пула. Схема обязательна, поэтому после загрузки автоматически выбирается первая доступная.
- **Кампус** — отдельный первый уровень фильтра расположения по `lk.campus.name`. Выбранный кампус ограничивает список зданий и сбрасывает ранее выбранные здание и аудиторию.
- **Здание** — связь `sched_tmp.dbo.Lessons.building_id → lk.building.building_id`. Список зданий зависит от выбранного кампуса и показывает название здания без повторения кампуса; в заголовках аудиторий по-прежнему показываются кампус, полное и короткое название из MySQL `lk`. Вариант «Не определено» используется для занятий без `building_id`; отсутствующий в `lk` идентификатор явно помечается как не найденный.
- **Аудитория** — объединение по `room_id`, а при его отсутствии по нормализованному `room_text`.
- **Мин. мест** и **Макс. мест** — задают нижнюю и верхнюю границы известного `room_capacity`. Значения списков показаны компактно, без слова «мест». Аудитории с неизвестной вместимостью остаются видимыми при любом диапазоне, поскольку среди них может находиться крупная аудитория с незавершённой привязкой.

Границы вместимости согласуются автоматически по последнему изменённому полю. Если новый максимум оказался ниже выбранного минимума, «Мин. мест» сбрасывается в «Нет»; если новый минимум оказался выше выбранного максимума, в «Нет» сбрасывается «Макс. мест». Равные границы допустимы: например, сочетание «От 30» и «До 30» показывает аудитории ровно на 30 мест.

При смене кампуса сбрасываются здание и аудитория; при смене здания — аудитория. Смена схемы звонков сохраняет выбранные кампус, здание и аудиторию, поскольку схема влияет только на разметку времени. Кнопка «Обновить» заново определяет активный пул по `status = 1` и повторно читает его из базы. Экспорт пока показывает информационное сообщение и не формирует файл.

Отдельный заголовок страницы и служебная строка с периодом, количеством загрузок, текущей сеткой и счётчиками не выводятся. Все шесть фильтров, полноэкранный режим, «Экспорт» и «Обновить» расположены в одной строке начиная со стандартной ширины `xl`. Ширина основных `select` подстраивается под выбранное значение через `field-sizing: content`, но ограничена собственными минимальным и максимальным размерами; поля «Мин. мест» и «Макс. мест» имеют компактную фиксированную ширину. На `xl` полноэкранный режим показан компактной кнопкой-иконкой с подсказкой, на `2xl` появляется подпись. На более узких экранах фильтры переносятся по два. Полноэкранный режим разворачивает отчёт без бокового меню и верхней шапки; выйти можно той же кнопкой или клавишей `Esc`.

## Недельная сетка

Каждый день занимает единое непрерывное временное полотно. Название дня показывается вертикально в закреплённой узкой колонке шириной `56 px`; рядом закреплена колонка времени шириной `100 px`. В каждом интервале этой колонки номер пары расположен по центру, время начала прижато к верхней границе, время окончания — к нижней. Горизонтальные направляющие и подписи строятся по интервалам выбранной схемы звонков. Карточка занятия размещается по фактическим `Lessons.start_time` и `Lessons.end_time`, а не по номеру пары: нестандартное начало, окончание или занятие между парами сохраняет правильное вертикальное положение. Если фактическое занятие выходит за пределы схемы, временное полотно расширяется, чтобы не скрыть его.

Каждая аудитория занимает фиксированную колонку шириной `230 px`: колонки не сжимаются при большом числе помещений. Сортировка всегда выполняется по `room_capacity` по убыванию, затем по названию; неизвестная вместимость находится после известных значений. Страница зафиксирована по высоте рабочей области браузера и не создаёт внешний скролл документа. Единственная область прокрутки находится внутри таблицы: горизонтальная прокрутка открывает остальные аудитории, вертикальная — остальные дни недели. Помимо полос прокрутки и колеса мыши таблицу можно перемещать захватом: нажать основную кнопку мыши и потянуть содержимое в нужную сторону. Перетаскивание начинается после движения на `6 px`, поэтому небольшое смещение остаётся обычным щелчком. После состоявшегося перетаскивания сопутствующие `click` и `dblclick` подавляются, чтобы случайно не открыть редактор или не выбрать аудиторию. Сенсорная прокрутка сохраняет стандартное поведение браузера. Заголовки аудиторий, день и время закреплены при этой внутренней прокрутке.

Главной строкой карточки крупно показывается факультет, определённый по `Lessons.load_id → Loads.faculty_id`; следом выводится дисциплина. Ниже по доступному месту располагаются курс из `Loads.kurs`, тип занятия, преподаватель и фактическое время. Курс и тип выводятся одной строкой, например «1 курс · Лекция». Группы в сетке не показываются, но остаются доступны в редакторе занятия. Тот же порядок приоритетов используется в треугольных половинках верхней и нижней недели. Пересекающиеся занятия в одной аудитории располагаются рядом. Двойной щелчок по занятию открывает редактор из `Loads`, `Lessons` и `LessonGroups`, где все данные доступны полностью; одиночный щелчок редактор не открывает.

`Lessons.week_parity` определяет вид карточки: `0` — обычное занятие каждую неделю, `1` — занятие верхней недели в верхнем треугольнике, `2` — занятие нижней недели в нижнем треугольнике. Занятия верхней и нижней недели с одинаковым временем в одной аудитории объединяются в одну карточку и разделяются диагональю из левого нижнего угла в правый верхний. Слова «Верхняя» и «Нижняя» внутри карточки не выводятся: чётность читается по расположению занятия. Такие занятия не считаются одновременным визуальным конфликтом. Если заполнена только одна чётность, вторая половина карточки остаётся пустой. Каждая половина открывает детализацию своего занятия.

## Создание и редактирование занятия

Полосы пар в свободной части сетки кликабельны. Двойной щелчок открывает диалог «Новое занятие» и автоматически подставляет из клетки кампус, корпус, аудиторию, день недели, начало, окончание и номер пары. Двойной щелчок по существующей карточке открывает тот же диалог в режиме «Редактор занятия». Одиночный щелчок по клетке или карточке окно не открывает. Автоматически подставленные место и время остаются доступными для изменения: занятие можно перенести в другой кампус, корпус, аудиторию, день или произвольный временной интервал. В верхней части редактора кампус, корпус и аудитория образуют одну строку зависимых списков, а день недели, начало и окончание располагаются рядом во второй строке; отдельный заголовок этого блока не выводится.

В редакторе учебная загрузка выбранного пула представлена тремя зависимыми полями в одной строке: «Факультет», «Курс» и «Семестр». Их сочетание определяет внутренний `Loads.id`, который пользователю не показывается. Для существующего занятия исходный `load_id` сохраняется, пока пользователь не меняет одно из этих полей. Также доступны дисциплина, тип занятия, преподаватель, периодичность и диапазон недель. Аудиторию можно выбрать не только среди колонок текущего пула, но и из полного справочника активных помещений MySQL `lk`. Выбранные группы показываются тегами в одном общем поле; крестик на теге удаляет группу. Компактная кнопка `+` находится в той же строке и открывает небольшой диалог, в котором вводится только название новой группы. Численность студентов в редакторе не показывается и не запрашивается; ранее сохранённое значение технически сохраняется при редактировании существующей группы, а для новой группы записывается `NULL`. При сохранении список `LessonGroups` считается основным составом групп, а `Lessons.groups_text` пересобирается из их названий. Если пользователь изменил импортированное текстовое название дисциплины, типа или преподавателя, связанный ID очищается, чтобы не хранить противоречащие друг другу ID и текст.

Схема звонков используется только для определения кликабельных полос и начального времени. После ручного изменения времени номер пары сохраняется только тогда, когда новый интервал точно совпал с одной из пар текущей сетки. Выбор схемы не меняет набор занятий.

Перед сохранением сервер проверяет пересечения в той же аудитории, в тот же день и по совместимой чётности недели. Верхняя и нижняя недели не конфликтуют друг с другом; занятие каждую неделю конфликтует с обеими чётностями. При найденном пересечении пользователь должен отдельно подтвердить сохранение.

## Сопоставление неопределённой аудитории

Если импортированная колонка содержит только текстовое обозначение, например «01 ГЗ», и не имеет `room_id`, `building_id` и `room_capacity`, в её заголовке показывается кнопка со значком связи. Она открывает отдельное окно «Сопоставление аудитории», не изменяющее сам справочник `lk`. В окне показаны исходное обозначение и количество занятий текущего пула, после чего пользователь последовательно выбирает кампус, здание и реальную аудиторию. Когда номер из начала исходного обозначения и сокращение здания дают единственный результат, окно предлагает его автоматически; сохранить связь всё равно нужно явно.

Кнопка «Связать» проверяет выбранный `lk.room_id`, создаёт или обновляет постоянное правило `RoomOccupancyRoomBinding`, а затем одной транзакцией заполняет у всех ещё не связанных занятий текущего пула с точным нормализованным `room_text` канонические `room_id`, `room_text`, `room_capacity` и `building_id`. Перед записью сервер проверяет временные пересечения с занятиями уже выбранной аудитории. При наличии пересечений показывается отдельное предупреждение «Всё равно связать».

Правило сопоставления применяется и при последующем чтении новых импортов: если новая строка снова пришла как «01 ГЗ» без `room_id`, страница разрешает её через сохранённый внешний `lk.room_id`. При этом справочник MySQL остаётся источником актуальных названия, здания и вместимости. После сохранения страница сбрасывает фильтры кампуса, здания, аудитории и максимальной вместимости, чтобы связанная крупная аудитория не исчезла из-за прежней верхней границы.

После создания или изменения сервер возвращает клиенту только одну актуальную строку занятия, прочитанную внутри той же транзакции после обновления `Lessons` и `LessonGroups`. Сетка заменяет эту запись в локальном состоянии по `Lessons.id`; при переносе карточка исчезает из прежней клетки и появляется в новой. После удаления из локального состояния исключается только удалённый `Lessons.id`. Повторная загрузка всего пула при этих действиях не выполняется; полный запрос остаётся для кнопки «Обновить» и смены пула загрузки.

Кнопка «Удалить» доступна только для существующего занятия и открывает стандартное предупреждение проекта с названием занятия, кнопками «Удалить» и «Отмена». Такое же стандартное предупреждение используется при обнаруженном пересечении: пользователь может отменить действие или явно выбрать «Всё равно сохранить». Нативные окна браузера `confirm` не используются. Связанные строки `LessonGroups` удаляются каскадным внешним ключом. Создание, изменение и удаление требуют разрешения `schedule.edit` на уровне университета; просмотр и открытие редактора требуют `schedule.view`.

Диалог использует общий оконный механизм приложения: его можно перетаскивать мышью за шапку с обычным курсором и менять размер за любую из четырёх границ и четыре угла. Положение, ширина и высота сохраняются в браузере отдельно от редактора аудитории и восстанавливаются при следующем открытии.

Редактор и диалог создания доступны также в полноэкранном режиме отчёта. В обычном режиме окно монтируется через portal в `document.body`, а после входа в fullscreen — внутрь полноэкранного контейнера отчёта. Это соответствует ограничению Fullscreen API, который показывает только выбранный элемент и его потомков; возврат из fullscreen автоматически возвращает portal в `document.body`.

## Ограничения данных

Экран не обращается к прежнему демонстрационному CSV и не рассчитывает случайные показатели. Занятия и свойства аудиторий берутся из `sched_tmp`, схемы звонков — из `msu_sched`, справочник зданий и кампусов — из MySQL `lk`.

Текущий импорт может оставлять `room_id`, `building_id` и `room_capacity` пустыми. Без сохранённого правила экран использует `room_text`, показывает неизвестные здание и вместимость и не пытается домыслить значения. Автоматическое сопоставление только по номеру запрещено, поскольку одинаковые номера встречаются в разных зданиях. Названия зданий в `sched_tmp` не дублируются: приложение сопоставляет их со справочником `lk.building` по ID.

Численность — сумма непустых `LessonGroups.students_count`. Если импорт не заполнил численность, показывается «—».

## Технический поток

```text
/reports/room-occupancy
  → loadRoomOccupancyData()
  → проверка schedule.view на уровне университета
  → getSchedTmpDbPool()
  → sql/fetch_room_occupancy.sql
  → выбор TOP (1) LoadPools со status = 1
  → sched_tmp: LoadPools + Loads + Lessons + LessonGroups
  → msu_sched: BellSchema + x_BellSchema_ParaNum + ParaNum
  → MySQL lk: building + campus
  → применение RoomOccupancyRoomBinding к новым несвязанным строкам
  → клиентские фильтры
  → сортировка аудиторий по вместимости
  → недельная сетка
  → двойной щелчок по полосе пары или карточке
  → loadRoomOccupancyLessonGroups(lessonId) при редактировании
  → saveRoomOccupancyLesson(...) / deleteRoomOccupancyLesson(...)
  → проверка schedule.edit и пересечений
  → транзакция Lessons + LessonGroups
  → SELECT одной сохранённой строки Lessons
  → локальная замена или удаление карточки по Lessons.id

неопределённая колонка
  → кнопка связи в заголовке
  → RoomBindingDialog: кампус → здание → аудитория
  → saveRoomOccupancyRoomBinding(...)
  → проверка schedule.edit, аудитории lk и пересечений
  → транзакция RoomOccupancyRoomBinding + Lessons текущего пула
  → полное обновление сетки со сбросом верхней границы вместимости
```

Отдельное подключение `getSchedTmpDbPool()` использует ту же учётную запись SQL Server, но базу `SCHED_TMP_DB_NAME` или `sched_tmp` по умолчанию. Подключение `lib/mysql.ts` использует `MYSQL_HOST`, `MYSQL_PORT` (по умолчанию `3306`), `MYSQL_DATABASE`, `MYSQL_USER` и `MYSQL_PASSWORD`. Первичная загрузка страницы и чтение справочников выполняют только `SELECT`; запись в `sched_tmp` происходит только после явного сохранения или подтверждённого удаления в редакторе.

## Схема данных

| Таблица | Используемые поля |
|---|---|
| `LoadPools` | `id`, `name`, `academic_year`, `period`, `date_from`, `date_to`, `status`, `note` |
| `Loads` | `id`, `load_pool_id`, `faculty_id`, `kurs`, `bell_schema_id` |
| `Lessons` | день, время, номер пары, аудитория, вместимость, здание, дисциплина, тип занятия, преподаватель, группы, недели |
| `LessonGroups` | `lesson_id`, `group_name`, `students_count` |
| `RoomOccupancyRoomBinding` | `source_room_text`, нормализованный уникальный `source_room_key`, внешний `room_id`, активность, даты и авторы изменения |
| `msu_sched.dbo.BellSchema` | `id`, `Name`, `Description`, `building_id` |
| `msu_sched.dbo.x_BellSchema_ParaNum` | `bellSchema_id`, `paraNum_id`, `startTime`, `endTime` |
| `msu_sched.dbo.ParaNum` | `id`, `Number` |
| `lk.building` | `building_id`, `campus_id`, `name`, `name_short`, `address`, `is_deleted` |
| `lk.room` | `room_id`, `building_id`, `room_number`, `name`, `is_deleted` |
| `lk.room_capacity_type_pivot` | `room_id`, `seats_number`, `is_primary`, `is_deleted` |
| `lk.campus` | `campus_id`, `name` |

Связи: `LoadPools.id → Loads.load_pool_id → Lessons.load_id`; `Lessons.id → LessonGroups.lesson_id`; `RoomOccupancyRoomBinding.room_id → lk.room.room_id` является внешней прикладной связью без межсерверного внешнего ключа; `sched_tmp.dbo.Loads.bell_schema_id → msu_sched.dbo.BellSchema.id → x_BellSchema_ParaNum.bellSchema_id`; `x_BellSchema_ParaNum.paraNum_id → ParaNum.id`; прикладное сопоставление `sched_tmp.dbo.Lessons.building_id → lk.building.building_id`; `lk.building.campus_id → lk.campus.campus_id`.

Миграция `sql/update_room_occupancy_room_bindings.sql` создаёт только таблицу правил сопоставления и уникальный индекс исходного ключа. Редактор занятия использует существующую связь «одно занятие — много групп». Одно занятие по-прежнему может иметь только один `load_id`; объединение занятий, пришедших из разных строк `Loads`, требует отдельной миграции и в эту реализацию не входит.

## Проверка в SSMS

Проверка сопоставления «01 ГЗ» и затронутых занятий:

```sql
USE sched_tmp;
GO

DECLARE @load_pool_id BIGINT = 1;
DECLARE @source_room_text NVARCHAR(150) = N'01 ГЗ';
DECLARE @source_room_key NVARCHAR(150) = LOWER(LTRIM(RTRIM(@source_room_text)));

SELECT
    binding.id,
    binding.source_room_text,
    binding.source_room_key,
    binding.room_id,
    binding.is_active,
    binding.updated_at,
    binding.updated_by_app_user_id
FROM dbo.RoomOccupancyRoomBinding AS binding
WHERE binding.source_room_key = @source_room_key;

SELECT
    lesson.id,
    lesson.room_id,
    lesson.room_text,
    lesson.room_capacity,
    lesson.building_id
FROM dbo.Lessons AS lesson
INNER JOIN dbo.Loads AS load_item ON load_item.id = lesson.load_id
WHERE load_item.load_pool_id = @load_pool_id
  AND (lesson.room_id = (
      SELECT TOP (1) binding.room_id
      FROM dbo.RoomOccupancyRoomBinding AS binding
      WHERE binding.source_room_key = @source_room_key
        AND binding.is_active = 1
  ) OR LOWER(LTRIM(RTRIM(lesson.room_text))) = @source_room_key)
ORDER BY lesson.day_of_week, lesson.start_time, lesson.id;
```

Проверка выбора активного пула:

```sql
USE sched_tmp;
GO

DECLARE @active_status INT = 1;

SELECT TOP (1)
    pool.id,
    pool.[name],
    pool.academic_year,
    pool.period,
    pool.date_from,
    pool.date_to,
    pool.status,
    (SELECT COUNT(*) FROM dbo.Loads AS load_item WHERE load_item.load_pool_id = pool.id) AS loads_count
FROM dbo.LoadPools AS pool
WHERE pool.status = @active_status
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

Данные одного занятия для редактора:

```sql
USE sched_tmp;
GO

DECLARE @lesson_id BIGINT = 4426;

SELECT
    lesson.*,
    load_item.load_pool_id,
    load_item.faculty_id,
    load_item.kurs
FROM dbo.Lessons AS lesson
INNER JOIN dbo.Loads AS load_item ON load_item.id = lesson.load_id
WHERE lesson.id = @lesson_id;

SELECT
    group_item.id,
    group_item.group_id,
    group_item.group_name,
    group_item.students_count
FROM dbo.LessonGroups AS group_item
WHERE group_item.lesson_id = @lesson_id
ORDER BY group_item.id;
```

Проверка пересечений перед сохранением выполняется по тому же пулу, аудитории, дню, времени и чётности:

```sql
USE sched_tmp;
GO

DECLARE @load_pool_id BIGINT = 1;
DECLARE @lesson_id BIGINT = NULL;
DECLARE @day_of_week TINYINT = 1;
DECLARE @start_time CHAR(5) = '10:45';
DECLARE @end_time CHAR(5) = '12:20';
DECLARE @room_id INT = 155;
DECLARE @room_text NVARCHAR(150) = N'1610';
DECLARE @week_parity TINYINT = 0;
DECLARE @start_week TINYINT = NULL;
DECLARE @end_week TINYINT = NULL;

SELECT other_lesson.id, other_lesson.subject_text, other_lesson.start_time, other_lesson.end_time
FROM dbo.Lessons AS other_lesson
INNER JOIN dbo.Loads AS other_load ON other_load.id = other_lesson.load_id
WHERE other_load.load_pool_id = @load_pool_id
  AND (@lesson_id IS NULL OR other_lesson.id <> @lesson_id)
  AND other_lesson.day_of_week = @day_of_week
  AND other_lesson.start_time < CONVERT(time(0), @end_time)
  AND other_lesson.end_time > CONVERT(time(0), @start_time)
  AND ((@room_id IS NOT NULL AND other_lesson.room_id = @room_id)
       OR (@room_id IS NULL AND other_lesson.room_id IS NULL
           AND LOWER(LTRIM(RTRIM(other_lesson.room_text))) = LOWER(@room_text)))
  AND (other_lesson.week_parity = 0 OR @week_parity = 0 OR other_lesson.week_parity = @week_parity)
  AND ISNULL(other_lesson.start_week, 1) <= ISNULL(@end_week, 255)
  AND ISNULL(other_lesson.end_week, 255) >= ISNULL(@start_week, 1);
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

Полный список аудиторий редактора в MySQL `lk`:

```sql
SELECT
    r.room_id,
    r.building_id,
    COALESCE(NULLIF(TRIM(r.room_number), ''), NULLIF(TRIM(r.name), ''), CONCAT('#', r.room_id)) AS room_name,
    primary_capacity.seats_number AS capacity
FROM room AS r
INNER JOIN building AS b ON b.building_id = r.building_id AND b.is_deleted = 0
LEFT JOIN (
    SELECT room_id, MAX(seats_number) AS seats_number
    FROM room_capacity_type_pivot
    WHERE is_primary = 1 AND is_deleted = 0
    GROUP BY room_id
) AS primary_capacity ON primary_capacity.room_id = r.room_id
WHERE r.is_deleted = 0
ORDER BY r.building_id, room_name, r.room_id;
```

## Связанные документы

- [Аудиторный фонд](audfond.md)
- [Шахматка расписания](schedule-board.md)
