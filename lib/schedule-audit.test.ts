import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import test from 'node:test'

const root = process.cwd()

function read(relativePath: string): string {
  return readFileSync(path.join(root, relativePath), 'utf8')
}

test('audit migration creates an append-only event table with required evidence', () => {
  const source = read('sql/update_schedule_audit.sql')

  assert.match(source, /CREATE TABLE dbo\.ScheduleAuditEvent/i)
  assert.match(source, /actor_user_id\s+int NOT NULL/i)
  assert.match(source, /occurred_at\s+datetime2\(3\) NOT NULL/i)
  assert.match(source, /reason\s+nvarchar\(500\) NOT NULL/i)
  assert.match(source, /before_json\s+nvarchar\(max\) NULL/i)
  assert.match(source, /after_json\s+nvarchar\(max\) NULL/i)
  assert.match(source, /INSTEAD OF UPDATE, DELETE/i)
  assert.match(source, /THROW 51220/i)
})

test('series create, update and delete append audit inside their transaction', () => {
  const createSource = read('app/schedule/series/new/actions.ts')
  const editSource = read('app/schedule/series/[id]/actions.ts')

  assert.match(createSource, /operation:\s*'CREATE'/)
  assert.match(createSource, /appendScheduleAuditEvent\(transaction/)
  assert.match(editSource, /operation:\s*'UPDATE'/)
  assert.match(editSource, /operation:\s*'DELETE'/)
  assert.match(editSource, /getSeriesAuditSnapshot\(tx,\s*idNum\)/)
  assert.match(editSource, /appendScheduleAuditEvent\(tx/)
})

test('timetable mutations append audit and history requires audit.view', () => {
  const mutationSource = read('app/schedule/timetable/actions.ts')
  const historySource = read('app/schedule/audit/actions.ts')
  const timetableEditorSource = read('app/schedule/timetable/[id]/TimetableEditor.tsx')
  const seriesEditorSource = read('app/schedule/series/components/seriesEditor.tsx')

  assert.match(mutationSource, /operation:\s*'CREATE'/)
  assert.match(mutationSource, /operation:\s*status === 'archived' \? 'ARCHIVE' : 'UPDATE'/)
  assert.match(mutationSource, /operation:\s*'ARCHIVE'/)
  assert.match(mutationSource, /operation:\s*'DELETE'/)
  assert.match(mutationSource, /operation:\s*'SET_WORKING'/)
  assert.match(historySource, /permission:\s*'audit\.view'/)

  const timetableDialog = timetableEditorSource.match(/<ScheduleAuditDialog[\s\S]*?\/>/)?.[0]
  assert.ok(timetableDialog)
  assert.match(timetableDialog, /timetableId=\{props\.timetable\.id\}/)
  assert.doesNotMatch(timetableDialog, /entityType=/)
  assert.doesNotMatch(timetableDialog, /entityId=/)

  const seriesDialog = seriesEditorSource.match(/<ScheduleAuditDialog[\s\S]*?\/>/)?.[0]
  assert.ok(seriesDialog)
  assert.match(seriesDialog, /entityType="Series"/)
  assert.match(seriesDialog, /entityId=\{Number\(editSeriesId\)\}/)
})
