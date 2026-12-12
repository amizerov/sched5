import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  buildSeriesEditorFromPlanHref,
  parsePlanFlowsSelection,
  resolveSeriesPlanNavigation
} from './series-plan-navigation'

const series = {
  id: '1709',
  timetableId: 2211,
  academicYearStart: 2026,
  semestr: 1
}
const link = { educPlanId: 673, nfirm: 2, yearEnter: 2025, numTerm: 3, compTermId: 157, classTypeId: 1 }
const other = { ...link, educPlanId: 866, nfirm: 5, compTermId: 535 }

test('board uses the persisted link and not a previous plan or the saved primary plan', () => {
  const result = resolveSeriesPlanNavigation({
    ...series, educPlanId: 100, kursNumber: 1, navigationLoads: [link]
  }, { educPlanId: 100, kurs: 1, focus: { compTermId: 999, classTypeId: 1 } })
  assert.equal(result.plansHref, '/schedule/timetable/2211')
  assert.deepEqual(result.options.map((option) => option.href), [
    '/schedule/timetable/2211/flows?planId=673&kurs=2&seriesId=1709&nfirm=2&compTermId=157&classTypeId=1'
  ])
})

test('multiple plans require a choice unless the originating load is still linked', () => {
  const multi = { ...series, navigationLoads: [link, other] }
  assert.equal(resolveSeriesPlanNavigation(multi).options.length, 2)
  const editorUrl = new URL(buildSeriesEditorFromPlanHref(1709, {
    educPlanId: other.educPlanId, kurs: 2, facultyId: other.nfirm, linkedSeriesId: 1709, focus: other
  }), 'https://sched5.local')
  const origin = parsePlanFlowsSelection(Object.fromEntries(editorUrl.searchParams))
  assert.ok(origin)
  const result = resolveSeriesPlanNavigation(multi, origin)
  assert.equal(result.options.length, 1)
  assert.match(result.options[0].href, /planId=866&kurs=2/)
  assert.equal(resolveSeriesPlanNavigation(multi, { ...origin, focus: undefined }).options.length, 2)
  assert.equal(resolveSeriesPlanNavigation(multi, { ...origin, focus: link }).options.length, 2)
})

test('unlinked series uses its complete saved context or returns to current plans', () => {
  assert.deepEqual(resolveSeriesPlanNavigation(series), { plansHref: '/schedule/timetable/2211', options: [] })
  assert.equal(resolveSeriesPlanNavigation({ ...series, educPlanId: 673, kursNumber: 1 }).options[0].href,
    '/schedule/timetable/2211/flows?planId=673&kurs=1')
  assert.equal(resolveSeriesPlanNavigation({ ...series, educPlanId: 673 }).options.length, 0)
  assert.equal(resolveSeriesPlanNavigation({ ...series, navigationLoads: [{ ...link, numTerm: 4 }] }).options.length, 0)
  assert.equal(parsePlanFlowsSelection({ planId: '673' }), null)
  assert.equal(parsePlanFlowsSelection({ planId: '673', kurs: '2', seriesId: '1709' }), null)
})

test('pending editor blocks both links and the flows page takes its plan from the URL', () => {
  const editor = readFileSync('app/schedule/series/components/seriesEditor.tsx', 'utf8')
  const header = readFileSync('components/AppHeader.tsx', 'utf8')
  const client = readFileSync('app/schedule/timetable/[id]/flows/PlanFlowsClient.tsx', 'utf8')
  const page = readFileSync('app/schedule/timetable/[id]/flows/page.tsx', 'utf8')
  assert.match(editor, /if \(isLoading\)[\s\S]*?<AppShell seriesPlanNavigation=\{isEditMode \? null : undefined\}/)
  assert.match(editor, /setSeriesPlanNavigation\(resolveSeriesPlanNavigation\(data.series, originSelection\)\)/)
  assert.match(header, /seriesPlanNavigation\?\.plansHref \?\? undefined/)
  assert.match(header, /planChoices.length > 1/)
  assert.match(page, /if \(!selection\) redirect\(`\/schedule\/timetable\/\$\{timetableId\}`\)/)
  assert.match(client, /const \{ educPlanId, kurs, linkedSeriesId, facultyId \} = selection/)
})
