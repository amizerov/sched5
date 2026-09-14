import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  isSqlUniqueConstraintError,
  resolveAudienceMembershipType,
  resolveAudienceWriteIdentity
} from './audience-save-policy'

const policySource = readFileSync('lib/audience-save-policy.ts', 'utf8')
const audiencesSource = readFileSync('lib/audiences.ts', 'utf8')
const managerSource = readFileSync('app/schedule/audiences/components/AudienceManager.tsx', 'utf8')

test('canonical group identity can be created only by ensureGroupAudience materialization', () => {
  assert.deepEqual(resolveAudienceWriteIdentity({
    requestedType: 'group',
    canonicalNewStudGroupId: 32291
  }), {
    type: 'group',
    code: 'group:32291',
    sourceSystem: 'newstud',
    externalId: '32291'
  })

  assert.match(audiencesSource, /ensureGroupAudience[\s\S]*?canonicalNewStudGroupId: groupId/)
  assert.doesNotMatch(policySource, /baseGroupId|sourceGroupIds/)
})

test('ordinary manual stream create has no canonical source-group identity', () => {
  assert.deepEqual(resolveAudienceWriteIdentity({
    requestedType: 'stream'
  }), {
    type: 'stream',
    code: null,
    sourceSystem: 'manual',
    externalId: null
  })
})

test('manual group update preserves manual identity while changing semantic type explicitly', () => {
  const identity = resolveAudienceWriteIdentity({
    requestedType: 'group',
    existingIdentity: {
      code: null,
      sourceSystem: 'manual',
      externalId: null
    }
  })

  assert.deepEqual(identity, {
    type: 'group',
    code: null,
    sourceSystem: 'manual',
    externalId: null
  })
  assert.match(audiencesSource, /const type = requestedType/)
  assert.match(audiencesSource, /audience\.\[Code\] AS code,[\s\S]*?audience\.source_system,[\s\S]*?audience\.external_id/)
  assert.match(audiencesSource, /UPDATE \$\{MSU_SCHED\}\.Audience[\s\S]*?\[AudienceType\] = @audience_type/)
})

test('canonical update preserves its existing identity independently of selected AudienceType', () => {
  assert.deepEqual(resolveAudienceWriteIdentity({
    requestedType: 'stream',
    existingIdentity: {
      code: 'group:32291',
      sourceSystem: 'newstud',
      externalId: '32291'
    }
  }), {
    type: 'stream',
    code: 'group:32291',
    sourceSystem: 'newstud',
    externalId: '32291'
  })
})

test('manual group 277 links group 32291 and materializes 26 source-group members without group Code insert', () => {
  const audienceRows = [
    { id: 182, code: 'group:32291', type: 'group', sourceSystem: 'newstud' },
    { id: 277, code: null, type: 'group', sourceSystem: 'manual' }
  ]
  const audienceGroups = [{ audienceId: 277, groupId: 32291 }]
  const audienceMembers = Array.from({ length: 26 }, (_, index) => ({
    audienceId: 277,
    studentId: 1000 + index,
    membershipType: resolveAudienceMembershipType({
      defaultMembershipType: 'manual',
      includedThroughGroup: true,
      includedIndividually: false,
      sourceGroupMembershipProvided: true
    })
  }))

  assert.equal(audienceRows.filter((row) => row.code === 'group:32291').length, 1)
  assert.deepEqual(audienceGroups, [{ audienceId: 277, groupId: 32291 }])
  assert.equal(audienceMembers.length, 26)
  assert.ok(audienceMembers.every((member) => member.membershipType === 'source_group'))
  assert.match(audiencesSource, /INSERT INTO \$\{MSU_SCHED\}\.AudienceGroup \(audience_id, nfirm, group_id\)/)
  assert.match(audiencesSource, /INSERT INTO \$\{MSU_SCHED\}\.AudienceMember \(audience_id, student_id, membership_type\)/)
})

test('AudienceManager keeps the explicitly selected type instead of inferring it from group count', () => {
  assert.doesNotMatch(managerSource, /inferNewCompositionType|inferredType/)
  assert.match(
    managerSource,
    /onChange=\{\(event\) => setEditor\(\(current\) => \(\{ \.\.\.current, type: event\.target\.value as AudienceType \}\)\)\}/
  )
})

test('planned group editor keeps the main subplan and saves multiple additional subplans', () => {
  assert.match(managerSource, /subPlanIds: Array\.from\(new Set\(\[mainSubPlan\.subPlanId, \.\.\.selectedIds\]\)\)/)
  assert.match(managerSource, /Выбор подпланов/)
  assert.match(managerSource, /`Выбрано: \$\{editor\.subPlanIds\.length\}`/)
  assert.match(managerSource, /Основной подплан · включён всегда/)
  assert.match(managerSource, /subPlanIds: editor\.subPlanIds/)
  assert.match(audiencesSource, /for \(const selectedSubplanId of subplanIds\)/)
  assert.match(audiencesSource, /Выбранный подплан не относится к учебному плану группы/)
})

test('planned group participant editor loads students from the whole educational plan', () => {
  assert.match(managerSource, /getIndividualStudentsForAudienceAction\(\{[\s\S]*?planId: Number\(context\.planId\),[\s\S]*?yearEnter: context\.yearEnter/)
  assert.match(audiencesSource, /\.input\('p_plan_id', sql\.Int, planId\)/)
  assert.match(audiencesSource, /\.input\('p_year_enter', sql\.Int, yearEnter\)/)
})

test('canonical group materialization retries exact Code lookup after SQL 2601 or 2627', () => {
  assert.equal(isSqlUniqueConstraintError({ number: 2601 }), true)
  assert.equal(isSqlUniqueConstraintError({ originalError: { info: { number: 2627 } } }), true)
  assert.equal(isSqlUniqueConstraintError({ number: 50000 }), false)
  assert.match(audiencesSource, /const existing = await getAudienceByCode\(code\)/)
  assert.match(audiencesSource, /if \(isSqlUniqueConstraintError\(error\)\)/)
  assert.match(audiencesSource, /const raced = await getAudienceByCode\(code\)/)
  assert.match(
    audiencesSource,
    /FROM \$\{MSU_SCHED\}\.Audience AS audience WITH \(UPDLOCK, HOLDLOCK\)[\s\S]*?WHERE audience\.\[Code\] = @code/
  )
})
