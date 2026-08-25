# Печатная форма расписания

Страница **«Отчёты»** формирует недельную печатную форму фактического расписания для выбранного учебного контекста. Например: **«Специалитет, 1-й курс»**.

## Как сформировать отчёт

1. Сначала откройте нужное рабочее расписание — оно становится контекстом отчёта.
2. Откройте пункт **«Отчёты»** в левом меню. Факультет и расписание показаны без возможности изменения.
3. Укажите уровень образования, форму обучения и курс.
4. Выберите один учебный план. Список содержит только планы, у которых есть фактические занятия в текущем расписании и выбранном учебном контексте.
5. Выберите одну или несколько групп этого плана. По умолчанию выбраны все найденные группы.
6. Нажмите **«Сформировать»**.
7. Проверьте матрицу: слева дни недели и фактическое время, по горизонтали группы. Нажмите **«Печать»**. Браузер откроет стандартный диалог печати; лист подготовлен в формате A4, альбомная ориентация.

В карточке занятия показаны дисциплина, тип занятия, составы слушателей, преподаватели, аудитория и период фактических занятий. Общая лекция, относящаяся к нескольким соседним группам, объединяет их ячейки. Групповые практикумы остаются в своих колонках. Если одинаковое занятие повторяется в семестре, его экземпляры объединяются в одну карточку с диапазоном дат и количеством занятий.

## Ограничения

- Отчёт использует фактические строки `Schedule`, а не шаблон `SeriesSlot`. Ручные переносы поэтому не теряются.
- Отменённые занятия (`Schedule.is_cancelled = 1`) не печатаются.
- Уровень и курс определяются по каноническим полям связанных составов `Audience.education_level_id` и `Audience.course_no`.
- Форма обучения определяется по `Audience.education_form_id`; название читается из `Educ_Form`.
- Одна печатная форма всегда относится к одному `Educ_Plan`. Связь состава с планом проверяется через `AudiencePlan`; занятия и группы других планов в отчёт не подмешиваются.
- Если у состава не заполнен учебный контекст, его занятия не попадут в выборку по уровню и курсу до исправления состава.
- Колонки определяются по связям `AudienceGroup` у фактических составов занятия. Если у состава отсутствуют исходные группы, его нельзя корректно поместить в групповую колонку.

## Технический поток

```text
/reports
  → listTimetablesByFaculty(NFirm)
  → sql/fetch_printable_report_forms.sql
  → sql/fetch_printable_report_plans.sql
  → loadPrintableCourseSchedule(...)
  → sql/fetch_printable_report_groups.sql
  → sql/fetch_printable_course_schedule.sql
  → Schedule + Series + x_Schedule_Audience + Audience
  → группировка фактических экземпляров по day/start/end/resources
  → HTML-таблица Пн–Сб
  → window.print()
```

Идентичность фактического занятия сохраняется через `Schedule.id`. Объединение для печати выполняется только для строк одной серии с одинаковыми фактическими днём, временем, аудиторией, составами, преподавателями и типом занятия.

## Проверка данных в SSMS

Приложение выполняет запрос из `sql/fetch_printable_course_schedule.sql`. Для ручной проверки задайте реальные значения:

```sql
DECLARE @faculty_nfirm INT = 270;
DECLARE @timetable_id INT = 1;
DECLARE @education_level_id INT = 1; -- специалитет
DECLARE @education_form_id INT = 1;  -- очная
DECLARE @course_no INT = 1;
DECLARE @educ_plan_id INT = 1;

SELECT
    sc.id,
    sc.startDt,
    sc.endDt,
    s.[Name] AS series_name,
    a.[Name] AS audience_name,
    a.education_level_id,
    a.course_no
FROM msu_sched.dbo.Schedule AS sc
INNER JOIN msu_sched.dbo.Series AS s ON s.id = sc.series_id
INNER JOIN msu_sched.dbo.Timetable AS t ON t.id = s.timetable_id
INNER JOIN msu_sched.dbo.Facultet AS f ON f.id = t.facultet_id
INNER JOIN msu_sched.dbo.x_Schedule_Audience AS xsa ON xsa.schedule_id = sc.id
INNER JOIN msu_sched.dbo.Audience AS a ON a.id = xsa.audience_id
WHERE f.NFirm = @faculty_nfirm
  AND t.id = @timetable_id
  AND a.education_level_id = @education_level_id
  AND a.education_form_id = @education_form_id
  AND a.course_no = @course_no
  AND EXISTS (
      SELECT 1
      FROM msu_sched.dbo.AudiencePlan AS ap
      WHERE ap.audience_id = a.id
        AND ap.nfirm = @faculty_nfirm
        AND ap.plan_id = @educ_plan_id
  )
  AND ISNULL(sc.is_cancelled, 0) = 0
ORDER BY sc.startDt, sc.id;
```

## Участвующие таблицы

| Таблица | Назначение |
|---|---|
| `Timetable` | выбранное расписание факультета и его учебный период |
| `Series` | дисциплина и принадлежность фактического занятия расписанию |
| `Schedule` | фактические дата, начало, окончание, аудитория и преподаватель |
| `x_Schedule_Audience` | составы слушателей конкретного занятия |
| `Audience` | название состава, канонические уровень образования и курс |
| `AudienceGroup` | связь состава с исходными академическими группами |
| `AudiencePlan` | обязательная принадлежность состава выбранному учебному плану |
| `NewStud.dbo.Group_Stud` | канонические названия групп для горизонтальной шкалы отчёта |
| `NewStud.dbo.Educ_Plan` | название выбранного учебного плана |
| `x_Schedule_Prepod`, `Prepod` | полный список преподавателей занятия |
| `ClassType` | тип занятия |
| `Room` | резервное название аудитории |

Изменений схемы БД для печатной формы не требуется.

Колонки отчёта — это исходные академические группы. Связь `AudienceGroup.group_id`
разрешается через канонический справочник `NewStud.dbo.Group_Stud`, поэтому в шапке
показываются названия вроде `101`, `102`, а не названия сохранённых составов слушателей.
