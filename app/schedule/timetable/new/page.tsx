/* eslint-disable react-hooks/exhaustive-deps */
'use client'

import { useEffect, useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { loadFacultyFromSession, type SelectedFaculty } from '@/lib/facultySession'
import { createTimetable, listEducPlansForTimetable, type EducPlanListRow, type Semestr } from '../actions'

type CreateFormState = {
	name: string
	yearStart: number
	semestr: Semestr
	startDate: string
	endDate: string
	studyPlanId: number | null
}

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

function toAcademicYearString(yearStart: number): string {
	const y = Number(yearStart)
	if (!Number.isFinite(y) || y < 1900) return ''
	return `${y}-${y + 1}`
}

function semestrLabel(semestr: Semestr): string {
	return semestr === 1 ? 'Осенний' : 'Весенний'
}

function buildAutoName(facultyName: string, academicYear: string, semestr: Semestr, studyPlanName?: string): string {
	const parts = [facultyName?.trim(), academicYear?.trim(), semestrLabel(semestr), studyPlanName?.trim()].filter(Boolean)
	return parts.join(' ')
}

export default function NewTimetablePage() {
	const router = useRouter()
	const [selectedFaculty, setSelectedFaculty] = useState<SelectedFaculty | null>(null)
	const [isLoadingFaculty, setIsLoadingFaculty] = useState(true)
	const [isPending, startTransition] = useTransition()

	const [createForm, setCreateForm] = useState<CreateFormState>({
		name: '',
		yearStart: new Date().getFullYear(),
		semestr: 1,
		startDate: '',
		endDate: '',
		studyPlanId: null
	})
	const [nameTouched, setNameTouched] = useState(false)
	const [datesTouched, setDatesTouched] = useState(false)
	const [plans, setPlans] = useState<EducPlanListRow[]>([])
	const [isPlansLoading, setIsPlansLoading] = useState(false)
	const [kurs, setKurs] = useState<number>(1)

	useEffect(() => {
		const faculty = loadFacultyFromSession()
		setSelectedFaculty(faculty)
		setIsLoadingFaculty(false)
	}, [])

	useEffect(() => {
		if (!selectedFaculty) return
		// Initial auto-fill only
		setCreateForm((s) => {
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

	const academicYear = toAcademicYearString(createForm.yearStart)
	const numTerm = (Math.min(6, Math.max(1, kurs)) - 1) * 2 + createForm.semestr

	useEffect(() => {
		if (!selectedFaculty) return
		if (!createForm.yearStart) {
			setPlans([])
			setCreateForm((s) => ({ ...s, studyPlanId: null }))
			return
		}

		setIsPlansLoading(true)
		listEducPlansForTimetable({
			nFirm: selectedFaculty.id,
			yearStudy: createForm.yearStart,
			numTerm,
			fkType: 0,
			fkFormEduc: 0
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
	}, [selectedFaculty, createForm.yearStart, createForm.semestr, numTerm])

	useEffect(() => {
		if (!selectedFaculty) return
		if (nameTouched) return
		if (!academicYear) return
		const planName = createForm.studyPlanId
			? plans.find((p) => p.id === createForm.studyPlanId)?.name
			: undefined
		setCreateForm((s) => ({
			...s,
			name: buildAutoName(selectedFaculty.name, academicYear, s.semestr, planName)
		}))
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [selectedFaculty?.name, academicYear, createForm.semestr, createForm.studyPlanId, plans])

	useEffect(() => {
		if (datesTouched) return
		const yStart = createForm.yearStart
		if (!yStart) return
		// recompute dates when year/semester changes
		if (createForm.semestr === 1) {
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
	}, [createForm.yearStart, createForm.semestr])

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
				academicYear,
				semestr: createForm.semestr,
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
							<label className="block text-xs font-medium text-gray-600 mb-1">Учебный год</label>
							<input
								type="number"
								className="w-full px-3 py-2 border rounded-md"
								min={1950}
								max={2100}
								step={1}
								value={createForm.yearStart}
								onChange={(e) => {
									const v = Number.parseInt(e.target.value, 10)
									setCreateForm((s) => ({ ...s, yearStart: Number.isFinite(v) ? v : s.yearStart }))
								}}
							/>
							<div className="mt-1 text-xs text-gray-500">{academicYear || '—'}</div>
						</div>

						<div>
							<label className="block text-xs font-medium text-gray-600 mb-1">Семестр</label>
							<select
								className="w-full px-3 py-2 border rounded-md bg-white"
								value={String(createForm.semestr)}
								onChange={(e) => {
									const v = Number.parseInt(e.target.value, 10)
									setCreateForm((s) => ({ ...s, semestr: v === 1 ? 1 : 2 }))
								}}
							>
								<option value="1">Первый (осенний)</option>
								<option value="2">Второй (весенний)</option>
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
							<div className="mb-2 flex items-center gap-2">
								<div className="text-sm text-gray-700">Курс:</div>
								<input
									type="number"
									className="w-[90px] px-3 py-2 border rounded-md"
									min={1}
									max={6}
									step={1}
									value={kurs}
									onChange={(e) => {
										const v = Number.parseInt(e.target.value, 10)
										setKurs(Number.isFinite(v) ? Math.min(6, Math.max(1, v)) : 1)
									}}
								/>
							</div>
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

