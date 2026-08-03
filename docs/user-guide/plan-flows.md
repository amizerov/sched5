# Рабочий план: плановые нагрузки учебного плана

## Автоматическое заполнение

Кнопка **«Заполнить автоматом»** запускает ограниченный автопланировщик v1 для незаполненных нагрузок текущего плана и подплана. Результат не является предварительным вариантом: при полном успешном поиске серии, слоты и занятия сразу записываются в рабочий `Timetable`. Нагрузки с уже существующей серией не изменяются.

Если часть нагрузок не поддерживается или преподаватель не определён, экран показывает причины пропуска. Отдельного экрана сценариев и сравнения вариантов нет. Алгоритм, транзакции и ограничения описаны в [архитектуре автопланирования v1](../architecture/autoscheduling-v1.md).

Этот экран работает только внутри назначенного рабочего расписания, получает нормативные нагрузки из учебной системы, определяет реальный контингент каждого подплана, сопоставляет нагрузки с составами и уже созданными сериями, затем объединяет совместимые нагрузки в строки-кластеры. Покрытие считается не по количеству серий, а по **студенто-часам**: учитываются фактические часы занятий и конкретные студенты, охваченные каждой серией.

## Сортировка и фильтр таблицы

Все заголовки сохраняют сортировку по возрастанию и убыванию. В колонке «Тип» дополнительно доступен фильтр: список строится из уникальных типов занятий, фактически встречающихся в загруженных строках. Можно отметить один или несколько типов, выбрать или снять все значения и сбросить фильтр. Окно закрывается повторным нажатием, клавишей `Esc` или кликом за его пределами.

Выбор хранится в браузере отдельно для пары «рабочее расписание + учебный план». При переходе к серии, на другую страницу или после перезагрузки возврат к тому же плану восстанавливает фильтр. Сброс удаляет сохранённое значение. Фильтрация выполняется в браузере и не запускает новый SQL-запрос.

Страница использует обычную вертикальную прокрутку браузера у правого края окна. Таблица растёт по высоте вместе со строками и не имеет отдельной вертикальной прокрутки. Футер расположен после содержимого страницы и появляется после прокрутки таблицы, а не фиксируется в пределах окна.

> Общий процент покрытия и число студентов в шапке относятся ко всему учебному плану и не пересчитываются при скрытии строк фильтром.

## 1. Входной контекст и производные значения

Экран открывается только при наличии в `SeriesContext` совпадающего ID рабочего расписания, ID учебного плана и курса. Сервер повторно загружает `Timetable` и проверяет `is_working=1`, поэтому год и семестр не принимаются на доверии из браузера и не выбираются на этом экране.

> **Вход** `timetableId` , `educPlanId` , `kurs` .

> **Из Timetable** NFirm факультета, учебный год и семестр рабочего контейнера.

> **Год поступления** `yearEnter = academicYearStart − kurs + 1` .

> **Номер семестра плана** `numTerm = (kurs − 1) × 2 + semestr` .

Название расписания не дублируется в заголовке страницы: текущий рабочий контейнер выбирается в реестре расписаний. Серверная цепочка: `PlanFlowsClient → loadPlanFlowsAction → getTimetableById → loadPlanFlows`.

## 2. Какой запрос получает дисциплины и нагрузки

Исходные строки получает полный файл `sql/fetch_plan_flow_loads.sql`. Он выполняется в базе учебной системы с параметрами `@nfirm`, `@educ_plan_id`, `@year_enter`, `@num_term` и возвращает **два recordset**: компоненты нагрузок и участников групп.

Оба recordset кэшируются серверным механизмом Next.js `use cache` с профилем `cacheLife('max')`. В ключ входят `NFirm`, `educPlanId`, `yearEnter` и `numTerm`. Поэтому повторное открытие того же рабочего плана не обращается к `NewStud`, а при переходе на другой план автоматически используется отдельная запись кэша. Динамические данные из `msu_sched` — серии, составы, занятия и покрытие — не кэшируются и перечитываются при каждом открытии.

### Ключевая часть выборки компонентов

```sql
DECLARE @nfirm int = 5;
DECLARE @educ_plan_id int = 866;
DECLARE @year_enter int = 2023;
DECLARE @num_term int = 5;

;WITH Components AS (
  SELECT ct.PrK_Comp_Term AS comp_term_id,
         ct.CodOrderID AS cod_order_id,
         ct.FK_Sub_Plan AS sub_plan_id,
         sp.Sub_Plan_Num, sp.Sub_Plan_Name,
         sno.FK_Subject_Name AS subject_id,
         sn.Full_Subject_Name AS subject_name,
         ct.Num_Term, ct.Quan_Week AS weeks_count,
         ct.Lect_Load, ct.Sem_Load, ct.Lab_Load, ct.Pract_Load,
         ct.Substitute, sno.Subst, sno.Sup_Property,
         ct.Fk_Spec_Treat AS special_treatment_id
  FROM dbo.Comp_Term ct
  JOIN dbo.Sub_Plan sp
    ON sp.NFirm=ct.NFirm AND sp.PrK_Sub_Plan=ct.FK_Sub_Plan
   AND sp.FK_Plan=@educ_plan_id
  JOIN dbo.Subject_Name_Order sno
    ON sno.NFirm=ct.NFirm AND sno.PrK_Subject_Order=ct.CodOrderID
   AND sno.FK_Plan=@educ_plan_id
  JOIN dbo.Subject_Name sn
    ON sn.NFirm=sno.Sub_NFirm AND sn.PrK_Subject_Name=sno.FK_Subject_Name
  WHERE ct.NFirm=@nfirm AND ct.Num_Term=@num_term
    AND ct.Beg_Act<=@year_enter
    AND (ct.End_Act=0 OR ct.End_Act>=@year_enter)
)
SELECT c.*, v.class_type_id, v.class_type_name, v.load_kind,
       CONVERT(decimal(8,2),v.hours_per_week) hours_per_week
FROM Components c
CROSS APPLY (VALUES
 (1,N'Лекция',N'lecture',c.Lect_Load),
 (2,N'Семинар',N'seminar',c.Sem_Load),
 (3,N'Лабораторная работа',N'laboratory',c.Lab_Load),
 (4,N'Практикум',N'practice',c.Pract_Load)
) v(class_type_id,class_type_name,load_kind,hours_per_week)
WHERE ISNULL(v.hours_per_week,0)>0
  AND ISNULL(c.weeks_count,0)>0;
```

Таким образом, одна запись `Comp_Term` может дать до четырёх отдельных кандидатов: по одному на каждый ненулевой вид нагрузки. Нулевые часы, нулевые недели, подпланы без групп или без студентов отбрасываются до кластеризации.

## 3. Как определяется контингент подплана

1. Из `Status` берётся последняя запись каждого студента. Активными считаются статусы `1,2,3,4,5,9`.
2. `Plan_Year_Enter` ограничивает студентов выбранными планом и годом поступления.
3. `Group_Stud → Entrant` даёт физическую учебную группу и студента.
4. Для основного подплана (`Sub_Plan_Num=0`) берётся весь активный контингент плана.
5. Для остальных подпланов студент включается, если его физическая группа относится к подплану либо существует запись `Entrant_Subplan`.

Из второго recordset строятся множества:

> groupKeys = уникальные пары (group_owner, group_id) targetStudentIds = UNION студентов всех groupKeys данного subPlanId targetStudentCount = |targetStudentIds|

Идентификаторы, а не только агрегированное количество, необходимы для корректного учёта частичного охвата и пересечений составов.

## 4. Как нагрузки группируются в кластеры

SQL возвращает отдельные нагрузки подпланов. Группировка выполняется в TypeScript функциями `buildExactFlowCompatibilityKey` и `buildPlanFlowClusters` из `lib/plan-flows.ts`.

### Полный ключ точной совместимости

> key = NFirm | timetableId | educPlanId | yearEnter | numTerm | subjectId | classTypeId | hoursPerWeek | weeksCount | replacementKind | specialTreatmentId

| Поле | Почему входит в ключ |
| --- | --- |
| NFirm, timetableId, educPlanId | Не допускают объединения разных факультетов, расписаний и планов. |
| yearEnter, numTerm | Разделяют разные потоки поступления и семестры. |
| subjectId, classTypeId | Объединяются только одна дисциплина и один тип занятия. |
| hoursPerWeek, weeksCount | Общий шаблон серии требует одинакового недельного ритма и длительности. |
| replacementKind, specialTreatmentId | Не смешиваются обычные, заменяемые, выборные и специальные компоненты. |

**subPlanId, CompTerm и CodOrder намеренно не входят в ключ.** Поэтому совместимые нагрузки разных подпланов объединяются в общий кластер/поток. Внутри кластера сохраняется исходный массив `loads`; студенты и группы считаются множествами без дублей.

## 5. Как получаются составы, связи и существующие серии

Файл `sql/fetch_plan_flow_runtime.sql` выполняется в `msu_sched` и возвращает шесть recordset:

| № | Назначение | Основные таблицы |
| --- | --- | --- |
| 1 | Подходящие составы и их студенты | Audience, AudiencePlan, AudienceSubplan, AudienceMember, AudiencePart |
| 2 | Связи нагрузок с сериями и фактические часы | x_Series_PlanLoad, Series, Schedule |
| 3 | Преподаватель нагрузки по умолчанию | PlanLoadPrepod |
| 4 | Существующие серии и статистика занятий | Series, Prepod, x_Series_Audience, Schedule |
| 5 | Составы каждой серии, группы и студенты | x_Series_Audience, Audience, AudienceMember, AudiencePart, AudienceGroup |
| 6 | День, пара и аудитория серии | SeriesSlot, ParaNum, Series |

Для recordset 4–6 набор связанных серий, составов и участников материализуется один раз во временные таблицы `#RelevantSeries`, `#SeriesPlanLoadAudiences` и `#RelevantAudienceStudents`. На временных таблицах создаются индексы, а количество студентов, групп, названия составов и часы занятий рассчитываются заранее. Это исключает повторное разворачивание одинаковых CTE и коррелированных `FOR XML` для каждой строки серии. Формат шести resultset и правила расчёта покрытия при этом не меняются.

### Расчёт фактических академических часов серии

```sql
DECLARE @nfirm int = 5;
DECLARE @timetable_id int = 2203;
DECLARE @educ_plan_id int = 866;
DECLARE @year_enter int = 2023;
DECLARE @num_term int = 5;

;WITH RelevantSeries AS (
    SELECT DISTINCT link.series_id
    FROM msu_sched.dbo.x_Series_PlanLoad AS link
    JOIN msu_sched.dbo.Series AS seriesRow ON seriesRow.id = link.series_id
    WHERE seriesRow.timetable_id = @timetable_id
      AND link.nfirm = @nfirm
      AND link.educ_plan_id = @educ_plan_id
      AND link.year_enter = @year_enter
      AND link.num_term = @num_term
)
SELECT scheduleRow.series_id,
       SUM(DATEDIFF(MINUTE,scheduleRow.startDt,scheduleRow.endDt)/45.0)
         AS actual_hours
FROM msu_sched.dbo.Schedule AS scheduleRow
JOIN RelevantSeries AS selected ON selected.series_id = scheduleRow.series_id
GROUP BY scheduleRow.series_id;
```

Один академический час принят равным 45 минутам. Для выбора состава приоритет таков: уже связанный через `x_Series_PlanLoad` состав; единственный точный состав подплана и дисциплины; единственный общий состав подплана; единственный состав подплана вообще. Несколько кандидатов дают признак неоднозначности.

## 6. Точная формула покрытия одной нагрузки

### Шаг 1. Требуемые часы

> requiredHours = hoursPerWeek × weeksCount

### Шаг 2. Плановые студенто-часы

> plannedStudentHours = requiredHours × |targetStudentIds|

### Шаг 3. Вклад каждой связанной серии

Для серии берутся её `actualHours` и студенты связанного состава. Учитываются только студенты, входящие в `targetStudentIds`.

> seriesHours = min(requiredHours, max(0, actualHours)) hoursByStudent[student] = min(requiredHours, hoursByStudent[student] + seriesHours)

Ограничение на уровне студента критично: если один студент присутствует в двух пересекающихся составах или сериях, его часы суммируются, но никогда не превышают норматив `requiredHours`. Поэтому перекрывающиеся серии не могут дать прогресс выше 100%.

### Шаг 4. Покрытые студенто-часы и процент

> coveredStudentHours = min(plannedStudentHours, Σ hoursByStudent[student]) coveragePercent = round(coveredStudentHours / plannedStudentHours × 100)

Если плановые студенто-часы равны нулю, процент равен «—». Для непланируемых замен/технических строк значения нагрузки помечаются `null` и не входят в общий прогресс.

### Пример

Лекция: 2 ч/нед × 18 недель = 36 часов, целевой контингент 166 студентов. План: **36 × 166 = 5976 студенто-часов**. Серия A дала 18 часов для 100 студентов: 1800. Серия B дала 36 часов для остальных 66: 2376. Итого 4176; **round(4176 / 5976 × 100) = 70%**.

## 7. Как считается общий прогресс учебного плана

Общий индикатор сверху не является средним арифметическим процентов строк. Сначала разворачиваются все `cluster.loads`, затем суммируются их абсолютные студенто-часы:

> PlanPlanned = Σ load.plannedStudentHours PlanCovered = Σ load.coveredStudentHours PlanCoveragePercent = round(PlanCovered / PlanPlanned × 100)

Результат ограничивается диапазоном 0–100%. Такой расчёт является **взвешенным**: большая дисциплина с большим числом студентов и часов влияет сильнее маленькой. Например, 100% для нагрузки на 10 студентов и 0% для нагрузки на 200 студентов не дают 50% общего прогресса.

> Число «Студентов» в шапке считается отдельно как размер объединения `groupStudentIds` всех нагрузок. Один студент учитывается один раз, даже если состоит в нескольких подпланах.

### Покрытие строки-кластера

Для строки применяется та же взвешенная формула, но только по `loads` данного кластера. Поэтому процент строки корректно объединяет несколько подпланов с разным контингентом.

## 8. Статусы, недоступные строки и создание серии

| Условие | Состояние | Поведение |
| --- | --- | --- |
| `Sup_Property=55` | technical_placeholder | Не планируется |
| `Substitute=1` | student_choice | Нужно выбрать конкретную дисциплину |
| `Substitute=2` | functional_replacement | Требуется конкретизация |
| `Subject_Name_Order.Subst≠0` | replacement | Заменяемая строка |
| Обычная компонента | schedulable | Можно создавать серию, пока coverageStatus не covered |

`canCreateSeriesNow = isSchedulable AND coverageStatus != 'covered'`. Отсутствующий или неоднозначный состав отдельно отмечается как необходимость выбора состава.

## 9. Диаграмма таблиц и поток данных

### Учебная система

> **Схема.** **Educ_Plan** PrK_Plan 1→N **Sub_Plan** FK_Plan 1→N **Comp_Term** часы, недели → **Subject_Name_Order** subject_id

> **Схема.** **Plan_Year_Enter** → **Group_Stud** → **Entrant** → **Status** ↘ **Entrant_Subplan**

### АИС расписания

> **Схема.** **Timetable** 1→N **Series** 1→N **Schedule** actualHours

> **Схема.** **Series** N↔N **x_Series_PlanLoad** логическая ссылка **Comp_Term**

> **Схема.** **Series** N↔N **x_Series_Audience** N→1 **Audience** 1→N **AudienceMember**

## 10. Связанные маршруты и исходные файлы

| Назначение | Маршрут/файл |
| --- | --- |
| Вернуться к планам | `/schedule/timetable/[id]` |
| Создать серию | [/schedule/series/new](/schedule/series/new) |
| Открыть серию | `/schedule/series/[seriesId]` |
| Оркестрация загрузки | `lib/load-plan-flows.ts` |
| Ключ и кластеризация | `lib/plan-flows.ts` |
| Формулы покрытия | `lib/loadCoverage.ts` |
| Нормативные нагрузки | `sql/fetch_plan_flow_loads.sql` |
| Серии и составы | `sql/fetch_plan_flow_runtime.sql` |

> **Внимание.** Серия является шаблоном, а Schedule — самостоятельным занятием. Обычное сохранение серии не должно уничтожать ручные изменения конкретных занятий; полная перезапись выполняется только после явного выбора пользователя.

## Превышение часов отдельной серии

Процент покрытия отвечает на вопрос, выполнен ли норматив для целевого контингента, и остаётся в диапазоне 0–100%. Избыточные часы не увеличивают процент, но теперь показываются отдельным предупреждением в раскрытом списке серий.

> excessHours = max(0, series.actualHours − load.requiredHours)

Если превышение больше нуля, строка серии получает мягкий жёлтый фон, в колонке нагрузки выводится величина сверх плана, а подсказка при наведении показывает фактические, требуемые и лишние часы. Например, при плане 54 часа и факте 72 часа будет показано **«+18 ч сверх плана»**.

> **Внимание.** Проверка выполняется для каждой серии и закреплённого за ней состава отдельно. Часы параллельных серий разных составов нельзя просто складывать и сравнивать с нормативом одной группы.

Дополнительного SQL-запроса нет: фактические часы серии уже возвращает `sql/fetch_plan_flow_runtime.sql`, норматив берётся из текущего кластера нагрузки. Сопоставление и оформление выполняются в `PlanFlowsClient.tsx`.
