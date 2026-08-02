import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import test from 'node:test'

const source = readFileSync(
  path.join(process.cwd(), 'sql', 'fetch_teachers_for_discipline.sql'),
  'utf8',
)

const applicationQuery = source.slice(
  source.indexOf('-- APP_QUERY_BEGIN') + '-- APP_QUERY_BEGIN'.length,
)

test('нагрузка дисциплины читается из Teacher_Activity один раз', () => {
  const reads = applicationQuery.match(
    /FROM\s+nagruzka\.dbo\.Teacher_Activity\s+AS\s+activity/gi,
  ) ?? []

  assert.equal(reads.length, 1)
  assert.match(applicationQuery, /CREATE TABLE #Activity/)
})

test('основной список выбирает один лучший уровень плана, затем факта текущего года', () => {
  assert.match(
    applicationQuery,
    /WHEN activity\.plan_fact = 1 THEN activity\.activity_match_level\s+ELSE 3 \+ activity\.activity_match_level/,
  )
  assert.match(
    applicationQuery,
    /activity\.source_year = @academic_year_start\s+AND activity\.target_faculty = @faculty_nfirm/,
  )
})

test('история Философии не может включать другой факультет или текущий год', () => {
  const historyLevel = applicationQuery.match(
    /SELECT @history_match_level[\s\S]*?SET @history_match_code/,
  )?.[0] ?? ''
  const historyInsert = applicationQuery.match(
    /INSERT INTO #HistoryActivity[\s\S]*?END;/,
  )?.[0] ?? ''

  for (const historyBlock of [historyLevel, historyInsert]) {
    assert.match(historyBlock, /activity\.target_faculty = @faculty_nfirm/)
    assert.match(historyBlock, /activity\.source_year < @academic_year_start/)
    assert.doesNotMatch(historyBlock, /OR @main_source_code = 'plan'/)
  }
})

test('история загружается по запросу, а одинаковые ФИО разделяются по teacher_id', () => {
  assert.match(applicationQuery, /IF @include_history = 1/)
  assert.match(applicationQuery, /PARTITION BY activity\.teacher_id/)
  assert.match(applicationQuery, /teacher\.Prk_Teacher AS teacher_id/)
})
