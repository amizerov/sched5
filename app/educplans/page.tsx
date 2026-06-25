'use client'

import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import Link from 'next/link'
import FacultyPicker from '@/components/modals/FacultyPicker'
import type { Faculty } from '@/app/groups/actions'
import { loadFacultyFromSession, type SelectedFaculty } from '@/lib/facultySession'
import { logoutAction } from '@/lib/auth/actions'
import {
	fetchActivePlans,
	fetchEducPlanDictionaries,
	fetchSubplans,
	type StudyPlanRow,
	type SubPlanRow
} from './actions'

const EDUC_LEVEL_OPTIONS = [
	{ value: '1', label: 'Специалист' },
	{ value: '2', label: 'Бакалавриат' },
	{ value: '3', label: 'Магистратура' }
]

const FORM_OPTIONS = [
	{ value: '1', label: 'Очная' },
	{ value: '2', label: 'Очно-заочная' },
	{ value: '3', label: 'Заочная' }
]

const COURSE_OPTIONS: Record<string, string[]> = {
	'1': ['1', '2', '3', '4', '5', '6'],
	'2': ['1', '2', '3', '4'],
	'3': ['1', '2', '3']
}

const navLinkClassName = 'rounded-md px-3 py-2 text-[#475569] transition-colors hover:bg-[#f1f5f9] hover:text-[#020817] focus:outline-none focus:ring-2 focus:ring-[#3b82b6] focus:ring-offset-2'
const activeNavLinkClassName = 'rounded-md bg-[#eaf3fb] px-3 py-2 text-[#2f6f9f] shadow-sm focus:outline-none focus:ring-2 focus:ring-[#3b82b6] focus:ring-offset-2'
const inputClassName = 'w-full rounded-md border border-[#cbd5e1] bg-white px-3 py-2 text-sm text-[#020817] shadow-sm focus:border-[#3b82b6] focus:outline-none focus:ring-2 focus:ring-[#3b82b6]/25 disabled:bg-[#f8fafc] disabled:text-[#94a3b8]'
const cardClassName = 'rounded-lg border border-[#e2e8f0] bg-white shadow-[0_1px_3px_rgba(15,23,42,0.12),0_1px_2px_rgba(15,23,42,0.06)]'
type PlanModalTab = 'properties' | 'subplans'
type DictionaryOption = { value: string; label: string }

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

interface PlanModalProps {
	isOpen: boolean
	plan: StudyPlanRow | null
	subplans: SubPlanRow[]
	isLoadingSubplans: boolean
	subplansError: string
	activeTab: PlanModalTab
	onTabChange: (tab: PlanModalTab) => void
	onClose: () => void
}

function PlanModal({
	isOpen,
	plan,
	subplans,
	isLoadingSubplans,
	subplansError,
	activeTab,
	onTabChange,
	onClose
}: PlanModalProps) {
	const [position, setPosition] = useState<{ left: number; top: number } | null>(null)
	const [isSpecialtyAlertOpen, setIsSpecialtyAlertOpen] = useState(false)
	const dragRef = useRef<{
		pointerId: number
		startX: number
		startY: number
		startLeft: number
		startTop: number
	} | null>(null)

	useEffect(() => {
		if (isOpen) {
			setPosition(null)
			dragRef.current = null
			setIsSpecialtyAlertOpen(false)
		}
	}, [isOpen, plan?.planId])

	useEffect(() => {
		if (!isOpen || isLoadingSubplans || subplans.length === 0) return

		const mainSubplan = subplans.find((subplan) => subplan.subPlanNumber === '0')
		if (!mainSubplan?.specialtyId) return

		const hasMismatch = subplans.some((subplan) => {
			if (subplan.subPlanNumber === '0') return false
			if (!subplan.specialtyId) return false
			return subplan.specialtyId !== mainSubplan.specialtyId
		})

		if (hasMismatch) {
			setIsSpecialtyAlertOpen(true)
		}
	}, [isOpen, isLoadingSubplans, subplans])

	if (!isOpen || !plan) return null

	const fieldClassName = 'h-7 w-full border border-[#aeb4bb] bg-white px-2 text-[13px] leading-7 text-[#1f2937] shadow-inner'
	const compactFieldClassName = 'h-7 w-36 border border-[#aeb4bb] bg-white px-2 text-[13px] leading-7 text-[#1f2937] shadow-inner'
	const yearFieldClassName = 'h-7 w-20 border border-[#aeb4bb] bg-white px-2 text-[13px] leading-7 text-[#1f2937] shadow-inner'
	const labelClassName = 'shrink-0 text-[13px] text-[#3f3f46]'
	const tabClassName = (tab: PlanModalTab) =>
		`h-8 border border-[#aeb4bb] px-3 text-[13px] ${activeTab === tab ? 'border-b-white bg-white text-[#111827]' : 'bg-[#f3f4f6] text-[#374151] hover:bg-white'}`
	const unitTimeText = plan.unitTimeName || (plan.unitTimeMinutes ? `час (${plan.unitTimeMinutes} минут)` : '')
	const mainSubplan = subplans.find((subplan) => subplan.subPlanNumber === '0')
	const specialtyText = isLoadingSubplans ? 'Загрузка и проверка...' : mainSubplan?.specialtyName || '—'
	const mismatchedSpecialtySubplans = mainSubplan?.specialtyId
		? subplans.filter((subplan) => (
			subplan.subPlanNumber !== '0' &&
			subplan.specialtyId != null &&
			subplan.specialtyId !== mainSubplan.specialtyId
		))
		: []
	const isSpecialtyCheckPassed = !isLoadingSubplans && Boolean(mainSubplan?.specialtyId) && mismatchedSpecialtySubplans.length === 0

	const handleHeaderPointerDown = (event: PointerEvent<HTMLDivElement>) => {
		if ((event.target as HTMLElement).closest('button')) return

		const modal = event.currentTarget.closest('[data-plan-modal]') as HTMLDivElement | null
		if (!modal) return

		const rect = modal.getBoundingClientRect()
		const startLeft = position?.left ?? rect.left
		const startTop = position?.top ?? rect.top

		dragRef.current = {
			pointerId: event.pointerId,
			startX: event.clientX,
			startY: event.clientY,
			startLeft,
			startTop
		}
		event.currentTarget.setPointerCapture(event.pointerId)
	}

	const handleHeaderPointerMove = (event: PointerEvent<HTMLDivElement>) => {
		const drag = dragRef.current
		if (!drag || drag.pointerId !== event.pointerId) return

		setPosition({
			left: drag.startLeft + event.clientX - drag.startX,
			top: drag.startTop + event.clientY - drag.startY
		})
	}

	const handleHeaderPointerUp = (event: PointerEvent<HTMLDivElement>) => {
		const drag = dragRef.current
		if (!drag || drag.pointerId !== event.pointerId) return

		dragRef.current = null
		event.currentTarget.releasePointerCapture(event.pointerId)
	}

	return (
		<div
			className="fixed inset-0 z-50 bg-black/35"
			role="dialog"
			aria-modal="true"
			aria-labelledby="plan-modal-title"
			onMouseDown={(event) => {
				if (event.target === event.currentTarget) onClose()
			}}
		>
			<div
				data-plan-modal
				className="fixed flex max-h-[calc(100vh-96px)] w-[min(900px,calc(100vw-48px))] flex-col overflow-hidden border border-[#9ca3af] bg-[#f8f8f8] shadow-2xl"
				style={position ? { left: position.left, top: position.top } : { left: '50%', top: '50%', transform: 'translate(-50%, -50%)' }}
			>
				<div
					className="flex min-h-10 cursor-move select-none items-center justify-between gap-3 border-b border-[#d1d5db] bg-white px-3"
					onPointerDown={handleHeaderPointerDown}
					onPointerMove={handleHeaderPointerMove}
					onPointerUp={handleHeaderPointerUp}
					onPointerCancel={handleHeaderPointerUp}
				>
					<div className="flex min-w-0 items-center gap-2">
						<span className="text-lg text-[#9ca3af]">☆</span>
						<h2 id="plan-modal-title" className="truncate text-xl font-semibold leading-10 text-black">
							{plan.planName} (ID: {plan.planId})
						</h2>
					</div>
					<button
						type="button"
						onClick={onClose}
						className="flex h-8 w-8 items-center justify-center border border-transparent text-xl leading-none text-[#374151] hover:border-[#cbd5e1] hover:bg-[#f3f4f6]"
						aria-label="Закрыть"
					>
						×
					</button>
				</div>

				<div className="overflow-auto p-3">
					<div className="flex flex-col gap-2 text-[13px]">
						<div className="flex flex-wrap items-center gap-x-9 gap-y-2">
							<label className="flex w-[320px] items-center justify-end gap-2">
								<span className="w-[150px] shrink-0 text-right text-[13px] text-[#3f3f46]">Уровень образования:</span>
								<input className={compactFieldClassName} value={plan.educLevelName || ''} readOnly />
							</label>
							<label className="flex w-[240px] items-center justify-end gap-2">
								<span className="w-[150px] shrink-0 text-right text-[13px] text-[#3f3f46]">Год создания:</span>
								<input className={yearFieldClassName} value={plan.creationYear ?? '—'} readOnly />
							</label>
							<label className="flex w-[180px] items-center gap-2">
								<span className={labelClassName}>Статус:</span>
								<input className="h-7 w-32 border border-[#aeb4bb] bg-white px-2 text-[13px] leading-7 text-[#1f2937] shadow-inner" value="Утвержден" readOnly />
							</label>
						</div>
						<div className="flex flex-wrap items-center gap-x-9 gap-y-2">
							<label className="flex w-[320px] items-center justify-end gap-2">
								<span className="w-[150px] shrink-0 text-right text-[13px] text-[#3f3f46]">Форма обучения:</span>
								<input className={compactFieldClassName} value={plan.formName || ''} readOnly />
							</label>
							<label className="flex w-[240px] items-center justify-end gap-2">
								<span className="w-[150px] shrink-0 text-right text-[13px] text-[#3f3f46]">Год последнего использования:</span>
								<input className={yearFieldClassName} value={plan.lastUsageYear ?? '—'} readOnly />
							</label>
						</div>
						<div className="flex flex-wrap items-center gap-x-9 gap-y-2">
							<label className="flex w-[596px] items-center justify-end gap-2">
								<span className="w-[150px] shrink-0 text-right text-[13px] text-[#3f3f46]">Специальность:</span>
								<input className="h-7 w-[420px] border border-[#aeb4bb] bg-white px-2 text-[13px] leading-7 text-[#1f2937] shadow-inner" value={specialtyText} readOnly />
							</label>
							<div className="flex w-[180px] items-center gap-2">
								{isSpecialtyCheckPassed ? (
									<span
										className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[#22c55e] bg-[#dcfce7] text-[13px] font-bold leading-none text-[#15803d]"
										title="Специальность у учебного плана одна"
										aria-label="Специальность у учебного плана одна"
									>
										✓
									</span>
								) : null}
							</div>
						</div>
					</div>

					<div className="mt-3 flex border-b border-[#aeb4bb]">
						<button type="button" className={tabClassName('properties')} onClick={() => onTabChange('properties')}>Свойства</button>
						<button type="button" className={tabClassName('subplans')} onClick={() => onTabChange('subplans')}>Подпланы</button>
					</div>

					<div className="min-h-[340px] border-x border-b border-[#aeb4bb] bg-white p-3">
						{activeTab === 'properties' ? (
							<div className="grid max-w-[700px] grid-cols-1 gap-3 text-[13px]">
								<label className="flex items-center gap-3">
									<span className="w-[250px] text-[#3f3f46]">Образовательный стандарт:</span>
									<input className={fieldClassName} value={plan.standartName || '—'} readOnly />
								</label>
								<label className="flex items-center gap-3">
									<span className="w-[250px] text-[#3f3f46]">Язык обучения:</span>
									<input className={fieldClassName} value="русский" readOnly />
								</label>
								<label className="flex items-center gap-3">
									<span className="w-[250px] text-[#3f3f46]">Английское наименование:</span>
									<input className={fieldClassName} value={plan.planNameEn || ''} readOnly />
								</label>
								<label className="flex items-center gap-3">
									<span className="w-[250px] text-[#3f3f46]">Методист:</span>
									<input className={fieldClassName} value="" readOnly />
								</label>
								<label className="flex items-center gap-3">
									<span className="w-[250px] text-[#3f3f46]">Продолжительность академического часа:</span>
									<input className={fieldClassName} value={unitTimeText} readOnly />
								</label>
							</div>
						) : (
							<div>
								{isLoadingSubplans ? (
									<div className="py-12 text-center">
										<div className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-b-2 border-blue-600"></div>
										<p className="text-sm text-gray-600">Загрузка подпланов...</p>
									</div>
								) : subplansError ? (
									<p className="text-sm text-red-500">{subplansError}</p>
								) : subplans.length === 0 ? (
									<p className="text-sm text-gray-500">У этого плана нет активных подпланов.</p>
								) : (
									<div className="max-h-[300px] overflow-auto border border-[#c8c8c8]">
										<table className="w-full border-collapse text-[13px]">
											<thead className="sticky top-0 z-10 bg-[#eeeeee] text-[#4b5563]">
												<tr>
													<th className="border-b border-r border-[#c8c8c8] px-2 py-2 text-left font-normal">Номер подплана</th>
													<th className="border-b border-r border-[#c8c8c8] px-2 py-2 text-left font-normal">Тип подплана</th>
													<th className="border-b border-r border-[#c8c8c8] px-2 py-2 text-left font-normal">Наименование</th>
													<th className="border-b border-[#c8c8c8] px-2 py-2 text-left font-normal">Активные студенты</th>
												</tr>
											</thead>
											<tbody>
												{subplans.map((subplan, index) => (
													<tr key={subplan.subPlanId} className={index === 0 ? 'bg-[#fff5c7]' : 'even:bg-[#fafafa]'}>
														<td className="border-b border-r border-[#dddddd] px-2 py-2 text-right">{subplan.subPlanNumber || '—'}</td>
														<td className="border-b border-r border-[#dddddd] px-2 py-2">{index === 0 ? 'Основной' : 'Подплан специализации'}</td>
														<td className="border-b border-r border-[#dddddd] px-2 py-2">{subplan.subPlanName}</td>
														<td className="border-b border-[#dddddd] px-2 py-2">{subplan.activeStudents}</td>
													</tr>
												))}
											</tbody>
										</table>
									</div>
								)}
							</div>
						)}
					</div>
				</div>

				{isSpecialtyAlertOpen ? (
					<div className="absolute inset-0 z-20 flex items-start justify-center bg-black/20 px-4 pt-16">
						<div className="w-full max-w-[560px] overflow-hidden rounded-md border border-[#f4c97a] bg-white shadow-[0_18px_50px_rgba(15,23,42,0.28)]">
							<div className="flex items-start gap-3 border-b border-[#fdecc8] bg-[#fffbeb] px-5 py-4">
								<div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#f4c97a] bg-[#fff7d6] text-lg font-bold text-[#b45309]">!</div>
								<div className="min-w-0">
									<div className="text-xs font-semibold uppercase tracking-[0.12em] text-[#b45309]">Нештатная ситуация</div>
									<h3 className="mt-1 text-base font-semibold text-[#111827]">Специальность основного подплана не совпала со специальностью других подпланов</h3>
									<p className="mt-2 text-sm leading-5 text-[#475569]">
										Основной подплан: {mainSubplan?.specialtyName || 'не указана'}.
									</p>
									{mismatchedSpecialtySubplans.length > 0 ? (
										<p className="mt-1 text-sm leading-5 text-[#475569]">
											Отличаются: {mismatchedSpecialtySubplans.map((subplan) => `${subplan.subPlanNumber || '—'} — ${subplan.specialtyName || 'не указана'}`).join('; ')}.
										</p>
									) : null}
								</div>
							</div>
							<div className="flex justify-end bg-[#f8fafc] px-5 py-3">
								<button
									type="button"
									className="h-8 min-w-[96px] border border-[#cbd5e1] bg-white px-4 text-sm font-semibold text-[#111827] hover:bg-[#f1f5f9]"
									onClick={() => setIsSpecialtyAlertOpen(false)}
								>
									Понятно
								</button>
							</div>
						</div>
					</div>
				) : null}
			</div>
		</div>
	)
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
	const [educLevelOptions, setEducLevelOptions] = useState<DictionaryOption[]>([])
	const [formOptions, setFormOptions] = useState<DictionaryOption[]>([])
	const [activePlan, setActivePlan] = useState<{ id: number; name: string } | null>(null)
	const [isPlanModalOpen, setIsPlanModalOpen] = useState(false)
	const [activePlanModalTab, setActivePlanModalTab] = useState<PlanModalTab>('properties')
	const [subplans, setSubplans] = useState<SubPlanRow[]>([])
	const [isLoadingSubplans, setIsLoadingSubplans] = useState(false)
	const [subplansError, setSubplansError] = useState('')
	const [plans, setPlans] = useState<StudyPlanRow[]>([])
	const [isLoadingPlans, setIsLoadingPlans] = useState(false)
	const [plansError, setPlansError] = useState<string>('')

	const selectedPlanIdRef = useRef<number | null>(null)

	const yearOptions = useMemo(() => buildYearOptions(), [])
	const activePlanDetails = useMemo(
		() => plans.find((plan) => plan.planId === activePlan?.id) ?? null,
		[activePlan?.id, plans]
	)

	useEffect(() => {
		const faculty = loadFacultyFromSession()
		setSelectedFaculty(faculty)
		setIsLoadingFaculty(false)
	}, [])

	useEffect(() => {
		let cancelled = false

		fetchEducPlanDictionaries()
			.then((dictionaries) => {
				if (cancelled) return
				setEducLevelOptions(dictionaries.educLevels)
				setFormOptions(dictionaries.educForms)
			})
			.catch(() => {
				if (cancelled) return
				setEducLevelOptions([])
				setFormOptions([])
			})

		return () => {
			cancelled = true
		}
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
		setIsPlanModalOpen(false)
		setSubplans([])
		setSubplansError('')
		selectedPlanIdRef.current = null
	}, [selectedFaculty, yearStart, semester, planType, course, formEduc])

	useEffect(() => {
		if (!isPlanModalOpen) return

		const handleKeyDown = (event: KeyboardEvent) => {
			if (event.key === 'Escape') {
				setIsPlanModalOpen(false)
			}
		}

		window.addEventListener('keydown', handleKeyDown)
		return () => window.removeEventListener('keydown', handleKeyDown)
	}, [isPlanModalOpen])

	useEffect(() => {
		if (!selectedFaculty) return
		if (!yearStart) return
		const educLevelParam = planType ? Number(planType) : null
		const formEducParam = formEduc ? Number(formEduc) : null
		const kursParam = course ? Number(course) : 1
		const semesterNum = semester === '1' ? 1 : 2
		// Calculate Num_Term = (course - 1) * 2 + semester
		const numTerm = (kursParam - 1) * 2 + semesterNum

		console.log(`[EducPlans] Fetching plans: Year=${yearStart}, Course=${kursParam}, Semester=${semesterNum}, NumTerm=${numTerm}, FormEduc=${formEducParam}, EducLevel=${educLevelParam}`)

		setIsLoadingPlans(true)
		setPlansError('')
		fetchActivePlans({
			nFirm: selectedFaculty.id,
			yearStart: Number(yearStart),
			numTerm: numTerm,
			fkFormEduc: formEducParam,
			educLevelId: educLevelParam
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
		setActivePlanModalTab('properties')
		setIsPlanModalOpen(true)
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
						<label className="mb-1 block text-xs font-medium text-[#475569]">Уровень образования</label>
						<select
							className={inputClassName}
							value={planType}
							onChange={(e) => setPlanType(e.target.value)}
							disabled={!selectedFaculty}
						>
							<option value="">Все</option>
							{educLevelOptions.map((option) => (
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
							{formOptions.map((option) => (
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
											<th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Уровень</th>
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
														<div>{plan.educLevelName || '—'}</div>
														<div className="text-xs text-gray-500">{plan.educLevelShortName || ''}</div>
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

					</div>
				</div>
			</main>

			<FacultyPicker
				isOpen={isFacultyPickerOpen}
				onClose={() => setIsFacultyPickerOpen(false)}
				onSelect={handleFacultySelect}
				selectedFacName={selectedFaculty?.name || ''}
			/>
			<PlanModal
				isOpen={isPlanModalOpen}
				plan={activePlanDetails}
				subplans={subplans}
				isLoadingSubplans={isLoadingSubplans}
				subplansError={subplansError}
				activeTab={activePlanModalTab}
				onTabChange={setActivePlanModalTab}
				onClose={() => setIsPlanModalOpen(false)}
			/>
			<AppFooter />
		</div>
	)
}
