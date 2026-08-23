USE [msu_sched];
GO

DECLARE @entity_id int = 1;

-- APP_QUERY_START
SELECT
  (
    SELECT
      s.id,
      s.Name AS name,
      s.Description AS description,
      s.timetable_id,
      s.educplan_id,
      s.subplan_id,
      s.subject_id,
      subject.[Name] AS subject_name,
      s.prepod_id,
      main_teacher.[Name] AS prepod_name,
      s.classType_id,
      class_type.[Name] AS class_type_name,
      s.hoursLoad,
      s.weeks_count,
      s.start_date,
      s.end_date,
      s.bellSchema_id,
      s.kurs,
      s.type_business_id,
      s.educ_year_start,
      s.created_at,
      s.updated_at,
      CONVERT(varchar(18), s.row_version, 1) AS row_version,
      (
        SELECT COUNT_BIG(*)
        FROM msu_sched.dbo.x_Series_PlanLoad AS plan_load
        WHERE plan_load.series_id = s.id
      ) AS plan_load_count,
      JSON_QUERY(COALESCE((
        SELECT
          xp.prepod_id,
          teacher.[Name] AS prepod_name
        FROM msu_sched.dbo.x_Prepod_Series AS xp
        LEFT JOIN msu_sched.dbo.Prepod AS teacher
          ON teacher.id = xp.prepod_id
        WHERE xp.series_id = s.id
        ORDER BY xp.prepod_id
        FOR JSON PATH
      ), N'[]')) AS teachers,
      JSON_QUERY(COALESCE((
        SELECT
          xa.audience_id,
          audience.[Name] AS audience_name,
          xa.role_type
        FROM msu_sched.dbo.x_Series_Audience AS xa
        LEFT JOIN msu_sched.dbo.Audience AS audience
          ON audience.id = xa.audience_id
        WHERE xa.series_id = s.id
        ORDER BY xa.audience_id
        FOR JSON PATH
      ), N'[]')) AS audiences,
      JSON_QUERY(COALESCE((
        SELECT
          slot.id,
          slot.day_of_week,
          slot.slot_index,
          slot.placement_mode,
          slot.paraNum_id,
          slot.para_num,
          slot.start_time,
          slot.end_time,
          slot.room_id,
          slot.room_name,
          slot.bellSchema_id,
          slot.start_week,
          slot.end_week,
          slot.skip_weeks,
          slot.comment,
          slot.is_active
        FROM msu_sched.dbo.SeriesSlot AS slot
        WHERE slot.series_id = s.id
        ORDER BY slot.day_of_week, slot.slot_index, slot.id
        FOR JSON PATH, INCLUDE_NULL_VALUES
      ), N'[]')) AS template_slots,
      JSON_QUERY(COALESCE((
        SELECT
          sc.id,
          sc.prepod_id,
          lesson_main_teacher.[Name] AS prepod_name,
          sc.classType_id,
          lesson_class_type.[Name] AS class_type_name,
          sc.room_id,
          sc.room_name,
          sc.paraNum,
          sc.startDt,
          sc.endDt,
          sc.is_manual_override,
          sc.manual_override_mask,
          sc.manual_override_at,
          sc.series_slot_id,
          sc.occurrence_no,
          sc.is_cancelled,
          sc.comment,
          sc.lock_mask,
          sc.updated_at,
          CONVERT(varchar(18), sc.row_version, 1) AS row_version,
          JSON_QUERY(COALESCE((
            SELECT
              xsp.prepod_id,
              lesson_teacher.[Name] AS prepod_name
            FROM msu_sched.dbo.x_Schedule_Prepod AS xsp
            LEFT JOIN msu_sched.dbo.Prepod AS lesson_teacher
              ON lesson_teacher.id = xsp.prepod_id
            WHERE xsp.schedule_id = sc.id
            ORDER BY xsp.prepod_id
            FOR JSON PATH
          ), N'[]')) AS teachers,
          JSON_QUERY(COALESCE((
            SELECT
              xsa.audience_id,
              lesson_audience.[Name] AS audience_name,
              xsa.role_type,
              xsa.is_inherited
            FROM msu_sched.dbo.x_Schedule_Audience AS xsa
            LEFT JOIN msu_sched.dbo.Audience AS lesson_audience
              ON lesson_audience.id = xsa.audience_id
            WHERE xsa.schedule_id = sc.id
            ORDER BY xsa.audience_id
            FOR JSON PATH
          ), N'[]')) AS audiences
        FROM msu_sched.dbo.Schedule AS sc
        LEFT JOIN msu_sched.dbo.Prepod AS lesson_main_teacher
          ON lesson_main_teacher.id = sc.prepod_id
        LEFT JOIN msu_sched.dbo.ClassType AS lesson_class_type
          ON lesson_class_type.id = sc.classType_id
        WHERE sc.series_id = s.id
        ORDER BY sc.startDt, sc.id
        FOR JSON PATH, INCLUDE_NULL_VALUES
      ), N'[]')) AS lessons
    FROM msu_sched.dbo.Series AS s
    LEFT JOIN msu_sched.dbo.Subject AS subject
      ON subject.id = s.subject_id
    LEFT JOIN msu_sched.dbo.Prepod AS main_teacher
      ON main_teacher.id = s.prepod_id
    LEFT JOIN msu_sched.dbo.ClassType AS class_type
      ON class_type.id = s.classType_id
    WHERE s.id = @entity_id
    FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES
  ) AS snapshot_json;
