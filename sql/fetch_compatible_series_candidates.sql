SET NOCOUNT ON;

;WITH LastStatus AS
(
    SELECT
        st.NFirm,
        st.FK_Entrant,
        st.FK_Status_Type,
        ROW_NUMBER() OVER
        (
            PARTITION BY st.NFirm, st.FK_Entrant
            ORDER BY st.Status_Date DESC, st.PrK_Status DESC
        ) AS rn
    FROM dbo.Status AS st
    WHERE st.NFirm = @nfirm
),
TargetStudents AS
(
    SELECT DISTINCT en.PrK_Entrant AS student_id
    FROM dbo.Plan_Year_Enter AS pye
    INNER JOIN dbo.Group_Stud AS gs
        ON gs.NFirm = pye.NFirm
       AND gs.FK_Plan_Year = pye.PrK_Plan_Year
    INNER JOIN dbo.Entrant AS en
        ON en.NFirm = gs.NFirm
       AND en.Owner_Group = gs.Owner
       AND en.FK_Group_Stud = gs.PrK_Group_Stud
    INNER JOIN LastStatus AS ls
        ON ls.NFirm = en.NFirm
       AND ls.FK_Entrant = en.PrK_Entrant
       AND ls.rn = 1
       AND ls.FK_Status_Type IN (1, 2, 3, 4, 5, 9)
    WHERE pye.NFirm = @nfirm
      AND pye.FK_Plan = @educ_plan_id
      AND pye.Year_Enter = @year_enter
      AND (@sub_plan_num = 0 OR gs.FK_Sub_Plan = @sub_plan_id)
),
CandidateSeries AS
(
    SELECT
        s.id,
        s.[Name],
        s.subplan_id,
        s.prepod_id,
        p.[Name] AS prepod_name,
        s.hoursLoad,
        s.weeks_count,
        s.updated_at
    FROM msu_sched.dbo.Series AS s
    LEFT JOIN msu_sched.dbo.Prepod AS p ON p.id = s.prepod_id
    WHERE s.timetable_id = @timetable_id
      AND s.educplan_id = @educ_plan_id
      AND s.subject_id = @subject_id
      AND s.classType_id = @class_type_id
      AND s.hoursLoad = @hours_per_week
      AND s.weeks_count = @weeks_count
      AND s.educ_year_start = @academic_year_start
      AND s.kurs = @kurs
      AND (@type_business_id IS NULL OR s.type_business_id = @type_business_id)
      AND (s.subplan_id IS NULL OR s.subplan_id <> @sub_plan_id)
      AND NOT EXISTS
      (
          SELECT 1
          FROM msu_sched.dbo.x_Series_PlanLoad AS linked
          WHERE linked.series_id = s.id
            AND linked.nfirm = @nfirm
            AND linked.comp_term_id = @comp_term_id
            AND linked.class_type_id = @class_type_id
      )
),
SeriesAudienceMembers AS
(
    SELECT DISTINCT xsa.series_id, am.student_id
    FROM msu_sched.dbo.x_Series_Audience AS xsa
    INNER JOIN msu_sched.dbo.AudienceMember AS am ON am.audience_id = xsa.audience_id
    UNION
    SELECT DISTINCT xsa.series_id, am.student_id
    FROM msu_sched.dbo.x_Series_Audience AS xsa
    INNER JOIN msu_sched.dbo.AudiencePart AS ap ON ap.parent_audience_id = xsa.audience_id
    INNER JOIN msu_sched.dbo.AudienceMember AS am ON am.audience_id = ap.child_audience_id
),
CandidateCounts AS
(
    SELECT
        cs.id AS series_id,
        COUNT(DISTINCT sam.student_id) AS current_student_count,
        COUNT(DISTINCT CASE WHEN ts.student_id IS NOT NULL THEN sam.student_id END) AS already_included_count
    FROM CandidateSeries AS cs
    LEFT JOIN SeriesAudienceMembers AS sam ON sam.series_id = cs.id
    LEFT JOIN TargetStudents AS ts ON ts.student_id = sam.student_id
    GROUP BY cs.id
),
Conflicts AS
(
    SELECT
        cs.id AS series_id,
        COUNT(DISTINCT ts.student_id) AS conflict_student_count
    FROM CandidateSeries AS cs
    INNER JOIN msu_sched.dbo.SeriesSlot AS candidate_slot
        ON candidate_slot.series_id = cs.id
       AND candidate_slot.is_active = 1
    INNER JOIN msu_sched.dbo.SeriesSlot AS other_slot
        ON other_slot.series_id <> cs.id
       AND other_slot.is_active = 1
       AND other_slot.day_of_week = candidate_slot.day_of_week
       AND candidate_slot.start_time < other_slot.end_time
       AND candidate_slot.end_time > other_slot.start_time
    INNER JOIN SeriesAudienceMembers AS other_members ON other_members.series_id = other_slot.series_id
    INNER JOIN TargetStudents AS ts ON ts.student_id = other_members.student_id
    GROUP BY cs.id
)
SELECT
    cs.id AS series_id,
    cs.[Name] AS series_name,
    cs.subplan_id,
    sp.Sub_Plan_Name AS subplan_name,
    cs.prepod_id,
    cs.prepod_name,
    cs.hoursLoad AS hours_per_week,
    cs.weeks_count,
    counts.current_student_count,
    (SELECT COUNT(*) FROM TargetStudents) AS target_student_count,
    counts.already_included_count,
    ISNULL(conflicts.conflict_student_count, 0) AS conflict_student_count,
    cs.updated_at,
    slots.slot_text,
    slots.room_ids,
    slots.room_names
FROM CandidateSeries AS cs
LEFT JOIN CandidateCounts AS counts ON counts.series_id = cs.id
LEFT JOIN Conflicts AS conflicts ON conflicts.series_id = cs.id
LEFT JOIN dbo.Sub_Plan AS sp
    ON sp.NFirm = @nfirm
   AND sp.PrK_Sub_Plan = cs.subplan_id
OUTER APPLY
(
    SELECT
        STUFF((
            SELECT N'; ' + CASE ss.day_of_week
                WHEN 0 THEN N'Пн' WHEN 1 THEN N'Вт' WHEN 2 THEN N'Ср'
                WHEN 3 THEN N'Чт' WHEN 4 THEN N'Пт' WHEN 5 THEN N'Сб' ELSE N'—' END
                + N' · ' + CONVERT(NVARCHAR(5), ss.start_time, 108) + N'–' + CONVERT(NVARCHAR(5), ss.end_time, 108)
                + CASE WHEN ss.para_num IS NULL THEN N'' ELSE N' · ' + CAST(ss.para_num AS NVARCHAR(10)) + N' пара' END
                + CASE WHEN NULLIF(LTRIM(RTRIM(ss.room_name)), N'') IS NULL THEN N'' ELSE N' · ' + ss.room_name END
            FROM msu_sched.dbo.SeriesSlot AS ss
            WHERE ss.series_id = cs.id AND ss.is_active = 1
            ORDER BY ss.day_of_week, ss.slot_index
            FOR XML PATH(''), TYPE
        ).value('.', 'nvarchar(max)'), 1, 2, N'') AS slot_text,
        STUFF((
            SELECT DISTINCT N',' + CAST(ss.room_id AS NVARCHAR(20))
            FROM msu_sched.dbo.SeriesSlot AS ss
            WHERE ss.series_id = cs.id AND ss.is_active = 1 AND ss.room_id IS NOT NULL
            FOR XML PATH(''), TYPE
        ).value('.', 'nvarchar(max)'), 1, 1, N'') AS room_ids,
        STUFF((
            SELECT DISTINCT N'; ' + LTRIM(RTRIM(ss.room_name))
            FROM msu_sched.dbo.SeriesSlot AS ss
            WHERE ss.series_id = cs.id AND ss.is_active = 1 AND NULLIF(LTRIM(RTRIM(ss.room_name)), N'') IS NOT NULL
            FOR XML PATH(''), TYPE
        ).value('.', 'nvarchar(max)'), 1, 2, N'') AS room_names
) AS slots
WHERE ISNULL(counts.already_included_count, 0) < (SELECT COUNT(*) FROM TargetStudents)
ORDER BY
    CASE WHEN cs.prepod_id = @preferred_prepod_id THEN 0 ELSE 1 END,
    ISNULL(conflicts.conflict_student_count, 0),
    cs.id;
