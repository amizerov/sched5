SET NOCOUNT ON;

DECLARE @claim_resource nvarchar(255) =
    N'sched5:plan-load:'
    + CONVERT(nvarchar(20), @timetable_id) + N':'
    + CONVERT(nvarchar(20), @nfirm) + N':'
    + CONVERT(nvarchar(20), @educ_plan_id) + N':'
    + CONVERT(nvarchar(20), @sub_plan_id) + N':'
    + CONVERT(nvarchar(20), @comp_term_id) + N':'
    + CONVERT(nvarchar(20), @subject_id) + N':'
    + CONVERT(nvarchar(20), @class_type_id) + N':'
    + CONVERT(nvarchar(20), @year_enter) + N':'
    + CONVERT(nvarchar(20), @num_term);
DECLARE @claim_result int;

EXEC @claim_result = sys.sp_getapplock
    @Resource = @claim_resource,
    @LockMode = N'Exclusive',
    @LockOwner = N'Transaction',
    @LockTimeout = 15000;

IF @claim_result < 0
BEGIN
    THROW 51060, N'Не удалось проверить занятость плановой нагрузки. Повторите сохранение.', 1;
END;
