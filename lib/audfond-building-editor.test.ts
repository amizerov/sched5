import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const read = (file: string) => readFileSync(file, 'utf8')

test('building creation requires its own permission and checks the chosen campus before inserting', () => {
  const actions = read('app/audfond/buildingActions.ts')
  const createAction = actions.slice(actions.indexOf('export async function createAudfondBuilding'))
  assert.match(createAction, /authorize\(\{ permission: 'building.create', resource: \{ type: 'university' \} \}\)[\s\S]*?mysql.getConnection/)
  assert.match(createAction, /WHERE campus_id = \? AND is_deleted = 0[\s\S]*?FOR UPDATE/)
  assert.match(createAction, /if \(existing.length\)[\s\S]*?rollback\(\)[\s\S]*?INSERT INTO building/)
  assert.match(createAction, /sched5_created, is_deleted[\s\S]*?VALUES \(\?, \?, \?, \?, \?, 1, 0/)
  assert.match(read('app/audfond/BuildingsTable.tsx'), /onCreated=\{\(id\) => \{[\s\S]*?openBuildingDetails\(id\)/)
})

test('the two editor roles have separate permissions and the temporary grant preserves other roles', () => {
  const migration = read('sql/add_audfond_editor_roles.sql')
  const bootstrap = read('sql/update_authorization_roles.sql')
  const permissionsBlock = migration.slice(migration.indexOf('INSERT INTO dbo.RolePermission'), migration.indexOf('DECLARE @admin_id'))
  for (const [role, permissions] of [
    ['building_editor', ['building.create', 'section.audfond.view']],
    ['room_editor', ['room.manage', 'section.audfond.view']]
  ] as const) {
    const installed = [...permissionsBlock.matchAll(new RegExp(`\\(N'${role}', N'([^']+)'\\)`, 'g'))].map((match) => match[1])
    assert.deepEqual(installed, permissions)
    const initial = [...bootstrap.matchAll(new RegExp(`UNION ALL SELECT N'${role}', N'([^']+)'`, 'g'))].map((match) => match[1])
    assert.deepEqual(initial, permissions)
  }
  const grant = read('sql/grant_audfond_editors_user3.sql')
  assert.match(grant, /IF @valid_to IS NULL OR @valid_to <= @now\s+THROW/)
  assert.match(grant, /WHERE code IN \(N'building_editor', N'room_editor'\)/)
  assert.match(grant, /JOIN @editor_roles AS role_row ON role_row.id = grant_row.role_id/)
  assert.doesNotMatch(grant, /DELETE\s+FROM/i)
})

test('a new room registers its building by the external ID before writing a scheduling room', () => {
  const migration = read('sql/add_audfond_editor_roles.sql')
  const roomRefs = read('lib/schedule-room-refs.ts')
  assert.match(migration, /CREATE UNIQUE INDEX UX_Building_AudfondId ON dbo.Building\(audfond_building_id\)/)
  assert.match(roomRefs, /WHERE audfond_building_id = @catalog_building_id/)
  assert.match(roomRefs, /FROM msu_sched.dbo.Campus WITH \(UPDLOCK, HOLDLOCK\)[\s\S]*?INSERT INTO msu_sched.dbo.Campus/)
  assert.match(roomRefs, /Number\(row.sched5_created\) === 1[\s\S]*?await ensureCatalogBuilding\(transaction, room\)[\s\S]*?INSERT INTO msu_sched.dbo.Room/)
  assert.match(roomRefs, /COL_LENGTH\(N'msu_sched.dbo.Building', N'audfond_building_id'\)[\s\S]*?AND audfond_building_id IS NULL/)
})

test('the migration grants both roles only to the active admin and preserves other assignments', () => {
  const migration = read('sql/add_audfond_editor_roles.sql')
  const grants = migration.slice(migration.indexOf('DECLARE @admin_id'))
  assert.match(grants, /WHERE login = N'admin' AND is_active = 1/)
  assert.match(grants, /WHERE grant_row.user_id = @admin_id[\s\S]*?role_row.code IN \(N'building_editor', N'room_editor'\)/)
  assert.match(grants, /INSERT INTO dbo.UserRoleScope[\s\S]*?SELECT @admin_id, role_row.id, N'university', NULL[\s\S]*?WHERE role_row.code IN \(N'building_editor', N'room_editor'\)[\s\S]*?NOT EXISTS/)
  assert.doesNotMatch(grants, /DELETE\s+FROM|N'user3'|N'system_admin'/i)
})
