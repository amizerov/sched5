/* eslint-disable react-hooks/exhaustive-deps */
'use client'

import { useEffect, useMemo, useRef, useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import AppShell from '@/components/AppShell'
import Alert from '@/components/Alert'
import {
	ResizeHandles,
	oneCFooterClassName,
	oneCHeaderClassName,
	oneCWindowClassName,
	useWindowChrome
} from '@/components/modals/windowChrome'
import { loadFacultyFromSession, type SelectedFaculty } from '@/lib/facultySession'
import { createTimetable, getNewTimetableBellSchemes, type NewTimetableBellSchemeOption, type Semestr, type TimetableStatus } from '../actions'
import {
	getCurrentAcademicYearStart,
	NewTimetableDetailsForm,
	toAcademicYearString,
	type TimetableFormState
} from '../components/details'

type ComputedDefaults = {
	yearStart: number
	semestr: Semestr
	startDate: string
	endDate: string
}

function pad2(n: number): string {
	return String(n).padStart(2, '0')
}

function ymd(year: number, month1to12: number, day: number): string {
	return `${year}-${pad2(month1to12)}-${pad2(day)}`
}

function computeDefaults(now: Date): ComputedDefaults {
	const y = now.getFullYear()
	const m = now.getMonth() // 0..11

	// Semesters (heuristic):
	// Autumn: Sep 1 .. Jan 31
	// Spring: Feb 1 .. Jun 30
	// In Jul-Aug we assume we're preparing upcoming Autumn.
	if (m >= 8) {
		const yearStart = y
		return {
			yearStart,
			semestr: 1,
			startDate: ymd(y, 9, 1),
			endDate: ymd(y + 1, 1, 31)
		}
	}

	if (m === 0) {
		const yearStart = y - 1
		return {
			yearStart,
			semestr: 2,
			startDate: ymd(y, 2, 1),
			endDate: ymd(y, 6, 30)
		}
	}

	if (m >= 1 && m <= 5) {
		const yearStart = y - 1
		return {
			yearStart,
			semestr: 2,
			startDate: ymd(y, 2, 1),
			endDate: ymd(y, 6, 30)
		}
	}

	// Jul-Aug
	{
		const yearStart = y
		return {
			yearStart,
			semestr: 1,
			startDate: ymd(y, 9, 1),
			endDate: ymd(y + 1, 1, 31)
		}
	}
}

function semestrLabel(semestr: Semestr): string {
	return semestr === 1 ? 'Осенний' : 'Весенний'
}

function buildAutoName(facultyName: string, academicYear: string, semestr: Semestr): string {
	const parts = [facultyName?.trim(), academicYear?.trim(), semestrLabel(semestr)].filter(Boolean)
	return parts.join(' ')
}

const NEW_TIMETABLE_WINDOW_WIDTH = 900
const NEW_TIMETABLE_WINDOW_HEIGHT = 560
const NEW_TIMETABLE_MIN_WIDTH = 680
const NEW_TIMETABLE_MIN_HEIGHT = 460

export default function NewTimetablePage() {
	const router = useRouter()
	const [selectedFaculty, setSelectedFaculty] = useState<SelectedFaculty | null>(null)
	const [isLoadingFaculty, setIsLoadingFaculty] = useState(true)
	const [isPending, startTransition] = useTransition()

	const [form, setForm] = useState<TimetableFormState>({
		name: '',
		description: '',
		educPlanId: null,
		yearStart: getCurrentAcademicYearStart(),
		semestr: 1,
		startDate: '',
		endDate: '',
		status: 'draft' as TimetableStatus
	})
	const [nameTouched, setNameTouched] = useState(false)
	const [datesTouched, setDatesTouched] = useState(false)
	const [createError, setCreateError] = useState('')
	const [bellSchemes, setBellSchemes] = useState<NewTimetableBellSchemeOption[]>([])
	const [selectedBellSchemeIds, setSelectedBellSchemeIds] = useState<number[]>([])
	const [defaultBellSchemeId, setDefaultBellSchemeId] = useState<number | null>(null)
	const newTimetableRef = useRef<HTMLDivElement>(null)
	const newTimetableWindow = useWindowChrome({
		fitContentRef: newTimetableRef,
		defaultState: {
			x: 70,
			y: 28,
			width: NEW_TIMETABLE_WINDOW_WIDTH,
			height: NEW_TIMETABLE_WINDOW_HEIGHT
		},
		minWidth: NEW_TIMETABLE_MIN_WIDTH,
		minHeight: NEW_TIMETABLE_MIN_HEIGHT,
		storageKey: 'newTimetableWindow'
	})

	useEffect(() => {
		const faculty = loadFacultyFromSession()
		setSelectedFaculty(faculty)
		setIsLoadingFaculty(false)
	}, [])

	useEffect(() => {
		if (!selectedFaculty) return
		let cancelled = false
		getNewTimetableBellSchemes(selectedFaculty.id).then((schemes) => {
			if (cancelled) return
			setBellSchemes(schemes)
			if (schemes.length === 1) {
				setSelectedBellSchemeIds([schemes[0].id])
				setDefaultBellSchemeId(schemes[0].id)
			} else {
				setSelectedBellSchemeIds([])
				setDefaultBellSchemeId(null)
			}
		}).catch(() => {
			if (!cancelled) {
				setBellSchemes([])
				setSelectedBellSchemeIds([])
				setDefaultBellSchemeId(null)
			}
		})
		return () => { cancelled = true }
	}, [selectedFaculty])

	useEffect(() => {
		if (!selectedFaculty) return
		// Initial auto-fill only
		setForm((s) => {
			if (s.yearStart) return s
			const d = computeDefaults(new Date())
			return {
				...s,
				yearStart: d.yearStart,
				semestr: d.semestr,
				startDate: d.startDate,
				endDate: d.endDate,
				name: buildAutoName(selectedFaculty.name, toAcademicYearString(d.yearStart), d.semestr)
			}
		})
		setNameTouched(false)
		setDatesTouched(false)
	}, [selectedFaculty])

	const academicYear = useMemo(() => toAcademicYearString(form.yearStart), [form.yearStart])

	useEffect(() => {
		if (!selectedFaculty) return
		if (nameTouched) return
		if (!academicYear) return
		setForm((s) => ({
			...s,
			name: buildAutoName(selectedFaculty.name, academicYear, s.semestr)
		}))
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [selectedFaculty?.name, academicYear, form.semestr])

	useEffect(() => {
		if (datesTouched) return
		const yStart = form.yearStart
		if (!yStart) return
		// recompute dates when year/semester changes
		if (form.semestr === 1) {
			setForm((s) => ({
				...s,
				startDate: ymd(yStart, 9, 1),
				endDate: ymd(yStart + 1, 1, 31)
			}))
		} else {
			setForm((s) => ({
				...s,
				startDate: ymd(yStart + 1, 2, 1),
				endDate: ymd(yStart + 1, 6, 30)
			}))
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [form.yearStart, form.semestr])

	const handleCreate = () => {
		if (!selectedFaculty) return
		startTransition(async () => {
			const res = await createTimetable({
				nFirm: selectedFaculty.id,
				name: form.name,
				description: form.description?.trim() || undefined,
				academicYear,
				semestr: form.semestr,
				startDate: form.startDate,
				endDate: form.endDate,
				bellSchemeIds: selectedBellSchemeIds,
				defaultBellSchemeId
			})

			if (!res.success || !res.id) {
				setCreateError(res.message)
				return
			}

			router.push(`/schedule/timetable/${res.id}`)
		})
	}

	if (isLoadingFaculty) {
		return (
			<AppShell mainClassName="flex items-center justify-center p-4">
					<div className="text-center">
						<div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
						<p className="text-gray-600">Загрузка...</p>
					</div>
			</AppShell>
		)
	}

	if (!selectedFaculty) {
		return (
			<AppShell mainClassName="px-4 py-6">
				<div className="max-w-2xl mx-auto w-full">
					<div className="text-center py-12">
						<div className="text-6xl mb-4">🏛️</div>
						<h2 className="text-2xl font-bold text-gray-900 mb-4">Факультет не выбран</h2>
						<p className="text-gray-600 mb-6">Для создания расписания нужно выбрать факультет</p>
						<Link
							href="/schedule"
							className="inline-block px-6 py-3 bg-blue-600 text-white font-medium rounded-md hover:bg-blue-700 transition-colors"
						>
							Выбрать факультет
						</Link>
					</div>
				</div>
			</AppShell>
		)
	}

	return (
		<AppShell mainClassName="px-4 py-6">
			<div className="relative min-h-[calc(100vh-190px)]">
				<div
					className={`${oneCWindowClassName} absolute flex flex-col overflow-hidden`}
					ref={newTimetableRef}
					style={newTimetableWindow.windowStyle}
				>
					<div
						className={`${oneCHeaderClassName} flex items-start justify-between gap-4`}
						onMouseDown={newTimetableWindow.handleHeaderMouseDown}
					>
						<div className="min-w-0">
							<div className="text-xl font-bold leading-7 text-black">Новое расписание</div>
							<div className="mt-1 truncate text-sm text-[#64748b]">
								<span className="font-semibold uppercase text-[#475569]">{selectedFaculty.name}</span>
								<span className="ml-2">(NFirm: {selectedFaculty.id})</span>
							</div>
						</div>

						<div className="flex shrink-0 items-center gap-2" data-no-window-drag>
							<button
								type="button"
								onClick={() => router.push('/schedule/timetable')}
								className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-xl text-[#64748b] hover:bg-[#ece7cf] hover:text-[#020817]"
								aria-label="Закрыть"
							>
								×
							</button>
						</div>
					</div>

					<div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
					<NewTimetableDetailsForm
						facultyName={selectedFaculty.name}
						nFirm={selectedFaculty.id}
						form={form}
						setForm={(updater) => {
							setForm((prev) => {
								const next = typeof updater === 'function' ? (updater as any)(prev) : updater
								if (next.name !== prev.name) setNameTouched(true)
								if (next.startDate !== prev.startDate || next.endDate !== prev.endDate) setDatesTouched(true)
								return next
							})
						}}
						isPending={isPending}
						onCreate={handleCreate}
						showHeader={false}
						bellSchemes={bellSchemes}
						selectedBellSchemeIds={selectedBellSchemeIds}
						defaultBellSchemeId={defaultBellSchemeId}
						onBellSchemesChange={(ids, defaultId) => {
							setSelectedBellSchemeIds(ids)
							setDefaultBellSchemeId(defaultId)
						}}
					/>
					</div>

					<div className={`${oneCFooterClassName} flex justify-between gap-2 px-5 py-4`}>
						<Link
							href="/schedule/timetable"
							className="inline-flex h-10 cursor-pointer items-center justify-center rounded-md border border-[#cbd5e1] bg-white px-4 text-sm font-semibold text-[#020817] shadow-sm transition-colors hover:bg-[#f8fafc] focus:outline-none focus:ring-2 focus:ring-[#d59b00]/30"
						>
							Отмена
						</Link>
						<button
							type="button"
							onClick={handleCreate}
							disabled={isPending}
							className="inline-flex h-10 cursor-pointer items-center justify-center rounded-md bg-[#3b7fb3] px-4 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#326f9d] focus:outline-none focus:ring-2 focus:ring-[#d59b00]/30 disabled:cursor-not-allowed disabled:bg-[#7fb0d4] disabled:opacity-70"
						>
							{isPending ? 'Создание...' : 'Создать'}
						</button>
					</div>
					<ResizeHandles onResizeMouseDown={newTimetableWindow.handleResizeMouseDown} />
				</div>
			</div>
			<Alert
				isOpen={Boolean(createError)}
				title="Не удалось создать расписание"
				message={createError}
				type="danger"
				confirmText="Закрыть"
				showCancel={false}
				onConfirm={() => setCreateError('')}
				onCancel={() => setCreateError('')}
			/>
		</AppShell>
	)
}

