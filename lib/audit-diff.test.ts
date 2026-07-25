import assert from 'node:assert/strict'
import test from 'node:test'
import { buildAuditDiff } from './audit-diff'

test('audit diff hides rowversion and automatic update time', () => {
  const diff = buildAuditDiff(
    JSON.stringify({ name: 'До', updated_at: '2026-01-01', row_version: '01' }),
    JSON.stringify({ name: 'После', updated_at: '2026-01-02', row_version: '02' })
  )

  assert.deepEqual(diff, [{ path: 'Название', before: 'До', after: 'После' }])
})

test('audit diff matches lessons by id instead of array position', () => {
  const before = {
    lessons: [
      { id: 10, startDt: '2026-09-01T08:30:00' },
      { id: 20, startDt: '2026-09-02T08:30:00' }
    ]
  }
  const after = {
    lessons: [
      { id: 20, startDt: '2026-09-02T10:15:00' },
      { id: 10, startDt: '2026-09-01T08:30:00' }
    ]
  }

  assert.deepEqual(buildAuditDiff(JSON.stringify(before), JSON.stringify(after)), [{
    path: 'Занятия · ID 20 · Начало занятия',
    before: '2026-09-02T08:30:00',
    after: '2026-09-02T10:15:00'
  }])
})

test('audit diff reports added composition member as one change', () => {
  const diff = buildAuditDiff(
    JSON.stringify({ audiences: [{ audience_id: 10, role_type: 'participant' }] }),
    JSON.stringify({
      audiences: [
        { audience_id: 10, role_type: 'participant' },
        { audience_id: 20, role_type: 'participant' }
      ]
    })
  )

  assert.deepEqual(diff, [{
    path: 'Составы слушателей · Состав 20',
    before: null,
    after: { audience_id: 20, role_type: 'participant' }
  }])
})

