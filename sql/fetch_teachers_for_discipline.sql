/*
Подбор преподавателей для создаваемой серии.

Основной список строится по нагрузке выбранного учебного года и факультета.
Выбирается ровно один лучший уровень: план exact -> compatible -> other,
затем (только при отсутствии плана) факт текущего года exact -> compatible -> other.

Фактическая история возвращается отдельным набором «Преподавали ранее» и
никогда не влияет на основной список. Subject_New только подтверждает ID;
точное совпадение нормализованного названия не отбрасывается из-за отсутствия связи.
*/

/* Значения для ручного запуска файла в SSMS. */
DECLARE @faculty_nfirm int = 5;
DECLARE @subject_name nvarchar(200) = N'Микология и альгология';
DECLARE @newstud_subject_id int = 22022;
DECLARE @newstud_subject_nfirm int = 5;
DECLARE @nagruzka_subject_id int = NULL;
DECLARE @nagruzka_subject_nfirm int = NULL;
DECLARE @class_type_id int = 1; -- лекция
DECLARE @academic_year_start int = 2025;
DECLARE @years_back int = 10;
DECLARE @include_history bit = 1; -- приложение передаёт 0 до раскрытия раздела истории

/*
Контроль для «Философии»: задайте @subject_name = N'Философия',
@newstud_subject_id = NULL и @include_history = 1. В обоих наборах результатов
Last_Subject_Faculty_Id должен быть равен @faculty_nfirm, а в истории Source_Year
должен быть строго меньше @academic_year_start.
*/

-- APP_QUERY_BEGIN

SET NOCOUNT ON;

IF @faculty_nfirm IS NULL OR @faculty_nfirm <= 0
    THROW 50001, N'fetch_teachers_for_discipline: некорректный @faculty_nfirm.', 1;

IF @academic_year_start IS NULL OR @academic_year_start < 1900
    THROW 50011, N'fetch_teachers_for_discipline: некорректный @academic_year_start.', 1;

IF @years_back IS NULL OR @years_back < 0
    THROW 50002, N'fetch_teachers_for_discipline: @years_back не может быть отрицательным.', 1;

IF @class_type_id IS NOT NULL AND @class_type_id NOT IN (1, 2, 3, 4, 5)
    THROW 50009, N'fetch_teachers_for_discipline: неизвестный @class_type_id.', 1;

IF NULLIF(LTRIM(RTRIM(@subject_name)), N'') IS NULL
    THROW 50004, N'fetch_teachers_for_discipline: передайте название дисциплины.', 1;

IF (@nagruzka_subject_id IS NULL AND @nagruzka_subject_nfirm IS NOT NULL)
   OR (@nagruzka_subject_id IS NOT NULL AND @nagruzka_subject_nfirm IS NULL)
    THROW 50012, N'fetch_teachers_for_discipline: historical Subject_ID и NFirm должны передаваться вместе.', 1;

DECLARE @normalized_subject_name nvarchar(200);
DECLARE @main_rank int;
DECLARE @history_match_level tinyint;
DECLARE @history_match_code varchar(30);
DECLARE @main_source_code varchar(20);
DECLARE @main_match_code varchar(30);

SET @normalized_subject_name = LOWER(
    REPLACE(
        REPLACE(
            REPLACE(
                REPLACE(LTRIM(RTRIM(@subject_name)), NCHAR(160), N' '),
                N'  ', N' '
            ),
            N'  ', N' '
        ),
        N'ё', N'е'
    )
);

DECLARE @ExactActivityTypes TABLE
(
    activity_type_id int NOT NULL PRIMARY KEY
);

DECLARE @CompatibleActivityTypes TABLE
(
    activity_type_id int NOT NULL PRIMARY KEY
);

INSERT INTO @ExactActivityTypes (activity_type_id)
SELECT mapping.activity_type_id
FROM (VALUES
    (1,  1), (1,  2),
    (2, 10), (2, 12),
    (3, 13),
    (4,  9), (4, 11),
    (5, 24), (5, 25), (5, 26), (5, 61)
) AS mapping(class_type_id, activity_type_id)
WHERE mapping.class_type_id = @class_type_id;

/* В старой нагрузке лабораторные работы могли учитываться как практика. */
IF @class_type_id = 3
BEGIN
    INSERT INTO @CompatibleActivityTypes (activity_type_id)
    VALUES (9), (11);
END;

CREATE TABLE #SubjectCandidates
(
    subject_id           int NOT NULL,
    subject_owner_nfirm  int NOT NULL,
    subject_name         nvarchar(200) NOT NULL,
    id_confirmed         bit NOT NULL,
    PRIMARY KEY (subject_id, subject_owner_nfirm)
);

INSERT INTO #SubjectCandidates
(
    subject_id,
    subject_owner_nfirm,
    subject_name,
    id_confirmed
)
SELECT DISTINCT
    old_subject.Prk_Subject_Id,
    old_subject.NFirm,
    LTRIM(RTRIM(CONVERT(nvarchar(200), old_subject.Full_Subject_Name))),
    CASE WHEN EXISTS
    (
        SELECT 1
        FROM NewStud.dbo.Subject_New AS subject_map
        WHERE @newstud_subject_id IS NOT NULL
          AND subject_map.Prk_Subject_NEW = @newstud_subject_id
          AND subject_map.PrkSubject = old_subject.Prk_Subject_Id
          AND subject_map.NFirm = old_subject.NFirm
    ) THEN 1 ELSE 0 END
FROM nagruzka.dbo.Subject_Name AS old_subject
WHERE
    (
        @nagruzka_subject_id IS NOT NULL
        AND @nagruzka_subject_nfirm IS NOT NULL
        AND old_subject.Prk_Subject_Id = @nagruzka_subject_id
        AND old_subject.NFirm = @nagruzka_subject_nfirm
    )
    OR
    (
        @nagruzka_subject_id IS NULL
        AND LOWER(
                REPLACE(
                    REPLACE(
                        REPLACE(
                            REPLACE(LTRIM(RTRIM(CONVERT(nvarchar(200), old_subject.Full_Subject_Name))), NCHAR(160), N' '),
                            N'  ', N' '
                        ),
                        N'  ', N' '
                    ),
                    N'ё', N'е'
                )
            ) COLLATE DATABASE_DEFAULT = @normalized_subject_name
    );

IF NOT EXISTS (SELECT 1 FROM #SubjectCandidates)
    THROW 50007, N'fetch_teachers_for_discipline: точное соответствие дисциплины в nagruzka не найдено.', 1;

CREATE TABLE #Activity
(
    teacher_id           int NOT NULL,
    provider_department  int NOT NULL,
    target_faculty       int NULL,
    rec_number           int NOT NULL,
    source_year          int NOT NULL,
    activity_type_id     int NOT NULL,
    plan_fact            tinyint NOT NULL,
    activity_match_level tinyint NOT NULL,
    subject_id           int NOT NULL,
    subject_owner_nfirm  int NOT NULL,
    id_confirmed         bit NOT NULL
);

INSERT INTO #Activity
(
    teacher_id,
    provider_department,
    target_faculty,
    rec_number,
    source_year,
    activity_type_id,
    plan_fact,
    activity_match_level,
    subject_id,
    subject_owner_nfirm,
    id_confirmed
)
SELECT
    activity.Fk_Teacher,
    activity.Dept_Num,
    activity.Target_Dept_Num,
    activity.Rec_Number,
    educ_year.Start_Year,
    activity.Fk_Activity_Type,
    activity.Plan_Fact,
    CASE
        WHEN @class_type_id IS NULL THEN 3
        WHEN EXISTS
        (
            SELECT 1
            FROM @ExactActivityTypes AS exact_type
            WHERE exact_type.activity_type_id = activity.Fk_Activity_Type
        ) THEN 1
        WHEN EXISTS
        (
            SELECT 1
            FROM @CompatibleActivityTypes AS compatible_type
            WHERE compatible_type.activity_type_id = activity.Fk_Activity_Type
        ) THEN 2
        ELSE 3
    END,
    candidate.subject_id,
    candidate.subject_owner_nfirm,
    candidate.id_confirmed
FROM nagruzka.dbo.Teacher_Activity AS activity
INNER JOIN #SubjectCandidates AS candidate
    ON candidate.subject_id = activity.Fk_Subject_Id
   AND candidate.subject_owner_nfirm = activity.NFirm
INNER JOIN nagruzka.dbo.Educ_Year AS educ_year
    ON educ_year.Prk_Educ_Year = activity.Fk_Educ_Year
WHERE activity.Plan_Fact IN (1, 2)
  AND (
        educ_year.Start_Year = @academic_year_start
        OR (
             @include_history = 1
             AND activity.Plan_Fact = 2
             AND educ_year.Start_Year BETWEEN @academic_year_start - @years_back
                                          AND @academic_year_start - 1
           )
      );

CREATE CLUSTERED INDEX IX_Activity_Source
    ON #Activity(plan_fact, source_year, activity_match_level, teacher_id);

CREATE NONCLUSTERED INDEX IX_Activity_Target
    ON #Activity(target_faculty, source_year, plan_fact)
    INCLUDE (teacher_id, activity_match_level, rec_number);

/*
Только нагрузка, адресованная выбранному факультету, может стать актуальной
рекомендацией. Подразделение преподавателя не ограничивается: внешний
преподаватель также является корректным плановым назначением.
*/
SELECT @main_rank = MIN(
    CASE
        WHEN activity.plan_fact = 1 THEN activity.activity_match_level
        ELSE 3 + activity.activity_match_level
    END
)
FROM #Activity AS activity
WHERE activity.source_year = @academic_year_start
  AND activity.target_faculty = @faculty_nfirm;

SET @main_source_code = CASE
    WHEN @main_rank BETWEEN 1 AND 3 THEN 'plan'
    WHEN @main_rank BETWEEN 4 AND 6 THEN 'fact'
    ELSE NULL
END;

SET @main_match_code = CASE
    WHEN @main_rank IN (1, 4) THEN 'exact'
    WHEN @main_rank IN (2, 5) THEN 'compatible'
    WHEN @main_rank IN (3, 6) THEN 'subject_any'
    ELSE NULL
END;

/* История загружается отдельно и только для факультета и прошлых лет. */
IF @include_history = 1
BEGIN
    SELECT @history_match_level = MIN(activity.activity_match_level)
    FROM #Activity AS activity
    WHERE activity.plan_fact = 2
      AND activity.target_faculty = @faculty_nfirm
      AND activity.source_year < @academic_year_start;
END;

SET @history_match_code = CASE @history_match_level
    WHEN 1 THEN 'exact'
    WHEN 2 THEN 'compatible'
    WHEN 3 THEN 'subject_any'
    ELSE NULL
END;

CREATE TABLE #MainActivity
(
    teacher_id int NOT NULL,
    source_year int NOT NULL,
    target_faculty int NULL,
    rec_number int NOT NULL,
    subject_id int NOT NULL,
    subject_owner_nfirm int NOT NULL,
    id_confirmed bit NOT NULL
);

IF @main_rank IS NOT NULL
BEGIN
    INSERT INTO #MainActivity
    SELECT
        activity.teacher_id,
        activity.source_year,
        activity.target_faculty,
        activity.rec_number,
        activity.subject_id,
        activity.subject_owner_nfirm,
        activity.id_confirmed
    FROM #Activity AS activity
    WHERE activity.source_year = @academic_year_start
      AND activity.target_faculty = @faculty_nfirm
      AND activity.plan_fact = CASE WHEN @main_rank <= 3 THEN 1 ELSE 2 END
      AND activity.activity_match_level = CASE WHEN @main_rank <= 3 THEN @main_rank ELSE @main_rank - 3 END;
END;

CREATE TABLE #HistoryActivity
(
    teacher_id int NOT NULL,
    source_year int NOT NULL,
    target_faculty int NULL,
    rec_number int NOT NULL,
    subject_id int NOT NULL,
    subject_owner_nfirm int NOT NULL,
    id_confirmed bit NOT NULL
);

IF @history_match_level IS NOT NULL
BEGIN
    INSERT INTO #HistoryActivity
    SELECT
        activity.teacher_id,
        activity.source_year,
        activity.target_faculty,
        activity.rec_number,
        activity.subject_id,
        activity.subject_owner_nfirm,
        activity.id_confirmed
    FROM #Activity AS activity
    WHERE activity.plan_fact = 2
      AND activity.target_faculty = @faculty_nfirm
      AND activity.activity_match_level = @history_match_level
      AND activity.source_year < @academic_year_start;
END;

CREATE TABLE #CandidateTeachers
(
    teacher_id int NOT NULL PRIMARY KEY
);

INSERT INTO #CandidateTeachers (teacher_id)
SELECT DISTINCT teacher_id FROM #MainActivity
UNION
SELECT DISTINCT teacher_id FROM #HistoryActivity;

CREATE TABLE #CurrentPosition
(
    teacher_id int NOT NULL PRIMARY KEY,
    department_id int NOT NULL,
    post_name nvarchar(500) NULL
);

;WITH RankedPosition AS
(
    SELECT
        position.Fk_Teacher,
        position.Dept_Num,
        LTRIM(RTRIM(post.Name_Post)) AS post_name,
        ROW_NUMBER() OVER
        (
            PARTITION BY position.Fk_Teacher
            ORDER BY
                CASE WHEN position.Dept_Num = @faculty_nfirm THEN 0 ELSE 1 END,
                ISNULL(position.Date_Post, CONVERT(datetime, '19000101', 112)) DESC,
                position.Fk_Post DESC,
                position.Rec_No DESC
        ) AS row_number
    FROM nagruzka.dbo.Teacher_Position AS position
    INNER JOIN #CandidateTeachers AS candidate
        ON candidate.teacher_id = position.Fk_Teacher
    LEFT JOIN nagruzka.dbo.Post AS post
        ON post.Prk_Post = position.Fk_Post
    WHERE ISNULL(position.Is_Current, 0) = 1
)
INSERT INTO #CurrentPosition (teacher_id, department_id, post_name)
SELECT Fk_Teacher, Dept_Num, post_name
FROM RankedPosition
WHERE row_number = 1;

/* Актуальные назначения: один преподаватель — одна строка. */
;WITH RankedMain AS
(
    SELECT
        activity.*,
        ROW_NUMBER() OVER
        (
            PARTITION BY activity.teacher_id
            ORDER BY activity.id_confirmed DESC, activity.rec_number DESC
        ) AS row_number
    FROM #MainActivity AS activity
),
MainStats AS
(
    SELECT
        teacher_id,
        MIN(source_year) AS first_year,
        MAX(source_year) AS last_year,
        COUNT(DISTINCT source_year) AS count_years
    FROM #MainActivity
    GROUP BY teacher_id
)
SELECT
    teacher.Prk_Teacher AS teacher_id,
    teacher.Prk_Teacher AS prepod_id,
    teacher.Last_Name,
    teacher.First_Name,
    teacher.Second_Name,
    stats.first_year AS First_Year,
    stats.last_year AS Last_Year,
    CONCAT(stats.first_year, N'/', stats.first_year + 1) AS First_Academic_Year,
    CONCAT(stats.last_year, N'/', stats.last_year + 1) AS Last_Academic_Year,
    stats.count_years AS Count_Years,
    position.post_name AS Post_Name,
    position.department_id AS Current_Faculty_Id,
    COALESCE(LTRIM(RTRIM(firm.Firm_Name)), LTRIM(RTRIM(department.Dept_Name))) AS Current_Faculty_Name,
    chosen.source_year AS Last_Subject_Faculty_Year,
    chosen.target_faculty AS Last_Subject_Faculty_Id,
    COALESCE(LTRIM(RTRIM(target_firm.Firm_Name)), LTRIM(RTRIM(target_department.Dept_Name))) AS Last_Subject_Faculty_Name,
    @main_source_code AS Load_Source_Code,
    @main_match_code AS Activity_Match_Code,
    chosen.source_year AS Source_Year,
    chosen.subject_id AS Subject_Id,
    chosen.subject_owner_nfirm AS Subject_Owner_NFirm,
    chosen.id_confirmed AS Id_Confirmed
FROM RankedMain AS chosen
INNER JOIN MainStats AS stats ON stats.teacher_id = chosen.teacher_id
INNER JOIN #CurrentPosition AS position ON position.teacher_id = chosen.teacher_id
INNER JOIN nagruzka.dbo.Teacher AS teacher ON teacher.Prk_Teacher = chosen.teacher_id
LEFT JOIN nagruzka.dbo.Department AS department ON department.Dept_Num = position.department_id
LEFT JOIN NewStud.dbo.Firm AS firm ON firm.NFirm = position.department_id
LEFT JOIN nagruzka.dbo.Department AS target_department ON target_department.Dept_Num = chosen.target_faculty
LEFT JOIN NewStud.dbo.Firm AS target_firm ON target_firm.NFirm = chosen.target_faculty
WHERE chosen.row_number = 1
ORDER BY teacher.Last_Name, teacher.First_Name, teacher.Second_Name;

/* История: отдельный recordset, не участвующий в выборе основной рекомендации. */
;WITH RankedHistory AS
(
    SELECT
        activity.*,
        ROW_NUMBER() OVER
        (
            PARTITION BY activity.teacher_id
            ORDER BY activity.source_year DESC, activity.id_confirmed DESC, activity.rec_number DESC
        ) AS row_number
    FROM #HistoryActivity AS activity
),
HistoryStats AS
(
    SELECT
        teacher_id,
        MIN(source_year) AS first_year,
        MAX(source_year) AS last_year,
        COUNT(DISTINCT source_year) AS count_years
    FROM #HistoryActivity
    GROUP BY teacher_id
)
SELECT
    teacher.Prk_Teacher AS teacher_id,
    teacher.Prk_Teacher AS prepod_id,
    teacher.Last_Name,
    teacher.First_Name,
    teacher.Second_Name,
    stats.first_year AS First_Year,
    stats.last_year AS Last_Year,
    CONCAT(stats.first_year, N'/', stats.first_year + 1) AS First_Academic_Year,
    CONCAT(stats.last_year, N'/', stats.last_year + 1) AS Last_Academic_Year,
    stats.count_years AS Count_Years,
    position.post_name AS Post_Name,
    position.department_id AS Current_Faculty_Id,
    COALESCE(LTRIM(RTRIM(firm.Firm_Name)), LTRIM(RTRIM(department.Dept_Name))) AS Current_Faculty_Name,
    chosen.source_year AS Last_Subject_Faculty_Year,
    chosen.target_faculty AS Last_Subject_Faculty_Id,
    COALESCE(LTRIM(RTRIM(target_firm.Firm_Name)), LTRIM(RTRIM(target_department.Dept_Name))) AS Last_Subject_Faculty_Name,
    'fact' AS Load_Source_Code,
    @history_match_code AS Activity_Match_Code,
    chosen.source_year AS Source_Year,
    chosen.subject_id AS Subject_Id,
    chosen.subject_owner_nfirm AS Subject_Owner_NFirm,
    chosen.id_confirmed AS Id_Confirmed
FROM RankedHistory AS chosen
INNER JOIN HistoryStats AS stats ON stats.teacher_id = chosen.teacher_id
INNER JOIN #CurrentPosition AS position ON position.teacher_id = chosen.teacher_id
INNER JOIN nagruzka.dbo.Teacher AS teacher ON teacher.Prk_Teacher = chosen.teacher_id
LEFT JOIN nagruzka.dbo.Department AS department ON department.Dept_Num = position.department_id
LEFT JOIN NewStud.dbo.Firm AS firm ON firm.NFirm = position.department_id
LEFT JOIN nagruzka.dbo.Department AS target_department ON target_department.Dept_Num = chosen.target_faculty
LEFT JOIN NewStud.dbo.Firm AS target_firm ON target_firm.NFirm = chosen.target_faculty
WHERE chosen.row_number = 1
ORDER BY stats.last_year DESC, stats.count_years DESC, teacher.Last_Name, teacher.First_Name, teacher.Second_Name;

SELECT
    CASE
         WHEN @nagruzka_subject_id IS NOT NULL THEN 'semantic_bge'
         WHEN EXISTS (SELECT 1 FROM #SubjectCandidates WHERE id_confirmed = 1) THEN 'subject_new_confirmed'
         ELSE 'normalized_name'
    END AS Subject_Match_Method,
    @main_source_code AS Load_Source_Code,
    @main_match_code AS Activity_Match_Code,
    @academic_year_start AS Source_Year,
    @history_match_code AS History_Activity_Match_Code;
