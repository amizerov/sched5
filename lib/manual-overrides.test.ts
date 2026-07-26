import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import test from 'node:test'
// @ts-ignore Node's type-stripping test runner requires explicit TypeScript extensions.
import {
  ALL_MANUAL_OVERRIDE_BITS,
  ALL_INDIVIDUAL_CHANGE_BITS,
  MANUAL_OVERRIDE_MASK,
  applyTemplateSavePolicy,
  getManualOverrideMask,
  type ManualOverrideLesson
} from './manual-overrides.ts'

const factualLesson: ManualOverrideLesson = {
  date: '2025-09-24',
  startTime: '10:15',
  endTime: '11:45',
  subject: 'Биохимия',
  lessonType: 'Лекция',
  prepods: ['ИВАНОВ И.И.'],
  groups: ['Поток 3к. 1'],
  audienceIds: [146],
  roomId: 595,
  auditoriya: 'Ауд. 126, 6-п (30 мест)',
  comment: 'Нужен проектор',
  lockMask: 3,
  isManualOverride: false,
  manualOverrideMask: 0,
  manualOverrideAt: null
}

function changed(patch: Partial<ManualOverrideLesson>): ManualOverrideLesson {
  return { ...factualLesson, ...patch }
}

test('an unchanged lesson has no manual override bits', () => {
  assert.equal(getManualOverrideMask(factualLesson, changed({})), 0)
})

test('TIME bit covers date and lesson interval', () => {
  assert.equal(
    getManualOverrideMask(factualLesson, changed({ startTime: '12:00', endTime: '13:30' })),
    MANUAL_OVERRIDE_MASK.TIME
  )
})

test('TEACHERS bit covers the complete teacher list', () => {
  assert.equal(
    getManualOverrideMask(factualLesson, changed({ prepods: ['ПЕТРОВ П.П.', 'СИДОРОВА А.А.'] })),
    MANUAL_OVERRIDE_MASK.TEACHERS
  )
})

test('GROUPS bit covers displayed groups and canonical audience ids', () => {
  assert.equal(
    getManualOverrideMask(factualLesson, changed({ groups: ['Поток 3к. 2'], audienceIds: [147] })),
    MANUAL_OVERRIDE_MASK.GROUPS
  )
})

test('ROOM bit covers room id and the saved factual room label', () => {
  assert.equal(
    getManualOverrideMask(factualLesson, changed({ roomId: 600, auditoriya: 'Ауд. М-1 (230 мест)' })),
    MANUAL_OVERRIDE_MASK.ROOM
  )
})

test('DETAILS bit covers subject, lesson type, comment and lock mask', () => {
  for (const patch of [
    { subject: 'Физиология растений' },
    { lessonType: 'Лабораторная работа' },
    { comment: 'Перенос по просьбе деканата' },
    { lockMask: 31 }
  ]) {
    assert.equal(
      getManualOverrideMask(factualLesson, changed(patch)),
      MANUAL_OVERRIDE_MASK.DETAILS
    )
  }
})

test('a new individual lesson receives the editable-field mask 31 without cancellation', () => {
  assert.equal(getManualOverrideMask(null, factualLesson), ALL_INDIVIDUAL_CHANGE_BITS)
  assert.equal(ALL_INDIVIDUAL_CHANGE_BITS, 31)
  assert.equal(ALL_MANUAL_OVERRIDE_BITS, 63)
})

test('changes in every protected field produce the combined mask 31', () => {
  assert.equal(
    getManualOverrideMask(factualLesson, changed({
      date: '2025-09-25',
      prepods: ['ПЕТРОВ П.П.'],
      groups: ['Поток 3к. 2'],
      audienceIds: [147],
      roomId: 777,
      auditoriya: 'Ауд. М-1 (230 мест)',
      comment: 'Все поля изменены'
    })),
    ALL_INDIVIDUAL_CHANGE_BITS
  )
})

test('cancelling a planned occurrence sets only the cancellation bit', () => {
  assert.equal(
    getManualOverrideMask(factualLesson, changed({ isCancelled: true })),
    MANUAL_OVERRIDE_MASK.CANCELLED
  )
})

const templateValues: Partial<ManualOverrideLesson> = {
  date: '2025-09-25',
  startTime: '08:30',
  endTime: '10:00',
  subject: 'Физиология растений',
  lessonType: 'Лабораторная работа',
  prepods: ['ШАБЛОННЫЙ П.П.'],
  groups: ['Шаблонный поток'],
  audienceIds: [999],
  roomId: 777,
  auditoriya: 'Шаблонная аудитория',
  comment: null,
  lockMask: 0
}

for (const [field, bit] of Object.entries(MANUAL_OVERRIDE_MASK)) {
  test(`template-safe preserves the complete factual lesson when ${field} bit is set`, () => {
    const manualLesson: ManualOverrideLesson = {
      ...factualLesson,
      isManualOverride: true,
      manualOverrideMask: bit,
      manualOverrideAt: '2026-07-24T10:00:00.000Z'
    }

    assert.deepEqual(
      applyTemplateSavePolicy(manualLesson, templateValues, 'template-safe'),
      manualLesson
    )
  })
}

test('template-safe also preserves a lesson with the combined mask 31', () => {
  const manualLesson = {
    ...factualLesson,
    isManualOverride: true,
    manualOverrideMask: ALL_MANUAL_OVERRIDE_BITS
  }
  assert.deepEqual(
    applyTemplateSavePolicy(manualLesson, templateValues, 'template-safe'),
    manualLesson
  )
})

test('template-safe updates an unmodified lesson from the template', () => {
  const result = applyTemplateSavePolicy(factualLesson, templateValues, 'template-safe')
  assert.equal(result.subject, templateValues.subject)
  assert.equal(result.roomId, templateValues.roomId)
  assert.deepEqual(result.prepods, templateValues.prepods)
  assert.equal(result.isManualOverride, false)
  assert.equal(result.manualOverrideMask, 0)
})

test('template-overwrite replaces manual values and resets all override metadata', () => {
  const manualLesson = {
    ...factualLesson,
    isManualOverride: true,
    manualOverrideMask: ALL_MANUAL_OVERRIDE_BITS,
    manualOverrideAt: '2026-07-24T10:00:00.000Z'
  }
  const result = applyTemplateSavePolicy(manualLesson, templateValues, 'template-overwrite')

  assert.equal(result.date, templateValues.date)
  assert.equal(result.subject, templateValues.subject)
  assert.deepEqual(result.prepods, templateValues.prepods)
  assert.deepEqual(result.audienceIds, templateValues.audienceIds)
  assert.equal(result.roomId, templateValues.roomId)
  assert.equal(result.comment, null)
  assert.equal(result.lockMask, 0)
  assert.equal(result.isManualOverride, false)
  assert.equal(result.manualOverrideMask, 0)
  assert.equal(result.manualOverrideAt, null)
})

test('manual-list does not apply template values', () => {
  assert.deepEqual(
    applyTemplateSavePolicy(factualLesson, templateValues, 'manual-list'),
    factualLesson
  )
})

test('server synchronization excludes manual rows from safe MERGE updates', () => {
  const source = readFileSync(
    path.join(process.cwd(), 'app', 'schedule', 'series', '[id]', 'actions.ts'),
    'utf8'
  )

  assert.match(
    source,
    /@template_safe = 1[\s\S]*?ISNULL\(target\.is_manual_override, 0\) = 1[\s\S]*?ISNULL\(target\.is_cancelled, 0\) = 1/
  )
})

test('server synchronization changes teacher and audience links only for resolved non-preserved rows', () => {
  const source = readFileSync(
    path.join(process.cwd(), 'app', 'schedule', 'series', '[id]', 'actions.ts'),
    'utf8'
  )

  const teacherDelete = /DELETE links[\s\S]*?x_Schedule_Prepod AS links[\s\S]*?INNER JOIN @Resolved AS resolved[\s\S]*?resolved\.schedule_id = links\.schedule_id/
  const audienceDelete = /DELETE links[\s\S]*?x_Schedule_Audience AS links[\s\S]*?INNER JOIN @Resolved AS resolved[\s\S]*?resolved\.schedule_id = links\.schedule_id/
  assert.match(source, teacherDelete)
  assert.match(source, audienceDelete)
})

test('server synchronization never deletes a manual row in template-safe mode', () => {
  const source = readFileSync(
    path.join(process.cwd(), 'app', 'schedule', 'series', '[id]', 'actions.ts'),
    'utf8'
  )

  assert.match(
    source,
    /@template_safe = 1[\s\S]*?ISNULL\(s\.is_manual_override, 0\) = 0[\s\S]*?ISNULL\(s\.is_cancelled, 0\) = 0/
  )
})

test('template regeneration matches an individual occurrence by stable slot identity first', () => {
  const source = readFileSync(
    path.join(process.cwd(), 'app', 'schedule', 'series', 'components', 'seriesEditor.tsx'),
    'utf8'
  )

  assert.match(source, /const existingBySlotOccurrence = new Map<string, LessonRecord>\(\)/)
  assert.match(source, /existingBySlotOccurrence\.get\(slotOccurrenceKey\)/)
  assert.match(source, /seriesSlotId: lesson\.seriesSlotId \?\? existingRecord\?\.seriesSlotId \?\? null/)
})

test('server keeps a supplied slot identity instead of remapping it by changed coordinates', () => {
  const source = readFileSync(
    path.join(process.cwd(), 'app', 'schedule', 'series', '[id]', 'actions.ts'),
    'utf8'
  )

  assert.match(
    source,
    /WHERE incoming\.series_slot_id IS NULL\s+AND incoming\.occurrence_no IS NOT NULL/
  )
})
