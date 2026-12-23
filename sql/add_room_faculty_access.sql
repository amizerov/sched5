-- MariaDB, database lk. Apply before deploying the room editor.
USE lk;

ALTER TABLE room
  ADD COLUMN IF NOT EXISTS rectorate_managed TINYINT(1) NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS room_faculty_access (
  room_id INT UNSIGNED NOT NULL,
  msu_faculty_id INT NOT NULL,
  PRIMARY KEY (room_id, msu_faculty_id),
  KEY room_faculty_access_faculty_idx (msu_faculty_id),
  CONSTRAINT room_faculty_access_room_fk FOREIGN KEY (room_id) REFERENCES room (room_id),
  CONSTRAINT room_faculty_access_faculty_fk FOREIGN KEY (msu_faculty_id) REFERENCES msu_faculty (msu_faculty_id)
) ENGINE = InnoDB;

-- Review existing rooms without a responsible party individually.
SELECT room_id, building_id, room_number, name
FROM room
WHERE is_deleted = 0 AND msu_faculty_id IS NULL AND rectorate_managed = 0
ORDER BY building_id, room_number, room_id;
