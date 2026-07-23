/*
  MySQL. Получение аудиторий из базы аудиторного фонда.

  Параметры (оба placeholder получают одно значение):
    1. faculty_id INT NULL
    2. faculty_id INT NULL

  Если faculty_id = NULL, возвращаются аудитории всех факультетов.
  Если faculty_id задан, возвращаются только аудитории этого факультета.

  Для ручного запуска в MySQL Workbench замените оба символа ?:
    - на NULL, чтобы получить все аудитории;
    - на ID факультета, например 5, чтобы применить фильтр.
*/

SELECT
    r.room_id,
    r.room_number,
    r.name AS room_name,
    b.name AS building_name,
    b.name_short AS building_short,
    MAX
    (
        CASE
            WHEN rctp.is_primary = 1 THEN rctp.seats_number
            ELSE NULL
        END
    ) AS capacity,
    GROUP_CONCAT
    (
        DISTINCT ct.name_short
        ORDER BY ct.name_short
        SEPARATOR ', '
    ) AS capacity_types
FROM room AS r
INNER JOIN building AS b
    ON b.building_id = r.building_id
LEFT JOIN room_capacity_type_pivot AS rctp
    ON rctp.room_id = r.room_id
   AND rctp.is_deleted = 0
LEFT JOIN capacity_type AS ct
    ON ct.capacity_type_id = rctp.capacity_type_id
WHERE r.is_deleted = 0
  AND
  (
      ? IS NULL
      OR r.msu_faculty_id = ?
  )
GROUP BY
    r.room_id,
    r.room_number,
    r.name,
    b.name,
    b.name_short
ORDER BY
    COALESCE(b.name_short, b.name, ''),
    COALESCE(r.room_number, r.name, '');
