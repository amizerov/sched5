# База данных

## Принадлежность аудиторий в `lk`

Редактор хранит основной факультет в `room.msu_faculty_id`, признак распоряжения ректоратом — в `room.rectorate_managed`, а факультеты с доступом — в `room_faculty_access` с уникальной парой «аудитория — факультет». При сохранении требуется основной факультет или отметка о ректорате. Миграция сохраняет существующие назначения и показывает записи без ответственного для сверки. Размещение и согласование занятий пока не используют новые сведения. [Миграция](../../sql/add_room_faculty_access.sql), [редактор](../user-guide/audfond.md#редактор-аудитории).

## Связь преподавателя с базой нагрузки

`TeacherWorkloadLink` хранит соответствие конкретной записи `nagruzka` и существующего `Prepod.id` по факультету расписания. Ключ состоит из `faculty_nfirm`, `workload_teacher_id` и `workload_department_id`. Привязка хранит автора и время, сохраняется отдельно от серии и не меняет назначения преподавателя. [Миграция](../../sql/create_teacher_workload_link.sql), [запись связи](../../sql/link_workload_teacher.sql).

## Как проверять

Для физической схемы использовать `sys.tables`, `sys.columns`, `sys.foreign_keys`, `sys.indexes`, `sys.check_constraints` и при необходимости определения процедур на целевой БД. [Снимок схемы](../../sql/msu_sched.sql), [каталог](../db-model-notes.md) и последующие DDL-скрипты дают контекст, а статус развёртывания подтверждают метаданные. Диагностировать локально через VPN и существующее подключение, только `SELECT`. Подробные ограничения, включая требования к старому SQL и защищённым данным, в [AGENTS.md](../../AGENTS.md).

## Проверенный срез

11.12.2026 прочитаны метаданные перечисленных ниже сущностей `msu_sched`. `sys.databases.compatibility_level` для этой базы вернул 160. Это состояние проверенного экземпляра. Установленные [ограничения на SQL-синтаксис](../../AGENTS.md#база-данных) сохраняются до согласования с пользователем.

| Область | Связи и ограничения |
|---|---|
| Контейнер и звонки | `Series.timetable_id → Timetable.id`. Фильтрованный уникальный индекс допускает одно `is_working = 1` на факультет. `TimetableBellSchema` связывает расписание со схемами звонков, включая максимум одну схему по умолчанию. `BellSchema.facultet_id` обязателен. [Рабочий контекст](../../sql/update_timetable_working_context.sql), [схемы звонков](../../sql/create_timetable_bell_schemas.sql). |
| Шаблон и факты | `SeriesSlot.series_id → Series.id`, `Schedule.series_id → Series.id`, у регулярного проведения есть `Schedule.series_slot_id → SeriesSlot.id`. Уникальность активного слота задана по серии, дню и позиции, планового появления — по `(series_id, series_slot_id, occurrence_no)` при заполненных слоте и номере. Проверены `row_version` серии и факта, поля ручных изменений и `is_cancelled` в `Schedule`. [Идентичность](../../sql/update_schedule_occurrence_identity.sql), [ручные признаки](../../sql/update_schedule_manual_overrides.sql). |
| Ресурсы | `Series.prepod_id` и `Schedule.prepod_id` допускают `NULL`. Полный набор преподавателей хранится в `x_Prepod_Series` и `x_Schedule_Prepod` с уникальными парами. `Series.room_id` и `SeriesSlot.room_id` допускают `NULL`. `Schedule.room_id` обязателен и имеет FK на `Room`. Серверные сохранения серии сейчас подставляют технический ID `1`, если не разрешили аудиторию факта или шаблонного слота. [Создание](../../app/schedule/series/new/actions.ts), [сохранение](../../app/schedule/series/%5Bid%5D/actions.ts). |
| Составы | `Audience` допускает `group`, `subgroup`, `stream`, `virtual`. `parent_audience_id` ссылается на `Audience`. `AudiencePart` хранит рёбра вложенности с уникальной парой и запретом самоссылки. `AudienceMember` хранит прямых участников. `AudienceGroup`, `AudiencePlan`, `AudienceSubplan` связывают состав с контекстом `nfirm` и внешними идентификаторами. Серия и факт имеют свои связи `x_Series_Audience`, `x_Schedule_Audience`; у факта есть `is_inherited`. Тип родителя и циклы проверяются прикладной логикой. [Модель](../db-model-notes.md), [учебный контекст](../architecture/audience-education-context.md). |
| Нормативы | `x_Series_PlanLoad` связывает серию с компонентой NewStud и допускает ссылку на состав. Уникальность по `(series_id, nfirm, comp_term_id, class_type_id)`, часы и недели положительны. Локальные `WorkPlan → WorkPlanVersion → WorkPlanPart → WorkPlanItem → WorkPlanLoad` присутствуют в БД вместе с версиями исходных XML, наборами, `AudienceWorkPlanPart` и `x_Series_WorkPlanLoad`. Один план имеет максимум одну активную версию. Наличие таблиц подтверждено каталогом и само по себе не подтверждает переключения рабочего плана на локальные нагрузки. [Связь NewStud](../../sql/create_series_plan_load_links.sql), [локальный DDL](../../sql/create_work_plan_tables.sql). |
| Доступ и аудит | Проверены `AppUser`, `Role`, `Permission`, `RolePermission`, `UserRoleScope` и `ScheduleAuditEvent`. Связи ролей в указанной области определяют доступ. Аудит шаблона и расписания имеет снимки до/после и ID корреляции. [Модель доступа](../architecture/authorization-and-roles.md), [DDL аудита](../../sql/update_schedule_audit.sql). |

В текущей БД подтверждено наличие процедуры `SaveSeriesTemplate`. [SQL-файл процедуры](../../sql/create_SaveSeriesTemplate.sql) следует сверять с развёрнутым определением перед изменением контракта. Утверждение об установке DDL в [старой справке планов](../user-guide/educplans.md#подготовленная-локальная-модель-рабочих-планов) отражает более ранний этап. Содержимое строк и полнота миграций за пределами проверенного среза здесь не удостоверены.
