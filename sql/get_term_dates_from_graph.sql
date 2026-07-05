DECLARE @Nfirm INT;

SELECT @Nfirm = ep.Nfirm
FROM dbo.Educ_Plan ep
WHERE ep.PrK_Plan = @PlanID;

IF @Nfirm IS NULL
    THROW 50001, N'План не найден', 1;

;
WITH
    G
    AS
    (
        SELECT TOP (1)
            g.FK_Plan,
            g.Term,
            g.Course,
            g.Duration,
            g.FK_Week,
            nw.Date_Week,
            MonthNum = CAST(SUBSTRING(nw.Date_Week, 4, 2) AS INT)
        FROM dbo.Graph g
            JOIN dbo.Num_Week nw ON nw.PrK_Week = g.FK_Week
        WHERE g.FK_Plan = @PlanID
            AND g.NFirm = @Nfirm
            AND g.Term = @Term
            AND g.FK_Educ_Stage = 1
        ORDER BY g.Num_Stage
    )
SELECT
    FK_Plan = @PlanID,
    NFirm = @Nfirm,
    Term = g.Term,
    Course = g.Course,
    DurationWeeks = g.Duration,
    FK_Week = g.FK_Week,
    Date_Week = g.Date_Week,
    StartDate = CONVERT(date,
        g.Date_Week + '.' +
        CAST(CASE WHEN g.MonthNum >= 9 THEN @Year_Study ELSE @Year_Study + 1 END AS varchar(4)),
        104),
    EndDate = DATEADD(day, 7 * g.Duration - 1,
        CONVERT(datetime,
            g.Date_Week + '.' +
            CAST(CASE WHEN g.MonthNum >= 9 THEN @Year_Study ELSE @Year_Study + 1 END AS varchar(4)),
            104))
FROM G g;