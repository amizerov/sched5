# Учебные планы факультета

## Актуальное правило покрытия

Процент рядом с учебным планом использует тот же групповой расчёт, что и страница плановых нагрузок: нормативные целевые группы определяются из учебного контекста, включая локальные группы `Audience` и дочерние связи потоков `AudiencePart`, а фактический вклад — по конкретным Schedule и x_Schedule_Audience. Связь `AudienceGroup` нужна только импортированным группам без локального идентификатора. `plannedStudentHours` и `coveredStudentHours` в ответе сервера являются историческими именами полей совместимости и содержат группо-часы; численность студентов используется только для статистики и вместимости. При отсутствии целевых групп показывается отсутствие оценки с причиной, без перехода на student-hours.

Страница требует разрешение раздела `section.educplans.view`.

Страница «Учебные планы» показывает действующие учебные планы выбранного факультета. Выборка всегда открывается в контексте рабочего расписания этого факультета: произвольный текущий календарный год для начальной фильтрации не используется.

## Руководство пользователя

### Контекст расписания

Над фильтрами одной строкой показаны учебный год, семестр рабочего расписания и выбранный курс. Название расписания и факультет здесь не повторяются: факультет уже указан в общей шапке страницы.

При входе на страницу учебный год и семестр устанавливаются из рабочего `Timetable`. Курс восстанавливается из последнего выбора для этого же расписания. Если курс ещё не выбирали, используется первый курс. Изменение курса сохраняется в текущей вкладке браузера отдельно для каждого расписания.

Фильтры можно изменить после загрузки контекста. Уровень образования и форма обучения по умолчанию не ограничивают список.

Если рабочее расписание факультета не назначено, список планов не загружается. Ссылка «Перейти к расписаниям» открывает страницу, где можно назначить рабочий `Timetable`.

### Работа со списком

Строки можно сортировать по названию, уровню, форме, стандарту и числу активных студентов. Нажатие на строку открывает карточку плана с его свойствами, подпланами и дисциплинами для выбранных года, курса и семестра.

Под ID плана показывается процент заполненности его плановых нагрузок. Облегчённый расчёт использует те же фактические часы и составы, что рабочий план. Для состава без персональных строк `AudienceMember` учитывается ручная численность `Audience.expected_count`; идентичность такого вклада сохраняют поля `link_id` и `audience_id` из `sql/fetch_plan_flow_coverage.sql`.

Карточка показывает все обычные подпланы выбранного учебного плана, включая подпланы с нулевым текущим контингентом. Если у обычного подплана нет ни групп, ни студентов, вместо технических нулей показывается состояние **«Контингент не распределён»**. Такой подплан остаётся активным: при наличии актуальных дисциплин его можно открыть и посмотреть нагрузки. Технические подпланы с `IsExt=55` в список не входят.

## Техническая информация

### Поток данных

1. Факультет читается из общей пользовательской сессии через `loadFacultyFromSession()`.
2. `listTimetablesByFaculty(NFirm)` загружает расписания факультета; контекстом становится строка с `Timetable.is_working = 1`.
3. Начальный год берётся из `Timetable.academic_year`, семестр — из `Timetable.period_name`.
4. Курс читается по ключу `sched5.timetable.<Timetable.id>.kurs.v1` из `sessionStorage`. Этот же ключ использует редактор рабочего расписания.
5. Для списка планов вызывается `fetchActivePlans` с `NFirm`, годом начала обучения и фильтрами формы/уровня.
6. `fetchSubplans` передаёт в `fetch_active_subplans.sql` `NFirm`, `PrK_Plan` и вычисленный `YearEnter`. SQL возвращает все подпланы плана независимо от числа студентов.
7. При открытии вкладки плановых нагрузок `fetchPlanDisciplines` передаёт выбранный `PrK_Plan`. По умолчанию `Sub_Plan_ID = NULL`, поэтому загружаются компоненты всех подпланов плана; фильтр по подплану применяется только при явном выборе пользователем.
8. Фактический `Num_Term` для выбранных курса и семестра определяется по `Graph`: берутся различные положительные `Term` курса, а `SemesterInCourse` выбирает первый или второй из них. Одинаковые дисциплины разных подпланов не объединяются: каждая строка сохраняет `PrK_Sub_Plan`, `PrK_Subject_Order` и `PrK_Comp_Term`.
9. Заполненность строк рассчитывает `loadPlanFlowCoverageSummary()` через `sql/fetch_plan_flow_coverage.sql`. Запрос возвращает связь нагрузки, состав, фактические часы, персональных участников и эффективную численность; `Audience.expected_count` применяется, когда персональный состав пуст.

Доступность подплана определяется наличием актуальных дисциплин (`subjectCount > 0`), а не размером контингента. Это позволяет начать просмотр и подготовку плановой нагрузки первого курса до официального распределения нового набора по подпланам. Автоматическое сопоставление групп по названию не выполняется.

Начальная инициализация не обращается к `new Date()`: смена календарного года сама по себе не меняет контекст страницы.

### Проверка рабочего расписания в SSMS

```sql
DECLARE @NFirm INT = 100; -- NFirm выбранного факультета

SELECT
    t.id,
    t.name,
    t.academic_year,
    t.period_name,
    t.status,
    t.is_working,
    t.working_selected_at
FROM msu_sched.dbo.Timetable AS t
INNER JOIN msu_sched.dbo.Facultet AS f
    ON f.id = t.facultet_id
WHERE f.NFirm = @NFirm
ORDER BY t.academic_year DESC, t.period_name, t.id DESC;
```

В результате для факультета должна быть одна строка с `is_working = 1`. Именно её `academic_year` и `period_name` используются при открытии страницы.

### Проверка выборки учебных планов

Основной запрос находится в `sql/fetch_active_educ_plans.sql`. Перед его запуском в SSMS задаются те же параметры, что передаёт страница:

```sql
USE NewStud;

DECLARE @Nfirm INT = 100;
DECLARE @Year_Study INT = 2025; -- начало учебного года из рабочего Timetable
DECLARE @Course INT = 1;        -- курс из контекста расписания
DECLARE @Semester INT = 1;      -- 1 — осенний, 2 — весенний
DECLARE @Num_Term INT = ((@Course - 1) * 2) + @Semester;
DECLARE @Fk_Form_Educ INT = 0;  -- 0 — все формы
DECLARE @Educ_Level INT = 0;    -- 0 — все уровни

-- Далее выполнить содержимое sql/fetch_active_educ_plans.sql
-- в том же окне запроса после блока DECLARE.
```

### Проверка подпланов и контингента

`sql/fetch_active_subplans.sql` возвращает все строки `Sub_Plan` выбранного плана с `ISNULL(IsExt, 0) <> 55`. Наличие студентов не участвует в `WHERE`. Для запуска в SSMS задайте:

```sql
USE NewStud;

DECLARE @NFirm INT = 1;
DECLARE @PrK_Plan INT = 671;
DECLARE @YearEnter INT = 2026;

-- Далее выполнить содержимое sql/fetch_active_subplans.sql.
```

Основной подплан (`Sub_Plan_Num=0`) получает всех активных студентов плана и года набора. Для обычного подплана студент учитывается один раз, если выполняется хотя бы одно условие:

```sql
Group_Stud.FK_Sub_Plan = Sub_Plan.PrK_Sub_Plan
OR EXISTS
(
    SELECT 1
    FROM dbo.Entrant_Subplan AS esp
    WHERE esp.NFirm = Entrant.NFirm
      AND esp.FK_Entrant = Entrant.PrK_Entrant
      AND esp.FK_Sub_Plan = Sub_Plan.PrK_Sub_Plan
)
```

Уникальность группы определяется парой `Group_Stud.Owner + Group_Stud.PrK_Group_Stud`. Подробную сверку физических и индивидуальных связей выполняет read-only файл `sql/verify_student_subplan_membership.sql` с таким же блоком `DECLARE`.

### Проверка плановых нагрузок выбранного плана

Основной запрос находится в `sql/fetch_plan_disciplines.sql` и уже содержит самодостаточный блок тестовых параметров. Для проверки всех подпланов оставьте `@Sub_Plan_ID = NULL`; конкретный идентификатор задавайте только для проверки явного пользовательского фильтра. Приложение вызывает тот же файл через `fetchPlanDisciplineRows()` и перед выполнением удаляет только блок между `TEST_PARAMS_BEGIN` и `TEST_PARAMS_END`.

```sql
-- TEST_PARAMS_BEGIN
DECLARE @NFirm INT = 1, @PrK_Plan INT = 671, @Sub_Plan_ID INT = NULL;
DECLARE @AcademicYear INT = 2026, @Course INT = 1, @SemesterInCourse INT = 1;
-- TEST_PARAMS_END
```

Откройте `sql/fetch_plan_disciplines.sql` в базе `NewStud` и выполните целиком: дополнительных `DECLARE` перед файлом не требуется.

`Comp_Term` ограничивается подпланами выбранного `PrK_Plan`. `Bloc` подключается через `LEFT JOIN`, поэтому отсутствующий блок оставляет компоненту в выдаче с пустым названием блока. Результат содержит отдельные идентификаторы подплана, порядка дисциплины и семестровой компоненты; совпадающие названия дисциплин из разных подпланов остаются разными записями.

### Участвующие таблицы

| База | Таблица | Назначение |
|---|---|---|
| `msu_sched` | `Timetable` | Рабочее расписание, учебный год и период |
| `msu_sched` | `Facultet` | Сопоставление внутреннего факультета с `NewStud.NFirm` |
| `NewStud` | `Educ_Plan` и связанные справочники | Учебные планы, форма, стандарт и уровень |
| `NewStud` | `Plan_Year_Enter`, `Group_Stud`, `Entrant`, `Status` | Определение действующих контингентов и физических групп студентов |
| `NewStud` | `Entrant_Subplan` | Индивидуальная принадлежность студента обычному подплану |
| `NewStud` | `Subject_Name_Order`, `Comp_Term` | Наличие дисциплин плана в выбранном семестре |
| `NewStud` | `Graph` | Соответствие фактических номеров семестров (`Term`) выбранному курсу |
| `NewStud` | `Sub_Plan` | Принадлежность компоненты выбранному плану и сведения о подплане |
| `NewStud` | `Bloc` | Необязательное название блока дисциплины; отсутствие строки не исключает нагрузку |

### Подготовленная локальная модель рабочих планов

Для постепенного отказа от обязательного подключения к `NewStud` подготовлен
идемпотентный DDL-файл `sql/create_work_plan_tables.sql`. Скрипт не применён к
рабочей базе автоматически и сам по себе не меняет текущий поток страницы.
Модель учитывает штатную выгрузку программы «Учебный план»: один комплект
содержит шесть XML-файлов `Subject_NameL`, `Subject_Name_Order`, `Graph`,
`Comp_Term`, `Comp_Account` и `Sub_Plan`.

После отдельного применения он создаёт локальный контур:

| Таблица | Назначение |
|---|---|
| `WorkPlan` | Устойчивая идентичность плана в пространстве имён источника |
| `WorkPlanVersion` | Полный неизменяемый снимок плана и метаданные успешного импорта |
| `WorkPlanCohort` | Год набора из `Plan_Year_Enter`, использующий версию плана |
| `WorkPlanSourceFile` | Имя, вид, SHA-256, число строк и обязательная исходная XML-копия каждого файла комплекта |
| `WorkPlanSourceSubject` | Полная без потерь копия строк `Subject_NameL.xml` |
| `WorkPlanSourceSubjectOrder` | Строки `Subject_Name_Order.xml` и связь с дисциплиной через `Sub_NFirm` |
| `WorkPlanSourceTermGrad` | Расшифровка `Graph.FK_Term_Grad` без вычисления курса по номеру терма |
| `WorkPlanSourceGraph` | Все этапы учебного календаря из `Graph.xml` |
| `WorkPlanSourceSubPlan` | Подпланы из `Sub_Plan.xml`, включая основной подплан №0 |
| `WorkPlanSourceCompTerm` | Исторические варианты компонентов из `Comp_Term.xml` |
| `WorkPlanSourceCompAccount` | Типы учёта компонентов из `Comp_Account.xml` |
| `WorkPlanPart` | Общая часть, профиль или другой подплан версии |
| `WorkPlanItem` | Отдельная позиция подплана для курса и семестра |
| `WorkPlanItemControl` | Все формы контроля позиции; их может быть несколько |
| `WorkPlanLoad` | Недельные и семестровые часы по виду занятия и периоду |
| `AudienceWorkPlanPart` | Связь локальной группы/потока `Audience` с подпланом и конкретным годом набора |
| `x_Series_WorkPlanLoad` | Связь существующей `Series` с локальной нагрузкой и составом |

Один и тот же набор таблиц принимает нормализованные поставки из файлов и
выгрузки из NewStud. Источник задаётся строковыми `source_namespace` и
`external_key`; новые файловые планы не получают фиктивные `NFirm`,
`educ_plan_id`, `sub_plan_id` или `comp_term_id`. Старая
`x_Series_PlanLoad` остаётся неизменной для ранее созданных серий.

Таблицы `WorkPlanSource*` являются воспроизводимым исходным слоем. Они сохраняют
составные ключи NewStud и исторические диапазоны `Beg_Act`/`End_Act`, но эти
числа не становятся внешними ключами рабочих таблиц расписания. Нормализованные
`WorkPlanPart`, `WorkPlanItem` и `WorkPlanLoad` строятся из исходного слоя для
нужного года набора. Повторная обработка не требует соединения с `NewStud`.

Версия плана не равна году набора. Одна активная `WorkPlanVersion` хранит полный
снимок с историческими вариантами компонентов, а `WorkPlanCohort` перечисляет
годы набора. Рабочая позиция сохраняет диапазон применимости и прямую ссылку на
`WorkPlanSourceCompTerm`. Для выбранного года используется условие
`Beg_Act <= @AdmissionYear AND (End_Act = 0 OR End_Act >= @AdmissionYear)`.

`Lect_Load`, `Sem_Load`, `Lab_Load` и `Pract_Load` трактуются как недельные
значения; итог для вида занятия равен `Quan_Week * weekly_hours`. `Ind_Load` —
отдельная итоговая величина и повторно на недели не умножается. Единица NewStud
сохраняется как `source_unit_*`; `Les_Minuten` не считается автоматически
45-минутным академическим часом. Формы контроля хранятся отдельными строками
`WorkPlanItemControl`, поэтому несколько `Comp_Account` не сворачиваются в одну.

Файлы не содержат название самого плана, форму и уровень образования, учебный
год поставки и даты недель из справочника `Num_Week`. Эти метаданные должны
приходить из карточки импорта или отдельного манифеста; импортёр не должен
угадывать их по имени каталога. Полный контракт комплекта и связи файлов описаны
в `docs/integrations/newstud-work-plan-xml.md`.

Расширенный read-only экспорт выполняют `sql/export_work_plan_full.sql` и
`scripts/export-work-plan-xml.js`. Он сохраняет совместимые исходные шесть XML,
добавляет карточку плана, годы набора, недели, блоки, формы контроля, этапы,
режимы компонентов и специальности, а также формирует манифест с SHA-256.

Общая часть хранится одной строкой `WorkPlanPart` с `part_kind = 'common'`.
Профиль с `includes_common = 1` получает позиции общей части при чтении; сами
`WorkPlanItem` не копируются, поэтому часы не учитываются дважды. Одинаковые
названия не объединяют позиции: уникальность строится по внешнему ключу внутри
части плана.

Группы импортируются как существующие `Audience` типа `group` с заполненным
`expected_count`, но без обязательных строк `AudienceMember`. Потоки продолжают
собираться через `AudiencePart`. Связь группы с точной версией подплана хранится
в `AudienceWorkPlanPart`.

Для read-only проверки установленной схемы в SSMS используйте:

```sql
USE msu_sched;
GO

DECLARE @ExpectedTableCount INT = 17;

SELECT
    t.[name] AS table_name,
    SUM(p.[rows]) AS row_count
FROM sys.tables AS t
LEFT JOIN sys.partitions AS p
    ON p.[object_id] = t.[object_id]
   AND p.index_id IN (0, 1)
WHERE t.schema_id = SCHEMA_ID(N'dbo')
  AND t.[name] IN
  (
      N'WorkPlan',
      N'WorkPlanVersion',
      N'WorkPlanCohort',
      N'WorkPlanSourceFile',
      N'WorkPlanSourceSubject',
      N'WorkPlanSourceSubjectOrder',
      N'WorkPlanSourceTermGrad',
      N'WorkPlanSourceGraph',
      N'WorkPlanSourceSubPlan',
      N'WorkPlanSourceCompTerm',
      N'WorkPlanSourceCompAccount',
      N'WorkPlanPart',
      N'WorkPlanItem',
      N'WorkPlanItemControl',
      N'WorkPlanLoad',
      N'AudienceWorkPlanPart',
      N'x_Series_WorkPlanLoad'
  )
GROUP BY t.[name]
ORDER BY t.[name];

SELECT
    expected_table_count = @ExpectedTableCount,
    actual_table_count = COUNT(*)
FROM sys.tables AS t
WHERE t.schema_id = SCHEMA_ID(N'dbo')
  AND t.[name] IN
  (
      N'WorkPlan',
      N'WorkPlanVersion',
      N'WorkPlanCohort',
      N'WorkPlanSourceFile',
      N'WorkPlanSourceSubject',
      N'WorkPlanSourceSubjectOrder',
      N'WorkPlanSourceTermGrad',
      N'WorkPlanSourceGraph',
      N'WorkPlanSourceSubPlan',
      N'WorkPlanSourceCompTerm',
      N'WorkPlanSourceCompAccount',
      N'WorkPlanPart',
      N'WorkPlanItem',
      N'WorkPlanItemControl',
      N'WorkPlanLoad',
      N'AudienceWorkPlanPart',
      N'x_Series_WorkPlanLoad'
  );
```
