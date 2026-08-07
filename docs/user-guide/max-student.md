# Расписание студента в MAX

## Вход

Страница `/max/stud` открывается из мини-приложения, привязанного к боту MAX. Кнопка «Продолжить через MAX» запрашивает подтверждённый номер телефона. После согласия приложение проверяет подписанные стартовые данные MAX, подпись контакта и наличие ровно одного студента с этим телефоном в составах расписания.

В production ручной ввод телефона отсутствует. Если проверка не пройдена, экран показывает безопасное сообщение и код диагностики. Код можно передать администратору: по нему находится соответствующая запись `[max-auth]` в серверном журнале.

## Встраивание в MAX

Страницы `/max` и `/max/*`, включая `/max/stud`, разрешено открывать внутри iframe мини-приложения MAX: сервер не отправляет для них заголовок `X-Frame-Options`. Для всех остальных страниц приложения сохраняется защита от встраивания `X-Frame-Options: DENY`.

Общие заголовки безопасности `X-Content-Type-Options: nosniff` и `Referrer-Policy: origin-when-cross-origin` отправляются как для MAX, так и для остальных маршрутов. Настройка выполняется правилами `headers()` в `next.config.ts`; исключение ограничено первым сегментом пути `max` и не отключает iframe-защиту глобально.

После production-сборки и запуска сервера заголовки можно проверить командами:

```bash
curl -sI http://localhost:3000/max/stud | grep -i frame
curl -sI http://localhost:3000/ | grep -i frame
```

Первая команда не должна вывести заголовок `X-Frame-Options`, вторая должна вывести `X-Frame-Options: DENY`.

## Возможные результаты

| Сообщение | Что означает |
|---|---|
| Не удалось подтвердить запуск приложения в MAX | Не получены или не прошли проверку стартовые данные `initData` |
| MAX не подтвердил переданный номер телефона | Не прошла проверка подписи контакта |
| Студент с таким номером не найден | Телефон не сопоставился с участником `AudienceMember` |
| Номер связан с несколькими студентами | Один телефон соответствует нескольким `Entrant` |
| Внутренняя ошибка входа | Ошибка чтения БД или создания серверной сессии |

## Диагностический поток

Сервер пишет структурированные записи с префиксом `[max-auth]`. Все записи одной попытки содержат одинаковый `diagnosticId`. В журнал не записываются `MAX_BOT_TOKEN`, исходный `initData`, подписи, телефон, ФИО и идентификаторы пользователя или студента.

Основные этапы:

1. `login_started` — Bridge передал запрос серверу;
2. `launch` — проверка `initData`;
3. `contact` — проверка подтверждённого контакта;
4. `student_lookup` — сопоставление телефона со студентом;
5. `login_succeeded` — HttpOnly-сессия создана.

Для причины `hash_mismatch` следует проверить, что `MAX_BOT_TOKEN` принадлежит тому же боту, к которому привязан URL мини-приложения, и что production-процесс был перезапущен после изменения переменных среды. `empty_init_data` означает, что клиент MAX не передал стартовую строку. `auth_date_out_of_range` означает, что данные старше одного часа, пришли слишком далеко из будущего либо время на сервере установлено неверно.

## Проверка телефона в SSMS

Запрос только читает данные. В `@phone_tail` указываются последние десять цифр номера без `+7`.

```sql
USE NewStud;

DECLARE @phone_tail NVARCHAR(10) = N'9991234567';

SELECT DISTINCT
    entrant.PrK_Entrant AS student_id,
    address.Telephone,
    CASE WHEN member.student_id IS NULL THEN 0 ELSE 1 END AS is_audience_member
FROM dbo.Person_Adress AS address
INNER JOIN dbo.Entrant AS entrant
    ON entrant.FK_Person = address.FK_Person
LEFT JOIN
(
    SELECT DISTINCT student_id
    FROM msu_sched.dbo.AudienceMember
) AS member
    ON member.student_id = entrant.PrK_Entrant
WHERE RIGHT(
    REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
        LTRIM(RTRIM(address.Telephone)),
        N'+', N''), N' ', N''), N'-', N''), N'(', N''), N')', N''),
    10
) = @phone_tail
ORDER BY entrant.PrK_Entrant;
```

## Участвующие таблицы

| Таблица | Назначение |
|---|---|
| `NewStud.dbo.Person_Adress` | Телефон человека |
| `NewStud.dbo.Entrant` | Идентификатор студента и связь с человеком |
| `NewStud.dbo.Person` | ФИО студента |
| `msu_sched.dbo.AudienceMember` | Допуск студента через сохранённый состав |
| `msu_sched.dbo.Schedule` | Фактические занятия |
| `msu_sched.dbo.x_Schedule_Audience` | Связь занятия с составом |

Архитектура интеграции и ограничения канала описаны в документе [«Студенческое мини-приложение для MAX»](../integrations/max-mini-app.md).
