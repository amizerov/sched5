/* eslint-disable react-hooks/exhaustive-deps */
'use client'

import { useEffect, useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { loadFacultyFromSession, type SelectedFaculty } from '@/lib/facultySession'
import { createTimetable, listActiveStudyPlans, type PeriodType, type StudyPlanOption } from '../actions'

type CreateFormState = {
	name: string
	academicYear: string
	periodType: PeriodType
	periodName: string
	startDate: string
	endDate: string
	studyPlanId: number | null
}

type ComputedDefaults = {
	academicYearStart: number
	academicYear: string
	semester: 1 | 2
	periodName: string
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
		const academicYearStart = y
		return {
			academicYearStart,
			academicYear: `${academicYearStart}-${academicYearStart + 1}`,
			semester: 2,
			periodName: 'Весенний',
			startDate: ymd(y + 1, 2, 1),
			endDate: ymd(y + 1, 6, 30)
		}
	}

	if (m === 0) {
		const academicYearStart = y - 1
		return {
			academicYearStart,
			academicYear: `${academicYearStart}-${academicYearStart + 1}`,
			semester: 2,
			periodName: 'Весенний',
			startDate: ymd(y, 2, 1),
			endDate: ymd(y, 6, 30)
		}
	}

	if (m >= 1 && m <= 5) {
		const academicYearStart = y - 1
		return {
			academicYearStart,
			academicYear: `${academicYearStart}-${academicYearStart + 1}`,
			semester: 2,
			periodName: 'Весенний',
			startDate: ymd(y, 2, 1),
			endDate: ymd(y, 6, 30)
		}
	}

	// Jul-Aug
	{
		const academicYearStart = y
		return {
			academicYearStart,
			academicYear: `${academicYearStart}-${academicYearStart + 1}`,
			semester: 1,
			periodName: 'Осенний',
			startDate: ymd(y, 9, 1),
			endDate: ymd(y + 1, 1, 31)
		}
	}
}

function parseAcademicYearStart(academicYear: string): number | null {
	const m = String(academicYear || '').trim().match(/^(\d{4})\s*-/)
	if (!m) return null
	const y = Number(m[1])
	return Number.isFinite(y) ? y : null
}

function buildAutoName(facultyName: string, academicYear: string, periodName: string, studyPlanName?: string): string {
	const parts = [facultyName?.trim(), academicYear?.trim(), periodName?.trim(), studyPlanName?.trim()].filter(Boolean)
	return parts.join(' ')
}

const PERIOD_OPTIONS = ['Осенний', 'Весенний'] as const
type PeriodNameOption = (typeof PERIOD_OPTIONS)[number]

export default function NewTimetablePage() {
	const router = useRouter()
	const [selectedFaculty, setSelectedFaculty] = useState<SelectedFaculty | null>(null)
	const [isLoadingFaculty, setIsLoadingFaculty] = useState(true)
	const [isPending, startTransition] = useTransition()

	const [createForm, setCreateForm] = useState<CreateFormState>({
		name: '',
		academicYear: '',
		periodType: 'semester',
		periodName: 'Осенний',
		startDate: '',
		endDate: '',
		studyPlanId: null
	})
	const [nameTouched, setNameTouched] = useState(false)
	const [datesTouched, setDatesTouched] = useState(false)
	const [plans, setPlans] = useState<StudyPlanOption[]>([])
	const [isPlansLoading, setIsPlansLoading] = useState(false)

	useEffect(() => {
		const faculty = loadFacultyFromSession()
		setSelectedFaculty(faculty)
		setIsLoadingFaculty(false)
	}, [])

	useEffect(() => {
		if (!selectedFaculty) return
		// Initial auto-fill only
		setCreateForm((s) => {
			if (s.academicYear) return s
			const d = computeDefaults(new Date())
			return {
				...s,
				periodType: 'semester',
				academicYear: d.academicYear,
				periodName: d.periodName,
				startDate: d.startDate,
				endDate: d.endDate,
				name: buildAutoName(selectedFaculty.name, d.academicYear, d.periodName)
			}
		})
		setNameTouched(false)
		setDatesTouched(false)
	}, [selectedFaculty])

	const academicYearStart = parseAcademicYearStart(createForm.academicYear)
	const semester: 1 | 2 = createForm.periodName === 'Осенний' ? 1 : 2

	useEffect(() => {
		if (!selectedFaculty) return
		if (!academicYearStart) {
			setPlans([])
			setCreateForm((s) => ({ ...s, studyPlanId: null }))
			return
		}

		setIsPlansLoading(true)
		listActiveStudyPlans({
			nFirm: selectedFaculty.id,
			yearStudy: academicYearStart,
			semester,
			fkType: 1
		})
			.then((items) => {
				const list = items || []
				setPlans(list)
				setCreateForm((s) => ({
					...s,
					studyPlanId: s.studyPlanId ?? (list.length ? list[0].id : null)
				}))
			})
			.catch((e) => {
				console.error('Failed to load study plans', e)
				setPlans([])
				setCreateForm((s) => ({ ...s, studyPlanId: null }))
			})
			.finally(() => setIsPlansLoading(false))
	}, [selectedFaculty, academicYearStart, semester])

	useEffect(() => {
		if (!selectedFaculty) return
		if (nameTouched) return
		if (!createForm.academicYear) return
		const planName = createForm.studyPlanId
			? plans.find((p) => p.id === createForm.studyPlanId)?.name
			: undefined
		setCreateForm((s) => ({
			...s,
			name: buildAutoName(selectedFaculty.name, s.academicYear, s.periodName, planName)
		}))
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [selectedFaculty?.name, createForm.academicYear, createForm.periodName, createForm.studyPlanId, plans])

	useEffect(() => {
		if (datesTouched) return
		const yStart = parseAcademicYearStart(createForm.academicYear)
		if (!yStart) return
		// recompute dates when year/semester changes
		if (semester === 1) {
			setCreateForm((s) => ({
				...s,
				startDate: ymd(yStart, 9, 1),
				endDate: ymd(yStart + 1, 1, 31)
			}))
		} else {
			setCreateForm((s) => ({
				...s,
				startDate: ymd(yStart + 1, 2, 1),
				endDate: ymd(yStart + 1, 6, 30)
			}))
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [createForm.academicYear, createForm.periodName])

	const handleCreate = () => {
		if (!selectedFaculty) return
		startTransition(async () => {
			const selectedPlan = createForm.studyPlanId
				? plans.find((p) => p.id === createForm.studyPlanId) ?? null
				: null
			const description = selectedPlan
				? `Учебный план: ${selectedPlan.name} (ID: ${selectedPlan.id})`
				: undefined

			const res = await createTimetable({
				nFirm: selectedFaculty.id,
				name: createForm.name,
				description,
				educPlanId: createForm.studyPlanId,
				academicYear: createForm.academicYear,
				periodType: createForm.periodType,
				periodName: createForm.periodName,
				startDate: createForm.startDate,
				endDate: createForm.endDate
			})

			if (!res.success || !res.id) {
				alert('Ошибка: ' + res.message)
				return
			}

			router.push(`/schedule/timetable/${res.id}`)
		})
	}

	if (isLoadingFaculty) {
		return (
			<div className="min-h-screen bg-gray-50 p-4 flex items-center justify-center">
				<div className="text-center">
					<div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
					<p className="text-gray-600">Загрузка...</p>
				</div>
			</div>
		)
	}

	if (!selectedFaculty) {
		return (
			<div className="min-h-screen bg-gray-50 p-4">
				<div className="max-w-2xl mx-auto">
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
			</div>
		)
	}

	return (
		<div className="min-h-screen bg-gray-50 p-4">
			<div className="max-w-4xl mx-auto">
				<div className="mb-4">
					<Link
						href="/schedule/timetable"
						className="text-gray-600 hover:text-gray-900 flex items-center mb-2"
					>
						← К списку расписаний
					</Link>
				</div>

				<div className="bg-white rounded-lg shadow-md p-6">
					<h1 className="text-2xl font-bold text-gray-900">Новое расписание</h1>
					<div className="mt-2 text-sm text-gray-600">
						<span className="font-medium">{selectedFaculty.name}</span>
						<span className="ml-2">(NFirm: {selectedFaculty.id})</span>
					</div>

					<div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-3">
						<div className="md:col-span-3">
							<label className="block text-xs font-medium text-gray-600 mb-1">Название</label>
							<input
								className="w-full px-3 py-2 border rounded-md"
								value={createForm.name}
								onChange={(e) => {
									setNameTouched(true)
									setCreateForm((s) => ({ ...s, name: e.target.value }))
								}}
							/>
						</div>

						<div>
							<label className="block text-xs font-medium text-gray-600 mb-1">Учебный год (YYYY-YYYY)</label>
							<input
								className="w-full px-3 py-2 border rounded-md"
								placeholder="2025-2026"
								value={createForm.academicYear}
								onChange={(e) => setCreateForm((s) => ({ ...s, academicYear: e.target.value }))}
							/>
						</div>

						<div>
							<label className="block text-xs font-medium text-gray-600 mb-1">Тип периода</label>
							<select
								className="w-full px-3 py-2 border rounded-md bg-white"
								value={createForm.periodType}
								onChange={(e) => setCreateForm((s) => ({ ...s, periodType: e.target.value as PeriodType }))}
							>
								<option value="semester">semester</option>
								<option value="trimester">trimester</option>
							</select>
						</div>

						<div>
							<label className="block text-xs font-medium text-gray-600 mb-1">Период</label>
							<select
								className="w-full px-3 py-2 border rounded-md bg-white"
								value={createForm.periodName}
								onChange={(e) => setCreateForm((s) => ({ ...s, periodName: e.target.value as PeriodNameOption }))}
							>
								{PERIOD_OPTIONS.map((opt) => (
									<option key={opt} value={opt}>
										{opt}
									</option>
								))}
							</select>
						</div>

						<div className="md:col-span-3">
							<div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
								<div>
									<label className="block text-xs font-medium text-gray-600 mb-1">Дата начала</label>
									<input
										type="date"
										className="w-full px-3 py-2 border rounded-md"
										value={createForm.startDate}
										onChange={(e) => {
											setDatesTouched(true)
											setCreateForm((s) => ({ ...s, startDate: e.target.value }))
										}}
									/>
								</div>

								<div>
									<label className="block text-xs font-medium text-gray-600 mb-1">Дата окончания</label>
									<input
										type="date"
										className="w-full px-3 py-2 border rounded-md"
										value={createForm.endDate}
										onChange={(e) => {
											setDatesTouched(true)
											setCreateForm((s) => ({ ...s, endDate: e.target.value }))
										}}
									/>
								</div>
							</div>
						</div>

						<div className="md:col-span-3">
							<label className="block text-xs font-medium text-gray-600 mb-1">Учебный план</label>
							<select
								className="w-full px-3 py-2 border rounded-md bg-white"
								disabled={isPlansLoading || plans.length === 0}
								value={createForm.studyPlanId ?? ''}
								onChange={(e) => {
									const v = Number.parseInt(e.target.value, 10)
									setCreateForm((s) => ({ ...s, studyPlanId: Number.isFinite(v) ? v : null }))
								}}
							>
								{plans.length === 0 ? <option value="">Нет учебных планов</option> : null}
								{plans.map((p) => (
									<option key={p.id} value={p.id}>
										{p.name}
									</option>
								))}
							</select>
							{isPlansLoading ? <div className="mt-1 text-xs text-gray-500">Загрузка учебных планов…</div> : null}
						</div>
					</div>

					<div className="mt-6 flex gap-2">
						<button
							onClick={handleCreate}
							disabled={isPending}
							className="px-4 py-2 bg-blue-600 text-white font-medium rounded-md hover:bg-blue-700 transition-colors disabled:opacity-50"
						>
							{isPending ? 'Сохранение...' : 'Создать'}
						</button>

						<Link
							href="/schedule/timetable"
							className="px-4 py-2 bg-gray-100 text-gray-800 font-medium rounded-md hover:bg-gray-200 transition-colors"
						>
							Отмена
						</Link>
					</div>
				</div>
			</div>
		</div>
	)
}

