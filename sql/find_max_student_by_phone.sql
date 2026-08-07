/*
  Идентификация актуального студента NewStud по подтверждённому телефону MAX.
  DECLARE предназначен только для ручной проверки в SSMS.
*/
DECLARE @normalized_phone NVARCHAR(11) = N'79253440222';

-- APP_QUERY_BEGIN
SET NOCOUNT ON;

;WITH LatestStatus AS
(
    SELECT
        status.NFirm,
        status.FK_Entrant,
        status.FK_Status_Type,
        ROW_NUMBER() OVER
        (
            PARTITION BY status.NFirm, status.FK_Entrant
            ORDER BY status.Status_Date DESC, status.PrK_Status DESC
        ) AS rn
    FROM dbo.Status AS status
)
SELECT DISTINCT
    entrant.PrK_Entrant AS student_id,
    person.PrK_Person AS person_id,
    NULLIF(LTRIM(RTRIM(CONCAT(
        LTRIM(RTRIM(person.Family)), N' ',
        LTRIM(RTRIM(person.First_Name)), N' ',
        LTRIM(RTRIM(COALESCE(person.Second_Name, N'')))
    ))), N'') AS display_name
FROM dbo.Person_Adress AS address
INNER JOIN dbo.Person AS person
    ON person.PrK_Person = address.FK_Person
INNER JOIN dbo.Entrant AS entrant
    ON entrant.FK_Person = person.PrK_Person
INNER JOIN LatestStatus AS latestStatus
    ON latestStatus.NFirm = entrant.NFirm
   AND latestStatus.FK_Entrant = entrant.PrK_Entrant
   AND latestStatus.rn = 1
   AND latestStatus.FK_Status_Type IN (1, 2, 3, 4, 5, 9)
CROSS APPLY
(
    SELECT REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
        LTRIM(RTRIM(address.Telephone)),
        N'+', N''), N' ', N''), N'-', N''), N'(', N''), N')', N'') AS digits
) AS phoneDigits
CROSS APPLY
(
    SELECT CASE
        WHEN LEN(phoneDigits.digits) = 10
            THEN N'7' + phoneDigits.digits
        WHEN LEN(phoneDigits.digits) = 11 AND LEFT(phoneDigits.digits, 1) = N'8'
            THEN N'7' + SUBSTRING(phoneDigits.digits, 2, 10)
        WHEN LEN(phoneDigits.digits) = 11 AND LEFT(phoneDigits.digits, 1) = N'7'
            THEN phoneDigits.digits
        ELSE NULL
    END AS normalized_phone
) AS normalizedPhone
WHERE normalizedPhone.normalized_phone = @normalized_phone
ORDER BY entrant.PrK_Entrant;
