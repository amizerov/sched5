-- Импорт из файла «Список аудиторий факультета ИИ.docx» в lk.
-- Кампус: 1 («Воробьевы горы»), факультет: 41, новый тип вместимости: 25.
-- Этажи, площади и оборудование не заполняются: в документе их нет.

USE lk;
SET NAMES utf8mb4;

SET @campus_id := 1;
SET @faculty_id := 41;
SET @faculty_name := 'Факультет искусственного интеллекта';
SET @faculty_short := 'ФИИ';
SET @building_name := 'Корпус факультета искусственного интеллекта';
SET @building_short := 'ФИИ';
SET @building_address := '119234, г. Москва, Ленинские Горы, д. 1, стр. 54';
SET @capacity_type_id := 25;
SET @capacity_type_name := 'Мультимедийная аудитория';
SET @capacity_type_short := 'мульт.';
SET @expected_room_count := 6;

DROP TEMPORARY TABLE IF EXISTS tmp_ai_room_import_2026;

CREATE TEMPORARY TABLE tmp_ai_room_import_2026 (
    room_number VARCHAR(50) NOT NULL,
    seats_number INT NOT NULL,
    PRIMARY KEY (room_number)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

INSERT INTO tmp_ai_room_import_2026 (room_number, seats_number)
VALUES
    ('101', 12),
    ('102', 36),
    ('103', 12),
    ('202', 40),
    ('206', 12),
    ('207', 12);

-- При конфликте ID, имени или активных дублях запись блокируется.
SET @preflight_ok := (
    SELECT CASE
        WHEN (SELECT COUNT(*) FROM tmp_ai_room_import_2026) <> @expected_room_count THEN 0
        WHEN (SELECT COUNT(*) FROM campus
              WHERE campus_id = @campus_id AND is_deleted = 0) <> 1 THEN 0
        WHEN EXISTS (
            SELECT 1 FROM msu_faculty
            WHERE msu_faculty_id = @faculty_id
              AND (COALESCE(is_deleted, 0) <> 0 OR TRIM(name) <> @faculty_name)
        ) THEN 0
        WHEN EXISTS (
            SELECT 1 FROM msu_faculty
            WHERE msu_faculty_id <> @faculty_id
              AND COALESCE(is_deleted, 0) = 0
              AND TRIM(name) = @faculty_name
        ) THEN 0
        WHEN EXISTS (
            SELECT 1 FROM capacity_type
            WHERE capacity_type_id = @capacity_type_id
              AND TRIM(name) <> @capacity_type_name
        ) THEN 0
        WHEN EXISTS (
            SELECT 1 FROM capacity_type
            WHERE capacity_type_id <> @capacity_type_id
              AND TRIM(name) = @capacity_type_name
        ) THEN 0
        WHEN (SELECT COUNT(*) FROM room_status WHERE room_status_id = 1) <> 1 THEN 0
        WHEN (SELECT COUNT(*) FROM room_type WHERE room_type_id = 1) <> 1 THEN 0
        WHEN (SELECT COUNT(*) FROM building
              WHERE campus_id = @campus_id AND is_deleted = 0
                AND TRIM(name) = @building_name) > 1 THEN 0
        WHEN EXISTS (
            SELECT 1
            FROM building AS b
            INNER JOIN room AS r
              ON r.building_id = b.building_id AND r.is_deleted = 0
            INNER JOIN tmp_ai_room_import_2026 AS source
              ON source.room_number = TRIM(r.room_number)
            WHERE b.campus_id = @campus_id
              AND b.is_deleted = 0
              AND TRIM(b.name) = @building_name
            GROUP BY source.room_number
            HAVING COUNT(*) > 1
        ) THEN 0
        WHEN EXISTS (
            SELECT 1
            FROM building AS b
            INNER JOIN room AS r
              ON r.building_id = b.building_id AND r.is_deleted = 0
            INNER JOIN tmp_ai_room_import_2026 AS source
              ON source.room_number = TRIM(r.room_number)
            INNER JOIN room_capacity_type_pivot AS p
              ON p.room_id = r.room_id AND p.is_primary = 1 AND p.is_deleted = 0
            WHERE b.campus_id = @campus_id
              AND b.is_deleted = 0
              AND TRIM(b.name) = @building_name
            GROUP BY r.room_id
            HAVING COUNT(*) > 1
        ) THEN 0
        ELSE 1
    END
);

SELECT
    @preflight_ok AS preflight_ok,
    @expected_room_count AS expected_source_rooms,
    (SELECT COUNT(*) FROM tmp_ai_room_import_2026) AS actual_source_rooms,
    CASE WHEN @preflight_ok = 1
         THEN 'Проверки пройдены'
         ELSE 'Импорт отменен: проверьте ID справочников или активные дубликаты'
    END AS preflight_message;

SET @previous_sql_safe_updates := @@SESSION.SQL_SAFE_UPDATES;
SET SESSION SQL_SAFE_UPDATES = 0;

START TRANSACTION;

INSERT INTO msu_faculty (msu_faculty_id, name, abbreviation, is_deleted)
SELECT @faculty_id, @faculty_name, @faculty_short, 0
WHERE @preflight_ok = 1
  AND NOT EXISTS (
      SELECT 1 FROM msu_faculty WHERE msu_faculty_id = @faculty_id
  );
SET @inserted_faculties := ROW_COUNT();

INSERT INTO capacity_type (capacity_type_id, name, name_short)
SELECT @capacity_type_id, @capacity_type_name, @capacity_type_short
WHERE @preflight_ok = 1
  AND NOT EXISTS (
      SELECT 1 FROM capacity_type WHERE capacity_type_id = @capacity_type_id
  );
SET @inserted_capacity_types := ROW_COUNT();

INSERT INTO building
    (campus_id, address, name, name_short, description,
     has_elevators, has_rampant, is_deleted, created_at, updated_at)
SELECT
    @campus_id, @building_address, @building_name, @building_short, NULL,
    0, 0, 0, UNIX_TIMESTAMP(), UNIX_TIMESTAMP()
WHERE @preflight_ok = 1
  AND NOT EXISTS (
      SELECT 1 FROM building
      WHERE campus_id = @campus_id AND is_deleted = 0
        AND TRIM(name) = @building_name
  );
SET @inserted_buildings := ROW_COUNT();

SET @write_ok := @preflight_ok
  AND (SELECT COUNT(*) = 1 FROM msu_faculty
       WHERE msu_faculty_id = @faculty_id AND COALESCE(is_deleted, 0) = 0
         AND TRIM(name) = @faculty_name)
  AND (SELECT COUNT(*) = 1 FROM capacity_type
       WHERE capacity_type_id = @capacity_type_id
         AND TRIM(name) = @capacity_type_name)
  AND (SELECT COUNT(*) = 1 FROM building
       WHERE campus_id = @campus_id AND is_deleted = 0
         AND TRIM(name) = @building_name);

UPDATE building AS b
SET b.address = @building_address,
    b.name_short = @building_short,
    b.updated_at = UNIX_TIMESTAMP()
WHERE @write_ok = 1
  AND b.building_id > 0
  AND b.campus_id = @campus_id
  AND b.is_deleted = 0
  AND TRIM(b.name) = @building_name
  AND (NOT (b.address <=> @building_address)
       OR NOT (b.name_short <=> @building_short));
SET @updated_buildings := ROW_COUNT();

UPDATE room AS r
INNER JOIN building AS b ON b.building_id = r.building_id
INNER JOIN tmp_ai_room_import_2026 AS source
  ON source.room_number = TRIM(r.room_number)
SET r.msu_faculty_id = @faculty_id,
    r.is_unassigned = 0,
    r.room_status_id = 1,
    r.room_type_id = 1,
    r.updated_at = UNIX_TIMESTAMP(),
    r.version = r.version + 1
WHERE @write_ok = 1
  AND r.room_id > 0
  AND b.campus_id = @campus_id
  AND b.is_deleted = 0
  AND TRIM(b.name) = @building_name
  AND r.is_deleted = 0
  AND (r.msu_faculty_id IS NULL OR r.msu_faculty_id <> @faculty_id
       OR r.is_unassigned <> 0 OR r.room_status_id <> 1 OR r.room_type_id <> 1);
SET @updated_rooms := ROW_COUNT();

INSERT INTO room
    (building_id, room_number, name, floor_min, floor_max, room_status_id,
     comment, is_unassigned, is_fit_for_disabled, is_deleted,
     created_at, updated_at, version, area, msu_faculty_id, room_type_id)
SELECT
    b.building_id, source.room_number, NULL, NULL, NULL, 1,
    NULL, 0, 0, 0, UNIX_TIMESTAMP(), UNIX_TIMESTAMP(), 0, NULL, @faculty_id, 1
FROM tmp_ai_room_import_2026 AS source
INNER JOIN building AS b
  ON b.campus_id = @campus_id AND b.is_deleted = 0 AND TRIM(b.name) = @building_name
WHERE @write_ok = 1
  AND NOT EXISTS (
      SELECT 1 FROM room AS existing_room
      WHERE existing_room.building_id = b.building_id
        AND existing_room.is_deleted = 0
        AND TRIM(existing_room.room_number) = source.room_number
  );
SET @inserted_rooms := ROW_COUNT();

UPDATE room_capacity_type_pivot AS p
INNER JOIN room AS r ON r.room_id = p.room_id
INNER JOIN building AS b ON b.building_id = r.building_id
INNER JOIN tmp_ai_room_import_2026 AS source
  ON source.room_number = TRIM(r.room_number)
SET p.capacity_type_id = @capacity_type_id,
    p.seats_number = source.seats_number
WHERE @write_ok = 1
  AND p.room_capacity_type_pivot_id > 0
  AND b.campus_id = @campus_id
  AND b.is_deleted = 0
  AND TRIM(b.name) = @building_name
  AND r.is_deleted = 0
  AND p.is_primary = 1
  AND p.is_deleted = 0
  AND (p.capacity_type_id <> @capacity_type_id
       OR p.seats_number IS NULL OR p.seats_number <> source.seats_number);
SET @updated_capacities := ROW_COUNT();

INSERT INTO room_capacity_type_pivot
    (capacity_type_id, room_id, seats_number, is_deleted, is_primary)
SELECT @capacity_type_id, r.room_id, source.seats_number, 0, 1
FROM tmp_ai_room_import_2026 AS source
INNER JOIN building AS b
  ON b.campus_id = @campus_id AND b.is_deleted = 0 AND TRIM(b.name) = @building_name
INNER JOIN room AS r
  ON r.building_id = b.building_id AND r.is_deleted = 0
 AND TRIM(r.room_number) = source.room_number
WHERE @write_ok = 1
  AND NOT EXISTS (
      SELECT 1 FROM room_capacity_type_pivot AS existing_capacity
      WHERE existing_capacity.room_id = r.room_id
        AND existing_capacity.is_primary = 1
        AND existing_capacity.is_deleted = 0
  );
SET @inserted_capacities := ROW_COUNT();

COMMIT;
SET SESSION SQL_SAFE_UPDATES = @previous_sql_safe_updates;

SELECT
    @write_ok AS import_applied,
    @inserted_faculties AS inserted_faculties,
    @inserted_capacity_types AS inserted_capacity_types,
    @inserted_buildings AS inserted_buildings,
    @updated_buildings AS updated_buildings,
    @inserted_rooms AS inserted_rooms,
    @updated_rooms AS updated_rooms,
    @inserted_capacities AS inserted_primary_capacities,
    @updated_capacities AS updated_primary_capacities;

-- Ожидается: 1 корпус, 6 аудиторий, 6 основных вместимостей, пропуски = 0.
SELECT
    COUNT(DISTINCT b.building_id) AS imported_active_buildings,
    COUNT(DISTINCT r.room_id) AS imported_active_rooms,
    COUNT(DISTINCT p.room_capacity_type_pivot_id) AS imported_primary_capacities,
    @expected_room_count - COUNT(DISTINCT r.room_id) AS missing_source_rooms,
    @expected_room_count - COUNT(DISTINCT p.room_capacity_type_pivot_id)
        AS missing_primary_capacities
FROM tmp_ai_room_import_2026 AS source
LEFT JOIN building AS b
  ON b.campus_id = @campus_id AND b.is_deleted = 0 AND TRIM(b.name) = @building_name
LEFT JOIN room AS r
  ON r.building_id = b.building_id AND r.is_deleted = 0
 AND TRIM(r.room_number) = source.room_number
LEFT JOIN room_capacity_type_pivot AS p
  ON p.room_id = r.room_id AND p.capacity_type_id = @capacity_type_id
 AND p.is_primary = 1 AND p.is_deleted = 0;

SELECT
    b.building_id,
    b.name AS building_name,
    b.address,
    r.room_id,
    r.room_number,
    ct.name AS capacity_type,
    p.seats_number,
    r.msu_faculty_id
FROM tmp_ai_room_import_2026 AS source
INNER JOIN building AS b
  ON b.campus_id = @campus_id AND b.is_deleted = 0 AND TRIM(b.name) = @building_name
INNER JOIN room AS r
  ON r.building_id = b.building_id AND r.is_deleted = 0
 AND TRIM(r.room_number) = source.room_number
LEFT JOIN room_capacity_type_pivot AS p
  ON p.room_id = r.room_id AND p.is_primary = 1 AND p.is_deleted = 0
LEFT JOIN capacity_type AS ct ON ct.capacity_type_id = p.capacity_type_id
ORDER BY r.room_number;

DROP TEMPORARY TABLE IF EXISTS tmp_ai_room_import_2026;
