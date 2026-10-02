-- Импорт аудиторий из первого раздела файла «аудиторный фонд_2026.xlsx»:
-- «1. Корпус химического факультета».
--
-- Целевая база: lk (MySQL / MariaDB).
-- Корпус: building_id = 14, «здание химического факультета».
-- Факультет: msu_faculty_id = 4, «Химический факультет».
-- Кампус корпуса: campus_id = 1, «Воробьевы горы».
--
-- Скрипт можно запускать повторно:
--   * отсутствующие активные аудитории добавляются;
--   * у совпавших по номеру активных аудиторий актуализируется принадлежность;
--   * основная вместимость и ее тип актуализируются по файлу;
--   * аудитории, которых нет в файле, не изменяются и не удаляются;
--   * мягко удаленные записи автоматически не восстанавливаются.
--
-- Этаж, площадь и название в исходном файле отсутствуют, поэтому скрипт их
-- не выводит из номера аудитории и не перезаписывает у существующих записей.

USE lk;

SET NAMES utf8mb4;

SET @building_id := 14;
SET @campus_id := 1;
SET @faculty_id := 4;
SET @expected_room_count := 54;

DROP TEMPORARY TABLE IF EXISTS tmp_chemistry_room_import_2026;

CREATE TEMPORARY TABLE tmp_chemistry_room_import_2026 (
    room_number VARCHAR(50) NOT NULL,
    capacity_type_id INT NOT NULL,
    seats_number INT NOT NULL,
    PRIMARY KEY (room_number)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

INSERT INTO tmp_chemistry_room_import_2026
    (room_number, capacity_type_id, seats_number)
VALUES
    ('БХА', 1, 400),
    ('СХА', 1, 240),
    ('ЮХА', 1, 240),
    ('224', 2, 30),
    ('225а', 2, 22),
    ('227', 2, 44),
    ('230', 2, 40),
    ('232', 2, 20),
    ('234', 2, 26),
    ('235', 2, 24),
    ('244', 2, 18),
    ('253', 2, 18),
    ('311', 2, 32),
    ('337', 2, 66),
    ('341а', 2, 24),
    ('341б', 2, 40),
    ('344', 2, 50),
    ('411', 2, 32),
    ('446', 2, 70),
    ('472', 2, 20),
    ('524', 2, 26),
    ('210', 4, 10),
    ('224а', 24, 12),
    ('246', 24, 12),
    ('246а', 24, 12),
    ('255', 24, 18),
    ('278', 18, 12),
    ('279', 18, 40),
    ('378', 18, 12),
    ('382', 18, 40),
    ('478', 18, 6),
    ('482', 18, 6),
    ('361', 18, 35),
    ('362', 18, 12),
    ('366', 18, 35),
    ('461', 18, 32),
    ('465', 18, 32),
    ('568', 18, 35),
    ('256', 18, 35),
    ('205', 18, 20),
    ('305', 18, 20),
    ('319', 18, 30),
    ('405', 18, 20),
    ('419', 18, 30),
    ('154', 18, 54),
    ('155', 18, 16),
    ('158', 18, 12),
    ('159', 18, 32),
    ('161', 18, 20),
    ('219', 18, 60),
    ('220', 18, 12),
    ('221', 18, 10),
    ('114', 18, 24),
    ('112', 18, 12);

-- Предварительные проверки. При любой ошибке @preflight_ok станет 0,
-- а все изменяющие запросы ниже останутся безопасными no-op.
SET @preflight_ok := (
    SELECT CASE
        WHEN (SELECT COUNT(*)
              FROM tmp_chemistry_room_import_2026) <> @expected_room_count THEN 0
        WHEN (SELECT COUNT(*)
              FROM building
              WHERE building_id = @building_id
                AND campus_id = @campus_id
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
              WHERE capacity_type_id IN (1, 2, 4, 18, 24)) <> 5 THEN 0
        WHEN EXISTS (
            SELECT 1
            FROM room AS r
            INNER JOIN tmp_chemistry_room_import_2026 AS source
              ON source.room_number = TRIM(r.room_number)
            WHERE r.building_id = @building_id
              AND r.is_deleted = 0
            GROUP BY source.room_number
            HAVING COUNT(*) > 1
        ) THEN 0
        WHEN EXISTS (
            SELECT 1
            FROM room AS r
            INNER JOIN tmp_chemistry_room_import_2026 AS source
              ON source.room_number = TRIM(r.room_number)
            INNER JOIN room_capacity_type_pivot AS capacity
              ON capacity.room_id = r.room_id
             AND capacity.is_primary = 1
             AND capacity.is_deleted = 0
            WHERE r.building_id = @building_id
              AND r.is_deleted = 0
            GROUP BY r.room_id
            HAVING COUNT(*) > 1
        ) THEN 0
        ELSE 1
    END
);

SELECT
    @preflight_ok AS preflight_ok,
    @expected_room_count AS expected_source_rows,
    (SELECT COUNT(*) FROM tmp_chemistry_room_import_2026) AS actual_source_rows,
    CASE
        WHEN @preflight_ok = 1 THEN 'Проверки пройдены'
        ELSE 'Импорт отменен: проверьте корпус, факультет, справочники или дубликаты'
    END AS preflight_message;

START TRANSACTION;

-- Не перезаписываем название, этаж, площадь, комментарий и признаки доступности.
UPDATE room AS target
INNER JOIN tmp_chemistry_room_import_2026 AS source
  ON source.room_number = TRIM(target.room_number)
SET target.msu_faculty_id = @faculty_id,
    target.is_unassigned = 0,
    target.room_status_id = 1,
    target.room_type_id = 1,
    target.updated_at = UNIX_TIMESTAMP(),
    target.version = target.version + 1
WHERE @preflight_ok = 1
  AND target.building_id = @building_id
  AND target.is_deleted = 0
  AND (
       target.msu_faculty_id IS NULL
    OR target.msu_faculty_id <> @faculty_id
    OR target.is_unassigned <> 0
    OR target.room_status_id <> 1
    OR target.room_type_id <> 1
  );

SET @updated_rooms := ROW_COUNT();

INSERT INTO room
    (building_id, room_number, name, floor_min, floor_max, room_status_id,
     comment, is_unassigned, is_fit_for_disabled, is_deleted,
     created_at, updated_at, version, area, msu_faculty_id, room_type_id)
SELECT
    @building_id,
    source.room_number,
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
FROM tmp_chemistry_room_import_2026 AS source
WHERE @preflight_ok = 1
  AND NOT EXISTS (
      SELECT 1
      FROM room AS target
      WHERE target.building_id = @building_id
        AND target.is_deleted = 0
        AND TRIM(target.room_number) = source.room_number
  );

SET @inserted_rooms := ROW_COUNT();

UPDATE room_capacity_type_pivot AS target_capacity
INNER JOIN room AS target_room
  ON target_room.room_id = target_capacity.room_id
INNER JOIN tmp_chemistry_room_import_2026 AS source
  ON source.room_number = TRIM(target_room.room_number)
SET target_capacity.capacity_type_id = source.capacity_type_id,
    target_capacity.seats_number = source.seats_number
WHERE @preflight_ok = 1
  AND target_room.building_id = @building_id
  AND target_room.is_deleted = 0
  AND target_capacity.is_primary = 1
  AND target_capacity.is_deleted = 0
  AND (
       target_capacity.capacity_type_id <> source.capacity_type_id
    OR target_capacity.seats_number IS NULL
    OR target_capacity.seats_number <> source.seats_number
  );

SET @updated_capacities := ROW_COUNT();

INSERT INTO room_capacity_type_pivot
    (capacity_type_id, room_id, seats_number, is_deleted, is_primary)
SELECT
    source.capacity_type_id,
    target_room.room_id,
    source.seats_number,
    0,
    1
FROM tmp_chemistry_room_import_2026 AS source
INNER JOIN room AS target_room
  ON target_room.building_id = @building_id
 AND target_room.is_deleted = 0
 AND TRIM(target_room.room_number) = source.room_number
WHERE @preflight_ok = 1
  AND NOT EXISTS (
      SELECT 1
      FROM room_capacity_type_pivot AS target_capacity
      WHERE target_capacity.room_id = target_room.room_id
        AND target_capacity.is_primary = 1
        AND target_capacity.is_deleted = 0
  );

SET @inserted_capacities := ROW_COUNT();

COMMIT;

SELECT
    @preflight_ok AS import_applied,
    @inserted_rooms AS inserted_rooms,
    @updated_rooms AS updated_rooms,
    @inserted_capacities AS inserted_primary_capacities,
    @updated_capacities AS updated_primary_capacities;

-- Итоговая сверка: ожидается 54 строки и missing_source_rows = 0.
SELECT
    COUNT(DISTINCT target_room.room_id) AS imported_active_rooms,
    SUM(CASE WHEN target_capacity.room_capacity_type_pivot_id IS NULL THEN 1 ELSE 0 END)
        AS rooms_without_primary_capacity,
    @expected_room_count - COUNT(DISTINCT target_room.room_id) AS missing_source_rows
FROM tmp_chemistry_room_import_2026 AS source
LEFT JOIN room AS target_room
  ON target_room.building_id = @building_id
 AND target_room.is_deleted = 0
 AND TRIM(target_room.room_number) = source.room_number
LEFT JOIN room_capacity_type_pivot AS target_capacity
  ON target_capacity.room_id = target_room.room_id
 AND target_capacity.is_primary = 1
 AND target_capacity.is_deleted = 0;

SELECT
    target_room.room_id,
    target_room.room_number,
    capacity_type.name AS capacity_type,
    target_capacity.seats_number,
    target_room.floor_min,
    target_room.floor_max,
    target_room.msu_faculty_id
FROM room AS target_room
INNER JOIN tmp_chemistry_room_import_2026 AS source
  ON source.room_number = TRIM(target_room.room_number)
LEFT JOIN room_capacity_type_pivot AS target_capacity
  ON target_capacity.room_id = target_room.room_id
 AND target_capacity.is_primary = 1
 AND target_capacity.is_deleted = 0
LEFT JOIN capacity_type
  ON capacity_type.capacity_type_id = target_capacity.capacity_type_id
WHERE target_room.building_id = @building_id
  AND target_room.is_deleted = 0
ORDER BY target_room.room_number;

DROP TEMPORARY TABLE IF EXISTS tmp_chemistry_room_import_2026;
