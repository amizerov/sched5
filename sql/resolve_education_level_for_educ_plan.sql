-- Read-only evidence for the canonical education-level resolver.
-- @educ_plan_id INT
-- @faculty_nfirm INT (NULL for callers without a faculty context)
SELECT
    ep.PrK_Plan AS educ_plan_id,
    ep.Fk_Type AS plan_type_id,
    mainSubPlan.PrK_Sub_Plan AS main_subplan_id,
    spec.FK_Type_Spec AS spec_type_id
FROM dbo.Educ_Plan AS ep
LEFT JOIN dbo.Sub_Plan AS mainSubPlan
  ON mainSubPlan.FK_Plan = ep.PrK_Plan
 AND mainSubPlan.NFirm = ep.NFirm
 AND mainSubPlan.Sub_Plan_Num = 0
LEFT JOIN dbo.Sub_Plan_Spec AS subPlanSpec
  ON subPlanSpec.FK_Sub_Plan = mainSubPlan.PrK_Sub_Plan
 AND subPlanSpec.NFirm = mainSubPlan.NFirm
LEFT JOIN dbo.Spec AS spec
  ON spec.PrK_Spec = subPlanSpec.FK_Spec
WHERE ep.PrK_Plan = @educ_plan_id
  AND (@faculty_nfirm IS NULL OR ep.NFirm = @faculty_nfirm)
ORDER BY mainSubPlan.PrK_Sub_Plan, spec.PrK_Spec;
