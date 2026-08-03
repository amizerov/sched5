# Аудитории здания

## Список аудиторий

Таблица показывает номер и название аудитории, этаж, количество и тип мест, площадь, факультет и доступность. Поиск применяется к уже загруженным строкам. При изменении поиска, сортировки или размера страницы открывается первая страница результата.

## Сортировка

Первое нажатие на заголовок сортирует колонку по возрастанию, повторное — по убыванию. Следующие нажатия чередуют направления. Стрелки `↑` и `↓` показывают активное направление, `↕` — неактивную колонку. Текстовые значения сравниваются с учётом чисел внутри строки, числовые — как числа.

## Проверка исходных данных

```sql
SET @building_id := 12;

SELECT
    r.room_id,
    r.room_number,
    r.name AS room_name,
    r.floor_min,
    r.floor_max,
    r.area,
    r.is_fit_for_disabled,
    mf.name AS faculty_name,
    MAX(CASE WHEN rctp.is_primary = 1 THEN rctp.seats_number END) AS capacity,
    GROUP_CONCAT(DISTINCT ct.name_short ORDER BY ct.name_short SEPARATOR ', ') AS capacity_types
FROM room AS r
LEFT JOIN msu_faculty AS mf
  ON mf.msu_faculty_id = r.msu_faculty_id AND mf.is_deleted = 0
LEFT JOIN room_capacity_type_pivot AS rctp
  ON rctp.room_id = r.room_id AND rctp.is_deleted = 0
LEFT JOIN capacity_type AS ct
  ON ct.capacity_type_id = rctp.capacity_type_id
WHERE r.is_deleted = 0 AND r.building_id = @building_id
GROUP BY r.room_id, r.room_number, r.name, r.floor_min, r.floor_max,
         r.area, r.is_fit_for_disabled, mf.name
ORDER BY COALESCE(r.floor_min, 999), COALESCE(r.room_number, r.name, '');
```

Аудиторный фонд читается из MySQL. Направление сортировки таблицы меняется в браузере и не выполняет новый запрос.

## Участвующие данные

| Источник | Назначение |
| --- | --- |
| `room` | Аудитории, площадь, этаж и доступность. |
| `building` | Выбранное здание и его адрес. |
| `msu_faculty` | Факультет, связанный с аудиторией. |
| `room_capacity_type_pivot`, `capacity_type` | Количество и типы мест. |
