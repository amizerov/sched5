import assert from 'node:assert/strict'
import test from 'node:test'

import { buildScheduleBoardUnassignedItems } from './schedule-board-unassigned.ts'

function seriesRow(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    series_id: 1201,
    series_name: 'Биохимия - Лекция',
    subject_name: 'Биохимия',
    lesson_type: 'Лекция',
    subplan_name: 'Основной подплан',
    teacher_ids: '10,11',
    teacher_names: 'Иванов И.И.||Петров П.П.',
    audience_ids: '146,147',
    audience_names: 'Поток 3к. 1||Поток 3к. 2',
    room_id: null,
    room_name: null,
    student_count: 85,
    total_hours: 36,
    remaining_hours: 36,
    coverage_percent: 0,
    missing_reason: null,
    ...overrides
  }
}

test('builds the queue from valid unplaced series rows', () => {
  const result = buildScheduleBoardUnassignedItems([
    seriesRow(),
    seriesRow({ series_id: null })
  ])

  assert.equal(result.length, 1)
  assert.equal(result[0].key, 'series:1201')
  assert.equal(result[0].status, 'unassigned')
  assert.deepEqual(result[0].teacherIds, [10, 11])
  assert.deepEqual(result[0].teacherNames, ['Иванов И.И.', 'Петров П.П.'])
  assert.deepEqual(result[0].audienceIds, [146, 147])
  assert.equal(result[0].teacherName, 'Иванов И.И., Петров П.П.')
  assert.equal(result[0].audienceName, 'Поток 3к. 1, Поток 3к. 2')
  assert.equal(result[0].remainingHours, 36)
})

test('marks an incomplete series as blocked and exposes the reason', () => {
  const [result] = buildScheduleBoardUnassignedItems([
    seriesRow({
      teacher_ids: '',
      teacher_names: '',
      audience_ids: '',
      audience_names: '',
      student_count: 0,
      missing_reason: 'не выбран преподаватель; не выбран состав слушателей'
    })
  ])

  assert.equal(result.status, 'blocked')
  assert.equal(result.reason, 'не выбран преподаватель; не выбран состав слушателей')
  assert.equal(result.canCreateSeriesNow, false)
})

test('uses stable series identity and does not combine different series', () => {
  const result = buildScheduleBoardUnassignedItems([
    seriesRow({ series_id: 1201, subplan_name: 'Подплан 10' }),
    seriesRow({ series_id: 1202, subplan_name: 'Подплан 11' })
  ])

  assert.deepEqual(result.map((item) => item.key), ['series:1201', 'series:1202'])
  assert.equal(new Set(result.map((item) => item.key)).size, 2)
})
