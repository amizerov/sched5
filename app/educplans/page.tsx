'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import FacultyPicker from '@/components/modals/FacultyPicker'
import type { Faculty } from '@/app/groups/actions'
import { loadFacultyFromSession, type SelectedFaculty } from '@/lib/facultySession'
import {
	fetchActivePlans,
	fetchStandartGenerations,
	type StudyPlanRow,
	type StandartGenerationOption
} from './actions'

const TYPE_OPTIONS = [
	{ value: '1', label: 'Основной (бакалавриат/специалитет)' },
	{ value: '2', label: 'Магистратура' }
]

function currentYearStart(): number {
	const now = new Date()
	return now.getFullYear()
}

function defaultSemester(): '1' | '2' {
	const month = new Date().getMonth()
	return month >= 7 ? '1' : '2'
}

function buildYearOptions(): number[] {
	const start = currentYearStart()
	return Array.from({ length: 5 }, (_, idx) => start - idx)
}

export default function EducPlansPage() {
	const [selectedFaculty, setSelectedFaculty] = useState<SelectedFaculty | null>(null)
	const [isLoadingFaculty, setIsLoadingFaculty] = useState(true)
	const [isFacultyPickerOpen, setIsFacultyPickerOpen] = useState(false)

	const [yearStart, setYearStart] = useState<string>('')
	const [semester, setSemester] = useState<'1' | '2'>(defaultSemester())
	const [planType, setPlanType] = useState<string>('1')
	const [standartGeneration, setStandartGeneration] = useState<string>('4')

	const [standartOptions, setStandartOptions] = useState<StandartGenerationOption[]>([])
	const [plans, setPlans] = useState<StudyPlanRow[]>([])
	const [isLoadingPlans, setIsLoadingPlans] = useState(false)
	const [plansError, setPlansError] = useState<string>('')

	const yearOptions = useMemo(() => buildYearOptions(), [])

	useEffect(() => {
		const faculty = loadFacultyFromSession()
		setSelectedFaculty(faculty)
		setIsLoadingFaculty(false)
	}, [])

	const handleFacultySelect = (faculty: Faculty) => {
		const selected: SelectedFaculty = {
			id: faculty.Nfirm,
			name: faculty.Firm_Name
		}
		localStorage.setItem('selectedFaculty', faculty.Firm_Name)
		localStorage.setItem('selectedFacultyId', String(faculty.Nfirm))
		setSelectedFaculty(selected)
		setIsFacultyPickerOpen(false)
	}

	useEffect(() => {
		let cancelled = false
		fetchStandartGenerations().then((items) => {
			if (cancelled) return
			setStandartOptions(items)
			if (!items.length) return
			setStandartGeneration((current) => {
				if (current && items.some((item) => String(item.value) === current)) {
					return current
				}
				const preferred = items.find((item) => item.value === 4) ?? items[0]
				return String(preferred.value)
			})
		})
		return () => {
			cancelled = true
		}
	}, [])

	useEffect(() => {
		if (!yearStart && yearOptions.length) {
			setYearStart(String(yearOptions[0]))
		}
	}, [yearOptions, yearStart])

	useEffect(() => {
		if (!selectedFaculty) return
		if (!yearStart) return
		const semesterNum = semester === '1' ? 1 : 2
		const typeParam = planType ? Number(planType) : null
		const standartParam = standartGeneration ? Number(standartGeneration) : null

		setIsLoadingPlans(true)
		setPlansError('')
		fetchActivePlans({
			nFirm: selectedFaculty.id,
			yearStart: Number(yearStart),
			semester: semesterNum,
			fkType: typeParam,
			standartGeneration: standartParam
		})
			.then(setPlans)
			.catch(() => setPlansError('Не удалось загрузить учебные планы'))
			.finally(() => setIsLoadingPlans(false))
	}, [selectedFaculty, yearStart, semester, planType, standartGeneration])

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

	return (
		<div className="min-h-screen bg-gray-50 p-4">
			<div className="max-w-7xl mx-auto">
				<div className="mb-4">
					<Link href="/schedule" className="text-gray-600 hover:text-gray-900 flex items-center mb-2">
						← Вернуться к главной
					</Link>
				</div>

				<div className="bg-white rounded-lg shadow-md p-6">
					<div className="flex flex-wrap justify-between gap-4 mb-6">
						<div>
							<h1 className="text-2xl font-bold text-gray-900">Учебные планы</h1>
							{selectedFaculty ? (
								<div className="mt-1 text-sm text-gray-600">
									<span className="font-medium">{selectedFaculty.name}</span>
									<span className="ml-2">(NFirm: {selectedFaculty.id})</span>
								</div>
							) : (
								<p className="mt-1 text-sm text-gray-500">Выберите факультет, чтобы увидеть учебные планы</p>
							)}
						</div>
						<div className="flex gap-2">
							<button
								onClick={() => setIsFacultyPickerOpen(true)}
								className="px-4 py-2 bg-blue-600 text-white font-medium rounded-md hover:bg-blue-700 transition-colors"
							>
								{selectedFaculty ? 'Сменить факультет' : 'Выбрать факультет'}
							</button>
							<Link
								href="/schedule/timetable"
								className="px-4 py-2 bg-gray-100 text-gray-800 font-medium rounded-md hover:bg-gray-200 transition-colors"
							>
								К расписаниям
							</Link>
						</div>
					</div>

					<div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
						<div>
							<label className="block text-xs font-medium text-gray-600 mb-1">Учебный год (начало)</label>
							<select
								className="w-full px-3 py-2 border rounded-md bg-white text-sm"
								value={yearStart}
								onChange={(e) => setYearStart(e.target.value)}
								disabled={!selectedFaculty}
							>
								{yearOptions.map((year) => (
									<option key={year} value={year}>
										{year}
									</option>
								))}
							</select>
						</div>

						<div>
							<label className="block text-xs font-medium text-gray-600 mb-1">Семестр</label>
							<select
								className="w-full px-3 py-2 border rounded-md bg-white text-sm"
								value={semester}
								onChange={(e) => setSemester(e.target.value as '1' | '2')}
								disabled={!selectedFaculty}
							>
								<option value="1">1 (осенний)</option>
								<option value="2">2 (весенний)</option>
							</select>
						</div>

						<div>
							<label className="block text-xs font-medium text-gray-600 mb-1">Тип обучения</label>
							<select
								className="w-full px-3 py-2 border rounded-md bg-white text-sm"
								value={planType}
								onChange={(e) => setPlanType(e.target.value)}
								disabled={!selectedFaculty}
							>
								{TYPE_OPTIONS.map((option) => (
									<option key={option.value} value={option.value}>
										{option.label}
									</option>
								))}
							</select>
						</div>

						<div>
							<label className="block text-xs font-medium text-gray-600 mb-1">Поколение стандарта</label>
							<select
								className="w-full px-3 py-2 border rounded-md bg-white text-sm"
								value={standartGeneration}
								onChange={(e) => setStandartGeneration(e.target.value)}
								disabled={!selectedFaculty}
							>
								{standartOptions.map((option) => (
									<option key={option.value} value={option.value}>
										{option.label}
									</option>
								))}
							</select>
						</div>
					</div>

					<div className="bg-white rounded-lg border border-gray-200">
						{isLoadingPlans ? (
							<div className="text-center py-12">
								<div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-600 mx-auto mb-3"></div>
								<p className="text-gray-600">Загрузка учебных планов...</p>
							</div>
						) : !selectedFaculty ? (
							<div className="text-center py-12">
								<div className="text-6xl mb-4">🎓</div>
								<h3 className="text-xl font-medium text-gray-900 mb-2">Факультет не выбран</h3>
								<p className="text-gray-500">Выберите факультет, чтобы загрузить учебные планы.</p>
							</div>
						) : plans.length === 0 ? (
							<div className="text-center py-12">
								<div className="text-6xl mb-4">📄</div>
								<h3 className="text-xl font-medium text-gray-900 mb-2">Нет данных</h3>
								<p className="text-gray-500">Не найдено учебных планов по выбранным параметрам.</p>
								{plansError ? <p className="text-sm text-red-500 mt-2">{plansError}</p> : null}
							</div>
						) : (
							<div className="overflow-x-auto">
								<table className="w-full">
									<thead className="bg-gray-50 border-b border-gray-200">
										<tr>
											  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Название</th>
											  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Тип</th>
											  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Форма</th>
											  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Стандарт</th>
										</tr>
									</thead>
									<tbody className="divide-y divide-gray-200">
										{plans.map((plan) => (
											<tr key={plan.planId} className="hover:bg-gray-50">
												<td className="px-6 py-4">
													<div className="text-sm font-medium text-gray-900">{plan.planName}</div>
													<div className="text-xs text-gray-500">ID: {plan.planId}</div>
												</td>
												<td className="px-6 py-4 text-sm text-gray-700">
													<div>{plan.typeName || '—'}</div>
													<div className="text-xs text-gray-500">{plan.typeShortName || ''}</div>
												</td>
												<td className="px-6 py-4 text-sm text-gray-700">
													<div>{plan.formName || '—'}</div>
													<div className="text-xs text-gray-500">{plan.formShortName || ''}</div>
												</td>
												<td className="px-6 py-4 text-sm text-gray-700">{plan.standartName || '—'}</td>
											</tr>
										))}
									</tbody>
								</table>
							</div>
						)}
					</div>
				</div>
			</div>

			<FacultyPicker
				isOpen={isFacultyPickerOpen}
				onClose={() => setIsFacultyPickerOpen(false)}
				onSelect={handleFacultySelect}
				selectedFacName={selectedFaculty?.name || ''}
			/>
		</div>
	)
}
