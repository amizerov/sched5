/*
Parameters:
  @faculty_nfirm            int            -- факультет, для которого подбирается преподаватель
  @subject_name             nvarchar(200)  -- название для отображения и резервного сопоставления
  @newstud_subject_id       int/null       -- Subject_Name.PrK_Subject_Name в NewStud
  @newstud_subject_nfirm    int/null       -- Subject_Name.NFirm; необязателен при уникальном ID
  @class_type_id            int/null       -- тип занятия msu_sched: 1 лекция, 2 семинар, 3 лабораторная, 4 практика, 5 зачёт/экзамен
  @years_back               int            -- глубина истории нагрузки
  @teacher_scope            tinyint        -- 1: работает на факультете
                                           -- 2: работает вне факультета, но вёл предмет на нём
                                           -- 3: работает вне факультета и вёл предмет только в других местах

Returns:
  prepod_id, Last_Name, First_Name, Second_Name,
  First_Year, Last_Year, First_Academic_Year, Last_Academic_Year,
  Count_Years, Post_Name,
  Current_Faculty_Id, Current_Faculty_Name,
  Last_Subject_Faculty_Year, Last_Subject_Faculty_Id,
  Last_Subject_Faculty_Name

NewStud и nagruzka используются только для чтения.
*/

/* Значения для ручного запуска файла в SSMS. */
DECLARE @faculty_nfirm int = 5;
DECLARE @subject_name nvarchar(200) = N'Физиология растений';
DECLARE @newstud_subject_id int = 833;
DECLARE @newstud_subject_nfirm int = 99;
DECLARE @class_type_id int = 3; -- Лабораторная работа
DECLARE @years_back int = 10;
DECLARE @teacher_scope tinyint = 1;

-- APP_QUERY_BEGIN

SET NOCOUNT ON;

IF @faculty_nfirm IS NULL OR @faculty_nfirm <= 0
    THROW 50001, N'fetch_teachers_for_discipline: некорректный @faculty_nfirm.', 1;

IF @years_back IS NULL OR @years_back < 0
    THROW 50002, N'fetch_teachers_for_discipline: @years_back не может быть отрицательным.', 1;

IF @teacher_scope NOT IN (1, 2, 3)
    THROW 50003, N'fetch_teachers_for_discipline: @teacher_scope должен быть равен 1, 2 или 3.', 1;

IF @class_type_id IS NOT NULL AND @class_type_id NOT IN (1, 2, 3, 4, 5)
    THROW 50009, N'fetch_teachers_for_discipline: неизвестный @class_type_id.', 1;

IF @newstud_subject_id IS NULL
   AND NULLIF(LTRIM(RTRIM(@subject_name)), N'') IS NULL
    THROW 50004, N'fetch_teachers_for_discipline: передайте ID или название дисциплины.', 1;

DECLARE
    @min_year                 int = YEAR(GETDATE()) - @years_back,
    @source_subject_name      nvarchar(200),
    @source_subject_nfirm     int,
    @source_subject_count     int = 0,
    @normalized_subject_name  nvarchar(200),
    @best_priority            int,
    @best_candidate_count     int,
    @subject_match_method     varchar(40),
    @activity_match_level     tinyint,
    @activity_match_code      varchar(30);

IF @newstud_subject_id IS NOT NULL
BEGIN
    SELECT
        @source_subject_count = COUNT(*),
        @source_subject_name = MAX(LTRIM(RTRIM(subject_name.Full_Subject_Name))),
        @source_subject_nfirm = MAX(subject_name.Nfirm)
    FROM NewStud.dbo.Subject_Name AS subject_name
    WHERE subject_name.PrK_Subject_Name = @newstud_subject_id
      AND (
            @newstud_subject_nfirm IS NULL
            OR subject_name.Nfirm = @newstud_subject_nfirm
          );

    IF @source_subject_count = 0
        THROW 50005, N'fetch_teachers_for_discipline: дисциплина NewStud не найдена.', 1;

    IF @source_subject_count > 1
        THROW 50006, N'fetch_teachers_for_discipline: ID неоднозначен; передайте NFirm дисциплины.', 1;
END
ELSE
BEGIN
    SET @source_subject_name = LTRIM(RTRIM(@subject_name));
END;

SET @normalized_subject_name = LOWER(
    REPLACE(
        REPLACE(
            REPLACE(
                REPLACE(@source_subject_name, NCHAR(160), N' '),
                N'  ', N' '
            ),
            N'  ', N' '
        ),
        N'ё', N'е'
    )
);

CREATE TABLE #subject_candidates
(
    nagruzka_subject_id       int         NOT NULL,
    nagruzka_subject_nfirm    int         NOT NULL,
    match_priority            int         NOT NULL,
    match_method              varchar(40) NOT NULL,
    PRIMARY KEY (nagruzka_subject_id, nagruzka_subject_nfirm)
);

/* Основной путь: точный переход ID NewStud -> Subject_New -> ID nagruzka. */
IF @newstud_subject_id IS NOT NULL
BEGIN
    INSERT INTO #subject_candidates
    (
        nagruzka_subject_id,
        nagruzka_subject_nfirm,
        match_priority,
        match_method
    )
    SELECT DISTINCT
        subject_map.PrkSubject,
        subject_map.NFirm,
        1,
        'subject_new_id'
    FROM NewStud.dbo.Subject_New AS subject_map
    INNER JOIN NewStud.dbo.Subject_Name AS current_subject
        ON current_subject.PrK_Subject_Name = subject_map.Prk_Subject_NEW
       AND current_subject.Nfirm = subject_map.NFirm
    INNER JOIN nagruzka.dbo.Subject_Name AS old_subject
        ON old_subject.Prk_Subject_Id = subject_map.PrkSubject
       AND old_subject.NFirm = subject_map.NFirm
    WHERE current_subject.PrK_Subject_Name = @newstud_subject_id
      AND current_subject.Nfirm = @source_subject_nfirm;
END;

/* Совместимость с экранами, на которых пока доступно только название. */
IF @newstud_subject_id IS NULL
BEGIN
    INSERT INTO #subject_candidates
    (
        nagruzka_subject_id,
        nagruzka_subject_nfirm,
        match_priority,
        match_method
    )
    SELECT DISTINCT
        subject_map.PrkSubject,
        subject_map.NFirm,
        CASE WHEN current_subject.Nfirm = @faculty_nfirm THEN 10 ELSE 20 END,
        CASE WHEN current_subject.Nfirm = @faculty_nfirm
             THEN 'subject_new_name_owner'
             ELSE 'subject_new_name_unique'
        END
    FROM NewStud.dbo.Subject_Name AS current_subject
    INNER JOIN NewStud.dbo.Subject_New AS subject_map
        ON subject_map.Prk_Subject_NEW = current_subject.PrK_Subject_Name
       AND subject_map.NFirm = current_subject.Nfirm
    INNER JOIN nagruzka.dbo.Subject_Name AS old_subject
        ON old_subject.Prk_Subject_Id = subject_map.PrkSubject
       AND old_subject.NFirm = subject_map.NFirm
    WHERE LOWER(
              REPLACE(
                  REPLACE(
                      REPLACE(
                          REPLACE(LTRIM(RTRIM(current_subject.Full_Subject_Name)), NCHAR(160), N' '),
                          N'  ', N' '
                      ),
                      N'  ', N' '
                  ),
                  N'ё', N'е'
              )
          ) COLLATE DATABASE_DEFAULT = @normalized_subject_name;
END;

/*
Резервный поиск по названию выполняется только при отсутствии Subject_New.
Пунктуация намеренно сохраняется, чтобы не объединять разные дисциплины.
*/
IF NOT EXISTS (SELECT 1 FROM #subject_candidates)
BEGIN
    INSERT INTO #subject_candidates
    (
        nagruzka_subject_id,
        nagruzka_subject_nfirm,
        match_priority,
        match_method
    )
    SELECT DISTINCT
        old_subject.Prk_Subject_Id,
        old_subject.NFirm,
        CASE
            WHEN @source_subject_nfirm IS NOT NULL
             AND old_subject.NFirm = @source_subject_nfirm THEN 30
            WHEN old_subject.NFirm = @faculty_nfirm THEN 40
            ELSE 50
        END,
        CASE
            WHEN @source_subject_nfirm IS NOT NULL
             AND old_subject.NFirm = @source_subject_nfirm THEN 'normalized_name_source_owner'
            WHEN old_subject.NFirm = @faculty_nfirm THEN 'normalized_name_faculty'
            ELSE 'normalized_name_unique'
        END
    FROM nagruzka.dbo.Subject_Name AS old_subject
    WHERE LOWER(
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
          ) COLLATE DATABASE_DEFAULT = @normalized_subject_name;
END;

SELECT @best_priority = MIN(candidate.match_priority)
FROM #subject_candidates AS candidate;

IF @best_priority IS NULL
    THROW 50007, N'fetch_teachers_for_discipline: соответствие в nagruzka не найдено.', 1;

SELECT @best_candidate_count = COUNT(*)
FROM #subject_candidates AS candidate
WHERE candidate.match_priority = @best_priority;

IF @best_candidate_count > 1 AND @best_priority = 1
    THROW 50010, N'fetch_teachers_for_discipline: точный ID NewStud связан с несколькими дисциплинами nagruzka.', 1;

IF @best_candidate_count > 1
    THROW 50008, N'fetch_teachers_for_discipline: название неоднозначно; требуется точный ID NewStud.', 1;

CREATE TABLE #resolved_subject
(
    nagruzka_subject_id       int         NOT NULL,
    nagruzka_subject_nfirm    int         NOT NULL,
    match_method              varchar(40) NOT NULL,
    PRIMARY KEY (nagruzka_subject_id, nagruzka_subject_nfirm)
);

INSERT INTO #resolved_subject
(
    nagruzka_subject_id,
    nagruzka_subject_nfirm,
    match_method
)
SELECT
    candidate.nagruzka_subject_id,
    candidate.nagruzka_subject_nfirm,
    candidate.match_method
FROM #subject_candidates AS candidate
WHERE candidate.match_priority = @best_priority;

SELECT @subject_match_method = resolved_subject.match_method
FROM #resolved_subject AS resolved_subject;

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

/*
Лабораторные занятия в старой нагрузке некоторых факультетов записывались
как практические занятия. Это совместимость исторических данных, а не
автоматическое изменение типа занятия создаваемой серии.
*/
IF @class_type_id = 3
BEGIN
    INSERT INTO @CompatibleActivityTypes (activity_type_id)
    VALUES (9), (11);
END;

/*
История выбранной дисциплины материализуется один раз.

Раньше SubjectActivity был обычным CTE над Teacher_Activity. В SQL Server CTE
не является временной таблицей: каждое обращение из TeacherStats,
LastSubjectFaculty и проверок scope=2/3 могло снова читать Teacher_Activity.
На многомиллионной исторической таблице это приводило к ETIMEOUT.
*/
CREATE TABLE #SubjectActivityAll
(
    Fk_Teacher          int NOT NULL,
    Provider_Dept_Num   int NOT NULL,
    Target_Dept_Num     int NULL,
    Rec_Number          int NOT NULL,
    Start_Year          int NOT NULL,
    Fk_Activity_Type    int NOT NULL
);

INSERT INTO #SubjectActivityAll
(
    Fk_Teacher,
    Provider_Dept_Num,
    Target_Dept_Num,
    Rec_Number,
    Start_Year,
    Fk_Activity_Type
)
SELECT
    activity.Fk_Teacher,
    activity.Dept_Num,
    activity.Target_Dept_Num,
    activity.Rec_Number,
    educ_year.Start_Year,
    activity.Fk_Activity_Type
FROM nagruzka.dbo.Teacher_Activity AS activity
INNER JOIN #resolved_subject AS resolved_subject
    ON resolved_subject.nagruzka_subject_id = activity.Fk_Subject_Id
   AND resolved_subject.nagruzka_subject_nfirm = activity.NFirm
INNER JOIN nagruzka.dbo.Educ_Year AS educ_year
    ON educ_year.Prk_Educ_Year = activity.Fk_Educ_Year
WHERE educ_year.Start_Year >= @min_year
  AND activity.Plan_Fact = 2;

CREATE CLUSTERED INDEX IX_SubjectActivityAll_Teacher
    ON #SubjectActivityAll(Fk_Teacher, Start_Year DESC, Rec_Number DESC);

CREATE NONCLUSTERED INDEX IX_SubjectActivityAll_Type
    ON #SubjectActivityAll(Fk_Activity_Type, Fk_Teacher)
    INCLUDE (Target_Dept_Num, Start_Year);

CREATE NONCLUSTERED INDEX IX_SubjectActivityAll_TargetTeacher
    ON #SubjectActivityAll(Target_Dept_Num, Fk_Teacher)
    INCLUDE (Start_Year, Rec_Number, Provider_Dept_Num);

IF @class_type_id IS NULL
BEGIN
    SET @activity_match_level = 3;
    SET @activity_match_code = 'subject_any';
END
ELSE IF EXISTS
(
    SELECT 1
    FROM #SubjectActivityAll AS activity
    INNER JOIN @ExactActivityTypes AS exact_type
        ON exact_type.activity_type_id = activity.Fk_Activity_Type
)
BEGIN
    SET @activity_match_level = 1;
    SET @activity_match_code = 'exact';
END
ELSE IF EXISTS
(
    SELECT 1
    FROM #SubjectActivityAll AS activity
    INNER JOIN @CompatibleActivityTypes AS compatible_type
        ON compatible_type.activity_type_id = activity.Fk_Activity_Type
)
BEGIN
    SET @activity_match_level = 2;
    SET @activity_match_code = 'compatible';
END
ELSE
BEGIN
    SET @activity_match_level = 3;
    SET @activity_match_code = 'subject_any';
END;

/*
Типы занятий msu_sched и виды учебной работы nagruzka имеют разные ID.
Карта основана на справочнике nagruzka.dbo.Activity_Type. Для комбинированного
типа "Зачёт/Экзамен" учитываются все формы зачёта и экзамена.
*/
CREATE TABLE #SubjectActivity
(
    Fk_Teacher          int NOT NULL,
    Provider_Dept_Num   int NOT NULL,
    Target_Dept_Num     int NULL,
    Rec_Number          int NOT NULL,
    Start_Year          int NOT NULL
);

INSERT INTO #SubjectActivity
(
    Fk_Teacher,
    Provider_Dept_Num,
    Target_Dept_Num,
    Rec_Number,
    Start_Year
)
SELECT
    activity.Fk_Teacher,
    activity.Provider_Dept_Num,
    activity.Target_Dept_Num,
    activity.Rec_Number,
    activity.Start_Year
FROM #SubjectActivityAll AS activity
WHERE @activity_match_level = 3
   OR (
        @activity_match_level = 1
        AND EXISTS
        (
            SELECT 1
            FROM @ExactActivityTypes AS exact_type
            WHERE exact_type.activity_type_id = activity.Fk_Activity_Type
        )
      )
   OR (
        @activity_match_level = 2
        AND EXISTS
        (
            SELECT 1
            FROM @CompatibleActivityTypes AS compatible_type
            WHERE compatible_type.activity_type_id = activity.Fk_Activity_Type
        )
      );

CREATE CLUSTERED INDEX IX_SubjectActivity_Teacher
    ON #SubjectActivity(Fk_Teacher, Start_Year DESC, Rec_Number DESC);

CREATE NONCLUSTERED INDEX IX_SubjectActivity_TargetTeacher
    ON #SubjectActivity(Target_Dept_Num, Fk_Teacher)
    INCLUDE (Start_Year, Rec_Number, Provider_Dept_Num);

/*
Область списка определяется до статистики и кадровых соединений.
Это не только уменьшает объём работы, но и не заставляет SQL Server строить
один универсальный план для трёх существенно разных условий.
*/
CREATE TABLE #CandidateTeachers
(
    Fk_Teacher int NOT NULL PRIMARY KEY
);

IF @teacher_scope = 1
BEGIN
    INSERT INTO #CandidateTeachers (Fk_Teacher)
    SELECT DISTINCT
        activity.Fk_Teacher
    FROM #SubjectActivity AS activity
    WHERE EXISTS
    (
        SELECT 1
        FROM nagruzka.dbo.Teacher_Position AS position
        WHERE position.Fk_Teacher = activity.Fk_Teacher
          AND ISNULL(position.Is_Current, 0) = 1
          AND position.Dept_Num = @faculty_nfirm
    );
END
ELSE IF @teacher_scope = 2
BEGIN
    INSERT INTO #CandidateTeachers (Fk_Teacher)
    SELECT DISTINCT
        activity.Fk_Teacher
    FROM #SubjectActivity AS activity
    WHERE activity.Target_Dept_Num = @faculty_nfirm
      AND EXISTS
      (
          SELECT 1
          FROM nagruzka.dbo.Teacher_Position AS position
          WHERE position.Fk_Teacher = activity.Fk_Teacher
            AND ISNULL(position.Is_Current, 0) = 1
            AND position.Dept_Num <> @faculty_nfirm
      );
END
ELSE
BEGIN
    INSERT INTO #CandidateTeachers (Fk_Teacher)
    SELECT DISTINCT
        activity.Fk_Teacher
    FROM #SubjectActivity AS activity
    WHERE NOT EXISTS
    (
        SELECT 1
        FROM #SubjectActivity AS activity_on_faculty
        WHERE activity_on_faculty.Fk_Teacher = activity.Fk_Teacher
          AND activity_on_faculty.Target_Dept_Num = @faculty_nfirm
    )
      AND EXISTS
      (
          SELECT 1
          FROM nagruzka.dbo.Teacher_Position AS position
          WHERE position.Fk_Teacher = activity.Fk_Teacher
            AND ISNULL(position.Is_Current, 0) = 1
            AND position.Dept_Num <> @faculty_nfirm
      );
END;

CREATE TABLE #CurrentPosition
(
    Fk_Teacher int NOT NULL PRIMARY KEY,
    Dept_Num   int NOT NULL,
    Post_Name  nvarchar(500) NULL
);

IF @teacher_scope = 1
BEGIN
    ;WITH RankedPosition AS
    (
        SELECT
            position.Fk_Teacher,
            position.Dept_Num,
            LTRIM(RTRIM(post.Name_Post)) AS Post_Name,
            ROW_NUMBER() OVER
            (
                PARTITION BY position.Fk_Teacher
                ORDER BY
                    ISNULL(position.Date_Post, CONVERT(datetime, '19000101', 112)) DESC,
                    position.Fk_Post DESC,
                    position.Dept_Num DESC,
                    position.Rec_No DESC
            ) AS row_number
        FROM nagruzka.dbo.Teacher_Position AS position
        INNER JOIN #CandidateTeachers AS candidate_teacher
            ON candidate_teacher.Fk_Teacher = position.Fk_Teacher
        INNER JOIN nagruzka.dbo.Post AS post
            ON post.Prk_Post = position.Fk_Post
        WHERE ISNULL(position.Is_Current, 0) = 1
          AND position.Dept_Num = @faculty_nfirm
    )
    INSERT INTO #CurrentPosition (Fk_Teacher, Dept_Num, Post_Name)
    SELECT Fk_Teacher, Dept_Num, Post_Name
    FROM RankedPosition
    WHERE row_number = 1;
END
ELSE
BEGIN
    ;WITH RankedPosition AS
    (
        SELECT
            position.Fk_Teacher,
            position.Dept_Num,
            LTRIM(RTRIM(post.Name_Post)) AS Post_Name,
            ROW_NUMBER() OVER
            (
                PARTITION BY position.Fk_Teacher
                ORDER BY
                    ISNULL(position.Date_Post, CONVERT(datetime, '19000101', 112)) DESC,
                    position.Fk_Post DESC,
                    position.Dept_Num DESC,
                    position.Rec_No DESC
            ) AS row_number
        FROM nagruzka.dbo.Teacher_Position AS position
        INNER JOIN #CandidateTeachers AS candidate_teacher
            ON candidate_teacher.Fk_Teacher = position.Fk_Teacher
        INNER JOIN nagruzka.dbo.Post AS post
            ON post.Prk_Post = position.Fk_Post
        WHERE ISNULL(position.Is_Current, 0) = 1
          AND position.Dept_Num <> @faculty_nfirm
    )
    INSERT INTO #CurrentPosition (Fk_Teacher, Dept_Num, Post_Name)
    SELECT Fk_Teacher, Dept_Num, Post_Name
    FROM RankedPosition
    WHERE row_number = 1;
END;

;WITH
TeacherStats AS
(
    SELECT
        activity.Fk_Teacher,
        MIN(activity.Start_Year) AS First_Year,
        MAX(activity.Start_Year) AS Last_Year,
        CONCAT(MIN(activity.Start_Year), N'/', MIN(activity.Start_Year) + 1) AS First_Academic_Year,
        CONCAT(MAX(activity.Start_Year), N'/', MAX(activity.Start_Year) + 1) AS Last_Academic_Year,
        COUNT(DISTINCT activity.Start_Year) AS Count_Years
    FROM #SubjectActivity AS activity
    INNER JOIN #CandidateTeachers AS candidate_teacher
        ON candidate_teacher.Fk_Teacher = activity.Fk_Teacher
    GROUP BY activity.Fk_Teacher
),
CurrentFaculty AS
(
    SELECT
        position.Fk_Teacher,
        position.Dept_Num AS Current_Faculty_Id,
        COALESCE(
            LTRIM(RTRIM(firm.Firm_Name)),
            LTRIM(RTRIM(department.Dept_Name))
        ) AS Current_Faculty_Name
    FROM #CurrentPosition AS position
    LEFT JOIN nagruzka.dbo.Department AS department
        ON department.Dept_Num = position.Dept_Num
    LEFT JOIN NewStud.dbo.Firm AS firm
        ON firm.NFirm = position.Dept_Num
),
LastSubjectFacultyCandidates AS
(
    SELECT
        activity.Fk_Teacher,
        activity.Start_Year,
        activity.Target_Dept_Num,
        ROW_NUMBER() OVER
        (
            PARTITION BY activity.Fk_Teacher
            ORDER BY
                activity.Start_Year DESC,
                activity.Rec_Number DESC
        ) AS row_number
    FROM #SubjectActivity AS activity
    INNER JOIN #CandidateTeachers AS candidate_teacher
        ON candidate_teacher.Fk_Teacher = activity.Fk_Teacher
),
LastSubjectFaculty AS
(
    SELECT
        candidate.Fk_Teacher,
        candidate.Start_Year AS Last_Subject_Faculty_Year,
        candidate.Target_Dept_Num AS Last_Subject_Faculty_Id,
        COALESCE(
            LTRIM(RTRIM(firm.Firm_Name)),
            LTRIM(RTRIM(department.Dept_Name))
        ) AS Last_Subject_Faculty_Name
    FROM LastSubjectFacultyCandidates AS candidate
    LEFT JOIN nagruzka.dbo.Department AS department
        ON department.Dept_Num = candidate.Target_Dept_Num
    LEFT JOIN NewStud.dbo.Firm AS firm
        ON firm.NFirm = candidate.Target_Dept_Num
    WHERE candidate.row_number = 1
)
SELECT
    teacher.Prk_Teacher AS prepod_id,
    teacher.Last_Name,
    teacher.First_Name,
    teacher.Second_Name,
    stats.First_Year,
    stats.Last_Year,
    stats.First_Academic_Year,
    stats.Last_Academic_Year,
    stats.Count_Years,
    position.Post_Name,
    faculty.Current_Faculty_Id,
    faculty.Current_Faculty_Name,
    last_faculty.Last_Subject_Faculty_Year,
    last_faculty.Last_Subject_Faculty_Id,
    last_faculty.Last_Subject_Faculty_Name,
    @subject_match_method AS Subject_Match_Method,
    @activity_match_level AS Activity_Match_Level,
    @activity_match_code AS Activity_Match_Code
FROM TeacherStats AS stats
INNER JOIN #CurrentPosition AS position
    ON position.Fk_Teacher = stats.Fk_Teacher
INNER JOIN nagruzka.dbo.Teacher AS teacher
    ON teacher.Prk_Teacher = stats.Fk_Teacher
   AND teacher.Dept_Num = position.Dept_Num
LEFT JOIN CurrentFaculty AS faculty
    ON faculty.Fk_Teacher = stats.Fk_Teacher
LEFT JOIN LastSubjectFaculty AS last_faculty
    ON last_faculty.Fk_Teacher = stats.Fk_Teacher
ORDER BY
    stats.Last_Year DESC,
    stats.Count_Years DESC,
    teacher.Last_Name,
    teacher.First_Name,
    teacher.Second_Name;

SELECT
    @subject_match_method AS Subject_Match_Method,
    @activity_match_level AS Activity_Match_Level,
    @activity_match_code AS Activity_Match_Code;
