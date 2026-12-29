import assert from 'node:assert/strict'
import test from 'node:test'
import { searchSavedAudiences } from './audience-picker-search'

const items = [
  { audience: { name: 'Поток 101–106', shortName: null } },
  { audience: { name: 'Практикум', shortName: null, parentAudienceName: '101' } },
  { audience: { name: '101_2ин', shortName: null, parentAudienceName: '101' } },
  { audience: { name: '101', shortName: null } }
]

test('ranks the exact group, a named subgroup and a subgroup matched by parent before a stream mention', () => {
  assert.deepEqual(searchSavedAudiences(items, '101').map(({ audience }) => audience.name), [
    '101', '101_2ин', 'Практикум', 'Поток 101–106'
  ])
})

test('ignores case and matches a subgroup with spaces instead of separators', () => {
  assert.deepEqual(searchSavedAudiences(items, ' 101 - 2ИН '), [items[2]])
  assert.deepEqual(searchSavedAudiences(items, '101 практикум'), [items[1]])
})

test('finds a short name and preserves the usual list when the query is empty', () => {
  const withAlias = [{ audience: { name: 'Группа вычислительной математики', shortName: 'Ё101' } }]
  assert.deepEqual(searchSavedAudiences(withAlias, 'е101'), withAlias)
  assert.deepEqual(searchSavedAudiences(items, '999'), [])
  assert.equal(searchSavedAudiences(items, '  '), items)
})
