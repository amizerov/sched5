# Расписание студента в MAX

## Вход

Страница `/max/stud` открывается из мини-приложения, привязанного к боту MAX. Кнопка «Продолжить через MAX» запрашивает подтверждённый номер телефона. После согласия приложение всегда проверяет HMAC стартовых данных MAX. Если клиент вернул полную подпись контакта, сервер также проверяет её; нативные клиенты могут использовать ограниченный fallback по одному телефону после успешной проверки `initData`. Затем приложение находит по телефону ровно одного актуального студента в `NewStud`. Наличие студента в составах расписания не является условием входа.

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
| MAX не подтвердил переданный номер телефона | Не прошла HMAC-проверка контакта, web-клиент не передал обязательную подпись либо клиент передал только часть подписи |
| Студент с таким номером не найден в базе университета | Телефон не сопоставился с актуальным `Entrant` в `NewStud` |
| Номер связан с несколькими студентами | Один телефон соответствует нескольким актуальным `Person`/`Entrant`; произвольный студент не выбирается |
| Внутренняя ошибка входа | Ошибка чтения БД или создания серверной сессии |

Если студент найден, но ещё не включён ни в один состав, вход всё равно завершается успешно. На странице отображается сообщение «Для вас пока нет занятий в опубликованном расписании».

После входа без параметра `date` расписание открывается на неделе 1 сентября 2025 года — первой неделе осеннего периода, для которой в рабочей базе есть занятия. Календарь, стрелки навигации и прямой адрес `/max/stud?date=YYYY-MM-DD` позволяют перейти на другую дату.

В карточке занятия рядом с именами преподавателей показывается компактная синяя пиктограмма. Для главного преподавателя с полом «мужской» используется мужской аватар, с полом «женский» — женский. Если пол отсутствует или значение справочника неизвестно приложению, показывается нейтральный силуэт. Пол читается только из `nagruzka.dbo.Teacher.Sex_Id` и `nagruzka.dbo.Sex`; по ФИО он не определяется. Размер строки и высота карточки при смене аватара не меняются.

### Локальное превью иконки

При запуске приложения командой `npm.cmd run dev` маршрут `/max/dev-preview` показывает мужскую, женскую и нейтральную версии иконки в рабочем размере рядом с тестовыми именами и в увеличенном виде. Превью не обращается к базе данных и не требует входа через MAX. В production маршрут возвращает 404 и не может использоваться как публичная страница.

## Пол преподавателя и аватар

`sql/fetch_max_student_schedule.sql` получает полный фактический список преподавателей из `x_Schedule_Prepod` с fallback на `Schedule.prepod_id`. Локальный `Prepod.id` сопоставляется с `nagruzka.dbo.Teacher.Prk_Teacher`; далее запрос возвращает `sex_id`, `sex_name` и `sex_short` через справочник `nagruzka.dbo.Sex`. Главный преподаватель `Schedule.prepod_id` сортируется первым и определяет единственную аватарку перед общим списком имён. DTO сохраняет пол каждого преподавателя в полях `sexId`, `sexName` и `sexShort`.

Проверка одного преподавателя в SSMS выполняется только чтением:

```sql
DECLARE @prepod_id INT = 10;

SELECT
    teacher.Prk_Teacher AS prepod_id,
    teacher.Last_Name,
    teacher.First_Name,
    teacher.Second_Name,
    teacher.Sex_Id AS sex_id,
    RTRIM(sex.Sex_Name) AS sex_name,
    RTRIM(sex.Short_Name) AS sex_short
FROM nagruzka.dbo.Teacher AS teacher
LEFT JOIN nagruzka.dbo.Sex AS sex
    ON sex.Sex_Id = teacher.Sex_Id
WHERE teacher.Prk_Teacher = @prepod_id;
```

Компонент `TeacherAvatar` централизованно выбирает `/max/teacher-male.svg`, `/max/teacher-female.svg` или `/max/teacher-neutral.svg`. Он распознаёт значения «мужской»/`М` и «женский»/`Ж`, полученные из справочника; любое другое или пустое значение приводит к нейтральному варианту.

## Диагностический поток

Сервер пишет структурированные записи с префиксом `[max-auth]`. Все записи одной попытки содержат одинаковый `diagnosticId`. В журнал не записываются `MAX_BOT_TOKEN`, исходный `initData`, подписи, телефон, ФИО и идентификаторы пользователя или студента.

Основные этапы:

1. `login_started` — Bridge передал запрос серверу;
2. `launch` — проверка `initData`;
3. `contact` — проверка подтверждённого контакта;
4. `contact_verified_hmac` — полная подпись `authDate + phone + userId` проверена;
5. `contact_native_phone_fallback` — нативный клиент вернул только телефон после успешной HMAC-проверки `initData`;
6. `student_lookup` — сопоставление телефона со студентом;
7. `session_cookie_set` — сервер добавил `max_stud_session` в исходящий ответ;
8. `login_succeeded` — серверная часть входа успешно завершена;
9. `session_cookie_present` — следующий GET `/max/stud` содержит или не содержит cookie;
10. `getMaxStudentSession` — JWT-сессия успешно проверена либо отклонена с безопасной причиной.

В production cookie устанавливается с атрибутами `HttpOnly; Secure; SameSite=None; Path=/max`, чтобы браузер мог отправлять её из cross-site iframe `web.max.ru`. В development сохраняются `SameSite=Lax` и отсутствие `Secure`, чтобы локальный HTTP-вход продолжал работать. Сам JWT, телефон и идентификаторы студента в диагностический журнал не выводятся.

После входа в DevTools страницы `web.max.ru` откройте **Application → Cookies → https://sched.srcc.msu.ru**. В списке должна присутствовать `max_stud_session` с `Path=/max`, `SameSite=None`, установленными флагами `Secure` и `HttpOnly`. Если `session_cookie_set` есть, но следующий `session_cookie_present` содержит `present: false`, cookie была отклонена или заблокирована браузером до нового запроса.

Для причины `hash_mismatch` следует проверить, что `MAX_BOT_TOKEN` принадлежит тому же боту, к которому привязан URL мини-приложения, и что production-процесс был перезапущен после изменения переменных среды. `empty_init_data` означает, что клиент MAX не передал стартовую строку.

На этапе `launch` причина `auth_date_out_of_range` означает, что обязательный `auth_date` не является положительным Unix timestamp либо более чем на пять минут опережает серверное время; старый, но корректно подписанный `initData` только из-за возраста не отклоняется.

Для полного контакта возраст `authDate` не ограничивается. `invalid_auth_date` означает неверный положительный целочисленный формат, а `hash_mismatch` — несовпадение HMAC. Контакт подтверждается только если HMAC одновременно связывает исходный `authDate`, нормализованный телефон и `userId` из проверенного `initData`; изменение любого из этих полей со старым hash отклоняется.

Если отсутствуют одновременно `authDate` и `hash`, fallback разрешён только для `android`, `ios` и `desktop` после успешной HMAC-проверки `initData`. Для `web` сервер возвращает диагностическую причину `contact_web_signature_required`. Наличие только одного поля подписи всегда отклоняется как `contact_partial_signature`; такой ответ не превращается в native fallback. Технические причины отсутствующих полей не показываются после успешного fallback.

В опубликованной документации MAX `window.WebApp.platform` передаётся отдельно от `WebAppData` и не указан среди подписанных полей `initData`. Поэтому client platform используется только как compatibility signal поверх уже доказанного HMAC запуска и `userId`, но не как самостоятельное доказательство. Если platform когда-либо присутствует внутри подписанного `initData`, это значение имеет приоритет.

## Проверка телефона в SSMS

Запрос только читает данные. В `@normalized_phone` указывается полный нормализованный номер из 11 цифр в формате `7XXXXXXXXXX`. Production-поиск не использует `LIKE` или совпадение по последним цифрам: значения `+7 925 344-02-22`, `8 (925) 344-02-22` и `79253440222` приводятся к одному номеру.

```sql
USE NewStud;

DECLARE @normalized_phone NVARCHAR(11) = N'79253440222';

;WITH LatestStatus AS
(
    SELECT
        status.NFirm,
        status.FK_Entrant,
        status.FK_Status_Type,
        ROW_NUMBER() OVER
        (
            PARTITION BY status.NFirm, status.FK_Entrant
            ORDER BY status.Status_Date DESC, status.PrK_Status DESC
        ) AS rn
    FROM dbo.Status AS status
)
SELECT DISTINCT
    entrant.PrK_Entrant AS student_id,
    person.PrK_Person AS person_id,
    address.Telephone
FROM dbo.Person_Adress AS address
INNER JOIN dbo.Person AS person
    ON person.PrK_Person = address.FK_Person
INNER JOIN dbo.Entrant AS entrant
    ON entrant.FK_Person = person.PrK_Person
INNER JOIN LatestStatus AS latestStatus
    ON latestStatus.NFirm = entrant.NFirm
   AND latestStatus.FK_Entrant = entrant.PrK_Entrant
   AND latestStatus.rn = 1
   AND latestStatus.FK_Status_Type IN (1, 2, 3, 4, 5, 9)
CROSS APPLY
(
    SELECT REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
        LTRIM(RTRIM(address.Telephone)),
        N'+', N''), N' ', N''), N'-', N''), N'(', N''), N')', N'') AS digits
) AS phoneDigits
CROSS APPLY
(
    SELECT CASE
        WHEN LEN(phoneDigits.digits) = 10 THEN N'7' + phoneDigits.digits
        WHEN LEN(phoneDigits.digits) = 11 AND LEFT(phoneDigits.digits, 1) = N'8'
            THEN N'7' + SUBSTRING(phoneDigits.digits, 2, 10)
        WHEN LEN(phoneDigits.digits) = 11 AND LEFT(phoneDigits.digits, 1) = N'7'
            THEN phoneDigits.digits
        ELSE NULL
    END AS normalized_phone
) AS normalizedPhone
WHERE normalizedPhone.normalized_phone = @normalized_phone
ORDER BY entrant.PrK_Entrant;
```

## Участвующие таблицы

| Таблица | Назначение |
|---|---|
| `NewStud.dbo.Person_Adress` | Телефон человека |
| `NewStud.dbo.Entrant` | Идентификатор студента и связь с человеком |
| `NewStud.dbo.Person` | ФИО студента |
| `NewStud.dbo.Status` | Последний статус для определения актуального `Entrant` |
| `msu_sched.dbo.AudienceMember` | Связь уже идентифицированного студента с составом; не участвует в допуске ко входу |
| `msu_sched.dbo.Schedule` | Фактические занятия |
| `msu_sched.dbo.x_Schedule_Audience` | Связь занятия с составом |
| `msu_sched.dbo.x_Schedule_Prepod` | Полный фактический набор преподавателей занятия |
| `msu_sched.dbo.Prepod` | Локальные идентификаторы и отображаемые имена преподавателей |
| `nagruzka.dbo.Teacher` | Источник `Sex_Id` преподавателя по `Prk_Teacher = Prepod.id` |
| `nagruzka.dbo.Sex` | Справочник названия и сокращения пола |

Архитектура интеграции и ограничения канала описаны в документе [«Студенческое мини-приложение для MAX»](../integrations/max-mini-app.md).
