# Учебные планы и свойства расписания

## Актуальное правило покрытия

В карточках рабочего расписания и на странице плановых нагрузок используется единый групповой расчёт. Конкретное занятие учитывается с его индивидуальным составом, включая ручные изменения; отсутствие состава не включает student-hours fallback. Покрытие не является запретительным условием для операций с расписанием.

Страница относится к разделу «Расписание» и требует разрешение `section.schedule.view`.

Диалог свойств открывается кнопкой с карандашом в строке списка расписаний. Окно можно переносить за заголовок и изменять за границы; положение и размер запоминаются в браузере. Клик по самой рабочей строке открывает отдельную страницу **«Учебные планы»**, которая формирует контекст плана, курса и семестра для перехода к плановым нагрузкам и сериям. У нерабочей строки переход на эту страницу отключён.

## Логика экрана

> **Открытие из списка** Кнопка с карандашом открывает свойства выбранного расписания без перехода на другую страницу. Черновики и действующие расписания позволяют менять свойства; архивное расписание доступно только для просмотра. Клик по строке ведёт на отдельную страницу только для рабочего расписания.

> **Рабочий контекст** Учебные планы и переходы к нагрузкам не показываются в диалоге свойств. Они доступны на отдельной странице **«Учебные планы»** по маршруту `/schedule/timetable/[id]`, которую можно открыть кликом по рабочей строке. Блок редактирования параметров расписания на этой странице отсутствует. Маршрут принимает только расписание с `is_working=1` и для другого контейнера возвращает пользователя к реестру.

> **Контекст расписания** Над таблицей планов показываются название и ID рабочего расписания, учебный год и семестр. Кнопка **«← Назад»** справа возвращает к списку расписаний `/schedule/timetable`.

> **Параметры** Редактируются название, описание и статус. В информационной строке показаны год, семестр и заполненность. Для нерабочего и неархивного расписания справа в этой строке находится кнопка **«Сделать рабочим»**; перед переключением система запрашивает подтверждение. Предварительные даты расписания скрыты: позднее период должен определяться по учебному графику.

> **Описание в диалоге** Описание выводится встроенным многострочным полем под основными параметрами. Поле занимает всё свободное место и изменяет высоту при изменении размера окна. Отдельная кнопка и вложенное окно описания в диалоге не используются. Под полем расположена стандартная нижняя панель: **«Удалить»** слева, **«Отмена»** и **«Сохранить»** справа. «Удалить» после подтверждения физически удаляет расписание и связанные с ним данные; для обычного скрытия используется отдельная кнопка архива в списке расписаний. «Отмена» закрывает окно без сохранения введённых изменений.

Выбранные в блоке «Схемы звонков» связи и схема по умолчанию входят в те же несохранённые изменения и сохраняются этой общей кнопкой «Сохранить». Отдельной кнопки «Сохранить схемы» в блоке нет.

Покрытие нагрузки на странице рабочего плана рассчитывается по академическим группам, если для всех связанных серий доступны связи составов с группами. Если такие связи отсутствуют, покрытие отображается как «Не определено», а причина показывается при наведении. Это не изменяет данные расписания и позволяет безопасно работать с защищёнными расписаниями `#2211` и `#2216` до отдельного решения по качеству данных.

При отсутствии необходимых связей сверху страницы показывается краткое пояснение о том, для скольких нагрузок нужно уточнить состав учебных групп. Фактическое превышение нормативных часов показывается отдельно янтарным цветом; красный цвет зарезервирован для подтверждённых ошибок и конфликтов.

Надпись «Не определено» в строке нагрузки является кнопкой. По нажатию открывается пояснение со смыслом статуса, конкретной причиной и дальнейшими действиями для восстановления расчёта.

> **История изменений** В диалоге кнопка открытия истории находится справа во второй строке шапки, непосредственно под кнопкой закрытия. На странице «Учебные планы» кнопка истории не выводится.

> **Курс** Диапазон 1–6. `NumTerm=(курс−1)×2+семестр` . Выбор запоминается для расписания.

> **Планы** Загружаются активные планы с контингентом для NFirm, года и NumTerm. Под названием показываются ID и процент заполнения плановых нагрузок.

> **Подпланы** Раскрываются по стрелке; показывают студентов, предметы и покрытие нагрузок сериями.

## Покрытие расписания и учебных планов

Общая заполненность рабочего расписания показывается в диалоге свойств рядом с учебным годом и семестром. При открытии диалог показывает сохранённый в браузере результат для этого расписания и обновляет его в фоне. Карточка и диалог свойств используют один кэш. Сервер повторно проверяет `is_working = 1`. Если часть нагрузок требует уточнения, рядом с процентом показывается **«неполная оценка»**.

В списке учебных планов поле **«Заполнено»** показывает покрытие определённых нагрузок плана с точностью до двух знаков. Нажатие на процент открывает диалог с расчётом, объяснением исключённых нагрузок и раскрываемым списком нагрузок. Карточка рабочего расписания в реестре открывает сводное пояснение по нажатию на процент. Значение для расписания в целом округляется до целого. При известном нормативе без покрытых часов отображается `0%`, при отсутствии определённого норматива — тире. При ошибке загрузки плана его строка показывает тире, а общая заполненность сохраняет последний доступный процент.

`loadPlanFlowCoverageSummary()` делит сумму покрытых группо-часов на сумму нормативных группо-часов. В обе суммы входят только нагрузки с определённым покрытием. Для остальных сохраняется причина неполноты, а подробное пояснение показывает их отдельно. Нормативы читаются из `sql/fetch_plan_disciplines.sql`, целевой контингент — из `sql/fetch_plan_flow_listeners.sql`, связи составов и фактические занятия — из `sql/fetch_plan_flow_coverage.sql`. Сервер обрабатывает не более двух планов одновременно и объединяет одинаковые одновременные запросы.

Результат заполненности хранится в браузере по `Timetable.id`. При открытии карточки или свойств клиент отправляет отдельный запрос `GET /api/timetable-coverage`, который позволяет продолжать работу с диалогом во время расчёта. Сервер пересчитывает динамическую часть, которая зависит от занятий и их составов. Статическая часть из `NewStud` использует серверный кэш. Последний результат служит для отображения на время обновления.

## Доступ и роли

Сервер получает пользователя только из подписанной сессии и перед сохранением требует `schedule.edit` для конкретного `Timetable`. Право действует, если область роли — весь университет, факультет этого расписания либо само расписание.

> **Внимание.** Статус является второй независимой защитой: архивное расписание нельзя изменить даже с ролью редактора. Доступ администратора больше не определяется логином `admin`.

Проверяемый SQL находится в `sql/check_authorization.sql`, схема ролей — в `sql/update_authorization_roles.sql`.

## Совместное редактирование

При загрузке редактор получает `Timetable.row_version`. Сохранение отправляет эту ожидаемую версию обратно и выполняет условный `UPDATE`. Если другой пользователь уже сохранил ту же запись, версия отличается и устаревшая вкладка не перезаписывает новые данные.

> **Загрузить актуальные** Полностью перезагружает страницу и показывает уже сохранённую другим пользователем версию. Несохранённые локальные значения будут потеряны.

> **Остаться на странице** Закрывает предупреждение и сохраняет введённые значения только в браузере, чтобы их можно было проверить или скопировать. Повторное сохранение устаревшей версии по-прежнему будет отклонено.

> **Внимание.** Пользователь видит предметное сообщение «Данные уже изменены», а не технический текст SQL. Система не объединяет изменения автоматически и не предлагает опасной перезаписи чужих данных.

## История изменений

Небольшая приглушённая ссылка **«История изменений»** находится справа в строке заголовка, непосредственно под ссылкой «Назад». Она открывает сводный append-only журнал всего выбранного расписания: в него входят действия над самим `Timetable`, а также создание, изменение и удаление всех относящихся к нему серий и фактических занятий. Отбор выполняется по `timetable_id` без ограничения одним `entity_type`. В редакторе отдельной серии журнал, напротив, фильтруется по типу `Series` и ID этой серии.

Слева расположены фильтры «Все / Создание / Изменение / Удаление», поиск по уже загруженным записям и постраничная кнопка «Загрузить ещё». Справа выбранное событие представлено как пользовательский отчёт: заголовок, дата, автор и роль, причина, итоговые счётчики, изменённые основные параметры, преподаватели, составы, слоты и занятия. Блок слотов шаблона и таблица занятий занимают всю доступную ширину правой области; на широком экране изменения слотов располагаются в две компактные колонки. Для больших серий сначала показываются 10 строк занятий; следующие строки раскрываются порциями.

Основной экран выводит только предметные изменения. Занятия сопоставляются по ID, преподаватели — по `prepod_id`, составы — по `audience_id`; изменение порядка элементов не считается изменением. Служебные `row_version`, даты технического обновления и маски ручных изменений скрыты. Исходные JSON-снимки не передаются обычному пользователю: отдельная кнопка **«Технические данные»** и отдельный диалог доступны только роли `system_admin`. Пользовательский отчёт выбранного события можно скачать как текстовый файл. Журнал помещается в окно не больше 1180×820, умеет разворачиваться на весь экран, а при ширине меньше 900 пикселей список событий располагается над деталями.

> **Атомарность** Изменение расписания и запись журнала выполняются в одной транзакции. Если журнал не записался, изменение также не фиксируется.

> **Неизменяемость** Триггер базы запрещает `UPDATE` и `DELETE` строк журнала. Исправление выполняется новым предметным действием, а не переписыванием истории.

> **Доступ** Просмотр требует разрешение `audit.view` в области выбранного расписания. Технические снимки дополнительно ограничены ролью системного администратора.

> **Внимание.** Перед первым использованием выполните `sql/update_schedule_audit.sql` в базе `msu_sched`. Скрипт идемпотентен.

## Ссылки и переходы

| Элемент | Маршрут | Контекст |
| --- | --- | --- |
| Закрыть диалог | без перехода | Возврат к списку расписаний с сохранением его фильтров и прокрутки |
| «Сделать рабочим» в диалоге | без перехода | После подтверждения переключает рабочий контекст факультета на выбранное расписание и закрывает диалог |
| «← Назад» на странице «Учебные планы» | [/schedule/timetable](/schedule/timetable) | Список расписаний |
| Строка плана | `/schedule/timetable/[id]/flows` | В SeriesContext записываются расписание, план, курс и семестр |
| Строка подплана | [/schedule/series](/schedule/series) | Дополнительно передаётся подплан и контингент |

Компоненты: `components/TimetableEditorDialog.tsx`, `TimetableEditor.tsx`, `components/details.tsx`, `components/educplans.tsx`.

## SQL-запросы

### Загрузка расписания

```sql
DECLARE @id int = 2203;

SELECT TOP 1 t.*, f.NFirm, firm.Firm_Name
FROM msu_sched.dbo.Timetable AS t
LEFT JOIN msu_sched.dbo.Facultet AS f ON f.id = t.facultet_id
LEFT JOIN dbo.Firm AS firm ON firm.NFirm = f.NFirm
WHERE t.id = @id;
```

### Сохранение свойств

```sql
DECLARE @id int = 2203;
DECLARE @name nvarchar(255) = N'БИОЛОГИЧЕСКИЙ ФАКУЛЬТЕТ 2025-2026 Осенний';
DECLARE @description nvarchar(max) = N'Тестовое описание';
DECLARE @status nvarchar(30) = N'draft';
DECLARE @expected_row_version binary(8) = 0x0000000000000001;
DECLARE @updated TABLE (row_version binary(8));

UPDATE msu_sched.dbo.Timetable
SET name=@name, description=@description, status=@status,
    updated_at=GETDATE()
OUTPUT INSERTED.row_version INTO @updated(row_version)
WHERE id=@id
  AND row_version=@expected_row_version;

SELECT row_version FROM @updated;
```

### Постраничная загрузка журнала

```sql
DECLARE @timetable_id int = 2204;
DECLARE @entity_type nvarchar(30) = NULL;
DECLARE @entity_id int = NULL;
DECLARE @operation_filter nvarchar(30) = NULL; -- CREATE, UPDATE, DELETE или NULL
DECLARE @cursor_occurred_at datetime2(3) = NULL;
DECLARE @cursor_id bigint = NULL;
DECLARE @event_limit int = 31; -- 30 строк интерфейса + признак следующей страницы

SELECT TOP (@event_limit)
  event_row.id, event_row.occurred_at, event_row.actor_login,
  event_row.actor_role_code, event_row.entity_type, event_row.entity_id,
  event_row.operation, event_row.reason,
  event_row.before_json, event_row.after_json
FROM msu_sched.dbo.ScheduleAuditEvent AS event_row
WHERE event_row.timetable_id = @timetable_id
  AND (@entity_type IS NULL OR event_row.entity_type = @entity_type)
  AND (@entity_id IS NULL OR event_row.entity_id = @entity_id)
  AND (
    @operation_filter IS NULL
    OR event_row.operation = @operation_filter
    OR (
      @operation_filter = N'UPDATE'
      AND event_row.operation IN (N'ARCHIVE', N'SET_WORKING')
    )
  )
  AND (
    @cursor_occurred_at IS NULL
    OR event_row.occurred_at < @cursor_occurred_at
    OR (
      event_row.occurred_at = @cursor_occurred_at
      AND event_row.id < @cursor_id
    )
  )
ORDER BY event_row.occurred_at DESC, event_row.id DESC;
```

После получения одной страницы сервер одним пакетным запросом `sql/resolve_audit_display_names.sql` разрешает уникальные `prepod_id`, `audience_id`, `subject_id`, `classType_id` и `room_id` в названия. Поэтому старые снимки, в которых были сохранены только ID, также отображаются понятными именами; строки журнала в базе при этом не изменяются. Приложение передаёт исходные `before_json`/`after_json` в браузер только системному администратору. Для остальных ролей сервер строит безопасную предметную модель `AuditPresentation` и удаляет исходные JSON из ответа.

### Пакетное разрешение имён старого снимка

```sql
DECLARE @prepod_ids_xml nvarchar(max) = N'<ids><id v="15165" /></ids>';
DECLARE @audience_ids_xml nvarchar(max) = N'<ids><id v="152" /></ids>';

;WITH RequestedPrepod AS (
  SELECT DISTINCT CONVERT(int, item.node.value('(@v)[1]', 'nvarchar(20)')) AS id
  FROM (
    SELECT CONVERT(xml, ISNULL(@prepod_ids_xml, N'<ids />')) AS document_xml
  ) AS source
  CROSS APPLY source.document_xml.nodes('/ids/id') AS item(node)
),
RequestedAudience AS (
  SELECT DISTINCT CONVERT(int, item.node.value('(@v)[1]', 'nvarchar(20)')) AS id
  FROM (
    SELECT CONVERT(xml, ISNULL(@audience_ids_xml, N'<ids />')) AS document_xml
  ) AS source
  CROSS APPLY source.document_xml.nodes('/ids/id') AS item(node)
)
SELECT N'prepod' AS entity_kind, prepod.id, prepod.[Name] AS display_name
FROM msu_sched.dbo.Prepod AS prepod
JOIN RequestedPrepod AS requested ON requested.id = prepod.id
UNION ALL
SELECT N'audience', audience.id, audience.[Name]
FROM msu_sched.dbo.Audience AS audience
JOIN RequestedAudience AS requested ON requested.id = audience.id;
```

Полный запрос тем же способом разрешает дисциплины, типы занятий и аудитории; он находится в `sql/resolve_audit_display_names.sql`. Входные наборы передаются как XML, чтобы не зависеть от JSON path syntax, `TRY_CONVERT` и compatibility level SQL Server.

### Основная логика выборки планов

```sql
DECLARE @Nfirm int = 5;
DECLARE @Year_Study int = 2025;
DECLARE @Num_Term int = 5;
DECLARE @Fk_Form_Educ int = 0; -- 0 = все формы
DECLARE @Course int = ((@Num_Term - 1) / 2) + 1;
DECLARE @Year_Enter int = @Year_Study - (@Course - 1);

;WITH LastStatus AS (
    SELECT s.FK_Entrant, s.FK_Status_Type,
           ROW_NUMBER() OVER (
               PARTITION BY s.FK_Entrant
               ORDER BY s.Status_Date DESC, s.PrK_Status DESC
           ) AS rn
    FROM dbo.Status AS s
    WHERE s.NFirm = @Nfirm
),
ActiveEntrants AS (
    SELECT FK_Entrant
    FROM LastStatus
    WHERE rn = 1 AND FK_Status_Type IN (1, 2, 3, 4, 5, 9)
),
ActiveCnt AS (
    SELECT pye.FK_Plan AS Plan_ID,
           COUNT(DISTINCT en.PrK_Entrant) AS ActiveStudentsCnt
    FROM dbo.Plan_Year_Enter AS pye
    JOIN dbo.Group_Stud AS gs
      ON gs.NFirm = pye.NFirm
     AND gs.FK_Plan_Year = pye.PrK_Plan_Year
    JOIN dbo.Entrant AS en
      ON en.NFirm = gs.NFirm
     AND en.FK_Group_Stud = gs.PrK_Group_Stud
     AND en.Owner_Group = gs.Owner
    JOIN ActiveEntrants AS ae ON ae.FK_Entrant = en.PrK_Entrant
    WHERE pye.NFirm = @Nfirm AND pye.Year_Enter = @Year_Enter
    GROUP BY pye.FK_Plan
)
SELECT ep.PrK_Plan, ep.Name_Plan, ep.Fk_Form_Educ,
       st.Short_Name_Standart, ac.ActiveStudentsCnt
FROM dbo.Educ_Plan AS ep
JOIN ActiveCnt AS ac ON ac.Plan_ID = ep.PrK_Plan
LEFT JOIN dbo.Standart AS st ON st.PrK_Standart = ep.Fk_Standart
WHERE ep.NFirm = @Nfirm
  AND (@Fk_Form_Educ = 0 OR ep.Fk_Form_Educ = @Fk_Form_Educ)
  AND EXISTS (
      SELECT 1
      FROM dbo.Subject_Name_Order AS sno
      JOIN dbo.Comp_Term AS ct
        ON ct.NFirm = sno.NFirm
       AND ct.CodOrderID = sno.PrK_Subject_Order
      WHERE sno.NFirm = ep.NFirm
        AND sno.FK_Plan = ep.PrK_Plan
        AND ct.Num_Term = @Num_Term
        AND ct.Beg_Act <= @Year_Enter
        AND (ct.End_Act = 0 OR ct.End_Act >= @Year_Enter)
  )
ORDER BY ep.Name_Plan;
```

Полная производственная версия с определением уровня образования находится в `sql/fetch_active_educ_plans.sql`.

### Облегчённый runtime покрытия

Ниже — сокращённая диагностика рабочего набора. Точный запрос приложения, включая раскрытие дочерних составов, находится в `sql/fetch_plan_flow_coverage.sql` и содержит такой же блок `DECLARE`.

```sql
DECLARE @timetable_id int = 2204;
DECLARE @nfirm int = 5;
DECLARE @educ_plan_id int = 866;
DECLARE @year_enter int = 2025;
DECLARE @num_term int = 1;

SELECT DISTINCT
    planLoad.id AS link_id,
    planLoad.series_id,
    planLoad.comp_term_id,
    planLoad.class_type_id,
    COALESCE(seriesAudience.audience_id, planLoad.audience_id) AS audience_id
INTO #CoverageLinks
FROM msu_sched.dbo.x_Series_PlanLoad AS planLoad
JOIN msu_sched.dbo.Series AS seriesRow
  ON seriesRow.id = planLoad.series_id
LEFT JOIN msu_sched.dbo.x_Series_Audience AS seriesAudience
  ON seriesAudience.series_id = planLoad.series_id
WHERE seriesRow.timetable_id = @timetable_id
  AND planLoad.nfirm = @nfirm
  AND planLoad.educ_plan_id = @educ_plan_id
  AND planLoad.year_enter = @year_enter
  AND planLoad.num_term = @num_term;

SELECT
    COUNT(*) AS assignment_count,
    COUNT(DISTINCT series_id) AS series_count
FROM #CoverageLinks;

DROP TABLE #CoverageLinks;
```

## Диаграмма участвующих таблиц

> **Схема.** **Firm** NFirm, Firm_Name → **Facultet** id, NFirm 1→N **Timetable** id, facultet_id, period, row_version

> **Схема.** **Educ_Plan** PrK_Plan, NFirm 1→N **Plan_Year_Enter** FK_Plan, Year_Enter → **Group_Stud** FK_Plan_Year → **Entrant / Status** активный контингент

> **Схема.** **Educ_Plan** 1→N **Sub_Plan** → **Subject_Name_Order** → **Comp_Term** Num_Term, нагрузки

## Правила сохранения

> **Внимание.** Сохранение параметров расписания не применяет шаблон серии к занятиям. Серия — источник умолчаний, а каждое Schedule самостоятельно. Ручные изменения преподавателей, групп, аудиторий и комментариев защищаются логикой редактора серии.
