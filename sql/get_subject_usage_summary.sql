SET NOCOUNT ON;

CREATE TABLE #subject_usage_pairs
(
    subject_id int NOT NULL,
    nfirm int NOT NULL,
    PRIMARY KEY CLUSTERED (subject_id, nfirm)
);

INSERT INTO #subject_usage_pairs (subject_id, nfirm)
SELECT DISTINCT
    pair.node.value('@subjectId[1]', 'int') AS subject_id,
    pair.node.value('@nfirm[1]', 'int') AS nfirm
FROM
(
    SELECT TRY_CONVERT(xml, COALESCE(NULLIF(@pairs_xml, N''), N'<pairs />')) AS document_xml
) AS pairs_document
CROSS APPLY pairs_document.document_xml.nodes('/pairs/pair') AS pair(node)
WHERE pair.node.value('@subjectId[1]', 'int') > 0
  AND pair.node.value('@nfirm[1]', 'int') > 0;

IF @subject_id IS NOT NULL
   AND @nfirm IS NOT NULL
   AND @subject_id > 0
   AND @nfirm > 0
   AND NOT EXISTS
   (
       SELECT 1
       FROM #subject_usage_pairs AS existing
       WHERE existing.subject_id = @subject_id
         AND existing.nfirm = @nfirm
   )
BEGIN
    INSERT INTO #subject_usage_pairs (subject_id, nfirm)
    VALUES (@subject_id, @nfirm);
END;

SELECT
    pairs.subject_id,
    pairs.nfirm,
    NULLIF(LTRIM(RTRIM(CONVERT(nvarchar(200), subject_name.Full_Subject_Name))), N'') AS subject_name,
    activity.Rec_Number AS rec_number,
    activity.Fk_Teacher AS teacher_id,
    NULLIF(LTRIM(RTRIM(
        COALESCE(teacher.Last_Name, N'') + N' ' +
        COALESCE(teacher.First_Name, N'') + N' ' +
        COALESCE(teacher.Second_Name, N'')
    )), N'') AS teacher_name,
    activity.Dept_Num AS source_faculty_id,
    NULLIF(LTRIM(RTRIM(source_department.Dept_Name)), N'') AS source_faculty_name,
    activity.Target_Dept_Num AS target_faculty_id,
    NULLIF(LTRIM(RTRIM(target_department.Dept_Name)), N'') AS target_faculty_name,
    educ_year.Prk_Educ_Year AS educ_year_id,
    NULLIF(LTRIM(RTRIM(educ_year.Educ_Year)), N'') AS educ_year,
    educ_year.Start_Year AS start_year
INTO #subject_usage_activity
FROM #subject_usage_pairs AS pairs
LEFT JOIN nagruzka.dbo.Subject_Name AS subject_name
    ON subject_name.Prk_Subject_Id = pairs.subject_id
   AND subject_name.NFirm = pairs.nfirm
LEFT JOIN nagruzka.dbo.Teacher_Activity AS activity
    ON activity.Fk_Subject_Id = pairs.subject_id
   AND activity.NFirm = pairs.nfirm
LEFT JOIN nagruzka.dbo.Educ_Year AS educ_year
    ON educ_year.Prk_Educ_Year = activity.Fk_Educ_Year
LEFT JOIN nagruzka.dbo.Teacher AS teacher
    ON teacher.Prk_Teacher = activity.Fk_Teacher
   AND teacher.Dept_Num = activity.Dept_Num
LEFT JOIN nagruzka.dbo.Department AS source_department
    ON source_department.Dept_Num = activity.Dept_Num
LEFT JOIN nagruzka.dbo.Department AS target_department
    ON target_department.Dept_Num = activity.Target_Dept_Num;

CREATE NONCLUSTERED INDEX IX_subject_usage_activity_pair
    ON #subject_usage_activity(subject_id, nfirm, start_year DESC)
    INCLUDE (rec_number, teacher_id, target_faculty_id);

;WITH totals AS
(
    SELECT
        activity.subject_id,
        activity.nfirm,
        COUNT(activity.rec_number) AS activity_count,
        COUNT(DISTINCT activity.teacher_id) AS teacher_count,
        COUNT(DISTINCT activity.target_faculty_id) AS target_faculty_count,
        COUNT(DISTINCT activity.start_year) AS educ_year_count
    FROM #subject_usage_activity AS activity
    GROUP BY activity.subject_id, activity.nfirm
)
SELECT
    pairs.subject_id,
    pairs.nfirm,
    NULLIF(LTRIM(RTRIM(CONVERT(nvarchar(200), subject_name.Full_Subject_Name))), N'') AS subject_name,
    latest.start_year AS last_year,
    latest.educ_year AS last_educ_year,
    latest.target_faculty_id AS last_target_faculty_id,
    latest.target_faculty_name AS last_target_faculty_name,
    COALESCE(totals.activity_count, 0) AS activity_count,
    COALESCE(totals.teacher_count, 0) AS teacher_count,
    COALESCE(totals.target_faculty_count, 0) AS target_faculty_count,
    COALESCE(totals.educ_year_count, 0) AS educ_year_count,
    CAST(
        CASE
            WHEN @source_nfirm IS NULL THEN NULL
            WHEN EXISTS
            (
                SELECT 1
                FROM #subject_usage_activity AS same_faculty
                WHERE same_faculty.subject_id = pairs.subject_id
                  AND same_faculty.nfirm = pairs.nfirm
                  AND same_faculty.target_faculty_id = @source_nfirm
            ) THEN 1
            ELSE 0
        END
        AS bit
    ) AS used_on_source_faculty
FROM #subject_usage_pairs AS pairs
LEFT JOIN nagruzka.dbo.Subject_Name AS subject_name
    ON subject_name.Prk_Subject_Id = pairs.subject_id
   AND subject_name.NFirm = pairs.nfirm
LEFT JOIN totals
    ON totals.subject_id = pairs.subject_id
   AND totals.nfirm = pairs.nfirm
OUTER APPLY
(
    SELECT TOP (1)
        activity.start_year,
        activity.educ_year,
        activity.target_faculty_id,
        activity.target_faculty_name
    FROM #subject_usage_activity AS activity
    WHERE activity.subject_id = pairs.subject_id
      AND activity.nfirm = pairs.nfirm
      AND activity.rec_number IS NOT NULL
    ORDER BY
        activity.start_year DESC,
        activity.educ_year_id DESC,
        activity.rec_number DESC
) AS latest
ORDER BY pairs.subject_id, pairs.nfirm;

;WITH target_groups AS
(
    SELECT
        activity.subject_id,
        activity.nfirm,
        activity.target_faculty_id,
        MAX(activity.target_faculty_name) AS target_faculty_name,
        MAX(activity.start_year) AS last_year,
        COUNT(activity.rec_number) AS activity_count
    FROM #subject_usage_activity AS activity
    WHERE activity.rec_number IS NOT NULL
    GROUP BY
        activity.subject_id,
        activity.nfirm,
        activity.target_faculty_id
),
ranked_targets AS
(
    SELECT
        target_groups.*,
        ROW_NUMBER() OVER
        (
            PARTITION BY target_groups.subject_id, target_groups.nfirm
            ORDER BY
                target_groups.last_year DESC,
                target_groups.activity_count DESC,
                target_groups.target_faculty_name ASC
        ) AS row_num
    FROM target_groups
)
SELECT
    subject_id,
    nfirm,
    target_faculty_id,
    target_faculty_name,
    last_year,
    activity_count
FROM ranked_targets
WHERE row_num <= 5
ORDER BY subject_id, nfirm, row_num;

;WITH teacher_groups AS
(
    SELECT
        activity.subject_id,
        activity.nfirm,
        activity.teacher_id,
        MAX(activity.teacher_name) AS teacher_name,
        MAX(activity.start_year) AS last_year,
        COUNT(activity.rec_number) AS activity_count
    FROM #subject_usage_activity AS activity
    WHERE activity.rec_number IS NOT NULL
      AND activity.teacher_id IS NOT NULL
    GROUP BY
        activity.subject_id,
        activity.nfirm,
        activity.teacher_id
),
ranked_teachers AS
(
    SELECT
        teacher_groups.*,
        ROW_NUMBER() OVER
        (
            PARTITION BY teacher_groups.subject_id, teacher_groups.nfirm
            ORDER BY
                teacher_groups.last_year DESC,
                teacher_groups.activity_count DESC,
                teacher_groups.teacher_name ASC
        ) AS row_num
    FROM teacher_groups
)
SELECT
    subject_id,
    nfirm,
    teacher_id,
    teacher_name,
    last_year,
    activity_count
FROM ranked_teachers
WHERE row_num <= 5
ORDER BY subject_id, nfirm, row_num;
