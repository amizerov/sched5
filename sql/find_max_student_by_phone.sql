/*
  Сопоставление подтверждённого телефона с участником составов расписания.
  DECLARE предназначен только для ручной проверки в SSMS.
*/
DECLARE @phone_tail NVARCHAR(10) = N'9991234567';

-- APP_QUERY_BEGIN
SET NOCOUNT ON;

SELECT DISTINCT
    entrant.PrK_Entrant AS student_id,
    NULLIF(LTRIM(RTRIM(CONCAT(
        LTRIM(RTRIM(person.Family)), N' ',
        LTRIM(RTRIM(person.First_Name)), N' ',
        LTRIM(RTRIM(COALESCE(person.Second_Name, N'')))
    ))), N'') AS display_name
FROM dbo.Person_Adress AS address
INNER JOIN dbo.Entrant AS entrant
    ON entrant.FK_Person = address.FK_Person
INNER JOIN dbo.Person AS person
    ON person.PrK_Person = entrant.FK_Person
WHERE RIGHT(
    REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
        LTRIM(RTRIM(address.Telephone)),
        N'+', N''), N' ', N''), N'-', N''), N'(', N''), N')', N''),
    10
) = @phone_tail
  AND EXISTS
  (
      SELECT 1
      FROM msu_sched.dbo.AudienceMember AS member
      WHERE member.student_id = entrant.PrK_Entrant
  )
ORDER BY entrant.PrK_Entrant;
