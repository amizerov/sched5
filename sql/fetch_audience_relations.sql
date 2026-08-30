SET NOCOUNT ON;

IF @audience_id IS NULL OR @audience_id <= 0 OR @timetable_id IS NULL OR @timetable_id <= 0
BEGIN
  SELECT
    CAST(NULL AS int) AS series_id,
    CAST(NULL AS nvarchar(500)) AS series_name,
    CAST(NULL AS nvarchar(500)) AS subject_name,
    CAST(NULL AS nvarchar(100)) AS lesson_type,
    CAST(NULL AS int) AS timetable_id,
    CAST(NULL AS nvarchar(500)) AS timetable_name
  WHERE 1 = 0;

  SELECT
    CAST(NULL AS int) AS audience_id,
    CAST(NULL AS nvarchar(200)) AS audience_name,
    CAST(NULL AS nvarchar(20)) AS audience_type,
    CAST(NULL AS bit) AS is_active,
    CAST(NULL AS int) AS common_member_count,
    CAST(NULL AS int) AS current_member_count,
    CAST(NULL AS int) AS other_member_count,
    CAST(NULL AS decimal(6, 1)) AS overlap_percent,
    CAST(NULL AS nvarchar(20)) AS overlap_kind
  WHERE 1 = 0;

  RETURN;
END;

/* Result set 1: series using the audience. */
SELECT DISTINCT
  series.id AS series_id,
  COALESCE(
    NULLIF(LTRIM(RTRIM(series.[Name])), N''),
    CONCAT(N'Серия #', series.id)
  ) AS series_name,
  NULLIF(LTRIM(RTRIM(subject.[Name])), N'') AS subject_name,
  CASE series.classType_id
    WHEN 1 THEN N'Лекция'
    WHEN 2 THEN N'Семинар'
    WHEN 3 THEN N'Лабораторная работа'
    WHEN 4 THEN N'Практикум'
    WHEN 5 THEN N'Зачёт'
    WHEN 6 THEN N'Экзамен'
    ELSE N'Занятие'
  END AS lesson_type,
  timetable.id AS timetable_id,
  NULLIF(LTRIM(RTRIM(timetable.[name])), N'') AS timetable_name
FROM msu_sched.dbo.x_Series_Audience AS link
INNER JOIN msu_sched.dbo.Series AS series
  ON series.id = link.series_id
LEFT JOIN msu_sched.dbo.Subject AS subject
  ON subject.id = series.subject_id
LEFT JOIN msu_sched.dbo.Timetable AS timetable
  ON timetable.id = series.timetable_id
WHERE link.audience_id = @audience_id
  AND series.timetable_id = @timetable_id
ORDER BY
  timetable_name,
  subject_name,
  lesson_type,
  series_id;

/*
  Build the effective member set of the current audience once.
  Effective members are resolved recursively through AudiencePart.
*/
DROP TABLE IF EXISTS #CurrentMember;

CREATE TABLE #CurrentMember
(
  student_id int NOT NULL
    CONSTRAINT PK_CurrentMember PRIMARY KEY CLUSTERED
);

;WITH AudienceTree AS
(
  SELECT
    @audience_id AS audience_id,
    CAST(N',' + CAST(@audience_id AS nvarchar(20)) + N',' AS nvarchar(max)) AS visited_path

  UNION ALL

  SELECT
    part.child_audience_id,
    CAST(tree.visited_path + CAST(part.child_audience_id AS nvarchar(20)) + N',' AS nvarchar(max))
  FROM AudienceTree AS tree
  INNER JOIN msu_sched.dbo.AudiencePart AS part ON part.parent_audience_id = tree.audience_id
  WHERE CHARINDEX(N',' + CAST(part.child_audience_id AS nvarchar(20)) + N',', tree.visited_path) = 0
)
INSERT INTO #CurrentMember (student_id)
SELECT DISTINCT member.student_id
FROM AudienceTree AS tree
INNER JOIN msu_sched.dbo.AudienceMember AS member ON member.audience_id = tree.audience_id
OPTION (MAXRECURSION 50);

DECLARE @current_member_count int =
(
  SELECT COUNT(*)
  FROM #CurrentMember
);

/*
  Only active audiences actually used by at least one series of the current timetable
  can be overlap candidates. Audiences from other timetables are intentionally ignored.
*/
DROP TABLE IF EXISTS #EligibleAudience;

SELECT DISTINCT
  audience.id AS audience_id
INTO #EligibleAudience
FROM msu_sched.dbo.Audience AS audience
WHERE audience.id <> @audience_id
  AND audience.is_active = 1
  AND EXISTS (
    SELECT 1
    FROM msu_sched.dbo.x_Series_Audience AS xsa
    INNER JOIN msu_sched.dbo.Series AS s
      ON s.id = xsa.series_id
    WHERE xsa.audience_id = audience.id
      AND s.timetable_id = @timetable_id
  );

CREATE UNIQUE CLUSTERED INDEX IX_EligibleAudience_Audience
  ON #EligibleAudience (audience_id);

/*
  Find only audiences that actually share at least one current student.
  This is the key optimization: candidate lookup starts from #CurrentMember
  and uses AudienceMember(student_id, audience_id).
*/
DROP TABLE IF EXISTS #CommonMember;

CREATE TABLE #CommonMember
(
  audience_id int NOT NULL,
  student_id int NOT NULL,
  CONSTRAINT PK_CommonMember
    PRIMARY KEY CLUSTERED (audience_id, student_id)
);

INSERT INTO #CommonMember (audience_id, student_id)
SELECT candidate.audience_id, candidate.student_id
FROM
(
  SELECT
    am.audience_id,
    am.student_id
  FROM #CurrentMember AS current_member
  INNER JOIN msu_sched.dbo.AudienceMember AS am
    ON am.student_id = current_member.student_id
  WHERE am.audience_id <> @audience_id

  UNION

  SELECT
    part.parent_audience_id AS audience_id,
    am.student_id
  FROM #CurrentMember AS current_member
  INNER JOIN msu_sched.dbo.AudienceMember AS am
    ON am.student_id = current_member.student_id
  INNER JOIN msu_sched.dbo.AudiencePart AS part
    ON part.child_audience_id = am.audience_id
  WHERE part.parent_audience_id <> @audience_id
) AS candidate
INNER JOIN #EligibleAudience AS eligible
  ON eligible.audience_id = candidate.audience_id;

DROP TABLE IF EXISTS #CandidateAudience;

SELECT
  common_member.audience_id,
  COUNT(*) AS common_member_count
INTO #CandidateAudience
FROM #CommonMember AS common_member
GROUP BY common_member.audience_id;

CREATE UNIQUE CLUSTERED INDEX IX_CandidateAudience_Audience
  ON #CandidateAudience (audience_id);

/*
  Count full effective membership only for the candidate audiences,
  never for the whole Audience table.
*/
DROP TABLE IF EXISTS #CandidateMember;

CREATE TABLE #CandidateMember
(
  audience_id int NOT NULL,
  student_id int NOT NULL,
  CONSTRAINT PK_CandidateMember
    PRIMARY KEY CLUSTERED (audience_id, student_id)
);

;WITH CandidateAudienceTree AS
(
  SELECT
    candidate.audience_id AS root_audience_id,
    candidate.audience_id,
    CAST(N',' + CAST(candidate.audience_id AS nvarchar(20)) + N',' AS nvarchar(max)) AS visited_path
  FROM #CandidateAudience AS candidate

  UNION ALL

  SELECT
    tree.root_audience_id,
    part.child_audience_id,
    CAST(tree.visited_path + CAST(part.child_audience_id AS nvarchar(20)) + N',' AS nvarchar(max))
  FROM CandidateAudienceTree AS tree
  INNER JOIN msu_sched.dbo.AudiencePart AS part ON part.parent_audience_id = tree.audience_id
  WHERE CHARINDEX(N',' + CAST(part.child_audience_id AS nvarchar(20)) + N',', tree.visited_path) = 0
)
INSERT INTO #CandidateMember (audience_id, student_id)
SELECT DISTINCT tree.root_audience_id, member.student_id
FROM CandidateAudienceTree AS tree
INNER JOIN msu_sched.dbo.AudienceMember AS member ON member.audience_id = tree.audience_id
OPTION (MAXRECURSION 50);

DROP TABLE IF EXISTS #CandidateCount;

SELECT
  candidate_member.audience_id,
  COUNT(*) AS other_member_count
INTO #CandidateCount
FROM #CandidateMember AS candidate_member
GROUP BY candidate_member.audience_id;

CREATE UNIQUE CLUSTERED INDEX IX_CandidateCount_Audience
  ON #CandidateCount (audience_id);

/* Result set 2: overlaps. */
SELECT TOP (20)
  audience.id AS audience_id,
  audience.[Name] AS audience_name,
  audience.[AudienceType] AS audience_type,
  audience.is_active,
  candidate.common_member_count,
  @current_member_count AS current_member_count,
  candidate_count.other_member_count,
  CONVERT(
    decimal(6, 1),
    CASE
      WHEN @current_member_count = 0 THEN 0
      ELSE 100.0 * candidate.common_member_count / @current_member_count
    END
  ) AS overlap_percent,
  CASE
    WHEN candidate.common_member_count = @current_member_count
     AND candidate.common_member_count = candidate_count.other_member_count
      THEN N'exact'
    WHEN @current_member_count > 0
     AND candidate_count.other_member_count > 0
     AND candidate.common_member_count * 2 >=
       CASE
         WHEN @current_member_count < candidate_count.other_member_count
           THEN @current_member_count
         ELSE candidate_count.other_member_count
       END
      THEN N'strong'
    ELSE N'partial'
  END AS overlap_kind
FROM #CandidateAudience AS candidate
INNER JOIN #CandidateCount AS candidate_count
  ON candidate_count.audience_id = candidate.audience_id
INNER JOIN msu_sched.dbo.Audience AS audience
  ON audience.id = candidate.audience_id
WHERE candidate.common_member_count > 0
  AND audience.is_active = 1
  AND EXISTS (
    SELECT 1
    FROM msu_sched.dbo.x_Series_Audience xsa
    JOIN msu_sched.dbo.Series s ON s.id = xsa.series_id
    WHERE xsa.audience_id = audience.id
      AND s.timetable_id = @timetable_id
  )
ORDER BY
  candidate.common_member_count DESC,
  CASE
    WHEN @current_member_count = 0 THEN 0
    ELSE CONVERT(decimal(19, 6), candidate.common_member_count) / @current_member_count
  END DESC,
  audience.[Name] ASC;

DROP TABLE IF EXISTS #CandidateCount;
DROP TABLE IF EXISTS #CandidateMember;
DROP TABLE IF EXISTS #CandidateAudience;
DROP TABLE IF EXISTS #CommonMember;
DROP TABLE IF EXISTS #EligibleAudience;
DROP TABLE IF EXISTS #CurrentMember;
