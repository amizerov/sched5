/*
  Диагностический поиск похожих дисциплин в nagruzka.

  Запрос только предлагает кандидатов. Он не изменяет данные, не создаёт
  связей и не выбирает найденную дисциплину автоматически.

  Кафедра намеренно не участвует в ранжировании: без идентификатора строки
  учебного плана нельзя достоверно решить, использовать ли Subject_Order_Kaf
  из NewStud или исторический Teacher_Activity.Chair_id из nagruzka.
*/

/* Значения для ручного запуска файла в SSMS. */
DECLARE @subject_name nvarchar(200) = N'Физиология растений';
DECLARE @faculty_nfirm int = 5;
DECLARE @suggestion_limit int = 8;

-- APP_QUERY_BEGIN
SET NOCOUNT ON;

IF NULLIF(LTRIM(RTRIM(@subject_name)), N'') IS NULL
    THROW 50101, N'find_similar_teacher_subjects: укажите @subject_name.', 1;

IF @suggestion_limit IS NULL OR @suggestion_limit < 1
    SET @suggestion_limit = 8;

IF @suggestion_limit > 50
    SET @suggestion_limit = 50;

/*
  Одинаковая нормализация применяется к исходному названию и кандидатам:
  нижний регистр, ё -> е, NBSP и пунктуация -> пробел, схлопывание пробелов.
*/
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
SET @normalized_subject_name = REPLACE(@normalized_subject_name, N'/', N' ');
SET @normalized_subject_name = REPLACE(@normalized_subject_name, N'  ', N' ');
SET @normalized_subject_name = REPLACE(@normalized_subject_name, N'  ', N' ');
SET @normalized_subject_name = REPLACE(@normalized_subject_name, N'  ', N' ');
SET @normalized_subject_name = LTRIM(RTRIM(@normalized_subject_name));

DECLARE @StopWords TABLE
(
    token nvarchar(200) NOT NULL PRIMARY KEY
);

INSERT INTO @StopWords (token)
VALUES
    (N'основа'),
    (N'основы'),
    (N'введение'),
    (N'общая'),
    (N'общее'),
    (N'общие'),
    (N'общий'),
    (N'специальная'),
    (N'специальное'),
    (N'специальные'),
    (N'специальный'),
    (N'курс'),
    (N'курсы'),
    (N'дисциплина'),
    (N'дисциплины'),
    (N'практикум');

DECLARE @QueryTokens TABLE
(
    token nvarchar(200) NOT NULL PRIMARY KEY,
    escaped_token nvarchar(400) NOT NULL,
    prefix_length int NOT NULL,
    escaped_prefix nvarchar(400) NOT NULL
);

/*
  Разбор без STRING_SPLIT сохраняет совместимость с базами, у которых
  compatibility level ниже 130.
*/
DECLARE @remaining_query nvarchar(400) = @normalized_subject_name + N' ';
DECLARE @space_position int;
DECLARE @query_token nvarchar(200);
DECLARE @prefix_length int;
DECLARE @escaped_token nvarchar(400);
DECLARE @escaped_prefix nvarchar(400);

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
       AND NOT EXISTS (SELECT 1 FROM @StopWords WHERE token = @query_token)
       AND NOT EXISTS (SELECT 1 FROM @QueryTokens WHERE token = @query_token)
    BEGIN
        /*
          Префикс используется только как слабый диагностический сигнал.
          Это не прежнее безусловное LEFT(token, 5): для длинных слов
          требуется не менее семи, для средних — не менее шести символов.
        */
        SET @prefix_length =
            CASE
                WHEN LEN(@query_token) >= 9 THEN 7
                WHEN LEN(@query_token) >= 7 THEN 6
                ELSE LEN(@query_token)
            END;

        /* Экранирование специальных символов LIKE: \, %, _, [. */
        SET @escaped_token = REPLACE(@query_token, N'\', N'\\');
        SET @escaped_token = REPLACE(@escaped_token, N'%', N'\%');
        SET @escaped_token = REPLACE(@escaped_token, N'_', N'\_');
        SET @escaped_token = REPLACE(@escaped_token, N'[', N'\[');

        SET @escaped_prefix = REPLACE(LEFT(@query_token, @prefix_length), N'\', N'\\');
        SET @escaped_prefix = REPLACE(@escaped_prefix, N'%', N'\%');
        SET @escaped_prefix = REPLACE(@escaped_prefix, N'_', N'\_');
        SET @escaped_prefix = REPLACE(@escaped_prefix, N'[', N'\[');

        INSERT INTO @QueryTokens
        (
            token,
            escaped_token,
            prefix_length,
            escaped_prefix
        )
        VALUES
        (
            @query_token,
            @escaped_token,
            @prefix_length,
            @escaped_prefix
        );
    END;
END;

DECLARE @query_token_count int = (SELECT COUNT(*) FROM @QueryTokens);

IF @query_token_count = 0
    THROW 50102, N'find_similar_teacher_subjects: после нормализации не осталось значимых слов.', 1;

DECLARE @ShortlistedCandidates TABLE
(
    subject_id int NOT NULL,
    subject_nfirm int NOT NULL,
    subject_name nvarchar(200) NOT NULL,
    match_type varchar(30) NOT NULL,
    similarity_percent int NOT NULL,
    exact_token_count int NOT NULL,
    prefix_token_count int NOT NULL,
    PRIMARY KEY (subject_id, subject_nfirm)
);

DECLARE @CandidateNames TABLE
(
    subject_id int NOT NULL,
    subject_nfirm int NOT NULL,
    subject_name nvarchar(200) NOT NULL,
    PRIMARY KEY (subject_id, subject_nfirm)
);

/*
  Дешёвый предварительный отбор выполняется до сложной нормализации.
  Кандидат должен содержать начало хотя бы одного значимого слова запроса.
  Экранированные префиксы здесь используются только для сокращения набора;
  итоговый тип совпадения вычисляется ниже отдельными точными проверками.
*/
INSERT INTO @CandidateNames
(
    subject_id,
    subject_nfirm,
    subject_name
)
SELECT
    subject.Prk_Subject_Id,
    subject.NFirm,
    LTRIM(RTRIM(CONVERT(nvarchar(200), subject.Full_Subject_Name)))
FROM nagruzka.dbo.Subject_Name AS subject
WHERE LEN(LTRIM(RTRIM(CONVERT(nvarchar(200), subject.Full_Subject_Name)))) >= 4
  AND EXISTS
  (
      SELECT 1
      FROM @QueryTokens AS query_token
      WHERE LOWER(CONVERT(nvarchar(200), subject.Full_Subject_Name)) COLLATE DATABASE_DEFAULT
            LIKE (N'%' + query_token.escaped_prefix + N'%') COLLATE DATABASE_DEFAULT
            ESCAPE N'\'
  );

;WITH RawCandidates AS
(
    SELECT
        subject.subject_id,
        subject.subject_nfirm,
        subject.subject_name,
        LOWER(subject.subject_name) AS normalized_name
    FROM @CandidateNames AS subject
),
NormalizedCandidates AS
(
    SELECT
        candidate.subject_id,
        candidate.subject_nfirm,
        candidate.subject_name,
        LTRIM(RTRIM(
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
                                                    REPLACE(
                                                        REPLACE(
                                                            REPLACE(candidate.normalized_name, NCHAR(160), N' '),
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
                            N'/', N' '
                        ),
                        N'  ', N' '
                    ),
                    N'  ', N' '
                ),
                N'  ', N' '
            )
        )) AS normalized_name
    FROM RawCandidates AS candidate
),
CandidateTokenMatches AS
(
    SELECT
        candidate.subject_id,
        candidate.subject_nfirm,
        candidate.subject_name,
        candidate.normalized_name,
        query_token.token,
        CASE
            WHEN (N' ' + candidate.normalized_name + N' ') COLLATE DATABASE_DEFAULT
                 LIKE (N'% ' + query_token.escaped_token + N' %') COLLATE DATABASE_DEFAULT
                 ESCAPE N'\'
                THEN 1
            ELSE 0
        END AS has_exact_token,
        CASE
            WHEN (N' ' + candidate.normalized_name + N' ') COLLATE DATABASE_DEFAULT
                 LIKE (N'% ' + query_token.escaped_token + N' %') COLLATE DATABASE_DEFAULT
                 ESCAPE N'\'
                THEN 0
            WHEN query_token.prefix_length >= 6
             AND (N' ' + candidate.normalized_name) COLLATE DATABASE_DEFAULT
                 LIKE (N'% ' + query_token.escaped_prefix + N'%') COLLATE DATABASE_DEFAULT
                 ESCAPE N'\'
                THEN 1
            ELSE 0
        END AS has_prefix_token
    FROM NormalizedCandidates AS candidate
    CROSS JOIN @QueryTokens AS query_token
    WHERE candidate.normalized_name COLLATE DATABASE_DEFAULT
              = @normalized_subject_name COLLATE DATABASE_DEFAULT
       OR (N' ' + candidate.normalized_name + N' ') COLLATE DATABASE_DEFAULT
              LIKE (N'% ' + query_token.escaped_token + N' %') COLLATE DATABASE_DEFAULT
              ESCAPE N'\'
       OR (
            query_token.prefix_length >= 6
            AND (N' ' + candidate.normalized_name) COLLATE DATABASE_DEFAULT
                LIKE (N'% ' + query_token.escaped_prefix + N'%') COLLATE DATABASE_DEFAULT
                ESCAPE N'\'
          )
),
CandidateScores AS
(
    SELECT
        candidate.subject_id,
        candidate.subject_nfirm,
        candidate.subject_name,
        candidate.normalized_name,
        SUM(candidate.has_exact_token) AS exact_token_count,
        SUM(candidate.has_prefix_token) AS prefix_token_count
    FROM CandidateTokenMatches AS candidate
    GROUP BY
        candidate.subject_id,
        candidate.subject_nfirm,
        candidate.subject_name,
        candidate.normalized_name
),
ClassifiedCandidates AS
(
    SELECT
        candidate.subject_id,
        candidate.subject_nfirm,
        candidate.subject_name,
        CASE
            WHEN candidate.normalized_name COLLATE DATABASE_DEFAULT
                 = @normalized_subject_name COLLATE DATABASE_DEFAULT
                THEN 'EXACT_NAME'
            WHEN candidate.exact_token_count = @query_token_count
                THEN 'ALL_EXACT_TOKENS'
            WHEN candidate.exact_token_count > 0
                THEN 'PARTIAL_EXACT_TOKENS'
            ELSE 'WORD_PREFIX'
        END AS match_type,
        CASE
            WHEN candidate.normalized_name COLLATE DATABASE_DEFAULT
                 = @normalized_subject_name COLLATE DATABASE_DEFAULT
                THEN 100
            WHEN candidate.exact_token_count = @query_token_count
                THEN 90
            WHEN candidate.exact_token_count > 0
                THEN (candidate.exact_token_count * 70) / @query_token_count
            ELSE (candidate.prefix_token_count * 35) / @query_token_count
        END AS similarity_percent,
        candidate.exact_token_count,
        candidate.prefix_token_count
    FROM CandidateScores AS candidate
    WHERE candidate.exact_token_count > 0
       OR candidate.prefix_token_count > 0
       OR candidate.normalized_name COLLATE DATABASE_DEFAULT
          = @normalized_subject_name COLLATE DATABASE_DEFAULT
)
INSERT INTO @ShortlistedCandidates
(
    subject_id,
    subject_nfirm,
    subject_name,
    match_type,
    similarity_percent,
    exact_token_count,
    prefix_token_count
)
SELECT TOP (@suggestion_limit * 5)
    candidate.subject_id,
    candidate.subject_nfirm,
    candidate.subject_name,
    candidate.match_type,
    candidate.similarity_percent,
    candidate.exact_token_count,
    candidate.prefix_token_count
FROM ClassifiedCandidates AS candidate
ORDER BY
    candidate.similarity_percent DESC,
    CASE WHEN candidate.subject_nfirm = @faculty_nfirm THEN 0 ELSE 1 END,
    candidate.subject_name,
    candidate.subject_id;

/*
  История считается только для материализованного короткого списка,
  а не для всей Teacher_Activity.
*/
;WITH
TeacherHistory AS
(
    SELECT
        candidate.subject_id,
        candidate.subject_nfirm,
        COUNT(DISTINCT activity.Fk_Teacher) AS teacher_count,
        MAX(educ_year.Start_Year) AS last_year
    FROM @ShortlistedCandidates AS candidate
    LEFT JOIN nagruzka.dbo.Teacher_Activity AS activity
        ON activity.Fk_Subject_Id = candidate.subject_id
       AND activity.NFirm = candidate.subject_nfirm
       AND activity.Plan_Fact = 2
    LEFT JOIN nagruzka.dbo.Educ_Year AS educ_year
        ON educ_year.Prk_Educ_Year = activity.Fk_Educ_Year
    GROUP BY
        candidate.subject_id,
        candidate.subject_nfirm
)
SELECT TOP (@suggestion_limit)
    candidate.subject_id,
    candidate.subject_nfirm,
    candidate.subject_name,
    candidate.match_type,
    candidate.similarity_percent,
    candidate.exact_token_count,
    candidate.prefix_token_count,
    ISNULL(history.teacher_count, 0) AS teacher_count,
    history.last_year
FROM @ShortlistedCandidates AS candidate
LEFT JOIN TeacherHistory AS history
    ON history.subject_id = candidate.subject_id
   AND history.subject_nfirm = candidate.subject_nfirm
ORDER BY
    candidate.similarity_percent DESC,
    CASE WHEN candidate.subject_nfirm = @faculty_nfirm THEN 0 ELSE 1 END,
    history.last_year DESC,
    history.teacher_count DESC,
    candidate.subject_name,
    candidate.subject_id;
