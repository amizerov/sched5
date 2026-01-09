'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import FacultyPicker from '@/components/modals/FacultyPicker'
import type { Faculty } from '@/app/groups/actions'
import { loadFacultyFromSession, type SelectedFaculty } from '@/lib/facultySession'
import {
	fetchActivePlans,
	fetchSubplans,
	type StudyPlanRow,
	type SubPlanRow
} from './actions'

const TYPE_OPTIONS = [
	{ value: '1', label: 'Основной (бакалавриат/специалитет)' },
	{ value: '2', label: 'Магистратура' }
]

const FORM_OPTIONS = [
	{ value: '1', label: 'Очная' },
	{ value: '2', label: 'Очно-заочная' },
	{ value: '3', label: 'Заочная' }
]

const COURSE_OPTIONS: Record<string, string[]> = {
	'1': ['1', '2', '3', '4', '5', '6'],
	'2': ['1', '2', '3']
}

function currentYearStart(): number {
	const now = new Date()
	const month = now.getMonth()
	const year = now.getFullYear()
	// Если январь-июнь (весенний семестр), то учебный год начался в прошлом году
	return month < 7 ? year - 1 : year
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
	const [planType, setPlanType] = useState<string>('')
	const [course, setCourse] = useState<string>('1')
	const [formEduc, setFormEduc] = useState<string>('')
	const [activePlan, setActivePlan] = useState<{ id: number; name: string } | null>(null)
	const [subplans, setSubplans] = useState<SubPlanRow[]>([])
	const [isLoadingSubplans, setIsLoadingSubplans] = useState(false)
	const [subplansError, setSubplansError] = useState('')
	const [plans, setPlans] = useState<StudyPlanRow[]>([])
	const [isLoadingPlans, setIsLoadingPlans] = useState(false)
	const [plansError, setPlansError] = useState<string>('')

	const selectedPlanIdRef = useRef<number | null>(null)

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
		if (!yearStart && yearOptions.length) {
			setYearStart(String(yearOptions[0]))
		}
	}, [yearOptions, yearStart])

	useEffect(() => {
		const options = COURSE_OPTIONS[planType] ?? COURSE_OPTIONS['1']
		if (!options.includes(course)) {
			setCourse(options[0])
		}
	}, [planType, course])

	useEffect(() => {
		// сбрасываем подпланы при смене фильтров
		setActivePlan(null)
		setSubplans([])
		setSubplansError('')
		selectedPlanIdRef.current = null
	}, [selectedFaculty, yearStart, semester, planType, course, formEduc])

	useEffect(() => {
		if (!selectedFaculty) return
		if (!yearStart) return
		const typeParam = planType ? Number(planType) : null
		const formEducParam = formEduc ? Number(formEduc) : null
		const kursParam = course ? Number(course) : 1
		const semesterNum = semester === '1' ? 1 : 2
		// Calculate Num_Term = (course - 1) * 2 + semester
		const numTerm = (kursParam - 1) * 2 + semesterNum

		console.log(`[EducPlans] Fetching plans: Year=${yearStart}, Course=${kursParam}, Semester=${semesterNum}, NumTerm=${numTerm}, FormEduc=${formEducParam}, Type=${typeParam}`)

		setIsLoadingPlans(true)
		setPlansError('')
		fetchActivePlans({
			nFirm: selectedFaculty.id,
			yearStart: Number(yearStart),
			numTerm: numTerm,
			fkFormEduc: formEducParam,
			fkType: typeParam
		})
			.then((plans) => {
				console.log(`[EducPlans] Received ${plans.length} plans`, plans)
				setPlans(plans)
			})
			.catch(() => setPlansError('Не удалось загрузить учебные планы'))
			.finally(() => setIsLoadingPlans(false))
	}, [selectedFaculty, yearStart, semester, planType, course, formEduc])

	const handlePlanRowClick = (plan: StudyPlanRow) => {
		const planMeta = { id: plan.planId, name: plan.planName }
		setActivePlan(planMeta)
		selectedPlanIdRef.current = planMeta.id
		setIsLoadingSubplans(true)
		setSubplans([])
		setSubplansError('')

		fetchSubplans(planMeta.id, Number(yearStart), Number(course))
			.then((rows) => {
				if (selectedPlanIdRef.current !== planMeta.id) return
				setSubplans(rows)
			})
			.catch(() => {
				if (selectedPlanIdRef.current !== planMeta.id) return
				setSubplans([])
				setSubplansError('Не удалось загрузить подпланы')
			})
			.finally(() => {
				if (selectedPlanIdRef.current === planMeta.id) {
					setIsLoadingSubplans(false)
				}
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
								<button
									type="button"
									onClick={() => setIsFacultyPickerOpen(true)}
									className="mt-1 inline-flex items-center rounded px-3 py-1 text-sm text-blue-700 bg-blue-50 hover:bg-blue-100 hover:text-blue-900 transition-colors cursor-pointer"
								>
									<span className="font-medium">{selectedFaculty.name}</span>
									<span className="ml-2 text-gray-500">(NFirm: {selectedFaculty.id})</span>
								</button>
							) : (
								<button
									type="button"
									onClick={() => setIsFacultyPickerOpen(true)}
									className="mt-1 inline-flex rounded px-3 py-1 text-sm text-blue-700 bg-blue-50 hover:bg-blue-100 hover:text-blue-900 underline-offset-2 transition-colors cursor-pointer"
								>
									Выберите факультет, чтобы увидеть учебные планы
								</button>
							)}
						</div>
						<div className="flex gap-2">
							<Link
								href="/schedule/timetable"
								className="px-4 py-2 bg-gray-100 text-gray-800 font-medium rounded-md hover:bg-gray-200 transition-colors"
							>
								К расписаниям
							</Link>
						</div>
					</div>

<div className="grid gap-3 md:gap-4 mb-6 grid-cols-1 md:grid-cols-[130px_110px_160px_minmax(180px,1fr)_minmax(180px,1fr)] md:items-end">
					<div className="flex flex-col">
						<label className="block text-xs font-medium text-gray-600 mb-1">Учебный год</label>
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

					<div className="flex flex-col">
						<label className="block text-xs font-medium text-gray-600 mb-1">Курс</label>
						<select
							className="w-full px-3 py-2 border rounded-md bg-white text-sm"
							value={course}
							onChange={(e) => setCourse(e.target.value)}
							disabled={!selectedFaculty}
						>
							{(COURSE_OPTIONS[planType] ?? COURSE_OPTIONS['1']).map((value) => (
								<option key={value} value={value}>
									{value}
								</option>
							))}
						</select>
					</div>

					<div className="flex flex-col">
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

					<div className="flex flex-col">
						<label className="block text-xs font-medium text-gray-600 mb-1">Тип обучения</label>
						<select
							className="w-full px-3 py-2 border rounded-md bg-white text-sm"
							value={planType}
							onChange={(e) => setPlanType(e.target.value)}
							disabled={!selectedFaculty}
						>
							<option value="">Все</option>
							{TYPE_OPTIONS.map((option) => (
								<option key={option.value} value={option.value}>
									{option.label}
								</option>
							))}
						</select>
					</div>

					<div className="flex flex-col">
						<label className="block text-xs font-medium text-gray-600 mb-1">Форма обучения</label>
						<select
							className="w-full px-3 py-2 border rounded-md bg-white text-sm"
							value={formEduc}
							onChange={(e) => setFormEduc(e.target.value)}
							disabled={!selectedFaculty}
						>
							<option value="">Все</option>
							{FORM_OPTIONS.map((option) => (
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
											<th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Студенты</th>
										</tr>
									</thead>
									<tbody className="divide-y divide-gray-200">
										{plans.map((plan) => {
											const isActive = activePlan?.id === plan.planId
											return (
												<tr
													key={plan.planId}
													onClick={() => handlePlanRowClick(plan)}
													className={`transition-colors cursor-pointer ${isActive ? 'bg-blue-50 hover:bg-blue-100' : 'hover:bg-gray-50'}`}
												>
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
													<td className="px-6 py-4 text-sm text-gray-700">
													{plan.standartName
														?.replace(/образовательный стандарт Московского университета/gi, 'ОС МГУ')
														.replace(/федеральный государственный образовательный стандарт высшего профессионального образования/gi, 'ФГОСВПО')
														|| '—'}
												</td>
												<td className="px-6 py-4 text-sm text-gray-700 text-center">{plan.activeStudentsCnt}</td>
											</tr>
											)
										})}
									</tbody>
								</table>
							</div>
						)}

						<div className="mt-6 border-t border-gray-100 pt-6">
							{activePlan ? (
								<div>
									<div className="flex flex-wrap items-end justify-between gap-2 mb-4">
										<div>
											<h3 className="text-lg font-semibold text-gray-900">Подпланы</h3>
											<p className="text-sm text-gray-500">{activePlan.name}</p>
										</div>
										<div className="text-sm text-gray-500">Plan ID: {activePlan.id}</div>
									</div>
									{isLoadingSubplans ? (
										<div className="text-center py-8">
											<div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto mb-3"></div>
											<p className="text-gray-600">Загрузка подпланов...</p>
										</div>
									) : subplansError ? (
										<p className="text-sm text-red-500">{subplansError}</p>
									) : subplans.length === 0 ? (
										<p className="text-sm text-gray-500">У этого плана нет активных подпланов.</p>
									) : (
										<div className="overflow-x-auto">
											<table className="w-full mt-2">
												<thead className="bg-gray-50 border-b border-gray-200">
													<tr>
														<th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Номер</th>
														<th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Название подплана</th>
														<th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Активные студенты</th>
													</tr>
												</thead>
												<tbody className="divide-y divide-gray-200">
													{subplans.map((subplan) => (
														<tr key={subplan.subPlanId}>
															<td className="px-4 py-2 text-sm text-gray-700">{subplan.subPlanNumber || '—'}</td>
															<td className="px-4 py-2 text-sm text-gray-900">{subplan.subPlanName}</td>
															<td className="px-4 py-2 text-sm text-gray-700">{subplan.activeStudents}</td>
														</tr>
													))}
												</tbody>
											</table>
										</div>
									)}
								</div>
							) : (
								<p className="text-sm text-gray-500">Выберите учебный план, чтобы увидеть его подпланы.</p>
							)}
						</div>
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
