import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  assertSeriesSubjectConsistency,
  ensureLocalSubjectFromNewStud,
  type SubjectReferenceRequestSource
} from './subject-references'

const actionsSource = readFileSync('app/schedule/series/new/actions.ts', 'utf8')
const editorSource = readFileSync('app/schedule/series/components/seriesEditor.tsx', 'utf8')

function createSubjectSource() {
  const newStudSubjects = new Map<number, string>([
    [411908, 'Направления современной биологии']
  ])
  const localSubjects = new Map<number, string>()
  let insertCount = 0
  let subjectId: number | null = null

  const source = {
    request() {
      return {
        input(name: string, _type: unknown, value: unknown) {
          if (name === 'subject_id') subjectId = Number(value)
          return this
        },
        async query(command: string) {
          assert.doesNotMatch(command, /nagruzka/i)
          assert.match(command, /NewStud\.dbo\.Subject_Name/)
          assert.match(command, /sn\.PrK_Subject_Name = @subject_id/)
          assert.match(command, /INSERT INTO msu_sched\.dbo\.Subject \(id, \[Name\]\)/)

          const canonicalName = subjectId == null ? null : newStudSubjects.get(subjectId)
          if (!canonicalName || subjectId == null) {
            throw new Error(`Каноническая дисциплина subject_id=${subjectId} не найдена в NewStud.dbo.Subject_Name.`)
          }
          let wasCreated = false
          if (!localSubjects.has(subjectId)) {
            localSubjects.set(subjectId, canonicalName)
            insertCount += 1
            wasCreated = true
          }
          return {
            recordset: [{
              local_subject_id: subjectId,
              local_subject_name: localSubjects.get(subjectId),
              was_created: wasCreated
            }]
          }
        }
      }
    }
  } as SubjectReferenceRequestSource

  return {
    source,
    localSubjects,
    get insertCount() { return insertCount }
  }
}

test('missing local subject is created from the exact NewStud id and name', async () => {
  const database = createSubjectSource()

  const ensured = await ensureLocalSubjectFromNewStud(database.source, 411908)

  assert.deepEqual(ensured, {
    id: 411908,
    name: 'Направления современной биологии',
    created: true
  })
  assert.equal(database.localSubjects.get(411908), 'Направления современной биологии')
  assert.equal(database.insertCount, 1)
})

test('subject synchronization is idempotent', async () => {
  const database = createSubjectSource()

  await ensureLocalSubjectFromNewStud(database.source, 411908)
  const second = await ensureLocalSubjectFromNewStud(database.source, 411908)

  assert.equal(second.id, 411908)
  assert.equal(second.created, false)
  assert.equal(database.localSubjects.size, 1)
  assert.equal(database.insertCount, 1)
})

test('subject absent from NewStud aborts with its exact id', async () => {
  const database = createSubjectSource()

  await assert.rejects(
    () => ensureLocalSubjectFromNewStud(database.source, 999999),
    /subject_id=999999.*NewStud\.dbo\.Subject_Name/
  )
  assert.equal(database.localSubjects.size, 0)
})

test('stale nagruzka subject id is rejected against the canonical plan load id', () => {
  assert.throws(
    () => assertSeriesSubjectConsistency(1037343, [411908]),
    /seriesData\.subjectId=1037343, planLoad\.subjectId=411908/
  )
})

test('SaveSeriesTemplate receives only the ensured canonical local subject id', () => {
  assert.match(actionsSource, /ensureLocalSubjectFromNewStud\(transaction, canonicalSubjectId\)/)
  assert.match(actionsSource, /input\('subject_id', sql\.Int, localSubject\.id\)/)
  assert.match(actionsSource, /EXEC msu_sched\.\.SaveSeriesTemplate/)
  assert.doesNotMatch(actionsSource, /input\('subject_id', sql\.Int, seriesData\.subjectId/)
  assert.match(actionsSource, /'planLoads\[\]\.subjectId'/)
  assert.match(actionsSource, /'dbo\.Subject\.id': localSubject\.id/)
})

test('plan-load subject identity is preserved independently of teacher matching', () => {
  assert.match(editorSource, /subjectId: formData\.subjectId/)
  assert.match(editorSource, /subjectId: load\.subjectId/)
  assert.match(editorSource, /subjectOrderId: formData\.subjectOrderId \?\? null/)
})
