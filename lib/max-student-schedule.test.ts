import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHmac } from 'node:crypto'
import test from 'node:test'
import { getMaxBridge } from './max/bridge'
import {
  inspectMaxContact,
  inspectMaxInitData,
  inspectMaxLoginContact,
  normalizeRussianPhone,
  verifyMaxContact,
  verifyMaxInitData
} from './max/auth-core'
import { buildMaxStudentSchedule, getWeekDates, shiftIsoDate } from './max/date'
import { resolveTeacherAvatarSource } from '../components/max/TeacherAvatar'

function signedMaxInitData(botToken: string, platform?: string): string {
  const params = new Map<string, string>([
    ['auth_date', '1770000000'],
    ['user', JSON.stringify({ id: 42, first_name: 'Иван' })]
  ])
  if (platform) params.set('platform', platform)
  const checkString = Array.from(params.entries())
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, value]) => `${key}=${value}`)
    .join('\n')
  const secret = createHmac('sha256', 'WebAppData').update(botToken).digest()
  const hash = createHmac('sha256', secret).update(checkString).digest('hex')
  return `${Array.from(params.entries()).map(([key, value]) => `${key}=${encodeURIComponent(value)}`).join('&')}&hash=${hash}`
}

function signedMaxContact(botToken: string) {
  const phone = '79991234567'
  const authDate = '1770000000'
  const hash = createHmac('sha256', botToken)
    .update(`authDate=${authDate}\nphone=${phone}\nuserId=42`)
    .digest('hex')
  return { phone: `+${phone}`, authDate, hash }
}

test('MAX bridge adapter is safe without window during SSR', () => {
  assert.equal(getMaxBridge(), null)
})

test('student schedule builds a Monday-to-Sunday week and sorts lessons', () => {
  assert.deepEqual(getWeekDates('2026-08-05'), [
    '2026-08-03', '2026-08-04', '2026-08-05', '2026-08-06',
    '2026-08-07', '2026-08-08', '2026-08-09'
  ])

  const schedule = buildMaxStudentSchedule('2026-08-05', [
    { id: 2, date: '2026-08-05', startTime: '12:00', endTime: '13:30', subject: 'Б', classType: 'Семинар', teachers: [], room: null },
    {
      id: 1,
      date: '2026-08-05',
      startTime: '10:15',
      endTime: '11:45',
      subject: 'А',
      classType: 'Лекция',
      teachers: [{ id: 10, name: 'Иванов И.И.', sexId: 1, sexName: 'Мужской', sexShort: 'М' }],
      room: '101'
    }
  ])

  assert.equal(schedule.days.length, 7)
  assert.equal(schedule.days[2].isToday, true)
  assert.equal(schedule.days[2].isSelected, true)
  assert.deepEqual(schedule.days[2].lessons.map((lesson) => lesson.id), [1, 2])
  assert.equal(shiftIsoDate('2026-08-05', 7), '2026-08-12')
})

test('teacher avatar uses lookup sex and falls back to neutral', () => {
  assert.equal(resolveTeacherAvatarSource({ sexId: 1, sexName: 'Мужской', sexShort: 'М' }), '/max/teacher-male.svg')
  assert.equal(resolveTeacherAvatarSource({ sexId: 2, sexName: 'Женский', sexShort: 'Ж' }), '/max/teacher-female.svg')
  assert.equal(resolveTeacherAvatarSource({ sexId: null, sexName: null, sexShort: null }), '/max/teacher-neutral.svg')
  assert.equal(resolveTeacherAvatarSource({ sexId: 99, sexName: 'Неизвестно', sexShort: '?' }), '/max/teacher-neutral.svg')
})

test('MAX launch and contact signatures are checked before phone login', () => {
  const botToken = 'test-bot-token'
  const authDate = '1770000000'
  const user = JSON.stringify({ id: 42, first_name: 'Иван' })
  const launchParams = `auth_date=${authDate}\nuser=${user}`
  const secret = createHmac('sha256', 'WebAppData').update(botToken).digest()
  const launchHash = createHmac('sha256', secret).update(launchParams).digest('hex')
  const initData = `auth_date=${authDate}&user=${encodeURIComponent(user)}&hash=${launchHash}`
  assert.deepEqual(verifyMaxInitData(initData, botToken, 1770000100), { userId: 42 })
  assert.equal(verifyMaxInitData(`${initData}x`, botToken, 1770000100), null)
  assert.deepEqual(inspectMaxInitData('', botToken, 1770000100), {
    success: false,
    reason: 'empty_init_data'
  })
  assert.deepEqual(inspectMaxInitData(`${initData}x`, botToken, 1770000100), {
    success: false,
    reason: 'hash_mismatch'
  })

  const phone = '79991234567'
  const contactHash = createHmac('sha256', botToken)
    .update(`authDate=${authDate}\nphone=${phone}\nuserId=42`)
    .digest('hex')
  assert.equal(verifyMaxContact({ phone: `+${phone}`, authDate, hash: contactHash }, 42, botToken), phone)
  assert.equal(verifyMaxContact({ phone: `+${phone}`, authDate, hash: contactHash }, 43, botToken), null)
  assert.deepEqual(inspectMaxContact({ phone: `+${phone}`, authDate, hash: contactHash }, 43, botToken), {
    success: false,
    reason: 'hash_mismatch'
  })
})

test('MAX contact HMAC is valid regardless of authDate age and binds every signed field', () => {
  const botToken = 'test-bot-token'
  const phone = '79991234567'
  const authDate = '1'
  const userId = 42
  const hash = createHmac('sha256', botToken)
    .update(`authDate=${authDate}\nphone=${phone}\nuserId=${userId}`)
    .digest('hex')
  const contact = { phone: `+${phone}`, authDate, hash }

  assert.deepEqual(inspectMaxContact(contact, userId, botToken), { success: true, phone })
  assert.deepEqual(inspectMaxContact({ ...contact, phone: '+7 999 123-45-68' }, userId, botToken), {
    success: false,
    reason: 'hash_mismatch'
  })
  assert.deepEqual(inspectMaxContact(contact, userId + 1, botToken), {
    success: false,
    reason: 'hash_mismatch'
  })
  assert.deepEqual(inspectMaxContact({ ...contact, authDate: '2' }, userId, botToken), {
    success: false,
    reason: 'hash_mismatch'
  })
  assert.deepEqual(inspectMaxContact({ ...contact, authDate: '' }, userId, botToken), {
    success: false,
    reason: 'missing_auth_date'
  })
  assert.deepEqual(inspectMaxContact({ ...contact, authDate: 'not-a-timestamp' }, userId, botToken), {
    success: false,
    reason: 'invalid_auth_date'
  })
})

test('MAX web accepts a fully signed contact', () => {
  const botToken = 'test-bot-token'
  assert.deepEqual(inspectMaxLoginContact({
    initData: signedMaxInitData(botToken),
    contact: signedMaxContact(botToken),
    botToken,
    clientPlatform: 'web',
    nowSeconds: 1770000100
  }), {
    success: true,
    userId: 42,
    phone: '79991234567',
    mode: 'contact_verified_hmac'
  })
})

test('MAX web rejects a phone without a contact signature', () => {
  const botToken = 'test-bot-token'
  assert.deepEqual(inspectMaxLoginContact({
    initData: signedMaxInitData(botToken),
    contact: { phone: '+7 999 123-45-67' },
    botToken,
    clientPlatform: 'web',
    nowSeconds: 1770000100
  }), {
    success: false,
    stage: 'contact',
    reason: 'contact_web_signature_required'
  })
})

for (const platform of ['android', 'ios', 'desktop'] as const) {
  test(`MAX ${platform} accepts phone-only fallback after valid initData`, () => {
    const botToken = 'test-bot-token'
    assert.deepEqual(inspectMaxLoginContact({
      initData: signedMaxInitData(botToken),
      contact: { phone: '+7 999 123-45-67' },
      botToken,
      clientPlatform: platform,
      nowSeconds: 1770000100
    }), {
      success: true,
      userId: 42,
      phone: '79991234567',
      mode: 'contact_native_phone_fallback',
      platform,
      platformSource: 'client_compatibility'
    })
  })
}

test('MAX native phone fallback rejects invalid initData', () => {
  const botToken = 'test-bot-token'
  assert.deepEqual(inspectMaxLoginContact({
    initData: `${signedMaxInitData(botToken)}x`,
    contact: { phone: '+7 999 123-45-67' },
    botToken,
    clientPlatform: 'android',
    nowSeconds: 1770000100
  }), {
    success: false,
    stage: 'launch',
    reason: 'hash_mismatch'
  })
})

test('MAX native rejects authDate without hash as a partial signature', () => {
  const botToken = 'test-bot-token'
  assert.deepEqual(inspectMaxLoginContact({
    initData: signedMaxInitData(botToken),
    contact: { phone: '+7 999 123-45-67', authDate: '1770000000' },
    botToken,
    clientPlatform: 'android',
    nowSeconds: 1770000100
  }), {
    success: false,
    stage: 'contact',
    reason: 'contact_partial_signature'
  })
})

test('MAX native rejects hash without authDate as a partial signature', () => {
  const botToken = 'test-bot-token'
  assert.deepEqual(inspectMaxLoginContact({
    initData: signedMaxInitData(botToken),
    contact: { phone: '+7 999 123-45-67', hash: 'a'.repeat(64) },
    botToken,
    clientPlatform: 'desktop',
    nowSeconds: 1770000100
  }), {
    success: false,
    stage: 'contact',
    reason: 'contact_partial_signature'
  })
})

test('signed web platform cannot be overridden by native client compatibility signal', () => {
  const botToken = 'test-bot-token'
  assert.deepEqual(inspectMaxLoginContact({
    initData: signedMaxInitData(botToken, 'web'),
    contact: { phone: '+7 999 123-45-67' },
    botToken,
    clientPlatform: 'desktop',
    nowSeconds: 1770000100
  }), {
    success: false,
    stage: 'contact',
    reason: 'contact_web_signature_required'
  })
})

test('MAX launch accepts valid signed initData older than one hour', () => {
  const botToken = 'test-bot-token'
  const authDate = '1770000000'
  const user = JSON.stringify({ id: 42, first_name: 'Иван' })
  const launchParams = `auth_date=${authDate}\nuser=${user}`
  const secret = createHmac('sha256', 'WebAppData').update(botToken).digest()
  const launchHash = createHmac('sha256', secret).update(launchParams).digest('hex')
  const initData = `auth_date=${authDate}&user=${encodeURIComponent(user)}&hash=${launchHash}`

  assert.deepEqual(verifyMaxInitData(initData, botToken, 1770007200), { userId: 42 })
})

test('MAX phone normalization compares complete Russian numbers', () => {
  assert.equal(normalizeRussianPhone('+7 925 344-02-22'), '79253440222')
  assert.equal(normalizeRussianPhone('8 (925) 344-02-22'), '79253440222')
  assert.equal(normalizeRussianPhone('79253440222'), '79253440222')
})

test('MAX student query uses factual schedules and server-side audience membership', () => {
  const query = readFileSync('sql/fetch_max_student_schedule.sql', 'utf8')
  const page = readFileSync('app/max/stud/page.tsx', 'utf8')
  const loader = readFileSync('lib/max/student-schedule.ts', 'utf8')
  const phoneQuery = readFileSync('sql/find_max_student_by_phone.sql', 'utf8')
  const actions = readFileSync('app/max/stud/actions.ts', 'utf8')
  const session = readFileSync('lib/max/student-session.ts', 'utf8')
  const scheduleClient = readFileSync('app/max/stud/StudentScheduleClient.tsx', 'utf8')

  assert.match(query, /dbo\.Schedule AS schedule/i)
  assert.match(query, /dbo\.x_Schedule_Audience/i)
  assert.match(query, /dbo\.AudienceMember/i)
  assert.match(query, /dbo\.AudiencePart/i)
  assert.match(query, /timetable\.is_working = 1/i)
  assert.match(query, /ISNULL\(schedule\.is_cancelled, 0\) = 0/i)
  assert.match(query, /nagruzka\.dbo\.Teacher AS loadTeacher/i)
  assert.match(query, /nagruzka\.dbo\.Sex AS sex/i)
  assert.match(query, /loadTeacher\.Sex_Id AS sex_id/i)
  assert.match(query, /RTRIM\(sex\.Sex_Name\) AS sex_name/i)
  assert.match(loader, /studentId: number/)
  assert.match(phoneQuery, /dbo\.Person_Adress/i)
  assert.match(phoneQuery, /dbo\.Person AS person/i)
  assert.match(phoneQuery, /dbo\.Entrant AS entrant/i)
  assert.match(phoneQuery, /dbo\.Status AS status/i)
  assert.match(phoneQuery, /@normalized_phone/i)
  assert.match(phoneQuery, /FK_Status_Type IN \(1, 2, 3, 4, 5, 9\)/i)
  assert.doesNotMatch(phoneQuery, /AudienceMember/i)
  assert.doesNotMatch(phoneQuery, /RIGHT\s*\(|\bLIKE\b/i)
  assert.match(actions, /inspectMaxLoginContact/)
  assert.match(actions, /diagnosticId/)
  assert.match(actions, /status === 'ambiguous'/)
  assert.match(actions, /NODE_ENV === 'production'/)
  assert.match(session, /studentId: number/)
  assert.match(session, /personId: number/)
  assert.match(session, /sameSite: isProduction \? 'none' : 'lax'/)
  assert.match(session, /secure: isProduction/)
  assert.match(session, /path: '\/max'/)
  assert.match(session, /session_cookie_set/)
  assert.match(session, /session_cookie_present/)
  assert.match(session, /getMaxStudentSession/)
  assert.doesNotMatch(session, /console\.(?:info|warn|error)\([^\n]*token/)
  assert.match(scheduleClient, /Для вас пока нет занятий в опубликованном расписании/)
  assert.match(page, /DEFAULT_MAX_SCHEDULE_DATE = '2025-09-01'/)
  assert.doesNotMatch(page, /params\.student|student_id|studentId.*params/i)
})
