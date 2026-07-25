import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  collectAuditDisplayIds,
  emptyAuditDisplayNames,
  enrichAuditEventDisplayNames
} from './audit-name-resolution'
import { buildAuditPresentation } from './audit-presentation'
import type { ScheduleAuditEvent } from './schedule-audit'

function event(beforeJson: string, afterJson: string): ScheduleAuditEvent {
  return {
    id: '1',
    occurredAt: '2026-07-25T11:35:00.000Z',
    actorUserId: 1,
    actorLogin: 'admin',
    actorRoleCode: 'system_admin',
    timetableId: 2204,
    entityType: 'Series',
    entityId: 1193,
    operation: 'UPDATE',
    reason: 'Тест',
    beforeJson,
    afterJson,
    correlationId: '00000000-0000-0000-0000-000000000001'
  }
}

test('old audit snapshots collect display ids recursively', () => {
  const source = event(
    JSON.stringify({
      subject_id: 833,
      teachers: [{ prepod_id: 15165 }],
      lessons: [{ id: 1, room_id: 590, audiences: [{ audience_id: 152 }] }]
    }),
    JSON.stringify({ classType_id: 1 })
  )
  const ids = collectAuditDisplayIds([source])

  assert.deepEqual([...ids.prepod], [15165])
  assert.deepEqual([...ids.audience], [152])
  assert.deepEqual([...ids.subject], [833])
  assert.deepEqual([...ids.class_type], [1])
  assert.deepEqual([...ids.room], [590])
})

test('old id-only snapshots are enriched for presentation without changing stored json', () => {
  const source = event(
    JSON.stringify({ teachers: [{ prepod_id: 1 }], audiences: [] }),
    JSON.stringify({ teachers: [{ prepod_id: 2 }], audiences: [{ audience_id: 9 }] })
  )
  const names = emptyAuditDisplayNames()
  names.prepod.set(1, 'Иванов И. И.')
  names.prepod.set(2, 'Петров П. П.')
  names.audience.set(9, 'Биологи, 1 курс')

  const enriched = enrichAuditEventDisplayNames(source, names)
  const presentation = buildAuditPresentation(enriched)

  assert.equal(source.beforeJson?.includes('prepod_name'), false)
  assert.equal(presentation.teachers[0].text, 'Удалён преподаватель Иванов И. И.')
  assert.equal(presentation.teachers[1].text, 'Добавлен преподаватель Петров П. П.')
  assert.equal(presentation.audiences[0].text, 'Добавлен состав Биологи, 1 курс')
})

test('display-name resolver does not depend on JSON path syntax', () => {
  const source = readFileSync('sql/resolve_audit_display_names.sql', 'utf8')

  assert.doesNotMatch(source, /OPENJSON/i)
  assert.doesNotMatch(source, /\$'/)
  assert.doesNotMatch(source, /TRY_CONVERT/i)
  assert.match(source, /@prepod_ids_xml/i)
  assert.match(source, /\.nodes\('\/ids\/id'\)/i)
})
