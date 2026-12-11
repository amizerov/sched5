import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  DEFAULT_SCHEDULE_WORKSPACE_HREF,
  isScheduleWorkspaceHref
} from './schedule-workspace.ts'

test('workspace remembers schedule screens but never replaces them with the board', () => {
  assert.equal(DEFAULT_SCHEDULE_WORKSPACE_HREF, '/schedule/timetable')
  assert.equal(isScheduleWorkspaceHref('/schedule/timetable/2204/flows'), true)
  assert.equal(isScheduleWorkspaceHref('/schedule/series/158?view=list'), true)
  assert.equal(isScheduleWorkspaceHref('/schedule/audiences'), true)
  assert.equal(isScheduleWorkspaceHref('/schedule/board'), false)
  assert.equal(isScheduleWorkspaceHref('/schedule/board?week=7'), false)
  assert.equal(isScheduleWorkspaceHref('/groups'), false)
  assert.equal(isScheduleWorkspaceHref('//example.org/schedule/timetable'), false)
  assert.equal(isScheduleWorkspaceHref('/schedule/../groups'), false)
})

test('schedule shell and entry links use the remembered workspace', () => {
  const layout = readFileSync('app/schedule/layout.tsx', 'utf8')
  const sidebar = readFileSync('components/AppSidebar.tsx', 'utf8')
  const home = readFileSync('app/HomeClient.tsx', 'utf8')

  assert.match(layout, /<ScheduleWorkspaceTracker \/>/)
  assert.match(sidebar, /useScheduleWorkspaceHref\(\)/)
  assert.match(home, /useScheduleWorkspaceHref\(\)/)
})

test('working plan keeps its selected cluster for navigation outside the editor', () => {
  const source = readFileSync('app/schedule/timetable/[id]/flows/PlanFlowsClient.tsx', 'utf8')
  assert.match(source, /window\.addEventListener\('scroll', handleScroll, \{ passive: true \}\)/)
  assert.match(source, /document\.addEventListener\('pointerdown', saveBeforePointerNavigation, true\)/)
  assert.match(source, /window\.addEventListener\('pagehide', saveBeforePageLeave\)/)
  assert.match(source, /window\.addEventListener\('popstate', saveBeforePageLeave\)/)
  assert.match(source, /document\.addEventListener\('visibilitychange', saveWhenHidden\)/)
  assert.match(source, /savePlanFlowsReturnState\(data\.timetableId, expandedKeyRef\.current, latestScrollYRef\.current\)/)
  assert.match(source, /if \(!isScrollRestorationReadyRef\.current\) return/)
  assert.doesNotMatch(source, /if \(!expandedKey\) return/)
  assert.match(source, /savePlanFlowsReturnState\(data\.timetableId, cluster\.key, window\.scrollY\)/)
})

test('working plan restores scroll after sorting and type filter state are ready', () => {
  const source = readFileSync('app/schedule/timetable/[id]/flows/PlanFlowsClient.tsx', 'utf8')
  const editor = readFileSync('app/schedule/series/components/seriesEditor.tsx', 'utf8')
  assert.match(source, /clusterKey: string \| null/)
  assert.match(source, /clusterOffset\?: number \| null/)
  assert.match(source, /restoredTypeFilterKey !== currentTypeFilterStorageKey/)
  assert.match(source, /pendingReturnStateRef\.current = loadPlanFlowsReturnState\(data\.timetableId\)/)
  assert.match(source, /const savedState = pendingReturnStateRef\.current/)
  assert.match(source, /isScrollRestorationReadyRef\.current = true/)
  assert.match(source, /isScrollRestorationReadyRef\.current = false\s+router\.push\(seriesId == null/)
  assert.match(source, /frameCount < 4/)
  assert.match(source, /restoredCluster\.getBoundingClientRect\(\)\.top - restoredState\.clusterOffset/)
  assert.match(source, /window\.scrollTo\(\{ top: Math\.max\(0, targetScrollY\), behavior: 'auto' \}\)/)
  assert.match(editor, /router\.push\(planFlowReturnHref, \{ scroll: false \}\)/)
  assert.match(editor, /const planFlowReturnHref = activePlanFlow && seriesCtx\.planFlow[\s\S]*?deleteSeries\(editSeriesId\)[\s\S]*?router\.push\(planFlowReturnHref, \{ scroll: false \}\)/)
  assert.match(editor, /scroll=\{activePlanFlow && seriesCtx\.planFlow \? false : undefined\}/)
})

test('working plan hides technical coverage details and marks unknown coverage clearly', () => {
  const source = readFileSync('app/schedule/timetable/[id]/flows/PlanFlowsClient.tsx', 'utf8')
  assert.doesNotMatch(source, /isOvercoverageAlertVisible|overloadedLoadCount/)
  assert.match(source, /Не определено/)
  assert.doesNotMatch(source, /coverageClarificationCount|Для определения покрытия/)
  assert.match(source, /onClick=\{openPlanCoverage\}/)
  assert.match(source, /setCoverageDialog\(\{ load: null, loads: \[\], plan: explanation \}\)/)
  assert.match(source, /coverage-help-title/)
  assert.match(source, /Что потребуется/)
  assert.match(source, /Расчёт по данным NewStud/)
  assert.match(source, /max-h-\[calc\(100vh-2rem\)\]/)
  assert.match(source, /Расхождение с групповым расчётом/)
  assert.doesNotMatch(source, /Прежний расчёт|Добавление серий доступно|Требует уточнения|>legacy</)
  assert.match(source, /сверх плана/)
})
