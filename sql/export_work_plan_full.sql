/*
  Полная read-only выгрузка одного учебного плана из NewStud.

  Запрос восстановлен из trace_up2xml.xml и расширен метаданными плана,
  календарными и предметными справочниками. Все связи явно учитывают NFirm.

  Результаты возвращаются в фиксированном порядке, который использует
  scripts/export-work-plan-xml.js. Запрос ничего не изменяет в базе.
*/

-- TEST_PARAMS_BEGIN
DECLARE @NFirm INT = 5;
DECLARE @PlanID INT = 554;
-- TEST_PARAMS_END

-- APP_QUERY_BEGIN
SET NOCOUNT ON;
SET XACT_ABORT ON;
SET TRANSACTION ISOLATION LEVEL REPEATABLE READ;

BEGIN TRANSACTION;

IF NOT EXISTS
(
    SELECT 1
    FROM dbo.Educ_Plan AS planRow
    WHERE planRow.Nfirm = @NFirm
      AND planRow.PrK_Plan = @PlanID
)
BEGIN
    ROLLBACK TRANSACTION;
    RAISERROR(N'Учебный план с указанными NFirm и PlanID не найден.', 16, 1);
    RETURN;
END;

CREATE TABLE #ExportSubPlans
(
    source_nfirm INT NOT NULL,
    source_sub_plan_id INT NOT NULL,
    PRIMARY KEY CLUSTERED (source_nfirm, source_sub_plan_id)
);

INSERT INTO #ExportSubPlans (source_nfirm, source_sub_plan_id)
SELECT subPlan.NFirm, subPlan.PrK_Sub_Plan
FROM dbo.Sub_Plan AS subPlan
WHERE subPlan.NFirm = @NFirm
  AND subPlan.FK_Plan = @PlanID;

CREATE TABLE #ExportOrders
(
    source_nfirm INT NOT NULL,
    source_order_id INT NOT NULL,
    subject_source_nfirm INT NOT NULL,
    source_subject_id INT NOT NULL,
    source_block_id INT NULL,
    PRIMARY KEY CLUSTERED (source_nfirm, source_order_id)
);

INSERT INTO #ExportOrders
(
    source_nfirm,
    source_order_id,
    subject_source_nfirm,
    source_subject_id,
    source_block_id
)
SELECT
    subjectOrder.NFirm,
    subjectOrder.PrK_Subject_Order,
    subjectOrder.Sub_NFirm,
    subjectOrder.FK_Subject_Name,
    subjectOrder.FK_Bloc
FROM dbo.Subject_Name_Order AS subjectOrder
WHERE subjectOrder.NFirm = @NFirm
  AND subjectOrder.FK_Plan = @PlanID;

CREATE TABLE #ExportCompTerms
(
    source_nfirm INT NOT NULL,
    source_comp_term_id INT NOT NULL,
    source_num_week_id INT NULL,
    source_special_treatment_id INT NULL,
    PRIMARY KEY CLUSTERED (source_nfirm, source_comp_term_id)
);

INSERT INTO #ExportCompTerms
(
    source_nfirm,
    source_comp_term_id,
    source_num_week_id,
    source_special_treatment_id
)
SELECT
    component.NFirm,
    component.PrK_Comp_Term,
    component.FK_Num_Week,
    component.FK_Spec_Treat
FROM dbo.Comp_Term AS component
INNER JOIN #ExportSubPlans AS selectedSubPlan
    ON selectedSubPlan.source_nfirm = component.NFirm
   AND selectedSubPlan.source_sub_plan_id = component.FK_Sub_Plan
WHERE component.NFirm = @NFirm;

/* 0: Plan */
SELECT
    planRow.PrK_Plan,
    planRow.Nfirm,
    planRow.Fk_Type,
    planType.Name_Type AS Type_Name,
    planType.Short_Name_Type AS Type_Short_Name,
    planRow.Fk_Form_Educ,
    educationForm.Name_Form_Educ,
    educationForm.Short_Name_Form,
    educationForm.Engl_Name_Form,
    planRow.Name_Plan,
    planRow.Engl_Name_Plan,
    planRow.God,
    planRow.Date_Plan,
    planRow.Num_Prot,
    planRow.Plan_Closed,
    planRow.FK_Standart,
    educationStandard.Name_Standart,
    educationStandard.Short_Name_Standart,
    educationStandard.Standart_Generation,
    planRow.FK_Unit_Time,
    unitTime.Name_Time AS Source_Unit_Name,
    unitTime.Les_Minuten AS Source_Unit_Minutes,
    planRow.Fk_Language_of_Instruction,
    instructionLanguage.Language_of_Instruction_Rus,
    instructionLanguage.Language_of_Instruction_Eng,
    planRow.Moscow_Department,
    faculty.Firm_Name,
    faculty.Short_Name AS Firm_Short_Name,
    faculty.Engl_Name_Firm
FROM dbo.Educ_Plan AS planRow
LEFT JOIN dbo.Type_Business AS planType
    ON planType.PrK_Type = planRow.Fk_Type
LEFT JOIN dbo.Form_Education AS educationForm
    ON educationForm.PrK_Form_Educ = planRow.Fk_Form_Educ
LEFT JOIN dbo.Standart AS educationStandard
    ON educationStandard.PrK_Standart = planRow.FK_Standart
LEFT JOIN dbo.Unit_Time AS unitTime
    ON unitTime.PrK_Unit_Time = planRow.FK_Unit_Time
LEFT JOIN dbo.Language_of_Instruction AS instructionLanguage
    ON instructionLanguage.PrK_Language_of_Instruction = planRow.Fk_Language_of_Instruction
LEFT JOIN dbo.Firm AS faculty
    ON faculty.NFirm = planRow.Nfirm
WHERE planRow.Nfirm = @NFirm
  AND planRow.PrK_Plan = @PlanID;

/* 1: Subject_NameL */
SELECT
    subjectRow.PrK_Subject_Name,
    subjectRow.NFirm,
    subjectRow.Full_Subject_Name,
    subjectRow.Subject_Engl_Name,
    subjectRow.Is_Update,
    subjectRow.Date_Create,
    subjectRow.Date_Change
FROM dbo.Subject_Name AS subjectRow
WHERE EXISTS
(
    SELECT 1
    FROM #ExportOrders AS selectedOrder
    WHERE selectedOrder.subject_source_nfirm = subjectRow.NFirm
      AND selectedOrder.source_subject_id = subjectRow.PrK_Subject_Name
)
ORDER BY subjectRow.NFirm, subjectRow.PrK_Subject_Name;

/* 2: Subject_Name_Order */
SELECT
    subjectOrder.PrK_Subject_Order,
    subjectOrder.NFirm,
    subjectOrder.FK_Diplom_On,
    subjectOrder.FK_Bloc,
    subjectOrder.FK_Plan,
    subjectOrder.Order_Plan,
    subjectOrder.FK_Type_Head,
    subjectOrder.FK_Argum,
    subjectOrder.FK_Subject_Name,
    subjectOrder.Sub_NFirm,
    subjectOrder.Subst,
    subjectOrder.F_Subject_Head,
    subjectOrder.Sup_Property
FROM dbo.Subject_Name_Order AS subjectOrder
INNER JOIN #ExportOrders AS selectedOrder
    ON selectedOrder.source_nfirm = subjectOrder.NFirm
   AND selectedOrder.source_order_id = subjectOrder.PrK_Subject_Order
ORDER BY subjectOrder.Order_Plan, subjectOrder.PrK_Subject_Order;

/* 3: Graph */
SELECT
    graphRow.PrK_Graph,
    graphRow.NFirm,
    graphRow.FK_Week,
    graphRow.FK_Term_Grad,
    graphRow.FK_Educ_Stage,
    graphRow.Term,
    graphRow.Course,
    graphRow.Duration,
    graphRow.FK_Plan,
    graphRow.Num_Stage
FROM dbo.Graph AS graphRow
WHERE graphRow.NFirm = @NFirm
  AND graphRow.FK_Plan = @PlanID
ORDER BY graphRow.Course, graphRow.Term, graphRow.Num_Stage, graphRow.PrK_Graph;

/* 4: Comp_Term */
SELECT
    component.PrK_Comp_Term,
    component.NFirm,
    component.CodOrderID,
    component.FK_Sub_Plan,
    component.FK_Num_Week,
    component.Num_Term,
    component.Beg_Act,
    component.End_Act,
    component.Lect_Load,
    component.Sem_Load,
    component.Lab_Load,
    component.Quan_Week,
    component.Ind_Load,
    component.Substitute,
    component.FK_Spec_Treat,
    component.Comp_Act,
    component.Credit,
    component.Pract_Load
FROM dbo.Comp_Term AS component
INNER JOIN #ExportCompTerms AS selectedComponent
    ON selectedComponent.source_nfirm = component.NFirm
   AND selectedComponent.source_comp_term_id = component.PrK_Comp_Term
ORDER BY component.FK_Sub_Plan, component.Num_Term,
         component.CodOrderID, component.Beg_Act, component.PrK_Comp_Term;

/* 5: Comp_Account */
SELECT
    componentAccount.FK_Comp_Term,
    componentAccount.FK_Educ_Account,
    componentAccount.NFirm
FROM dbo.Comp_Account AS componentAccount
INNER JOIN #ExportCompTerms AS selectedComponent
    ON selectedComponent.source_nfirm = componentAccount.NFirm
   AND selectedComponent.source_comp_term_id = componentAccount.FK_Comp_Term
ORDER BY componentAccount.FK_Comp_Term, componentAccount.FK_Educ_Account;

/* 6: Sub_Plan */
SELECT
    subPlan.PrK_Sub_Plan,
    subPlan.NFirm,
    subPlan.FK_Plan,
    subPlan.Sub_Plan_Name,
    subPlan.Sub_Plan_Num,
    subPlan.IsExt,
    subPlan.M_Sub_Plan,
    subPlan.Engl_Sub_Plan_Name,
    subPlan.Full_Sub_Plan_Name
FROM dbo.Sub_Plan AS subPlan
INNER JOIN #ExportSubPlans AS selectedSubPlan
    ON selectedSubPlan.source_nfirm = subPlan.NFirm
   AND selectedSubPlan.source_sub_plan_id = subPlan.PrK_Sub_Plan
ORDER BY subPlan.Sub_Plan_Num, subPlan.PrK_Sub_Plan;

/* 7: Plan_Year_Enter */
SELECT
    planYear.PrK_Plan_Year,
    planYear.NFirm,
    planYear.FK_Plan,
    planYear.Year_Enter,
    planYear.FK_Insp,
    planYear.Num_Term_Ready
FROM dbo.Plan_Year_Enter AS planYear
WHERE planYear.NFirm = @NFirm
  AND planYear.FK_Plan = @PlanID
ORDER BY planYear.Year_Enter, planYear.PrK_Plan_Year;

/* 8: Num_Week, только реально используемые строки */
SELECT
    weekRow.PrK_Week,
    weekRow.Date_Week,
    weekRow.Num_Week
FROM dbo.Num_Week AS weekRow
WHERE EXISTS
(
    SELECT 1
    FROM dbo.Graph AS graphRow
    WHERE graphRow.NFirm = @NFirm
      AND graphRow.FK_Plan = @PlanID
      AND graphRow.FK_Week = weekRow.PrK_Week
)
OR EXISTS
(
    SELECT 1
    FROM #ExportCompTerms AS selectedComponent
    WHERE selectedComponent.source_num_week_id = weekRow.PrK_Week
)
ORDER BY weekRow.PrK_Week;

/* 9: Bloc, только блоки строк выбранного плана */
SELECT
    blockRow.PrK_Bloc,
    blockRow.Name_Bloc,
    blockRow.Short_Name_Bloc,
    blockRow.Num1,
    blockRow.Num2,
    blockRow.Engl_Short,
    blockRow.NumD,
    blockRow.FK_Standart,
    blockRow.Engl_Name_Bloc,
    blockRow.Engl_Short_Name_Bloc
FROM dbo.Bloc AS blockRow
WHERE EXISTS
(
    SELECT 1
    FROM #ExportOrders AS selectedOrder
    WHERE selectedOrder.source_block_id = blockRow.PrK_Bloc
)
ORDER BY blockRow.Num1, blockRow.Num2, blockRow.PrK_Bloc;

/* 10: Educ_Account, только используемые формы контроля */
SELECT
    accountRow.PrK_Educ_Account,
    accountRow.Name_Account,
    accountRow.Short_Name_Account,
    accountRow.FK_Type,
    accountRow.Bmax,
    accountRow.Bmin,
    accountRow.Mark_5,
    accountRow.Mark_4,
    accountRow.Mark_3,
    accountRow.Mark_2,
    accountRow.Engl_Name_Account
FROM dbo.Educ_Account AS accountRow
WHERE EXISTS
(
    SELECT 1
    FROM dbo.Comp_Account AS componentAccount
    INNER JOIN #ExportCompTerms AS selectedComponent
        ON selectedComponent.source_nfirm = componentAccount.NFirm
       AND selectedComponent.source_comp_term_id = componentAccount.FK_Comp_Term
    WHERE componentAccount.FK_Educ_Account = accountRow.PrK_Educ_Account
)
ORDER BY accountRow.PrK_Educ_Account;

/* 11: Educ_Stage, только этапы графика выбранного плана */
SELECT
    stageRow.PrK_Educ_Stage,
    stageRow.Educ_Stage_Name,
    stageRow.Is_bus,
    stageRow.Sign,
    stageRow.Engl_Educ_Stage_Name
FROM dbo.Educ_Stage AS stageRow
WHERE EXISTS
(
    SELECT 1
    FROM dbo.Graph AS graphRow
    WHERE graphRow.NFirm = @NFirm
      AND graphRow.FK_Plan = @PlanID
      AND graphRow.FK_Educ_Stage = stageRow.PrK_Educ_Stage
)
ORDER BY stageRow.PrK_Educ_Stage;

/* 12: Spec_Treat, только используемые режимы компонентов */
SELECT
    treatment.PrK_Spec_Treat,
    treatment.Spec_Treat_Name,
    treatment.Is_Team,
    treatment.Short_Name_Spec_Treat,
    treatment.Engl_Spec_Treat_Name
FROM dbo.Spec_Treat AS treatment
WHERE EXISTS
(
    SELECT 1
    FROM #ExportCompTerms AS selectedComponent
    WHERE selectedComponent.source_special_treatment_id = treatment.PrK_Spec_Treat
)
ORDER BY treatment.PrK_Spec_Treat;

/* 13: направления/специальности подпланов */
SELECT
    subPlanSpecialty.NFirm,
    subPlanSpecialty.FK_Sub_Plan,
    subPlanSpecialty.FK_Spec,
    specialty.FK_Type_Spec,
    specialtyType.Name_Type_Spec,
    specialty.OKSO,
    specialty.Mincod,
    specialty.FK_Spec_Period,
    specialty.FK_Name_Spec,
    specialtyName.Name_Spec,
    specialtyName.Engl_Name_Spec
FROM dbo.Sub_Plan_Spec AS subPlanSpecialty
INNER JOIN #ExportSubPlans AS selectedSubPlan
    ON selectedSubPlan.source_nfirm = subPlanSpecialty.NFirm
   AND selectedSubPlan.source_sub_plan_id = subPlanSpecialty.FK_Sub_Plan
INNER JOIN dbo.Spec AS specialty
    ON specialty.PrK_Spec = subPlanSpecialty.FK_Spec
LEFT JOIN dbo.Type_Spec AS specialtyType
    ON specialtyType.PrK_Type_Spec = specialty.FK_Type_Spec
LEFT JOIN dbo.Name_Spec AS specialtyName
    ON specialtyName.PrK_Name_Spec = specialty.FK_Name_Spec
ORDER BY subPlanSpecialty.FK_Sub_Plan, subPlanSpecialty.FK_Spec;

/* 14: специализации/траектории подпланов */
SELECT
    subPlanSpecialization.NFirm,
    subPlanSpecialization.FK_Sub_Plan,
    subPlanSpecialization.FK_Special,
    specialization.FK_Spec,
    specialization.Mincod,
    specialization.FK_Name_Special,
    specializationName.Name_Special,
    specializationName.Engl_Name_Special
FROM dbo.Special_Sub_Plan AS subPlanSpecialization
INNER JOIN #ExportSubPlans AS selectedSubPlan
    ON selectedSubPlan.source_nfirm = subPlanSpecialization.NFirm
   AND selectedSubPlan.source_sub_plan_id = subPlanSpecialization.FK_Sub_Plan
INNER JOIN dbo.Specialist AS specialization
    ON specialization.PrK_Special = subPlanSpecialization.FK_Special
LEFT JOIN dbo.Name_Special AS specializationName
    ON specializationName.PrK_Name_Special = specialization.FK_Name_Special
ORDER BY subPlanSpecialization.FK_Sub_Plan, subPlanSpecialization.FK_Special;

/* 15: Term_Grad, только используемые градации семестров */
SELECT
    termGrad.PrK_Term_Grad,
    termGrad.Term_Name,
    termGrad.Term_Grad_Code
FROM dbo.Term_Grad AS termGrad
WHERE EXISTS
(
    SELECT 1
    FROM dbo.Graph AS graphRow
    WHERE graphRow.NFirm = @NFirm
      AND graphRow.FK_Plan = @PlanID
      AND graphRow.FK_Term_Grad = termGrad.PrK_Term_Grad
)
ORDER BY termGrad.PrK_Term_Grad;

COMMIT TRANSACTION;

DROP TABLE #ExportCompTerms;
DROP TABLE #ExportOrders;
DROP TABLE #ExportSubPlans;
SET TRANSACTION ISOLATION LEVEL READ COMMITTED;
-- APP_QUERY_END
