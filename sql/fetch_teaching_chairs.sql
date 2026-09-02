/*
Кафедры, читающие дисциплину в контексте редактора серии.

@subject_ids_xml содержит уже сопоставленные PrepodPicker пары дисциплины
nagruzka (Subject_Name.Prk_Subject_Id + NFirm). Этот запрос не выполняет
самостоятельный поиск дисциплины по названию.
*/

DECLARE @faculty_nfirm int = 5;
DECLARE @academic_year_start int = 2025;
DECLARE @subject_ids_xml nvarchar(max) = N'<subjects><subject id="22022" nfirm="5" /></subjects>';

-- APP_QUERY_BEGIN

SET NOCOUNT ON;

IF @faculty_nfirm IS NULL OR @faculty_nfirm <= 0
    THROW 50001, N'fetch_teaching_chairs: некорректный @faculty_nfirm.', 1;

IF @academic_year_start IS NULL OR @academic_year_start < 1900
    THROW 50011, N'fetch_teaching_chairs: некорректный @academic_year_start.', 1;

DECLARE @subject_document xml = CONVERT(xml, @subject_ids_xml);

CREATE TABLE #ResolvedSubject
(
    subject_id int NOT NULL,
    subject_nfirm int NOT NULL,
    PRIMARY KEY (subject_id, subject_nfirm)
);

INSERT INTO #ResolvedSubject (subject_id, subject_nfirm)
SELECT DISTINCT
    subject_node.node.value('@id', 'int'),
    subject_node.node.value('@nfirm', 'int')
FROM @subject_document.nodes('/subjects/subject') AS subject_node(node)
WHERE subject_node.node.value('@id', 'int') > 0
  AND subject_node.node.value('@nfirm', 'int') > 0;

CREATE TABLE #TeachingChair
(
    chair_name nvarchar(400) NOT NULL,
    faculty_id int NOT NULL,
    faculty_name nvarchar(500) NULL,
    source_code varchar(10) NOT NULL,
    teaching_count int NOT NULL,
    PRIMARY KEY (chair_name, faculty_id)
);

CREATE TABLE #RelevantEducYear
(
    educ_year_id int NOT NULL PRIMARY KEY
);

INSERT INTO #RelevantEducYear (educ_year_id)
SELECT educ_year.Prk_Educ_Year
FROM nagruzka.dbo.Educ_Year AS educ_year
WHERE educ_year.Start_Year = @academic_year_start;

INSERT INTO #TeachingChair (chair_name, faculty_id, faculty_name, source_code, teaching_count)
SELECT
    LTRIM(RTRIM(CONVERT(nvarchar(400), chair.Name_Chair))),
    activity.Dept_Num,
    CAST(NULL AS nvarchar(500)),
    'plan',
    COUNT(*)
FROM #ResolvedSubject AS subject
CROSS JOIN #RelevantEducYear AS educ_year
INNER JOIN nagruzka.dbo.Teacher_Activity AS activity
    ON activity.Fk_Subject_Id = subject.subject_id
   AND activity.NFirm = subject.subject_nfirm
   AND activity.Fk_Educ_Year = educ_year.educ_year_id
INNER JOIN nagruzka.dbo.Chair AS chair
    ON chair.Dept_Num = activity.Dept_Num
   AND chair.Prk_Chair_Id = activity.Chair_id
WHERE activity.Plan_Fact = 1
  AND activity.Target_Dept_Num = @faculty_nfirm
  AND NULLIF(LTRIM(RTRIM(CONVERT(nvarchar(400), chair.Name_Chair))), N'') IS NOT NULL
GROUP BY
    LTRIM(RTRIM(CONVERT(nvarchar(400), chair.Name_Chair))),
    activity.Dept_Num
OPTION (FORCE ORDER, LOOP JOIN, RECOMPILE);

IF NOT EXISTS (SELECT 1 FROM #TeachingChair)
BEGIN
    TRUNCATE TABLE #RelevantEducYear;

    INSERT INTO #RelevantEducYear (educ_year_id)
    SELECT educ_year.Prk_Educ_Year
    FROM nagruzka.dbo.Educ_Year AS educ_year
    WHERE educ_year.Start_Year < @academic_year_start;

    INSERT INTO #TeachingChair (chair_name, faculty_id, faculty_name, source_code, teaching_count)
    SELECT
        LTRIM(RTRIM(CONVERT(nvarchar(400), chair.Name_Chair))),
        activity.Dept_Num,
        CAST(NULL AS nvarchar(500)),
        'history',
        COUNT(*)
    FROM #ResolvedSubject AS subject
    CROSS JOIN #RelevantEducYear AS educ_year
    INNER JOIN nagruzka.dbo.Teacher_Activity AS activity
        ON activity.Fk_Subject_Id = subject.subject_id
       AND activity.NFirm = subject.subject_nfirm
       AND activity.Fk_Educ_Year = educ_year.educ_year_id
    INNER JOIN nagruzka.dbo.Chair AS chair
        ON chair.Dept_Num = activity.Dept_Num
       AND chair.Prk_Chair_Id = activity.Chair_id
    WHERE activity.Plan_Fact = 2
      AND activity.Target_Dept_Num = @faculty_nfirm
      AND NULLIF(LTRIM(RTRIM(CONVERT(nvarchar(400), chair.Name_Chair))), N'') IS NOT NULL
    GROUP BY
        LTRIM(RTRIM(CONVERT(nvarchar(400), chair.Name_Chair))),
        activity.Dept_Num
    OPTION (FORCE ORDER, LOOP JOIN, RECOMPILE);
END;

UPDATE teaching_chair
SET faculty_name = COALESCE(
    LTRIM(RTRIM(firm.Firm_Name)),
    LTRIM(RTRIM(department.Dept_Name))
)
FROM #TeachingChair AS teaching_chair
LEFT JOIN NewStud.dbo.Firm AS firm
    ON firm.NFirm = teaching_chair.faculty_id
LEFT JOIN nagruzka.dbo.Department AS department
    ON department.Dept_Num = teaching_chair.faculty_id;

SELECT
    chair_name AS Chair_Name,
    faculty_id AS Faculty_Id,
    faculty_name AS Faculty_Name,
    source_code AS Source_Code,
    teaching_count AS Teaching_Count
FROM #TeachingChair
ORDER BY teaching_count DESC, chair_name, faculty_name;
