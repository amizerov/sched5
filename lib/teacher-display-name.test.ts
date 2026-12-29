import assert from 'node:assert/strict'
import test from 'node:test'
import { compactTeacherName } from './teacher-display-name'

test('shortens full names, preserving existing initials and the surname', () => {
  assert.equal(compactTeacherName('ИВАНОВ АЛЕКСЕЙ ВИКТОРОВИЧ'), 'Иванов А.В.')
  assert.equal(compactTeacherName('СИДОРОВА Е.В.'), 'Сидорова Е.В.')
  assert.equal(compactTeacherName('А. В. ПЕТРОВА-СИДОРОВА'), 'Петрова-Сидорова А.В.')
  assert.equal(compactTeacherName('Ким'), 'Ким')
})
