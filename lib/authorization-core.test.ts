import assert from 'node:assert/strict'
import test from 'node:test'
import {
  findEffectiveGrant,
  lifecycleAllowsPermission,
  scopeCoversResource,
  type AuthorizationGrant,
  type AuthorizationResourceContext
} from './auth/authorization-core'

const resource: AuthorizationResourceContext = {
  resourceType: 'series',
  resourceId: 1160,
  facultyId: 5,
  timetableId: 2204,
  lifecycleStatus: 'draft'
}

const grant = (
  scopeType: AuthorizationGrant['scopeType'],
  scopeId: number | null
): AuthorizationGrant => ({
  appUserId: 1,
  login: 'dispatcher',
  roleCode: 'faculty_dispatcher',
  scopeType,
  scopeId
})

test('университетская, факультетская и область расписания покрывают серию', () => {
  assert.equal(scopeCoversResource(grant('university', null), resource), true)
  assert.equal(scopeCoversResource(grant('faculty', 5), resource), true)
  assert.equal(scopeCoversResource(grant('timetable', 2204), resource), true)
})

test('область другого факультета или расписания не покрывает серию', () => {
  assert.equal(scopeCoversResource(grant('faculty', 6), resource), false)
  assert.equal(scopeCoversResource(grant('timetable', 2203), resource), false)
})

test('архив запрещает изменения, но сохраняет возможность просмотра', () => {
  assert.equal(lifecycleAllowsPermission('schedule.edit', 'archived'), false)
  assert.equal(lifecycleAllowsPermission('schedule.override', 'archived'), false)
  assert.equal(lifecycleAllowsPermission('schedule.view', 'archived'), true)
})

test('эффективное право требует одновременно разрешение жизненного цикла и область', () => {
  assert.ok(findEffectiveGrant('schedule.edit', resource, [grant('faculty', 5)]))
  assert.equal(findEffectiveGrant('schedule.edit', resource, [grant('faculty', 6)]), null)
  assert.equal(
    findEffectiveGrant(
      'schedule.edit',
      { ...resource, lifecycleStatus: 'archived' },
      [grant('university', null)]
    ),
    null
  )
})
