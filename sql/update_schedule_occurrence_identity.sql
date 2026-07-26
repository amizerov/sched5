USE [msu_sched];
GO

/*
  Стабильная идентичность планового появления занятия.

  series_slot_id  — позиция в шаблоне SeriesSlot;
  occurrence_no   — порядковый номер появления этой позиции по календарю;
  is_cancelled    — плановое появление отменено пользователем, но не потеряно.

  Скрипт идемпотентен и не удаляет занятия. Для старых данных связь
  восстанавливается только при однозначном совпадении серии, дня недели
  и времени начала/окончания.
*/

SET NOCOUNT ON;
SET XACT_ABORT ON;
GO

IF COL_LENGTH(N'dbo.Schedule', N'series_slot_id') IS NULL
BEGIN
    ALTER TABLE dbo.Schedule
        ADD series_slot_id INT NULL;
END;
GO

IF COL_LENGTH(N'dbo.Schedule', N'occurrence_no') IS NULL
BEGIN
    ALTER TABLE dbo.Schedule
        ADD occurrence_no INT NULL;
END;
GO

IF COL_LENGTH(N'dbo.Schedule', N'is_cancelled') IS NULL
BEGIN
    ALTER TABLE dbo.Schedule
        ADD is_cancelled BIT NOT NULL
            CONSTRAINT DF_Schedule_is_cancelled DEFAULT (0);
END;
GO

IF OBJECT_ID(N'dbo.SeriesSlot', N'U') IS NOT NULL
   AND OBJECT_ID(N'dbo.FK_Schedule_SeriesSlot', N'F') IS NULL
BEGIN
    ALTER TABLE dbo.Schedule WITH CHECK
        ADD CONSTRAINT FK_Schedule_SeriesSlot
        FOREIGN KEY (series_slot_id) REFERENCES dbo.SeriesSlot(id);
END;
GO

;WITH SlotCandidates AS
(
    SELECT
        scheduleRow.id AS schedule_id,
        slotRow.id AS series_slot_id,
        COUNT(*) OVER (PARTITION BY scheduleRow.id) AS candidate_count
    FROM dbo.Schedule AS scheduleRow
    INNER JOIN dbo.SeriesSlot AS slotRow
        ON slotRow.series_id = scheduleRow.series_id
       AND slotRow.is_active = 1
       AND slotRow.day_of_week =
           (DATEDIFF(DAY, CONVERT(DATETIME, '19000101', 112), CONVERT(DATE, scheduleRow.startDt)) % 7 + 7) % 7
       AND CONVERT(TIME(0), scheduleRow.startDt) = CONVERT(TIME(0), slotRow.start_time)
       AND CONVERT(TIME(0), scheduleRow.endDt) = CONVERT(TIME(0), slotRow.end_time)
    WHERE scheduleRow.series_slot_id IS NULL
      AND ISNULL(scheduleRow.is_manual_override, 0) = 0
),
Unambiguous AS
(
    SELECT schedule_id, MAX(series_slot_id) AS series_slot_id
    FROM SlotCandidates
    WHERE candidate_count = 1
    GROUP BY schedule_id
)
UPDATE scheduleRow
SET series_slot_id = candidate.series_slot_id
FROM dbo.Schedule AS scheduleRow
INNER JOIN Unambiguous AS candidate
    ON candidate.schedule_id = scheduleRow.id;
GO

;WITH NumberedOccurrences AS
(
    SELECT
        scheduleRow.id,
        (DATEDIFF(
            DAY,
            DATEADD(
                DAY,
                (7 - ((DATEDIFF(DAY, CONVERT(DATETIME, '19000101', 112), CONVERT(DATE, seriesRow.start_date)) % 7 + 7) % 7)) % 7,
                CONVERT(DATE, seriesRow.start_date)
            ),
            CONVERT(DATE, scheduleRow.startDt)
        ) / 7) + 1 AS occurrence_no
    FROM dbo.Schedule AS scheduleRow
    INNER JOIN dbo.Series AS seriesRow
        ON seriesRow.id = scheduleRow.series_id
    WHERE scheduleRow.series_slot_id IS NOT NULL
      AND scheduleRow.occurrence_no IS NULL
      AND seriesRow.start_date IS NOT NULL
)
UPDATE scheduleRow
SET occurrence_no = numbered.occurrence_no
FROM dbo.Schedule AS scheduleRow
INNER JOIN NumberedOccurrences AS numbered
    ON numbered.id = scheduleRow.id;
GO

/* Не создаём уникальный индекс поверх неоднозначных старых данных. */
IF NOT EXISTS
(
    SELECT 1
    FROM sys.indexes
    WHERE object_id = OBJECT_ID(N'dbo.Schedule')
      AND name = N'UX_Schedule_SeriesSlot_Occurrence'
)
AND NOT EXISTS
(
    SELECT 1
    FROM dbo.Schedule
    WHERE series_slot_id IS NOT NULL
      AND occurrence_no IS NOT NULL
    GROUP BY series_id, series_slot_id, occurrence_no
    HAVING COUNT(*) > 1
)
BEGIN
    CREATE UNIQUE NONCLUSTERED INDEX UX_Schedule_SeriesSlot_Occurrence
        ON dbo.Schedule(series_id, series_slot_id, occurrence_no)
        WHERE series_slot_id IS NOT NULL
          AND occurrence_no IS NOT NULL;
END;
GO

IF NOT EXISTS
(
    SELECT 1
    FROM sys.indexes
    WHERE object_id = OBJECT_ID(N'dbo.Schedule')
      AND name = N'IX_Schedule_SeriesSlot_State'
)
BEGIN
    CREATE NONCLUSTERED INDEX IX_Schedule_SeriesSlot_State
        ON dbo.Schedule(series_slot_id, is_cancelled, startDt)
        INCLUDE (series_id, occurrence_no, is_manual_override, room_id, prepod_id);
END;
GO

SELECT
    COUNT(*) AS schedule_count,
    SUM(CASE WHEN series_slot_id IS NOT NULL THEN 1 ELSE 0 END) AS linked_to_template,
    SUM(CASE WHEN series_slot_id IS NULL THEN 1 ELSE 0 END) AS additional_or_unresolved,
    SUM(CASE WHEN is_cancelled = 1 THEN 1 ELSE 0 END) AS cancelled_count
FROM dbo.Schedule;
GO
