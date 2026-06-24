'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import FacultyPicker from '@/components/modals/FacultyPicker'
import type { Faculty } from '@/app/groups/actions'
import { loadFacultyFromSession, type SelectedFaculty } from '@/lib/facultySession'
import { logoutAction } from '@/lib/auth/actions'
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

const navLinkClassName = 'rounded-md px-3 py-2 text-[#475569] transition-colors hover:bg-[#f1f5f9] hover:text-[#020817] focus:outline-none focus:ring-2 focus:ring-[#3b82b6] focus:ring-offset-2'
const activeNavLinkClassName = 'rounded-md bg-[#eaf3fb] px-3 py-2 text-[#2f6f9f] shadow-sm focus:outline-none focus:ring-2 focus:ring-[#3b82b6] focus:ring-offset-2'
const inputClassName = 'w-full rounded-md border border-[#cbd5e1] bg-white px-3 py-2 text-sm text-[#020817] shadow-sm focus:border-[#3b82b6] focus:outline-none focus:ring-2 focus:ring-[#3b82b6]/25 disabled:bg-[#f8fafc] disabled:text-[#94a3b8]'
const cardClassName = 'rounded-lg border border-[#e2e8f0] bg-white shadow-[0_1px_3px_rgba(15,23,42,0.12),0_1px_2px_rgba(15,23,42,0.06)]'

function AppHeader() {
	return (
		<header className="border-b border-[#e2e8f0] bg-white">
			<div className="mx-auto flex h-16 w-full max-w-[1120px] items-center justify-between px-4">
				<div className="flex min-w-0 items-center gap-7">
					<Link href="/schedule/timetable" className="flex min-w-0 items-center gap-3 rounded-md focus:outline-none focus:ring-2 focus:ring-[#3b82b6] focus:ring-offset-2">
						<img src="/images/logo/znak-NIVC-110x100.jpg" alt="Логотип НИВЦ МГУ" className="h-10 w-11 object-contain" />
						<span className="hidden min-w-0 text-sm font-semibold leading-5 text-black sm:block">
							АИС &quot;Расписание&quot;
						</span>
					</Link>

					<nav className="flex items-center gap-1 text-sm font-medium">
						<Link href="/schedule/timetable" className={navLinkClassName}>Главная</Link>
						<Link href="/schedule/audiences" className={navLinkClassName}>Группы</Link>
						<Link href="/audfond" className={navLinkClassName}>Аудитории</Link>
						<Link href="/educplans" className={activeNavLinkClassName} aria-current="page">Учебные планы</Link>
					</nav>
				</div>

				<form action={logoutAction}>
					<button
						type="submit"
						className="inline-flex h-9 cursor-pointer items-center justify-center rounded-md border border-[#cbd5e1] bg-white px-4 text-sm font-semibold text-[#020817] shadow-sm transition-colors hover:bg-[#f8fafc] focus:outline-none focus:ring-2 focus:ring-[#3b82b6] focus:ring-offset-2"
					>
						Выход
					</button>
				</form>
			</div>
		</header>
	)
}

function AppFooter() {
	return (
		<footer className="mx-auto w-full max-w-[1120px] px-4 py-6 text-center text-xs leading-5 text-[#64748b]">
			© 2025 НИВЦ МГУ имени М.В.Ломоносова
		</footer>
	)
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
			<div className="flex min-h-screen flex-col bg-white text-[#020817]">
				<AppHeader />
				<main className="flex flex-1 items-center justify-center px-4 py-12">
					<div className="text-center">
						<div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-2 border-[#dbeafe] border-b-[#3b7fb3]"></div>
						<p className="text-sm text-[#64748b]">Загрузка...</p>
					</div>
				</main>
				<AppFooter />
			</div>
		)
	}

	return (
		<div className="flex min-h-screen flex-col bg-white text-[#020817]">
			<AppHeader />
			<main className="mx-auto w-full max-w-[1120px] flex-1 px-4 pb-8 pt-6">
				<div className={`${cardClassName} p-6`}>
					<div className="mb-6 flex flex-wrap justify-between gap-4">
						<div>
							<h1 className="text-2xl font-bold leading-8 text-black">Учебные планы</h1>
							{selectedFaculty ? (
								<button
									type="button"
									onClick={() => setIsFacultyPickerOpen(true)}
									className="mt-2 inline-flex cursor-pointer items-center rounded-md bg-[#eaf3fb] px-3 py-1.5 text-sm text-[#2f6f9f] transition-colors hover:bg-[#dbeafe] hover:text-[#020817]"
								>
									<span className="font-medium">{selectedFaculty.name}</span>
									<span className="ml-2 text-gray-500">(NFirm: {selectedFaculty.id})</span>
								</button>
							) : (
								<button
									type="button"
									onClick={() => setIsFacultyPickerOpen(true)}
									className="mt-2 inline-flex cursor-pointer rounded-md bg-[#eaf3fb] px-3 py-1.5 text-sm text-[#2f6f9f] transition-colors hover:bg-[#dbeafe] hover:text-[#020817]"
								>
									Выберите факультет, чтобы увидеть учебные планы
								</button>
							)}
						</div>
						<div className="flex gap-2">
							<Link
								href="/schedule/timetable"
								className="inline-flex h-10 items-center justify-center rounded-md border border-[#cbd5e1] bg-white px-4 text-sm font-semibold text-[#020817] shadow-sm transition-colors hover:bg-[#f8fafc] focus:outline-none focus:ring-2 focus:ring-[#3b82b6] focus:ring-offset-2"
							>
								К расписаниям
							</Link>
						</div>
					</div>

<div className="mb-6 grid grid-cols-1 gap-3 md:grid-cols-[130px_110px_160px_minmax(180px,1fr)_minmax(180px,1fr)] md:items-end md:gap-4">
					<div className="flex flex-col">
						<label className="mb-1 block text-xs font-medium text-[#475569]">Учебный год</label>
						<select
							className={inputClassName}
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
						<label className="mb-1 block text-xs font-medium text-[#475569]">Курс</label>
						<select
							className={inputClassName}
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
						<label className="mb-1 block text-xs font-medium text-[#475569]">Семестр</label>
						<select
							className={inputClassName}
							value={semester}
							onChange={(e) => setSemester(e.target.value as '1' | '2')}
							disabled={!selectedFaculty}
						>
							<option value="1">1 (осенний)</option>
							<option value="2">2 (весенний)</option>
						</select>
					</div>

					<div className="flex flex-col">
						<label className="mb-1 block text-xs font-medium text-[#475569]">Тип обучения</label>
						<select
							className={inputClassName}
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
						<label className="mb-1 block text-xs font-medium text-[#475569]">Форма обучения</label>
						<select
							className={inputClassName}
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

				<div className="overflow-hidden rounded-lg border border-[#e2e8f0] bg-white">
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
			</main>

			<FacultyPicker
				isOpen={isFacultyPickerOpen}
				onClose={() => setIsFacultyPickerOpen(false)}
				onSelect={handleFacultySelect}
				selectedFacName={selectedFaculty?.name || ''}
			/>
			<AppFooter />
		</div>
	)
}
