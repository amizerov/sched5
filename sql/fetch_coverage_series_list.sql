SET NOCOUNT ON;

SELECT
    s.id AS id,
    s.[Name] AS name,
    s.subject_id AS subjectId,
    s.classType_id AS classTypeId,
    s.hoursLoad AS hoursLoad,
    /*__SUBPLAN_SELECT__*/,
    /*__KURS_SELECT__*/,
    /*__TYPE_BUSINESS_SELECT__*/,
    /*__EDUC_YEAR_SELECT__*/,
    CAST(COALESCE(SUM(
        CASE
            WHEN sc.startDt IS NOT NULL
             AND sc.endDt IS NOT NULL
            THEN COALESCE(seriesSlot.academic_hours, CASE
                WHEN ABS(DATEDIFF(MINUTE, sc.startDt, sc.endDt)
                    - ROUND(DATEDIFF(MINUTE, sc.startDt, sc.endDt) / 45.0, 0) * 45) <= 5
                THEN ROUND(DATEDIFF(MINUTE, sc.startDt, sc.endDt) / 45.0, 0)
                ELSE DATEDIFF(MINUTE, sc.startDt, sc.endDt) / 45.0
            END)
            ELSE 0
        END
    ), 0) AS DECIMAL(10, 1)) AS actualPlannedHours,
    COUNT(sc.id) AS lessonsCount
FROM dbo.Series AS s
LEFT JOIN dbo.Schedule AS sc
    ON sc.series_id = s.id
   AND ISNULL(sc.is_cancelled, 0) = 0
LEFT JOIN dbo.SeriesSlot AS seriesSlot
    ON seriesSlot.id = sc.series_slot_id
WHERE s.timetable_id = @timetable_id
  AND s.educplan_id = @educplan_id
  /*__SUBPLAN_FILTER__*/
  /*__KURS_FILTER__*/
  /*__TYPE_BUSINESS_FILTER__*/
  /*__FORM_EDUC_FILTER__*/
  /*__EDUC_YEAR_FILTER__*/
GROUP BY
    s.id,
    s.[Name],
    s.subject_id,
    s.classType_id,
    s.hoursLoad
    /*__OPTIONAL_GROUP_BY__*/
ORDER BY s.id DESC;
