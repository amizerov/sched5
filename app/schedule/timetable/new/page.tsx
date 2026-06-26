/* eslint-disable react-hooks/exhaustive-deps */
'use client'

import { useEffect, useMemo, useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import AppHeader from '@/components/AppHeader'
import { loadFacultyFromSession, type SelectedFaculty } from '@/lib/facultySession'
import { createTimetable, type Semestr, type TimetableStatus } from '../actions'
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

	useEffect(() => {
		const faculty = loadFacultyFromSession()
		setSelectedFaculty(faculty)
		setIsLoadingFaculty(false)
	}, [])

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
				endDate: form.endDate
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
			<div className="flex min-h-screen flex-col bg-gray-50">
				<AppHeader />
				<div className="flex flex-1 items-center justify-center p-4">
					<div className="text-center">
						<div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
						<p className="text-gray-600">Загрузка...</p>
					</div>
				</div>
			</div>
		)
	}

	if (!selectedFaculty) {
		return (
			<div className="flex min-h-screen flex-col bg-gray-50">
				<AppHeader />
				<div className="max-w-2xl mx-auto w-full p-4">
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
		<div className="flex min-h-screen flex-col bg-gray-50">
			<AppHeader />
			<div className="max-w-4xl mx-auto w-full p-4">
				<div className="mb-4">
					<Link
						href="/schedule/timetable"
						className="text-gray-600 hover:text-gray-900 flex items-center mb-2"
					>
						← К списку расписаний
					</Link>
				</div>

				<div className="bg-white rounded-lg shadow-md p-6">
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
					/>

					<div className="mt-6 flex gap-2">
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

