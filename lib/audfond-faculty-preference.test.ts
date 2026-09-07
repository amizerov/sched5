import assert from 'node:assert/strict'
import test, { after, beforeEach } from 'node:test'

import {
  AUDFOND_FACULTY_PREFERENCE_KEY,
  loadAudfondFacultyPreference,
  resolveAudfondFaculty,
  saveAudfondAllFacultiesPreference,
  saveAudfondFacultyPreference
} from './audfond-faculty-preference.ts'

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
const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window')

Object.defineProperty(globalThis, 'window', {
  configurable: true,
  value: { localStorage: localStorageMock }
})

beforeEach(() => localStorageMock.clear())

after(() => {
  if (originalWindow) Object.defineProperty(globalThis, 'window', originalWindow)
  else Reflect.deleteProperty(globalThis, 'window')
})

test('auditorium fund falls back to the schedule faculty before its own choice', () => {
  assert.equal(loadAudfondFacultyPreference(), null)
  assert.deepEqual(resolveAudfondFaculty({ id: 10, name: 'Faculty A' }), { id: 10, name: 'Faculty A' })
})

test('auditorium fund stores its faculty without changing the schedule faculty keys', () => {
  localStorageMock.setItem('selectedFacultyId', '10')
  localStorageMock.setItem('selectedFaculty', 'Faculty A')

  saveAudfondFacultyPreference({ id: 20, name: 'Faculty B' })

  assert.deepEqual(resolveAudfondFaculty({ id: 10, name: 'Faculty A' }), { id: 20, name: 'Faculty B' })
  assert.equal(localStorageMock.getItem('selectedFacultyId'), '10')
  assert.equal(localStorageMock.getItem('selectedFaculty'), 'Faculty A')
  assert.ok(localStorageMock.getItem(AUDFOND_FACULTY_PREFERENCE_KEY))
})

test('explicit all-faculties choice overrides the schedule faculty', () => {
  saveAudfondAllFacultiesPreference()

  assert.deepEqual(loadAudfondFacultyPreference(), { mode: 'all' })
  assert.equal(resolveAudfondFaculty({ id: 10, name: 'Faculty A' }), null)
})
