import { calculateGroupLoadCoverage } from './group-load-coverage'
import {
  newStudCoverageGroupKey,
  resolveGroupCoverageInput,
  type CoverageAudienceRow,
  type CoverageContextLoad,
  type CoverageScheduleRow,
  type CoverageSeriesAudienceRow,
  type NewStudCoverageGroup
} from './group-coverage-resolver'

type SqlRow = Record<string, unknown>

function positiveId(value: unknown): number | null {
  const parsed = Number(value)
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null
}

function readNewStudGroup(row: SqlRow, facultyId: number | null): NewStudCoverageGroup | null {
  const groupId = positiveId(row.group_id)
  if (!facultyId || !groupId || row.group_owner == null) return null
  // Match SQL Server's LTRIM/RTRIM and binary owner comparison.
  return { facultyId, groupId, groupOwner: String(row.group_owner).replace(/^ +| +$/g, '') }
}

/** Both coverage screens build the normative context from the same SQL result sets. */
export function preparePlanFlowGroupCoverage(input: {
  facultyId: number
  educPlanId: number
  recordsets: SqlRow[][]
  normativeGroupRows: SqlRow[]
}) {
  const [audienceRows = [], audienceRelationRows = []] = input.recordsets.slice(-2)
  const audiences = audienceRows.flatMap((row): CoverageAudienceRow[] => {
    const audienceId = positiveId(row.audience_id)
    if (!audienceId) return []
    const audienceType = String(row.audience_type)
    const externalGroup = readNewStudGroup(row, positiveId(row.group_nfirm))
    return [{
      audienceId,
      audienceType,
      audienceName: String(row.audience_name ?? '').trim(),
      groupId: audienceType === 'group' || audienceType === 'subgroup' ? audienceId : null,
      parentAudienceId: positiveId(row.parent_audience_id),
      subjectId: String(row.scope_type ?? '').trim() === 'subject' ? positiveId(row.subject_id) : null,
      planId: input.educPlanId,
      subPlanId: positiveId(row.subplan_id),
      externalGroups: externalGroup ? [externalGroup] : [],
      hasUnqualifiedExternalGroup: positiveId(row.group_id) != null && externalGroup == null
    }]
  })
  const audienceRelations = audienceRelationRows.flatMap((row) => {
    const parentAudienceId = positiveId(row.parent_audience_id)
    const childAudienceId = positiveId(row.child_audience_id)
    return parentAudienceId && childAudienceId ? [{ parentAudienceId, childAudienceId }] : []
  })
  const externalGroupsBySubplan = new Map<number, NewStudCoverageGroup[]>()
  const externalGroupDetails = new Map<string, { groupName: string; groupOwner: string }>()
  for (const row of input.normativeGroupRows) {
    const subplanId = positiveId(row.sub_plan_id)
    const group = readNewStudGroup(row, input.facultyId)
    if (!subplanId || !group) continue
    const groups = externalGroupsBySubplan.get(subplanId) ?? []
    groups.push(group)
    externalGroupsBySubplan.set(subplanId, groups)
    externalGroupDetails.set(newStudCoverageGroupKey(group), {
      groupName: String(row.group_name ?? '').trim(),
      groupOwner: group.groupOwner
    })
  }
  const localGroupNames = new Map(audiences.map((audience) => [audience.audienceId, audience.audienceName ?? '']))

  return {
    externalGroupDetails,
    localGroupNames,
    calculate(
      load: CoverageContextLoad,
      seriesAudiences: CoverageSeriesAudienceRow[],
      schedules: CoverageScheduleRow[]
    ) {
      const resolved = resolveGroupCoverageInput({
        load,
        audiences,
        audienceRelations,
        externalTargets: externalGroupsBySubplan.get(load.subPlanId),
        seriesAudiences,
        schedules
      })
      const coverage = calculateGroupLoadCoverage({
        targets: resolved.targets,
        contributions: resolved.contributions,
        targetResolution: { completeness: resolved.completeness, diagnostics: resolved.diagnostics }
      })
      return { resolved, coverage }
    }
  }
}
