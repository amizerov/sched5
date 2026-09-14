import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
// @ts-ignore Node's type-stripping test runner requires explicit TypeScript extensions.
import { SECTION_PERMISSION_CODES } from './auth/authorization-core.ts'

const read = (path: string) => readFileSync(path, 'utf8')

test('каталог содержит разрешение для каждого закрываемого раздела', () => {
  assert.deepEqual(SECTION_PERMISSION_CODES, [
    'section.schedule.view',
    'section.educplans.view',
    'section.groups.view',
    'section.audfond.view',
    'section.reports.view',
    'section.settings.view'
  ])

  const migration = read('sql/update_authorization_roles.sql')
  for (const permission of SECTION_PERMISSION_CODES) assert.match(migration, new RegExp(permission.replaceAll('.', '\\.')))
})

test('room_manager получает только раздел аудиторного фонда', () => {
  const migration = read('sql/update_authorization_roles.sql')
  const mappings = [...migration.matchAll(/UNION ALL SELECT N'room_manager', N'([^']+)'/g)]
    .map((match) => match[1])
    .filter((permission) => permission.startsWith('section.'))
  assert.deepEqual(mappings, ['section.audfond.view'])
})

test('меню и главная страница фильтруют разделы по серверным разрешениям', () => {
  const sidebar = read('components/AppSidebar.tsx')
  const home = read('app/HomeClient.tsx')
  const profileApi = read('app/api/profile/route.ts')
  assert.match(sidebar, /profile\?\.sectionPermissions\.includes\(item\.permission\)/)
  assert.match(sidebar, /fetch\('\/api\/profile', \{ cache: 'no-store' \}\)/)
  assert.doesNotMatch(sidebar, /if \(cached\)[\s\S]{0,80}else\s*\{\s*fetch\('\/api\/profile'/)
  assert.match(home, /sectionPermissions\.includes\(module\.permission\)/)
  assert.match(profileApi, /getCurrentSectionPermissions\(\)/)
})

test('прямые маршруты защищены серверными layout и page guard', () => {
  const expected: Array<[string, string]> = [
    ['app/schedule/layout.tsx', 'section.schedule.view'],
    ['app/educplans/layout.tsx', 'section.educplans.view'],
    ['app/groups/layout.tsx', 'section.groups.view'],
    ['app/audfond/layout.tsx', 'section.audfond.view'],
    ['app/settings/layout.tsx', 'section.settings.view'],
    ['app/reports/page.tsx', 'section.reports.view'],
    ['app/reports/room-occupancy/page.tsx', 'section.audfond.view']
  ]
  for (const [path, permission] of expected) assert.match(read(path), new RegExp(permission.replaceAll('.', '\\.')), path)

  const guard = read('components/SectionAccessLayout.tsx')
  assert.match(guard, /authorizeSectionAccess\(permissions\)/)
  assert.match(guard, /redirect\('\/'\)/)
})

test('список разделов читается из назначений активных ролей и сроков', () => {
  const sql = read('sql/get_current_actor_section_permissions.sql')
  assert.match(sql, /-- APP_QUERY_START/)
  assert.match(sql, /RolePermission/)
  assert.match(sql, /Permission/)
  assert.match(sql, /scope\.valid_from/)
  assert.match(sql, /scope\.valid_to/)
  assert.doesNotMatch(sql, /OPENJSON|ISJSON|TRY_CONVERT/)
})
