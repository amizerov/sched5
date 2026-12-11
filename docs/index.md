# Документация АИС «Расписание»

Этот файл является каталогом документации проекта. Он отделяет действующее описание системы от пользовательских инструкций, планов развития, внутренних рабочих заметок и архивных материалов.

## Навигация во встроенной документации

После входа в приложение каталог открывается по адресу `/help`. Каждый документ имеет самостоятельный URL в дереве `/help/...`, например:

- `/help/system-overview` — системный обзор;
- `/help/roadmap` — дорожная карта;
- `/help/user-guide/series-editor` — справка редактора серии;
- `/help/user-guide/free-room-search` — поиск свободной аудитории;
- `/help/architecture/authorization-and-roles` — модель доступа;
- `/help/operations/testing` — тестирование и приёмка.

Левая колонка показывает дерево всех разделов. Ветка текущего документа раскрыта, активная страница выделена, а под ней находится локальное оглавление по заголовкам. Внизу документа доступны переходы к предыдущей и следующей странице. Та же навигация работает внутри модальных окон справки.

## С чего начать

| Задача читателя | Документ |
|---|---|
| Понять назначение, границы и архитектуру системы | [`system-overview.md`](system-overview.md) |
| Узнать, что планируется развивать | [`roadmap.md`](roadmap.md) |
| Найти инструкцию по конкретной странице | [`user-guide/`](user-guide/) |
| Проверить модель доступа | [`architecture/authorization-and-roles.md`](architecture/authorization-and-roles.md) |
| Понять связь шаблона серии и фактических занятий | [`architecture/series-template-behavior.md`](architecture/series-template-behavior.md) |
| Разобраться в вычислениях учебного контекста состава | [`architecture/audience-education-context.md`](architecture/audience-education-context.md) |
| Проверить границы автопланировщика v1 | [`architecture/autoscheduling-v1.md`](architecture/autoscheduling-v1.md) |
| Проверить покрытие нагрузки по учебным группам | [`architecture/group-based-load-coverage.md`](architecture/group-based-load-coverage.md) |
| Понять текущие и целевые интеграции | [`integrations/`](integrations/) |
| Подготовить универсальный файл расписания | [`integrations/schedule-interchange-format.md`](integrations/schedule-interchange-format.md) |
| Импортировать штатную XML-выгрузку учебного плана NewStud | [`integrations/newstud-work-plan-xml.md`](integrations/newstud-work-plan-xml.md) |
| Запустить автоматические и ручные проверки | [`operations/testing.md`](operations/testing.md) |
| Найти исторический исходный материал | [`legacy/`](legacy/README.md) |

## Системные документы

| Документ | Статус | Назначение |
|---|---|---|
| [`system-overview.md`](system-overview.md) | Живой документ | Действующая и целевая архитектура, границы, процессы и основные правила |
| [`roadmap.md`](roadmap.md) | Рабочий план | Приоритеты, зависимости, этапы и состояние развития |
| [`schedule-domain-context.md`](schedule-domain-context.md) | Действующий словарь | Самостоятельный предметный контекст и граница целевых сущностей |
| [`db-model-notes.md`](db-model-notes.md) | Действующий каталог | Основные таблицы, владельцы данных и инварианты |

## Руководство пользователя и техническая справка страниц

Документы в `user-guide/` одновременно описывают видимое поведение страницы и технический поток, включая ограничения, SQL для проверки и участвующие таблицы. Такое совместное хранение является текущим правилом проекта и уменьшает риск расхождения пользовательской и технической справки.

| Документ | Страница или функция |
|---|---|
| [`user-guide/timetable-list.md`](user-guide/timetable-list.md) | Список и жизненный цикл расписаний |
| [`user-guide/timetable-editor.md`](user-guide/timetable-editor.md) | Учебные планы и свойства расписания |
| [`user-guide/plan-flows.md`](user-guide/plan-flows.md) | Плановые нагрузки и покрытие |
| [`user-guide/series-editor.md`](user-guide/series-editor.md) | Создание и безопасное изменение серии |
| [`user-guide/bell-schemes.md`](user-guide/bell-schemes.md) | Справочник вариантов времени пар |
| [`user-guide/schedule-board.md`](user-guide/schedule-board.md) | Фактическая шахматка |
| [`user-guide/groups.md`](user-guide/groups.md) | Реестр составов слушателей |
| [`user-guide/audience-editor.md`](user-guide/audience-editor.md) | Создание и изменение состава |
| [`user-guide/audience-picker.md`](user-guide/audience-picker.md) | Выбор совместимого состава для серии или занятия |
| [`user-guide/teacher-picker.md`](user-guide/teacher-picker.md) | Подбор преподавателей |
| [`user-guide/audfond.md`](user-guide/audfond.md) | Аудиторный фонд |
| [`user-guide/room-occupancy-report.md`](user-guide/room-occupancy-report.md) | Загруженность аудиторий активного пула |
| [`user-guide/free-room-search.md`](user-guide/free-room-search.md) | Поиск свободной аудитории и переход к созданию занятия |
| [`user-guide/max-student.md`](user-guide/max-student.md) | Вход и расписание студента в MAX |

## Архитектура

| Документ | Назначение |
|---|---|
| [`architecture/authorization-and-roles.md`](architecture/authorization-and-roles.md) | Пользователи, разрешения, роли и области ответственности |
| [`architecture/series-template-behavior.md`](architecture/series-template-behavior.md) | Инварианты `Series`, `SeriesSlot`, `Schedule` и ручных изменений |
| [`architecture/audience-education-context.md`](architecture/audience-education-context.md) | Preview, нормализация, кэш и совместимость состава |
| [`architecture/autoscheduling-v1.md`](architecture/autoscheduling-v1.md) | Ограниченный действующий механизм автоматического заполнения |
| [`architecture/group-based-load-coverage.md`](architecture/group-based-load-coverage.md) | Модель группового покрытия нагрузки и безопасный план перехода |

## Интеграции

| Документ | Назначение |
|---|---|
| [`integrations/index.md`](integrations/index.md) | Действующее прямое чтение `NewStud`, `nagruzka`, `lk` и запись в `msu_sched` |
| [`integrations/import-principles.md`](integrations/import-principles.md) | Целевые принципы версионируемых транспортных пакетов |
| [`integrations/schedule-interchange-format.md`](integrations/schedule-interchange-format.md) | Контракт parser → interchange → resolution → import для расписаний |
| [`integrations/max-mini-app.md`](integrations/max-mini-app.md) | Первый мобильный экран расписания студента для MAX и границы временной идентификации |

Архитектурные решения в формате ADR следует добавлять только после появления реально принятого решения, требующего фиксации причин и последствий. Пустые ADR заранее не создаются.

## Эксплуатация и проверки

| Документ | Назначение |
|---|---|
| [`operations/testing.md`](operations/testing.md) | Автоматические проверки и сценарии ручной приёмки |

Документы по развёртыванию, резервному копированию, мониторингу и устранению неисправностей следует добавлять в `operations/` по мере формализации соответствующих процедур.

## Внутренний рабочий контекст

[Проектная память](memory/README.md) содержит навигацию для продолжения разработки. [CURRENT_STATE.md](memory/CURRENT_STATE.md) фиксирует текущее состояние, [PROJECT_STATE.md](PROJECT_STATE.md) хранит исторический срез, а [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md) направляет к действующим источникам.

## Архивные материалы

Папка [`legacy/`](legacy/README.md) содержит внешние и исторические документы. Их сведения необходимо проверять по действующему коду, базе данных и актуальным документам проекта. Состав архива описан в [`legacy/README.md`](legacy/README.md).

## Правила сопровождения

1. Действующее поведение описывается в настоящем времени; целевое обязательно помечается как целевое или планируемое.
2. Изменение страницы в той же задаче сопровождается обновлением соответствующего файла в `user-guide/`.
3. `system-overview.md` хранит общую картину и не дублирует подробные инструкции страниц.
4. `roadmap.md` хранит планы и статусы, но не используется как доказательство уже реализованной функции.
5. Исторические документы не перемещаются обратно в корень `docs/` и не считаются источником истины.
6. Статус «официально утверждён» указывается только при наличии владельца и процедуры согласования.
7. YAML-метаданные добавляются после появления поддержки в рендерере и согласованного процесса версионирования документов.
