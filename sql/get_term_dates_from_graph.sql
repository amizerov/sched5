DECLARE @Nfirm INT;

SELECT @Nfirm = ep.Nfirm
FROM dbo.Educ_Plan ep
WHERE ep.PrK_Plan = @PlanID;

IF @Nfirm IS NULL
    THROW 50001, N'План не найден', 1;

;
WITH StageDates AS
(
    SELECT
        g.FK_Plan, g.Term, g.Course, g.Num_Stage, g.FK_Educ_Stage,
        g.Duration, g.FK_Week,
        Date_Week = LTRIM(RTRIM(nw.Date_Week)),
        StartDate = CONVERT(datetime,
            LTRIM(RTRIM(nw.Date_Week)) + '.' +
            CAST(CASE
                WHEN CAST(SUBSTRING(LTRIM(RTRIM(nw.Date_Week)), 4, 2) AS INT) >= 9
                    THEN @Year_Study
                ELSE @Year_Study + 1
            END AS varchar(4)), 104)
    FROM dbo.Graph g
    JOIN dbo.Num_Week nw ON nw.PrK_Week = g.FK_Week
    WHERE g.FK_Plan = @PlanID
      AND g.NFirm = @Nfirm
      AND g.Term > 0
),
G AS
(
    SELECT TOP (1) *
    FROM StageDates
    WHERE Term = @Term
      AND FK_Educ_Stage = 1
    ORDER BY Num_Stage
)
SELECT
    FK_Plan = @PlanID,
    NFirm = @Nfirm,
    Term = g.Term,
    Course = g.Course,
    DurationWeeks = g.Duration,
    FK_Week = g.FK_Week,
    Date_Week = g.Date_Week,
    StartDate = CONVERT(char(10), g.StartDate, 23),
    EndDate = CONVERT(char(10), COALESCE(
        DATEADD(day, -1, (
            SELECT TOP (1) nextStage.StartDate
            FROM StageDates nextStage
            WHERE nextStage.StartDate > g.StartDate
            ORDER BY nextStage.StartDate, nextStage.Term, nextStage.Num_Stage
        )),
        DATEADD(day, 7 * g.Duration - 1, g.StartDate)
    ), 23)
FROM G g;
