/*
  Диагностический поиск похожих дисциплин в nagruzka.

  Этот запрос не выбирает дисциплину автоматически и не возвращает
  преподавателей для назначения. Он используется только как подсказка,
  когда точное сопоставление NewStud -> Subject_New -> nagruzka и точное
  нормализованное название не дали однозначного результата.
*/

/* Значения для ручного запуска файла в SSMS. */
DECLARE @subject_name nvarchar(200) = N'Физиология растений';
DECLARE @faculty_nfirm int = 5;
DECLARE @suggestion_limit int = 8;

-- APP_QUERY_BEGIN
SET NOCOUNT ON;

DECLARE @normalized_subject_name nvarchar(200) = LOWER(LTRIM(RTRIM(@subject_name)));

SET @normalized_subject_name = REPLACE(@normalized_subject_name, NCHAR(160), N' ');
SET @normalized_subject_name = REPLACE(@normalized_subject_name, N'ё', N'е');
SET @normalized_subject_name = REPLACE(@normalized_subject_name, N'.', N' ');
SET @normalized_subject_name = REPLACE(@normalized_subject_name, N',', N' ');
SET @normalized_subject_name = REPLACE(@normalized_subject_name, N';', N' ');
SET @normalized_subject_name = REPLACE(@normalized_subject_name, N':', N' ');
SET @normalized_subject_name = REPLACE(@normalized_subject_name, N'(', N' ');
SET @normalized_subject_name = REPLACE(@normalized_subject_name, N')', N' ');
SET @normalized_subject_name = REPLACE(@normalized_subject_name, N'-', N' ');
SET @normalized_subject_name = REPLACE(@normalized_subject_name, N'  ', N' ');
SET @normalized_subject_name = REPLACE(@normalized_subject_name, N'  ', N' ');

DECLARE @QueryTokens TABLE
(
    token nvarchar(200) NOT NULL PRIMARY KEY
);

DECLARE @remaining_query nvarchar(400) = @normalized_subject_name + N' ';
DECLARE @space_position int;
DECLARE @query_token nvarchar(200);

WHILE LEN(@remaining_query) > 0
BEGIN
    SET @space_position = CHARINDEX(N' ', @remaining_query);
    IF @space_position = 0 BREAK;

    SET @query_token = LTRIM(RTRIM(LEFT(@remaining_query, @space_position - 1)));
    SET @remaining_query = SUBSTRING(
        @remaining_query,
        @space_position + 1,
        LEN(@remaining_query)
    );

    IF LEN(@query_token) >= 4
       AND NOT EXISTS (SELECT 1 FROM @QueryTokens WHERE token = @query_token)
    BEGIN
        INSERT INTO @QueryTokens (token) VALUES (@query_token);
    END;
END;

DECLARE @query_token_count int = (SELECT COUNT(*) FROM @QueryTokens);

;WITH CandidateBase AS
(
    SELECT
        subject.Prk_Subject_Id AS subject_id,
        subject.NFirm AS subject_nfirm,
        LTRIM(RTRIM(CONVERT(nvarchar(200), subject.Full_Subject_Name))) AS subject_name,
        LOWER(
            REPLACE(
                REPLACE(
                    REPLACE(
                        REPLACE(
                            REPLACE(
                                REPLACE(
                                    REPLACE(
                                        REPLACE(
                                            REPLACE(
                                                REPLACE(
                                                    LTRIM(RTRIM(CONVERT(nvarchar(200), subject.Full_Subject_Name))),
                                                    NCHAR(160), N' '
                                                ),
                                                N'ё', N'е'
                                            ),
                                            N'.', N' '
                                        ),
                                        N',', N' '
                                    ),
                                    N';', N' '
                                ),
                                N':', N' '
                            ),
                            N'(', N' '
                        ),
                        N')', N' '
                    ),
                    N'-', N' '
                ),
                N'  ', N' '
            )
        ) AS normalized_name
    FROM nagruzka.dbo.Subject_Name AS subject
    WHERE LEN(LTRIM(RTRIM(CONVERT(nvarchar(200), subject.Full_Subject_Name)))) >= 4
),
CandidateScores AS
(
    SELECT
        candidate.subject_id,
        candidate.subject_nfirm,
        candidate.subject_name,
        candidate.normalized_name,
        COUNT(DISTINCT query_token.token) AS matching_token_count
    FROM CandidateBase AS candidate
    LEFT JOIN @QueryTokens AS query_token
        ON (N' ' + candidate.normalized_name + N' ') COLLATE DATABASE_DEFAULT
           LIKE (N'% ' + query_token.token + N' %') COLLATE DATABASE_DEFAULT
    GROUP BY
        candidate.subject_id,
        candidate.subject_nfirm,
        candidate.subject_name,
        candidate.normalized_name
),
TeacherHistory AS
(
    SELECT
        activity.Fk_Subject_Id AS subject_id,
        activity.NFirm AS subject_nfirm,
        COUNT(DISTINCT activity.Fk_Teacher) AS teacher_count,
        MAX(educ_year.Start_Year) AS last_year
    FROM nagruzka.dbo.Teacher_Activity AS activity
    INNER JOIN nagruzka.dbo.Educ_Year AS educ_year
        ON educ_year.Prk_Educ_Year = activity.Fk_Educ_Year
    WHERE activity.Plan_Fact = 2
    GROUP BY activity.Fk_Subject_Id, activity.NFirm
),
RankedCandidates AS
(
    SELECT
        candidate.subject_id,
        candidate.subject_nfirm,
        candidate.subject_name,
        candidate.matching_token_count,
        CASE
            WHEN candidate.normalized_name COLLATE DATABASE_DEFAULT
                 = @normalized_subject_name COLLATE DATABASE_DEFAULT THEN 100
            WHEN candidate.normalized_name COLLATE DATABASE_DEFAULT
                 LIKE N'%' + @normalized_subject_name + N'%' COLLATE DATABASE_DEFAULT
              OR @normalized_subject_name COLLATE DATABASE_DEFAULT
                 LIKE N'%' + candidate.normalized_name + N'%' COLLATE DATABASE_DEFAULT THEN 85
            WHEN @query_token_count > 0
                THEN (candidate.matching_token_count * 100) / @query_token_count
            ELSE 0
        END AS similarity_percent,
        ISNULL(history.teacher_count, 0) AS teacher_count,
        history.last_year
    FROM CandidateScores AS candidate
    LEFT JOIN TeacherHistory AS history
        ON history.subject_id = candidate.subject_id
       AND history.subject_nfirm = candidate.subject_nfirm
    WHERE LEN(candidate.normalized_name) >= 4
      AND (
          candidate.matching_token_count > 0
       OR candidate.normalized_name COLLATE DATABASE_DEFAULT
          LIKE N'%' + @normalized_subject_name + N'%' COLLATE DATABASE_DEFAULT
       OR @normalized_subject_name COLLATE DATABASE_DEFAULT
          LIKE N'%' + candidate.normalized_name + N'%' COLLATE DATABASE_DEFAULT
      )
)
SELECT TOP (@suggestion_limit)
    candidate.subject_id,
    candidate.subject_nfirm,
    candidate.subject_name,
    candidate.similarity_percent,
    candidate.matching_token_count,
    candidate.teacher_count,
    candidate.last_year
FROM RankedCandidates AS candidate
ORDER BY
    candidate.similarity_percent DESC,
    CASE WHEN candidate.subject_nfirm = @faculty_nfirm THEN 0 ELSE 1 END,
    candidate.teacher_count DESC,
    candidate.last_year DESC,
    candidate.subject_name,
    candidate.subject_id;
