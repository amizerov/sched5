import assert from 'node:assert/strict'
import test from 'node:test'
import { teacherDirectoryNameKey, teacherNameMatch, teacherNameWords } from './teacher-directory-matching'

const score = (query: string, name: string) => teacherNameMatch(teacherNameWords(query), teacherNameWords(name))

test('привязка требует совпадения полного ФИО, хотя поиск допускает инициалы и опечатки', () => {
  const key = teacherDirectoryNameKey('Семёнова Елена Игоревна')
  assert.equal(teacherDirectoryNameKey('  ЕЛЕНА ИГОРЕВНА СЕМЕНОВА '), key)
  assert.notEqual(teacherDirectoryNameKey('Семёнова Е. И.'), key)
  assert.notEqual(teacherDirectoryNameKey('Семнова Елена Игоревна'), key)
})

test('поиск ФИО учитывает порядок слов, инициалы, дефисы и ё', () => {
  const name = 'Семенова-Орлова Елена Игоревна'
  assert.equal(score('Елена Игоревна Семёнова Орлова', name), 0)
  assert.ok(score('Семёнова-Орлова Е. И.', name) !== null)
  assert.equal(score('Орлова Пётр', name), null)
})

test('точная фамилия выше вариантов с опечаткой', () => {
  const name = 'Смирнов Антон Дмитриевич'
  for (const query of ['Смрнов', 'Смиирнов', 'Смирнав', 'Смиронв']) {
    const fuzzy = score(query, name)
    assert.ok(fuzzy !== null && fuzzy > (score('Смирнов', name) ?? Infinity), query)
  }
  assert.equal(score('Смрино', name), null)
})
