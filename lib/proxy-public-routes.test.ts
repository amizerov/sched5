import assert from 'node:assert/strict'
import test from 'node:test'
import { isPublicRoute } from '../proxy.ts'

test('встроенная документация доступна без сессии', () => {
  assert.equal(isPublicRoute('/help'), true)
  assert.equal(isPublicRoute('/help/system-overview'), true)
  assert.equal(isPublicRoute('/help/architecture/autoscheduling-v1'), true)
})

test('исключение для справки не открывает соседние маршруты', () => {
  assert.equal(isPublicRoute('/helper'), false)
  assert.equal(isPublicRoute('/schedule'), false)
  assert.equal(isPublicRoute('/groups'), false)
  assert.equal(isPublicRoute('/profile'), false)
  assert.equal(isPublicRoute('/admin/reset'), false)
})

test('оболочка MAX доступна без сессии АИС, но не открывает остальные маршруты', () => {
  assert.equal(isPublicRoute('/max'), true)
  assert.equal(isPublicRoute('/max/stud'), true)
  assert.equal(isPublicRoute('/maximum'), false)
  assert.equal(isPublicRoute('/schedule'), false)
})
