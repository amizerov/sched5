'use client'

import Link from 'next/link'
import { Clock3, Plus, Trash2 } from 'lucide-react'
import { useMemo, useState, useTransition } from 'react'
import type {
  TimeProfileAdminRecord,
  TimeProfileOptions
} from '@/lib/time-profile-admin-server'
import {
  TIME_PROFILE_DAYS,
  type TimeProfileDayInput,
  type TimeProfileMutationInput
} from '@/lib/time-profile-admin-model'
import { createTimeProfile, deleteTimeProfile, updateTimeProfile } from './actions'

const DAY_NAMES = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб']

type Draft = TimeProfileMutationInput & {
  id: number | null
  rowVersion: string | null
}

function emptyDays(): TimeProfileDayInput[] {
  return TIME_PROFILE_DAYS.map((dayOfWeek) => ({ dayOfWeek, mode: 'default', bellSchemaId: null }))
}

function newDraft(timetableId: number, hasDefault: boolean): Draft {
  return {
    id: null,
    rowVersion: null,
    timetableId,
    name: '',
    scopeKind: hasDefault ? 'exact' : 'default',
    educationLevelId: null,
    courseNo: null,
    educationFormId: null,
    defaultBellSchemaId: null,
    days: emptyDays()
  }
}

function draftFromProfile(profile: TimeProfileAdminRecord): Draft {
  return {
    id: profile.id,
    rowVersion: profile.rowVersion,
    timetableId: profile.timetableId,
    name: profile.name,
    scopeKind: profile.scopeKind,
    educationLevelId: profile.educationLevelId,
    courseNo: profile.courseNo,
    educationFormId: profile.educationFormId,
    defaultBellSchemaId: profile.defaultBellSchemaId,
    days: profile.days.map((day) => ({
      dayOfWeek: day.dayOfWeek,
      mode: day.mode,
      bellSchemaId: day.bellSchemaId
    }))
  }
}

function profileScope(profile: TimeProfileAdminRecord): string {
  if (profile.scopeKind === 'default') return 'По умолчанию для расписания'
  return [
    profile.educationLevelName ?? `Уровень ${profile.educationLevelId}`,
    `${profile.courseNo} курс`,
    profile.educationFormName ?? `Форма ${profile.educationFormId}`
  ].join(' · ')
}

function daySummary(profile: TimeProfileAdminRecord): string {
  const overrides = profile.days.filter((day) => day.mode !== 'default')
  if (overrides.length === 0) return 'Все дни используют схему по умолчанию'
  return overrides.map((day) => (
    day.mode === 'no_guides'
      ? `${DAY_NAMES[day.dayOfWeek]}: без сетки`
      : `${DAY_NAMES[day.dayOfWeek]}: ${day.bellSchemaName ?? `схема ${day.bellSchemaId}`}`
  )).join(' · ')
}

export default function TimeProfilesClient(props: {
  timetable: {
    id: number
    name: string
    academicYear: string
    semesterName: string
  }
  initialProfiles: TimeProfileAdminRecord[]
  options: TimeProfileOptions
}) {
  const [profiles, setProfiles] = useState(props.initialProfiles)
  const [draft, setDraft] = useState<Draft>(() => props.initialProfiles[0]
    ? draftFromProfile(props.initialProfiles[0])
    : newDraft(props.timetable.id, false))
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const [isPending, startTransition] = useTransition()
  const selectedProfile = useMemo(
    () => profiles.find((profile) => profile.id === draft.id) ?? null,
    [draft.id, profiles]
  )

  function selectProfile(profile: TimeProfileAdminRecord) {
    setDraft(draftFromProfile(profile))
    setMessage(null)
  }

  function beginCreate() {
    setDraft(newDraft(props.timetable.id, profiles.some((profile) => profile.scopeKind === 'default')))
    setMessage(null)
  }

  function changeScopeKind(scopeKind: 'default' | 'exact') {
    setDraft((current) => ({
      ...current,
      scopeKind,
      educationLevelId: null,
      courseNo: null,
      educationFormId: null
    }))
  }

  function changeDay(dayOfWeek: number, value: string) {
    const next = value.startsWith('schema:')
      ? { mode: 'schema' as const, bellSchemaId: Number(value.slice(7)) }
      : value === 'no_guides'
        ? { mode: 'no_guides' as const, bellSchemaId: null }
        : { mode: 'default' as const, bellSchemaId: null }
    setDraft((current) => ({
      ...current,
      days: current.days.map((day) => day.dayOfWeek === dayOfWeek ? { ...day, ...next } : day)
    }))
  }

  function save() {
    setMessage(null)
    startTransition(async () => {
      const result = draft.id == null
        ? await createTimeProfile(draft)
        : await updateTimeProfile({ ...draft, id: draft.id, rowVersion: draft.rowVersion ?? '' })
      setMessage({ ok: result.success, text: result.message })
      if (!result.success) return
      setProfiles(result.profiles)
      const saved = result.profiles.find((profile) => profile.id === result.savedId)
      if (saved) setDraft(draftFromProfile(saved))
    })
  }

  function remove() {
    if (!selectedProfile || !window.confirm(`Удалить профиль «${selectedProfile.name}»?`)) return
    setMessage(null)
    startTransition(async () => {
      const result = await deleteTimeProfile(selectedProfile.id, selectedProfile.rowVersion)
      setMessage({ ok: result.success, text: result.message })
      if (!result.success) return
      setProfiles(result.profiles)
      setDraft(result.profiles[0]
        ? draftFromProfile(result.profiles[0])
        : newDraft(props.timetable.id, false))
    })
  }

  return (
    <section>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-[#3b7fb3]">{props.timetable.name}</p>
          <h1 className="mt-0.5 text-2xl font-bold text-[#020817]">Профили времени</h1>
          <p className="mt-1 text-sm text-[#64748b]">
            {props.timetable.academicYear} · {props.timetable.semesterName} · настройка нормативных схем по дням
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Link href={`/schedule/timetable/${props.timetable.id}`} className="text-sm font-medium text-[#315f85] hover:underline">
            ← К учебным планам
          </Link>
          <button type="button" onClick={beginCreate} className="inline-flex h-10 items-center gap-2 rounded-md bg-[#3b7fb3] px-4 text-sm font-semibold text-white shadow-sm hover:bg-[#326f9d]">
            <Plus size={17} aria-hidden="true" /> Новый профиль
          </button>
        </div>
      </div>

      <div className="grid min-h-[600px] grid-cols-[330px_minmax(0,1fr)] gap-4 max-lg:grid-cols-1">
        <aside className="rounded-lg border border-[#dbe3ec] bg-white p-2 shadow-sm" aria-label="Профили времени расписания">
          {profiles.length === 0 ? (
            <p className="p-3 text-sm text-[#64748b]">Профилей пока нет. Создайте профиль по умолчанию.</p>
          ) : profiles.map((profile) => (
            <button key={profile.id} type="button" onClick={() => selectProfile(profile)} className={`mb-1 flex w-full items-start gap-3 rounded-md px-3 py-3 text-left transition-colors ${draft.id === profile.id ? 'bg-[#eaf3fa] text-[#0b5d91]' : 'text-[#1e293b] hover:bg-[#f8fafc]'}`}>
              <Clock3 size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold">{profile.name}</span>
                <span className="mt-0.5 block text-xs text-[#52657d]">{profileScope(profile)}</span>
                <span className="mt-1 block text-xs text-[#64748b]">По умолчанию: {profile.defaultBellSchemaName ?? 'не задано'}</span>
                <span className="mt-1 block line-clamp-2 text-xs text-[#64748b]">{daySummary(profile)}</span>
              </span>
            </button>
          ))}
        </aside>

        <div className="rounded-lg border border-[#dbe3ec] bg-white p-5 shadow-sm">
          <div className="grid grid-cols-[minmax(240px,1.4fr)_minmax(220px,1fr)] gap-4 max-md:grid-cols-1">
            <label className="text-sm font-semibold text-[#0b2b50]">Название
              <input value={draft.name} maxLength={255} onChange={(event) => setDraft((current) => ({ ...current, name: event.target.value }))} className="mt-1 block h-10 w-full rounded-md border border-[#cbd5e1] px-3 font-normal text-[#020817] focus:border-[#3b82b6] focus:outline-none focus:ring-2 focus:ring-[#3b82b6]/20" placeholder="Например, Бакалавриат · 1 курс · очная" />
            </label>
            <label className="text-sm font-semibold text-[#0b2b50]">Область действия
              <select value={draft.scopeKind} onChange={(event) => changeScopeKind(event.target.value as 'default' | 'exact')} className="mt-1 block h-10 w-full rounded-md border border-[#cbd5e1] bg-white px-3 font-normal text-[#020817]">
                <option value="default">По умолчанию для расписания</option>
                <option value="exact">Уровень + курс + форма</option>
              </select>
            </label>
          </div>

          {draft.scopeKind === 'exact' ? (
            <div className="mt-4 grid grid-cols-3 gap-4 max-md:grid-cols-1">
              <label className="text-sm font-semibold text-[#0b2b50]">Уровень образования
                <select value={draft.educationLevelId ?? ''} onChange={(event) => setDraft((current) => ({ ...current, educationLevelId: Number(event.target.value) || null }))} className="mt-1 block h-10 w-full rounded-md border border-[#cbd5e1] bg-white px-3 font-normal">
                  <option value="">Выберите уровень</option>
                  {props.options.educationLevels.map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}
                </select>
              </label>
              <label className="text-sm font-semibold text-[#0b2b50]">Курс
                <select value={draft.courseNo ?? ''} onChange={(event) => setDraft((current) => ({ ...current, courseNo: Number(event.target.value) || null }))} className="mt-1 block h-10 w-full rounded-md border border-[#cbd5e1] bg-white px-3 font-normal">
                  <option value="">Выберите курс</option>
                  {[1, 2, 3, 4, 5, 6].map((course) => <option key={course} value={course}>{course}</option>)}
                </select>
              </label>
              <label className="text-sm font-semibold text-[#0b2b50]">Форма обучения
                <select value={draft.educationFormId ?? ''} onChange={(event) => setDraft((current) => ({ ...current, educationFormId: Number(event.target.value) || null }))} className="mt-1 block h-10 w-full rounded-md border border-[#cbd5e1] bg-white px-3 font-normal">
                  <option value="">Выберите форму</option>
                  {props.options.educationForms.map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}
                </select>
              </label>
            </div>
          ) : null}

          <div className="mt-5 max-w-[760px] rounded-lg border border-[#e2e8f0] bg-[#f8fafc] p-4">
            <label className="block text-sm font-semibold text-[#0b2b50]">Схема звонков по умолчанию
              <select value={draft.defaultBellSchemaId ?? ''} onChange={(event) => setDraft((current) => ({ ...current, defaultBellSchemaId: Number(event.target.value) || null }))} className="mt-1 block h-10 w-full max-w-[420px] rounded-md border border-[#cbd5e1] bg-white px-3 font-normal">
                <option value="">Не задана</option>
                {props.options.bellSchemas.map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}
              </select>
            </label>

            <div className="mt-5 border-t border-[#dbe3ec] pt-3">
              <div className="mb-2 grid grid-cols-[80px_minmax(220px,1fr)] gap-3 px-2 text-xs font-semibold uppercase tracking-wide text-[#64748b]">
                <span>День</span><span>Нормативная сетка</span>
              </div>
              {draft.days.map((day) => (
                <label key={day.dayOfWeek} className="grid grid-cols-[80px_minmax(220px,1fr)] items-center gap-3 border-t border-[#e8edf3] px-2 py-2 text-sm font-semibold text-[#0b2b50]">
                  <span>{DAY_NAMES[day.dayOfWeek]}</span>
                  <select value={day.mode === 'schema' ? `schema:${day.bellSchemaId}` : day.mode} onChange={(event) => changeDay(day.dayOfWeek, event.target.value)} className="h-10 rounded-md border border-[#cbd5e1] bg-white px-3 font-normal text-[#020817]">
                    <option value="default">По умолчанию</option>
                    <option value="no_guides">Без нормативной сетки</option>
                    {props.options.bellSchemas.map((option) => <option key={option.id} value={`schema:${option.id}`}>{option.name}</option>)}
                  </select>
                </label>
              ))}
            </div>
            <p className="mt-3 text-xs text-[#64748b]">«Без нормативной сетки» отключает только направляющие пар для дня и не запрещает занятия.</p>
          </div>

          {message ? <p role="status" className={`mt-4 rounded-md border px-3 py-2 text-sm ${message.ok ? 'border-green-200 bg-green-50 text-green-800' : 'border-red-200 bg-red-50 text-red-700'}`}>{message.text}</p> : null}

          <div className="mt-5 flex items-center justify-end gap-2 border-t border-[#e2e8f0] pt-4">
            {selectedProfile ? <button type="button" disabled={isPending} onClick={remove} className="inline-flex h-10 items-center gap-2 rounded-md border border-red-200 bg-white px-4 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"><Trash2 size={16} aria-hidden="true" />Удалить</button> : null}
            <button type="button" disabled={isPending} onClick={save} className="h-10 rounded-md bg-[#3b7fb3] px-6 text-sm font-semibold text-white shadow-sm hover:bg-[#326f9d] disabled:cursor-wait disabled:opacity-60">{isPending ? 'Сохранение…' : 'Сохранить'}</button>
          </div>
        </div>
      </div>
    </section>
  )
}

