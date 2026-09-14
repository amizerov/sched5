import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test, { after, beforeEach } from 'node:test'
import {
  FACULTY_CHANGED_EVENT,
  clearFacultyFromSession,
  loadFacultyFromSession,
  saveFacultyToSession,
  type FacultyChangedEventDetail
} from './facultySession.ts'
import {
  DEFAULT_SCHEDULE_WORKSPACE_HREF,
  loadScheduleWorkspaceHref,
  SCHEDULE_WORKSPACE_CHANGED_EVENT,
  SCHEDULE_WORKSPACE_STORAGE_KEY
} from './schedule-workspace.ts'
import { SERIES_CONTEXT_STORAGE_KEY } from './series-context-storage.ts'

class MemoryStorage {
  private readonly values = new Map<string, string>()

  getItem(key: string): string | null {
    return this.values.get(key) ?? null
  }

  setItem(key: string, value: string): void {
    this.values.set(key, String(value))
  }

  removeItem(key: string): void {
    this.values.delete(key)
  }

  clear(): void {
    this.values.clear()
  }
}

const localStorageMock = new MemoryStorage()
const sessionStorageMock = new MemoryStorage()
const browserEvents = new EventTarget()
const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window')
const originalLocalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')

Object.defineProperty(globalThis, 'window', {
  configurable: true,
  value: Object.assign(browserEvents, {
    localStorage: localStorageMock,
    sessionStorage: sessionStorageMock
  })
})
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: localStorageMock
})

beforeEach(() => {
  localStorageMock.clear()
  sessionStorageMock.clear()
})

after(() => {
  if (originalWindow) Object.defineProperty(globalThis, 'window', originalWindow)
  else Reflect.deleteProperty(globalThis, 'window')
  if (originalLocalStorage) Object.defineProperty(globalThis, 'localStorage', originalLocalStorage)
  else Reflect.deleteProperty(globalThis, 'localStorage')
})

function faculty(id: number, name: string): Parameters<typeof saveFacultyToSession>[0] {
  return { Nfirm: id, Firm_Name: name } as Parameters<typeof saveFacultyToSession>[0]
}

test('changing faculty resets the saved schedule entry point and persisted series context', () => {
  localStorageMock.setItem('selectedFaculty', 'Faculty A')
  localStorageMock.setItem('selectedFacultyId', '10')
  localStorageMock.setItem('unrelated-ui-setting', 'keep-me')
  sessionStorageMock.setItem(SCHEDULE_WORKSPACE_STORAGE_KEY, '/schedule/series/1434')
  sessionStorageMock.setItem(SERIES_CONTEXT_STORAGE_KEY, JSON.stringify({
    timetableId: 2204,
    timetableName: 'Old timetable',
    educPlanId: 671,
    subPlanId: 2470,
    planFlow: { originHref: '/schedule/timetable/2204/flows' },
    subjectId: 155,
    lessonTypeId: 2,
    compTermId: 99,
    editorSessionKey: 'old-editor',
    defaultPrepodId: 7,
    hoursPerWeek: 3,
    kurs: 1,
    semestr: 'Осенний'
  }))

  let workspaceEventHref: string | null = null
  let facultyEvent: FacultyChangedEventDetail | null = null
  const handleWorkspace = (event: Event) => {
    workspaceEventHref = event instanceof CustomEvent ? event.detail as string : null
  }
  const handleFaculty = (event: Event) => {
    facultyEvent = event instanceof CustomEvent ? event.detail as FacultyChangedEventDetail : null
  }
  window.addEventListener(SCHEDULE_WORKSPACE_CHANGED_EVENT, handleWorkspace)
  window.addEventListener(FACULTY_CHANGED_EVENT, handleFaculty)

  saveFacultyToSession(faculty(20, 'Faculty B'))

  window.removeEventListener(SCHEDULE_WORKSPACE_CHANGED_EVENT, handleWorkspace)
  window.removeEventListener(FACULTY_CHANGED_EVENT, handleFaculty)

  assert.equal(loadScheduleWorkspaceHref(), DEFAULT_SCHEDULE_WORKSPACE_HREF)
  assert.equal(workspaceEventHref, DEFAULT_SCHEDULE_WORKSPACE_HREF)
  assert.deepEqual(JSON.parse(sessionStorageMock.getItem(SERIES_CONTEXT_STORAGE_KEY) ?? ''), {
    faculty: { id: 20, name: 'Faculty B' }
  })
  assert.deepEqual(loadFacultyFromSession(), { id: 20, name: 'Faculty B' })
  assert.deepEqual(facultyEvent, {
    id: 20,
    name: 'Faculty B',
    previousId: 10,
    didChange: true
  })
  assert.equal(localStorageMock.getItem('unrelated-ui-setting'), 'keep-me')
})

test('saving the same faculty does not reset schedule state', () => {
  localStorageMock.setItem('selectedFaculty', 'Faculty A')
  localStorageMock.setItem('selectedFacultyId', '10')
  sessionStorageMock.setItem(SCHEDULE_WORKSPACE_STORAGE_KEY, '/schedule/timetable/2204/flows')
  const existingContext = JSON.stringify({ timetableId: 2204, subjectId: 155 })
  sessionStorageMock.setItem(SERIES_CONTEXT_STORAGE_KEY, existingContext)

  let workspaceEventCount = 0
  const handleWorkspace = () => { workspaceEventCount += 1 }
  window.addEventListener(SCHEDULE_WORKSPACE_CHANGED_EVENT, handleWorkspace)
  saveFacultyToSession(faculty(10, 'Faculty A'))
  window.removeEventListener(SCHEDULE_WORKSPACE_CHANGED_EVENT, handleWorkspace)

  assert.equal(loadScheduleWorkspaceHref(), '/schedule/timetable/2204/flows')
  assert.equal(sessionStorageMock.getItem(SERIES_CONTEXT_STORAGE_KEY), existingContext)
  assert.equal(workspaceEventCount, 0)
})

test('clearing an unassigned faculty also removes the previous schedule context', () => {
  localStorageMock.setItem('selectedFaculty', 'Previous Faculty')
  localStorageMock.setItem('selectedFacultyId', '10')
  sessionStorageMock.setItem(SCHEDULE_WORKSPACE_STORAGE_KEY, '/schedule/timetable/2204')
  sessionStorageMock.setItem(SERIES_CONTEXT_STORAGE_KEY, JSON.stringify({ timetableId: 2204 }))

  clearFacultyFromSession()

  assert.equal(loadFacultyFromSession(), null)
  assert.equal(loadScheduleWorkspaceHref(), DEFAULT_SCHEDULE_WORKSPACE_HREF)
  assert.equal(sessionStorageMock.getItem(SERIES_CONTEXT_STORAGE_KEY), null)
})

test('home clears a saved faculty for a rectorate account without faculty binding', () => {
  const home = readFileSync('app/HomeClient.tsx', 'utf8')
  assert.match(home, /if \(!canSelectAnyFaculty\)[\s\S]*?clearFacultyFromSession\(\)[\s\S]*?setSelectedFaculty\(null\)/)
  assert.match(home, /Ректорат · без привязки к факультету/)
})

test('no saved screen of the previous faculty remains a schedule entry point', () => {
  const previousFacultyHrefs = [
    '/schedule/series/1434',
    '/schedule/series/new',
    '/schedule/timetable/2204',
    '/schedule/timetable/2204/flows'
  ]

  for (const href of previousFacultyHrefs) {
    localStorageMock.setItem('selectedFaculty', 'Faculty A')
    localStorageMock.setItem('selectedFacultyId', '10')
    sessionStorageMock.setItem(SCHEDULE_WORKSPACE_STORAGE_KEY, href)

    saveFacultyToSession(faculty(20, 'Faculty B'))

    assert.equal(loadScheduleWorkspaceHref(), DEFAULT_SCHEDULE_WORKSPACE_HREF)
  }
})

test('workspace hook and mounted SeriesContext provider subscribe to faculty reset events', () => {
  const hook = readFileSync('components/useScheduleWorkspaceHref.ts', 'utf8')
  const provider = readFileSync('app/schedule/SeriesContext.tsx', 'utf8')

  assert.match(hook, /window\.addEventListener\(SCHEDULE_WORKSPACE_CHANGED_EVENT, handleChange\)/)
  assert.match(provider, /window\.addEventListener\(FACULTY_CHANGED_EVENT, handleFacultyChanged\)/)
  assert.match(provider, /if \(!detail\?\.didChange\) return/)
  assert.match(provider, /\.\.\.DEFAULT_STATE,[\s\S]*?faculty: \{ id: detail\.id, name: detail\.name \}/)
})
