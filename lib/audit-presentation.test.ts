import assert from 'node:assert/strict'
import test from 'node:test'
import {
  buildAuditPresentation,
  visibleLessonChanges
} from './audit-presentation'
import type { ScheduleAuditEvent } from './schedule-audit'

function event(
  operation: ScheduleAuditEvent['operation'],
  before: Record<string, unknown> | null,
  after: Record<string, unknown> | null
): ScheduleAuditEvent {
  return {
    id: '77',
    occurredAt: '2026-07-25T11:35:00.000Z',
    actorUserId: 1,
    actorLogin: 'admin',
    actorRoleCode: 'system_admin',
    timetableId: 2204,
    entityType: 'Series',
    entityId: 1193,
    operation,
    reason: 'Проверка журнала',
    beforeJson: before ? JSON.stringify(before) : null,
    afterJson: after ? JSON.stringify(after) : null,
    correlationId: '00000000-0000-0000-0000-000000000001'
  }
}

test('presentation excludes technical and unchanged fields', () => {
  const presentation = buildAuditPresentation(event(
    'UPDATE',
    { name: 'Серия', hoursLoad: 2, row_version: '01', updated_at: '2026-01-01' },
    { name: 'Серия', hoursLoad: 4, row_version: '02', updated_at: '2026-01-02' }
  ))

  assert.deepEqual(presentation.mainFields, [{
    key: 'hoursLoad',
    label: 'Нагрузка',
    before: '2',
    after: '4'
  }])
})

test('added and removed lessons are each represented by one user-facing row', () => {
  const added = buildAuditPresentation(event(
    'UPDATE',
    { lessons: [] },
    { lessons: [{ id: 10, startDt: '2026-09-03T08:30:00', endDt: '2026-09-03T10:00:00', room_name: 'Ауд. 590' }] }
  ))
  const removed = buildAuditPresentation(event(
    'UPDATE',
    { lessons: [{ id: 20, startDt: '2026-09-04T10:15:00', endDt: '2026-09-04T11:45:00', room_name: 'Ауд. 557' }] },
    { lessons: [] }
  ))

  assert.equal(added.lessons.length, 1)
  assert.equal(added.lessons[0].change, 'Добавлено')
  assert.equal(removed.lessons.length, 1)
  assert.equal(removed.lessons[0].change, 'Удалено')
})

test('room id and room name changes are shown as an auditorium change', () => {
  const presentation = buildAuditPresentation(event(
    'UPDATE',
    { lessons: [{ id: 10, startDt: '2026-09-03T08:30:00', endDt: '2026-09-03T10:00:00', room_id: 1, room_name: 'Ауд. 557' }] },
    { lessons: [{ id: 10, startDt: '2026-09-03T08:30:00', endDt: '2026-09-03T10:00:00', room_id: 2, room_name: 'Ауд. 590' }] }
  ))

  assert.equal(presentation.lessons.length, 1)
  assert.deepEqual(
    {
      change: presentation.lessons[0].change,
      before: presentation.lessons[0].before,
      after: presentation.lessons[0].after
    },
    { change: 'Изменена аудитория', before: 'Ауд. 557', after: 'Ауд. 590' }
  )
})

test('cancelled and restored planned occurrences are explicit journal changes', () => {
  const baseLesson = {
    id: 10,
    series_slot_id: 55,
    occurrence_no: 3,
    startDt: '2026-09-03T08:30:00',
    endDt: '2026-09-03T10:00:00'
  }
  const cancelled = buildAuditPresentation(event(
    'UPDATE',
    { lessons: [{ ...baseLesson, is_cancelled: false }] },
    { lessons: [{ ...baseLesson, is_cancelled: true }] }
  ))
  const restored = buildAuditPresentation(event(
    'UPDATE',
    { lessons: [{ ...baseLesson, is_cancelled: true }] },
    { lessons: [{ ...baseLesson, is_cancelled: false }] }
  ))

  assert.equal(cancelled.lessons.length, 1)
  assert.equal(cancelled.lessons[0].kind, 'cancelled')
  assert.equal(restored.lessons.length, 1)
  assert.equal(restored.lessons[0].kind, 'restored')
})

test('create produces an object card and created lessons, not scalar json rows', () => {
  const presentation = buildAuditPresentation(event(
    'CREATE',
    null,
    {
      name: 'Физиология растений — лекция',
      subject_name: 'Физиология растений',
      class_type_name: 'Лекция',
      weeks_count: 18,
      lessons: [{ id: 1, startDt: '2026-09-01T08:30:00', endDt: '2026-09-01T10:00:00' }]
    }
  ))

  assert.equal(presentation.mainFields.length, 0)
  assert.equal(presentation.objectCard.find((field) => field.key === 'subject')?.value, 'Физиология растений')
  assert.equal(presentation.lessons[0].change, 'Добавлено')
})

test('one hundred lesson changes are initially collapsed to ten', () => {
  const lessons = Array.from({ length: 100 }, (_, index) => ({
    id: index + 1,
    startDt: `2026-09-${String((index % 28) + 1).padStart(2, '0')}T08:30:00`,
    endDt: `2026-09-${String((index % 28) + 1).padStart(2, '0')}T10:00:00`
  }))
  const presentation = buildAuditPresentation(event('UPDATE', { lessons: [] }, { lessons }))
  const visible = visibleLessonChanges(presentation.lessons)

  assert.equal(presentation.lessons.length, 100)
  assert.equal(visible.items.length, 10)
  assert.equal(visible.remaining, 90)
})
