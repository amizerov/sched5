-- Импорт оставшихся разделов файла «аудиторный фонд_2026.xlsx»:
--   2. Корпус радиохимии;
--   3. Корпус химической технологии;
--   4. Корпус химической энзимологии;
--   5. Лабораторный корпус А.
--
-- Целевая база: lk (MySQL / MariaDB).
-- Кампус: campus_id = 1, «Воробьевы горы».
-- Факультет: msu_faculty_id = 4, «Химический факультет».
--
-- Скрипт можно запускать повторно. Он создает только отсутствующие активные
-- корпуса и аудитории, актуализирует принадлежность и вместимость совпавших
-- аудиторий и не удаляет записи, отсутствующие в исходном файле.
--
-- «Лекционно-семинарская» аудитория получает две строки вместимости с одним
-- числом мест: лекционную (capacity_type_id = 1, основную) и семинарскую
-- (capacity_type_id = 2, дополнительную).
--
-- Этаж, площадь и адреса в исходном файле отсутствуют. Скрипт не выводит этаж
-- из номера аудитории, не перезаписывает эти поля у существующих записей и не
-- восстанавливает мягко удаленные корпуса или аудитории.

USE lk;

SET NAMES utf8mb4;

SET @campus_id := 1;
SET @faculty_id := 4;
SET @expected_building_count := 4;
SET @expected_room_count := 23;
SET @expected_capacity_count := 31;

DROP TEMPORARY TABLE IF EXISTS tmp_chemistry_building_import_2026;
DROP TEMPORARY TABLE IF EXISTS tmp_chemistry_room_import_2026;
DROP TEMPORARY TABLE IF EXISTS tmp_chemistry_capacity_import_2026;

CREATE TEMPORARY TABLE tmp_chemistry_building_import_2026 (
    building_key VARCHAR(40) NOT NULL,
    building_name VARCHAR(255) NOT NULL,
    PRIMARY KEY (building_key),
    UNIQUE KEY uq_tmp_chemistry_building_name (building_name)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

CREATE TEMPORARY TABLE tmp_chemistry_room_import_2026 (
    building_key VARCHAR(40) NOT NULL,
    room_number VARCHAR(50) NOT NULL,
    PRIMARY KEY (building_key, room_number)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

CREATE TEMPORARY TABLE tmp_chemistry_capacity_import_2026 (
    building_key VARCHAR(40) NOT NULL,
    room_number VARCHAR(50) NOT NULL,
    capacity_type_id INT NOT NULL,
    seats_number INT NOT NULL,
    is_primary TINYINT(1) NOT NULL,
    PRIMARY KEY (building_key, room_number, capacity_type_id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

INSERT INTO tmp_chemistry_building_import_2026
    (building_key, building_name)
VALUES
    ('radiochemistry', 'Корпус радиохимии'),
    ('chemical_technology', 'Корпус химической технологии'),
    ('chemical_enzymology', 'Корпус химической энзимологии'),
    ('laboratory_a', 'Лабораторный корпус А');

INSERT INTO tmp_chemistry_room_import_2026
    (building_key, room_number)
VALUES
    ('radiochemistry', '308'),
    ('radiochemistry', '310'),
    ('radiochemistry', '313'),
    ('radiochemistry', '304'),
    ('radiochemistry', '305'),
    ('radiochemistry', '307'),
    ('radiochemistry', '312'),
    ('radiochemistry', '314'),
    ('radiochemistry', '315'),
    ('radiochemistry', '316'),
    ('chemical_technology', '208'),
    ('chemical_technology', '308'),
    ('chemical_technology', '201'),
    ('chemical_enzymology', '202'),
    ('chemical_enzymology', '203'),
    ('laboratory_a', '501'),
    ('laboratory_a', '631'),
    ('laboratory_a', '619'),
    ('laboratory_a', '601'),
    ('laboratory_a', '604'),
    ('laboratory_a', '605'),
    ('laboratory_a', '606'),
    ('laboratory_a', '616');

INSERT INTO tmp_chemistry_capacity_import_2026
    (building_key, room_number, capacity_type_id, seats_number, is_primary)
VALUES
    ('radiochemistry', '308', 1, 50, 1),
    ('radiochemistry', '308', 2, 50, 0),
    ('radiochemistry', '310', 1, 30, 1),
    ('radiochemistry', '310', 2, 30, 0),
    ('radiochemistry', '313', 1, 20, 1),
    ('radiochemistry', '313', 2, 20, 0),
    ('radiochemistry', '304', 18, 25, 1),
    ('radiochemistry', '305', 18, 25, 1),
    ('radiochemistry', '307', 18, 25, 1),
    ('radiochemistry', '312', 18, 16, 1),
    ('radiochemistry', '314', 18, 16, 1),
    ('radiochemistry', '315', 18, 25, 1),
    ('radiochemistry', '316', 18, 16, 1),
    ('chemical_technology', '208', 1, 18, 1),
    ('chemical_technology', '208', 2, 18, 0),
    ('chemical_technology', '308', 1, 40, 1),
    ('chemical_technology', '308', 2, 40, 0),
    ('chemical_technology', '201', 18, 16, 1),
    ('chemical_enzymology', '202', 1, 40, 1),
    ('chemical_enzymology', '202', 2, 40, 0),
    ('chemical_enzymology', '203', 18, 8, 1),
    ('laboratory_a', '501', 1, 60, 1),
    ('laboratory_a', '501', 2, 60, 0),
    ('laboratory_a', '631', 1, 35, 1),
    ('laboratory_a', '631', 2, 35, 0),
    ('laboratory_a', '619', 2, 30, 1),
    ('laboratory_a', '601', 18, 20, 1),
    ('laboratory_a', '604', 18, 9, 1),
    ('laboratory_a', '605', 18, 9, 1),
    ('laboratory_a', '606', 18, 8, 1),
    ('laboratory_a', '616', 18, 20, 1);

-- Предварительные проверки. Если хотя бы одна из них не пройдет, все
-- изменяющие запросы ниже останутся безопасными no-op.
SET @preflight_ok := (
    SELECT CASE
        WHEN (SELECT COUNT(*)
              FROM tmp_chemistry_building_import_2026) <> @expected_building_count THEN 0
        WHEN (SELECT COUNT(*)
              FROM tmp_chemistry_room_import_2026) <> @expected_room_count THEN 0
        WHEN (SELECT COUNT(*)
              FROM tmp_chemistry_capacity_import_2026) <> @expected_capacity_count THEN 0
        WHEN (SELECT COUNT(*)
              FROM campus
              WHERE campus_id = @campus_id
                AND is_deleted = 0) <> 1 THEN 0
        WHEN (SELECT COUNT(*)
              FROM msu_faculty
              WHERE msu_faculty_id = @faculty_id
                AND is_deleted = 0) <> 1 THEN 0
        WHEN (SELECT COUNT(*)
              FROM room_status
              WHERE room_status_id = 1) <> 1 THEN 0
        WHEN (SELECT COUNT(*)
              FROM room_type
              WHERE room_type_id = 1) <> 1 THEN 0
        WHEN (SELECT COUNT(*)
              FROM capacity_type
              WHERE capacity_type_id IN (1, 2, 18)) <> 3 THEN 0
        WHEN EXISTS (
            SELECT 1
            FROM building AS target_building
            INNER JOIN tmp_chemistry_building_import_2026 AS source_building
              ON source_building.building_name = TRIM(target_building.name)
            WHERE target_building.campus_id = @campus_id
              AND target_building.is_deleted = 0
            GROUP BY source_building.building_key
            HAVING COUNT(*) > 1
        ) THEN 0
        WHEN EXISTS (
            SELECT 1
            FROM building AS target_building
            INNER JOIN tmp_chemistry_building_import_2026 AS source_building
              ON source_building.building_name = TRIM(target_building.name)
            INNER JOIN room AS target_room
              ON target_room.building_id = target_building.building_id
             AND target_room.is_deleted = 0
            INNER JOIN tmp_chemistry_room_import_2026 AS source_room
              ON source_room.building_key = source_building.building_key
             AND source_room.room_number = TRIM(target_room.room_number)
            WHERE target_building.campus_id = @campus_id
              AND target_building.is_deleted = 0
            GROUP BY source_building.building_key, source_room.room_number
            HAVING COUNT(*) > 1
        ) THEN 0
        WHEN EXISTS (
            SELECT 1
            FROM building AS target_building
            INNER JOIN tmp_chemistry_building_import_2026 AS source_building
              ON source_building.building_name = TRIM(target_building.name)
            INNER JOIN room AS target_room
              ON target_room.building_id = target_building.building_id
             AND target_room.is_deleted = 0
            INNER JOIN tmp_chemistry_room_import_2026 AS source_room
              ON source_room.building_key = source_building.building_key
             AND source_room.room_number = TRIM(target_room.room_number)
            INNER JOIN room_capacity_type_pivot AS target_capacity
              ON target_capacity.room_id = target_room.room_id
             AND target_capacity.is_primary = 1
             AND target_capacity.is_deleted = 0
            WHERE target_building.campus_id = @campus_id
              AND target_building.is_deleted = 0
            GROUP BY target_room.room_id
            HAVING COUNT(*) > 1
        ) THEN 0
        WHEN EXISTS (
            SELECT 1
            FROM building AS target_building
            INNER JOIN tmp_chemistry_building_import_2026 AS source_building
              ON source_building.building_name = TRIM(target_building.name)
            INNER JOIN room AS target_room
              ON target_room.building_id = target_building.building_id
             AND target_room.is_deleted = 0
            INNER JOIN tmp_chemistry_room_import_2026 AS source_room
              ON source_room.building_key = source_building.building_key
             AND source_room.room_number = TRIM(target_room.room_number)
            INNER JOIN room_capacity_type_pivot AS target_capacity
              ON target_capacity.room_id = target_room.room_id
             AND target_capacity.is_deleted = 0
            WHERE target_building.campus_id = @campus_id
              AND target_building.is_deleted = 0
            GROUP BY target_room.room_id, target_capacity.capacity_type_id
            HAVING COUNT(*) > 1
        ) THEN 0
        ELSE 1
    END
);

SELECT
    @preflight_ok AS preflight_ok,
    @expected_building_count AS expected_source_buildings,
    (SELECT COUNT(*) FROM tmp_chemistry_building_import_2026) AS actual_source_buildings,
    @expected_room_count AS expected_source_rooms,
    (SELECT COUNT(*) FROM tmp_chemistry_room_import_2026) AS actual_source_rooms,
    @expected_capacity_count AS expected_source_capacities,
    (SELECT COUNT(*) FROM tmp_chemistry_capacity_import_2026) AS actual_source_capacities,
    CASE
        WHEN @preflight_ok = 1 THEN 'Проверки пройдены'
        ELSE 'Импорт отменен: проверьте справочники или активные дубликаты'
    END AS preflight_message;

-- Workbench safe-update отклоняет многотабличные UPDATE ... JOIN даже при
-- явном ограничении по первичному ключу. Сохраняем настройку текущей сессии,
-- отключаем ее только на время транзакции и восстанавливаем после COMMIT.
SET @previous_sql_safe_updates := @@SESSION.SQL_SAFE_UPDATES;
SET SESSION SQL_SAFE_UPDATES = 0;

START TRANSACTION;

INSERT INTO building
    (campus_id, address, name, name_short, description,
     has_elevators, has_rampant, is_deleted, created_at, updated_at)
SELECT
    @campus_id,
    NULL,
    source_building.building_name,
    NULL,
    NULL,
    0,
    0,
    0,
    UNIX_TIMESTAMP(),
    UNIX_TIMESTAMP()
FROM tmp_chemistry_building_import_2026 AS source_building
WHERE @preflight_ok = 1
  AND NOT EXISTS (
      SELECT 1
      FROM building AS target_building
      WHERE target_building.campus_id = @campus_id
        AND target_building.is_deleted = 0
        AND TRIM(target_building.name) = source_building.building_name
  );

SET @inserted_buildings := ROW_COUNT();

SET @write_ok := @preflight_ok AND (
    SELECT COUNT(*) = @expected_building_count
    FROM tmp_chemistry_building_import_2026 AS source_building
    INNER JOIN building AS target_building
      ON target_building.campus_id = @campus_id
     AND target_building.is_deleted = 0
     AND TRIM(target_building.name) = source_building.building_name
);

UPDATE room AS target_room
INNER JOIN building AS target_building
  ON target_building.building_id = target_room.building_id
INNER JOIN tmp_chemistry_building_import_2026 AS source_building
  ON source_building.building_name = TRIM(target_building.name)
INNER JOIN tmp_chemistry_room_import_2026 AS source_room
  ON source_room.building_key = source_building.building_key
 AND source_room.room_number = TRIM(target_room.room_number)
SET target_room.msu_faculty_id = @faculty_id,
    target_room.is_unassigned = 0,
    target_room.room_status_id = 1,
    target_room.room_type_id = 1,
    target_room.updated_at = UNIX_TIMESTAMP(),
    target_room.version = target_room.version + 1
WHERE @write_ok = 1
  AND target_room.room_id > 0
  AND target_building.campus_id = @campus_id
  AND target_building.is_deleted = 0
  AND target_room.is_deleted = 0
  AND (
       target_room.msu_faculty_id IS NULL
    OR target_room.msu_faculty_id <> @faculty_id
    OR target_room.is_unassigned <> 0
    OR target_room.room_status_id <> 1
    OR target_room.room_type_id <> 1
  );

SET @updated_rooms := ROW_COUNT();

INSERT INTO room
    (building_id, room_number, name, floor_min, floor_max, room_status_id,
     comment, is_unassigned, is_fit_for_disabled, is_deleted,
     created_at, updated_at, version, area, msu_faculty_id, room_type_id)
SELECT
    target_building.building_id,
    source_room.room_number,
    NULL,
    NULL,
    NULL,
    1,
    NULL,
    0,
    0,
    0,
    UNIX_TIMESTAMP(),
    UNIX_TIMESTAMP(),
    0,
    NULL,
    @faculty_id,
    1
FROM tmp_chemistry_room_import_2026 AS source_room
INNER JOIN tmp_chemistry_building_import_2026 AS source_building
  ON source_building.building_key = source_room.building_key
INNER JOIN building AS target_building
  ON target_building.campus_id = @campus_id
 AND target_building.is_deleted = 0
 AND TRIM(target_building.name) = source_building.building_name
WHERE @write_ok = 1
  AND NOT EXISTS (
      SELECT 1
      FROM room AS existing_room
      WHERE existing_room.building_id = target_building.building_id
        AND existing_room.is_deleted = 0
        AND TRIM(existing_room.room_number) = source_room.room_number
  );

SET @inserted_rooms := ROW_COUNT();

-- Актуализируем существующую основную строку вместимости.
UPDATE room_capacity_type_pivot AS target_capacity
INNER JOIN room AS target_room
  ON target_room.room_id = target_capacity.room_id
INNER JOIN building AS target_building
  ON target_building.building_id = target_room.building_id
INNER JOIN tmp_chemistry_building_import_2026 AS source_building
  ON source_building.building_name = TRIM(target_building.name)
INNER JOIN tmp_chemistry_capacity_import_2026 AS source_capacity
  ON source_capacity.building_key = source_building.building_key
 AND source_capacity.room_number = TRIM(target_room.room_number)
 AND source_capacity.is_primary = 1
SET target_capacity.capacity_type_id = source_capacity.capacity_type_id,
    target_capacity.seats_number = source_capacity.seats_number
WHERE @write_ok = 1
  AND target_capacity.room_capacity_type_pivot_id > 0
  AND target_building.campus_id = @campus_id
  AND target_building.is_deleted = 0
  AND target_room.is_deleted = 0
  AND target_capacity.is_primary = 1
  AND target_capacity.is_deleted = 0
  AND (
       target_capacity.capacity_type_id <> source_capacity.capacity_type_id
    OR target_capacity.seats_number IS NULL
    OR target_capacity.seats_number <> source_capacity.seats_number
  );

SET @updated_primary_capacities := ROW_COUNT();

-- Добавляем основную строку вместимости, если ее еще нет.
INSERT INTO room_capacity_type_pivot
    (capacity_type_id, room_id, seats_number, is_deleted, is_primary)
SELECT
    source_capacity.capacity_type_id,
    target_room.room_id,
    source_capacity.seats_number,
    0,
    1
FROM tmp_chemistry_capacity_import_2026 AS source_capacity
INNER JOIN tmp_chemistry_building_import_2026 AS source_building
  ON source_building.building_key = source_capacity.building_key
INNER JOIN building AS target_building
  ON target_building.campus_id = @campus_id
 AND target_building.is_deleted = 0
 AND TRIM(target_building.name) = source_building.building_name
INNER JOIN room AS target_room
  ON target_room.building_id = target_building.building_id
 AND target_room.is_deleted = 0
 AND TRIM(target_room.room_number) = source_capacity.room_number
WHERE @write_ok = 1
  AND source_capacity.is_primary = 1
  AND NOT EXISTS (
      SELECT 1
      FROM room_capacity_type_pivot AS existing_capacity
      WHERE existing_capacity.room_id = target_room.room_id
        AND existing_capacity.is_primary = 1
        AND existing_capacity.is_deleted = 0
  );

SET @inserted_primary_capacities := ROW_COUNT();

-- Актуализируем дополнительные типы вместимости лекционно-семинарских аудиторий.
UPDATE room_capacity_type_pivot AS target_capacity
INNER JOIN room AS target_room
  ON target_room.room_id = target_capacity.room_id
INNER JOIN building AS target_building
  ON target_building.building_id = target_room.building_id
INNER JOIN tmp_chemistry_building_import_2026 AS source_building
  ON source_building.building_name = TRIM(target_building.name)
INNER JOIN tmp_chemistry_capacity_import_2026 AS source_capacity
  ON source_capacity.building_key = source_building.building_key
 AND source_capacity.room_number = TRIM(target_room.room_number)
 AND source_capacity.capacity_type_id = target_capacity.capacity_type_id
 AND source_capacity.is_primary = 0
SET target_capacity.seats_number = source_capacity.seats_number,
    target_capacity.is_primary = 0
WHERE @write_ok = 1
  AND target_capacity.room_capacity_type_pivot_id > 0
  AND target_building.campus_id = @campus_id
  AND target_building.is_deleted = 0
  AND target_room.is_deleted = 0
  AND target_capacity.is_deleted = 0
  AND (
       target_capacity.seats_number IS NULL
    OR target_capacity.seats_number <> source_capacity.seats_number
    OR target_capacity.is_primary <> 0
  );

SET @updated_secondary_capacities := ROW_COUNT();

INSERT INTO room_capacity_type_pivot
    (capacity_type_id, room_id, seats_number, is_deleted, is_primary)
SELECT
    source_capacity.capacity_type_id,
    target_room.room_id,
    source_capacity.seats_number,
    0,
    0
FROM tmp_chemistry_capacity_import_2026 AS source_capacity
INNER JOIN tmp_chemistry_building_import_2026 AS source_building
  ON source_building.building_key = source_capacity.building_key
INNER JOIN building AS target_building
  ON target_building.campus_id = @campus_id
 AND target_building.is_deleted = 0
 AND TRIM(target_building.name) = source_building.building_name
INNER JOIN room AS target_room
  ON target_room.building_id = target_building.building_id
 AND target_room.is_deleted = 0
 AND TRIM(target_room.room_number) = source_capacity.room_number
WHERE @write_ok = 1
  AND source_capacity.is_primary = 0
  AND NOT EXISTS (
      SELECT 1
      FROM room_capacity_type_pivot AS existing_capacity
      WHERE existing_capacity.room_id = target_room.room_id
        AND existing_capacity.capacity_type_id = source_capacity.capacity_type_id
        AND existing_capacity.is_deleted = 0
  );

SET @inserted_secondary_capacities := ROW_COUNT();

COMMIT;

SET SESSION SQL_SAFE_UPDATES = @previous_sql_safe_updates;

SELECT
    @write_ok AS import_applied,
    @inserted_buildings AS inserted_buildings,
    @inserted_rooms AS inserted_rooms,
    @updated_rooms AS updated_rooms,
    @inserted_primary_capacities AS inserted_primary_capacities,
    @updated_primary_capacities AS updated_primary_capacities,
    @inserted_secondary_capacities AS inserted_secondary_capacities,
    @updated_secondary_capacities AS updated_secondary_capacities;

-- Итоговая сверка: ожидаются 4 корпуса, 23 аудитории и 31 строка типов мест.
SELECT
    COUNT(DISTINCT target_building.building_id) AS imported_active_buildings,
    COUNT(DISTINCT target_room.room_id) AS imported_active_rooms,
    COUNT(DISTINCT CONCAT(target_capacity.room_id, ':', target_capacity.capacity_type_id))
        AS imported_active_capacities,
    @expected_room_count - COUNT(DISTINCT target_room.room_id) AS missing_source_rooms,
    @expected_capacity_count
      - COUNT(DISTINCT CONCAT(target_capacity.room_id, ':', target_capacity.capacity_type_id))
        AS missing_source_capacities
FROM tmp_chemistry_building_import_2026 AS source_building
LEFT JOIN building AS target_building
  ON target_building.campus_id = @campus_id
 AND target_building.is_deleted = 0
 AND TRIM(target_building.name) = source_building.building_name
LEFT JOIN tmp_chemistry_room_import_2026 AS source_room
  ON source_room.building_key = source_building.building_key
LEFT JOIN room AS target_room
  ON target_room.building_id = target_building.building_id
 AND target_room.is_deleted = 0
 AND TRIM(target_room.room_number) = source_room.room_number
LEFT JOIN tmp_chemistry_capacity_import_2026 AS source_capacity
  ON source_capacity.building_key = source_room.building_key
 AND source_capacity.room_number = source_room.room_number
LEFT JOIN room_capacity_type_pivot AS target_capacity
  ON target_capacity.room_id = target_room.room_id
 AND target_capacity.capacity_type_id = source_capacity.capacity_type_id
 AND target_capacity.is_deleted = 0;

SELECT
    target_building.building_id,
    target_building.name AS building_name,
    target_room.room_id,
    target_room.room_number,
    GROUP_CONCAT(
        CONCAT(capacity_type.name, ': ', target_capacity.seats_number,
               CASE WHEN target_capacity.is_primary = 1 THEN ' (основная)' ELSE '' END)
        ORDER BY target_capacity.is_primary DESC, capacity_type.name
        SEPARATOR ', '
    ) AS capacities,
    target_room.msu_faculty_id
FROM tmp_chemistry_building_import_2026 AS source_building
INNER JOIN building AS target_building
  ON target_building.campus_id = @campus_id
 AND target_building.is_deleted = 0
 AND TRIM(target_building.name) = source_building.building_name
INNER JOIN tmp_chemistry_room_import_2026 AS source_room
  ON source_room.building_key = source_building.building_key
INNER JOIN room AS target_room
  ON target_room.building_id = target_building.building_id
 AND target_room.is_deleted = 0
 AND TRIM(target_room.room_number) = source_room.room_number
LEFT JOIN room_capacity_type_pivot AS target_capacity
  ON target_capacity.room_id = target_room.room_id
 AND target_capacity.is_deleted = 0
LEFT JOIN capacity_type
  ON capacity_type.capacity_type_id = target_capacity.capacity_type_id
GROUP BY
    target_building.building_id,
    target_building.name,
    target_room.room_id,
    target_room.room_number,
    target_room.msu_faculty_id
ORDER BY target_building.name, target_room.room_number;

DROP TEMPORARY TABLE IF EXISTS tmp_chemistry_capacity_import_2026;
DROP TEMPORARY TABLE IF EXISTS tmp_chemistry_room_import_2026;
DROP TEMPORARY TABLE IF EXISTS tmp_chemistry_building_import_2026;
