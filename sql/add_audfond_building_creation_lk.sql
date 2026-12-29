-- MariaDB. Apply before enabling building creation.
USE lk;

ALTER TABLE building
  ADD COLUMN IF NOT EXISTS sched5_created TINYINT(1) NOT NULL DEFAULT 0;
