import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { getTimetableCourseStorageKey, normalizeTimetableCourse } from './timetable-course-context'

const read = (relativePath: string) => readFileSync(path.join(process.cwd(), relativePath), 'utf8')

test('курс хранится в контексте конкретного расписания', () => {
	assert.equal(getTimetableCourseStorageKey(42), 'sched5.timetable.42.kurs.v1')
	assert.equal(normalizeTimetableCourse('3'), 3)
	assert.equal(normalizeTimetableCourse('99'), 6)
	assert.equal(normalizeTimetableCourse(null), 1)
})

test('начальные фильтры учебных планов берутся из рабочего расписания', () => {
	const page = read('app/educplans/page.tsx')

	assert.match(page, /listTimetablesByFaculty\(selectedFaculty\.id\)/)
	assert.match(page, /result\.rows\.find\(\(row\) => row\.isWorking\)/)
	assert.match(page, /setYearStart\(String\(academicYearStart\)\)/)
	assert.match(page, /setSemester\(String\(timetable\.semestr\)/)
	assert.match(page, /loadTimetableCourse\(timetable\.id\)/)
	assert.match(page, /Учебный год: <strong/)
	assert.doesNotMatch(page, />Рабочее расписание:<\/strong>/)
	assert.doesNotMatch(page, />Факультет:<\/strong>/)
	assert.doesNotMatch(page, /new Date\(\)/)
})
