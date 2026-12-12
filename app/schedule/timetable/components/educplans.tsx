'use client'

import { Fragment, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { fetchEducPlanDictionaries, fetchSchedulableSubplans, type EducPlanDictionaryOption, type SubPlanRow } from '@/app/educplans/actions'
import { loadFacultyFromSession } from '@/lib/facultySession'
import { useSeriesContext } from '@/app/schedule/SeriesContext'
import { loadSubplanCoverages, type SubplanLoadCoverage } from '@/app/schedule/series/actions'
import CoverageExplanationDialog, { type CoverageSummary } from '@/app/schedule/components/CoverageExplanationDialog'
import type { EducPlanCoverageRow, EducPlanListRow, Semestr } from '../actions'
import { listEducPlansForTimetable, loadEducPlanCoveragesForTimetable } from '../actions'
import { loadEducPlanCoverageExplanation } from '../actions'
import type { EducPlanCoverageExplanation } from '@/lib/plan-flow-types'
import { buildPlanFlowsHref } from '@/lib/series-plan-navigation'

const FILTERS_STORAGE_KEY = 'sched5.educPlans.filters.v2'
const PLAN_SORT_STORAGE_KEY = 'sched5.educPlans.sort.v1'

const fieldClassName = 'h-10 rounded-md border border-[#cbd5e1] bg-white px-3 py-2 text-sm text-[#020817] shadow-sm transition-colors focus:border-[#3b82b6] focus:outline-none focus:ring-2 focus:ring-[#3b82b6]/25 disabled:cursor-not-allowed disabled:bg-gray-100'
const primaryButtonClassName = 'inline-flex h-10 cursor-pointer items-center justify-center rounded-md bg-[#3b7fb3] px-4 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#326f9d] focus:outline-none focus:ring-2 focus:ring-[#3b82b6] focus:ring-offset-2'

function CoverageCell({ coverage, onClick }: { coverage: SubplanLoadCoverage | undefined; onClick?: () => void }) {
	if (coverage?.coveragePercent == null) {
		return onClick
			? <button type="button" className="text-sm font-semibold text-[#64748b] underline decoration-dotted underline-offset-2" onClick={(event) => { event.stopPropagation(); onClick() }}>Не определено</button>
			: <span className="text-[#64748b]">—</span>
	}

	const percent = Math.max(0, Math.min(100, coverage.coveragePercent))
	return (
		<div className="flex min-w-28 items-center gap-2" title={coverage.coverageReason ? `Оценка неполная: ${coverage.coverageReason}` : 'Полная оценка по групповым часам'}>
			<button type="button" className="w-9 text-left text-sm font-semibold text-[#020817] underline decoration-dotted underline-offset-2 hover:text-[#315f85]" onClick={(event) => { event.stopPropagation(); onClick?.() }}>{percent}%</button>
			<div className="h-1.5 w-20 overflow-hidden rounded-full bg-[#dbe5ef]">
				<div className="h-full rounded-full bg-[#3b82b6]" style={{ width: `${percent}%` }} />
			</div>
		</div>
	)
}

function SubplanStudentsCell({ subplan, activeStudents }: { subplan: SubPlanRow; activeStudents: number }) {
	const isMainSubplan = String(subplan.subPlanNumber ?? '').trim() === '0'
	if (!isMainSubplan && activeStudents <= 0) {
		return (
			<span
				className="inline-block max-w-36 text-xs font-medium leading-4 text-[#64748b]"
				title="Студенты нового набора ещё не распределены по этому подплану"
			>
				Контингент не распределён
			</span>
		)
	}

	return <>{activeStudents}</>
}

type StoredEducPlanFilters = {
	educLevelFilter: number
	fkFormEducFilter: number
}

type EducPlanSortColumn = 'name' | 'level' | 'form' | 'standard' | 'students'
type EducPlanSortState = {
	column: EducPlanSortColumn
	direction: 'asc' | 'desc'
}

const DEFAULT_PLAN_SORT: EducPlanSortState = { column: 'students', direction: 'desc' }

function isEducPlanSortState(value: unknown): value is EducPlanSortState {
	if (!value || typeof value !== 'object') return false
	const candidate = value as Partial<EducPlanSortState>
	return ['name', 'level', 'form', 'standard', 'students'].includes(String(candidate.column))
		&& (candidate.direction === 'asc' || candidate.direction === 'desc')
}

function loadStoredFilters(): StoredEducPlanFilters | null {
	if (typeof window === 'undefined') return null

	try {
		const raw = window.sessionStorage.getItem(FILTERS_STORAGE_KEY)
		if (!raw) return null

		const parsed = JSON.parse(raw) as Partial<StoredEducPlanFilters> | null
		if (!parsed || typeof parsed !== 'object') return null

		const educLevelFilter = Number(parsed.educLevelFilter)
		const fkFormEducFilter = Number(parsed.fkFormEducFilter)

		return {
			educLevelFilter: Number.isFinite(educLevelFilter) && educLevelFilter >= 0 ? educLevelFilter : 0,
			fkFormEducFilter: Number.isFinite(fkFormEducFilter) && fkFormEducFilter >= 0 ? fkFormEducFilter : 0
		}
	} catch {
		return null
	}
}

function normalizeLabel(value: string | null | undefined): string {
	return String(value ?? '')
		.trim()
		.toLowerCase()
		.replace(/\s+/g, ' ')
}

function findDefaultTypeFilterId(plans: EducPlanListRow[]): number {
	const match = plans.find((plan) => {
		const typeName = normalizeLabel(plan.typeName)
		const typeShortName = normalizeLabel(plan.typeShortName)
		return typeName === 'основное отделение' || typeShortName === 'осн'
	})

	return match?.typeId ?? 0
}

function findDefaultFormFilterId(plans: EducPlanListRow[]): number {
	const match = plans.find((plan) => normalizeLabel(plan.formName) === 'очная')
	return match?.formId ?? 0
}

function formatStandardShort(standartNameShort: string | null, generation: number | null): string {
	const s = String(standartNameShort ?? '').trim()
	const gen = generation == null ? null : Number(generation)

	if (!s) return '—'

	const short = s

	return gen ? `${short} (${gen} пок)` : short
}

export function EducPlansTable(props: {
	timetableId?: number
	timetableName?: string | null
	nFirm: number | null
	academicYearStart: number
	semestr: Semestr
		kurs: number
		setKurs: (kurs: number) => void
	selectedEducPlanId?: number | null
	mode?: 'series' | 'select'
	onSelectEducPlanId?: (id: number) => void
	onPlansLoaded?: (plans: EducPlanListRow[]) => void
}) {
	const router = useRouter()
	const { state: seriesContext, setState: setSeriesContext } = useSeriesContext()
	const mode = props.mode ?? 'series'
	const [didHydrateStoredFilters, setDidHydrateStoredFilters] = useState(false)
	const [plans, setPlans] = useState<EducPlanListRow[]>([])
	const [loadedPlansRequestKey, setLoadedPlansRequestKey] = useState<string | null>(null)
	const [facetPlans, setFacetPlans] = useState<EducPlanListRow[]>([])
	const [isPlansLoading, setIsPlansLoading] = useState(false)
	const [activePlan, setActivePlan] = useState<EducPlanListRow | null>(null)
	const [subplans, setSubplans] = useState<SubPlanRow[]>([])
	const [coverageBySubplanId, setCoverageBySubplanId] = useState<Map<number, SubplanLoadCoverage>>(new Map())
	const [coverageByPlanId, setCoverageByPlanId] = useState<Map<number, EducPlanCoverageRow>>(new Map())
	const [coverageExplanation, setCoverageExplanation] = useState<{
		summary?: CoverageSummary
		plan: EducPlanCoverageExplanation | null
		loading: boolean
	} | null>(null)
	const [isPlanCoverageLoading, setIsPlanCoverageLoading] = useState(false)
	const [isSubplansLoading, setIsSubplansLoading] = useState(false)
	const [subplansError, setSubplansError] = useState<string>('')
	const [educLevelFilter, setEducLevelFilter] = useState<number>(() => loadStoredFilters()?.educLevelFilter ?? 0)
	const [fkFormEducFilter, setFkFormEducFilter] = useState<number>(() => loadStoredFilters()?.fkFormEducFilter ?? 0)
	const [dictionaryEducLevelOptions, setDictionaryEducLevelOptions] = useState<EducPlanDictionaryOption[]>([])
	const [dictionaryFormOptions, setDictionaryFormOptions] = useState<EducPlanDictionaryOption[]>([])
	const [planSort, setPlanSort] = useState<EducPlanSortState>(DEFAULT_PLAN_SORT)
	const [isPlanSortRestored, setIsPlanSortRestored] = useState(false)

	const numTerm = useMemo(() => {
		const k = Number(props.kurs)
		if (!Number.isFinite(k) || k < 1) return NaN
		return (k - 1) * 2 + props.semestr
	}, [props.kurs, props.semestr])
	const plansRequestKey = [
		props.nFirm ?? 0,
		props.academicYearStart,
		numTerm,
		educLevelFilter,
		fkFormEducFilter
	].join('|')

	const typeOptions = useMemo(() => {
		const map = new Map<number, string>()
		for (const p of facetPlans) {
			if (p.typeId == null) continue
			const id = Number(p.typeId)
			if (!Number.isFinite(id) || id <= 0) continue
			if (map.has(id)) continue
			const label = (p.typeName ?? p.typeShortName ?? '').trim() || `Тип ${id}`
			map.set(id, label)
		}
		return Array.from(map.entries())
			.map(([value, label]) => ({ value, label }))
			.sort((a, b) => a.label.localeCompare(b.label, 'ru'))
	}, [facetPlans])

	const formOptions = useMemo(() => {
		const map = new Map<number, string>()
		for (const p of facetPlans) {
			if (p.formId == null) continue
			const id = Number(p.formId)
			if (!Number.isFinite(id) || id <= 0) continue
			if (map.has(id)) continue
			const label = (p.formName ?? p.formShortName ?? '').trim() || `Форма ${id}`
			map.set(id, label)
		}
		return Array.from(map.entries())
			.map(([value, label]) => ({ value, label }))
			.sort((a, b) => a.label.localeCompare(b.label, 'ru'))
	}, [facetPlans])

	const sortedPlans = useMemo(() => {
		const direction = planSort.direction === 'asc' ? 1 : -1
		return [...plans].sort((left, right) => {
			let comparison = 0
			switch (planSort.column) {
				case 'name':
					comparison = left.name.localeCompare(right.name, 'ru')
					break
				case 'level':
					comparison = String(left.typeName ?? left.typeShortName ?? '').localeCompare(String(right.typeName ?? right.typeShortName ?? ''), 'ru')
					break
				case 'form':
					comparison = String(left.formName ?? left.formShortName ?? '').localeCompare(String(right.formName ?? right.formShortName ?? ''), 'ru')
					break
				case 'standard':
					comparison = formatStandardShort(left.standartNameShort, left.standartGeneration)
						.localeCompare(formatStandardShort(right.standartNameShort, right.standartGeneration), 'ru')
					break
				case 'students':
					comparison = (left.activeStudentsCnt ?? 0) - (right.activeStudentsCnt ?? 0)
					break
			}

			return comparison * direction || left.name.localeCompare(right.name, 'ru') || left.id - right.id
		})
	}, [planSort, plans])

	const changePlanSort = (column: EducPlanSortColumn) => {
		setPlanSort((current) => ({
			column,
			direction: current.column === column && current.direction === 'asc' ? 'desc' : 'asc'
		}))
	}

	const planSortArrow = (column: EducPlanSortColumn) => planSort.column === column
		? (planSort.direction === 'asc' ? '↑' : '↓')
		: '↕'

	useEffect(() => {
		try {
			const saved = window.localStorage.getItem(PLAN_SORT_STORAGE_KEY)
			if (saved) {
				const parsed: unknown = JSON.parse(saved)
				if (isEducPlanSortState(parsed)) setPlanSort(parsed)
			}
		} catch {
			// Keep the default sort when localStorage is unavailable or invalid.
		} finally {
			setIsPlanSortRestored(true)
		}
	}, [])

	useEffect(() => {
		if (!isPlanSortRestored) return
		try {
			window.localStorage.setItem(PLAN_SORT_STORAGE_KEY, JSON.stringify(planSort))
		} catch {
			// Ignore storage errors; sorting still works for the current page.
		}
	}, [isPlanSortRestored, planSort])

	useEffect(() => {
		setDidHydrateStoredFilters(true)
	}, [])

	useEffect(() => {
		let cancelled = false

		fetchEducPlanDictionaries()
			.then((dictionaries) => {
				if (cancelled) return
				setDictionaryEducLevelOptions(dictionaries.educLevels)
				setDictionaryFormOptions(dictionaries.educForms)
			})
			.catch(() => {
				if (cancelled) return
				setDictionaryEducLevelOptions([])
				setDictionaryFormOptions([])
			})

		return () => {
			cancelled = true
		}
	}, [])

	useEffect(() => {
		if (!didHydrateStoredFilters) return
	}, [didHydrateStoredFilters])

	useEffect(() => {
		if (!didHydrateStoredFilters) return

		try {
			window.sessionStorage.setItem(
				FILTERS_STORAGE_KEY,
				JSON.stringify({
					educLevelFilter,
					fkFormEducFilter
				} satisfies StoredEducPlanFilters)
			)
		} catch {
			// ignore storage errors
		}
	}, [didHydrateStoredFilters, educLevelFilter, fkFormEducFilter])

	useEffect(() => {
		let cancelled = false

		if (!props.nFirm || !Number.isFinite(props.academicYearStart) || props.academicYearStart <= 1900 || !Number.isFinite(numTerm)) {
			setFacetPlans([])
			return
		}

		// Отдельно подгружаем список без фильтров — только чтобы собрать варианты для фильтров.
		listEducPlansForTimetable({
			nFirm: props.nFirm,
			yearStudy: props.academicYearStart,
			numTerm,
			educLevelId: 0,
			fkFormEduc: 0
		})
			.then((items) => {
				if (!cancelled) setFacetPlans(items || [])
			})
			.catch(() => {
				if (!cancelled) setFacetPlans([])
			})

		return () => {
			cancelled = true
		}
	}, [props.nFirm, props.academicYearStart, numTerm])

	useEffect(() => {
		if (!props.nFirm || !Number.isFinite(props.academicYearStart) || props.academicYearStart <= 1900 || !Number.isFinite(numTerm)) {
			setPlans([])
			setLoadedPlansRequestKey(null)
			setActivePlan(null)
			setSubplans([])
			setIsPlansLoading(false)
			return
		}

		let cancelled = false
		const requestKey = plansRequestKey
		setPlans([])
		setLoadedPlansRequestKey(null)
		setActivePlan(null)
		setSubplans([])
		setCoverageBySubplanId(new Map())
		setSubplansError('')
		setIsPlansLoading(true)
		listEducPlansForTimetable({
			nFirm: props.nFirm,
			yearStudy: props.academicYearStart,
			numTerm,
			educLevelId: educLevelFilter,
			fkFormEduc: fkFormEducFilter
		})
			.then((items) => {
				if (cancelled) return
				const list = items || []
				setPlans(list)
				setLoadedPlansRequestKey(requestKey)
				props.onPlansLoaded?.(list)
			})
			.catch((e) => {
				if (cancelled) return
				console.error('Failed to load study plans', e)
				setPlans([])
				setLoadedPlansRequestKey(requestKey)
			})
			.finally(() => {
				if (!cancelled) setIsPlansLoading(false)
			})

		return () => {
			cancelled = true
		}
	}, [props.nFirm, props.academicYearStart, numTerm, educLevelFilter, fkFormEducFilter])

	useEffect(() => {
		if (!activePlan) return
		const nextActivePlan = plans.find((plan) => plan.id === activePlan.id) ?? null

		if (!nextActivePlan) {
			setActivePlan(null)
			setSubplans([])
			setSubplansError('')
			return
		}

		if (nextActivePlan !== activePlan) {
			setActivePlan(nextActivePlan)
		}
	}, [plans, activePlan])

	useEffect(() => {
		let cancelled = false
		if (
			mode !== 'series'
			|| props.timetableId == null
			|| props.nFirm == null
			|| plans.length === 0
			|| loadedPlansRequestKey !== plansRequestKey
		) {
			setCoverageByPlanId(new Map())
			setIsPlanCoverageLoading(false)
			return
		}

		const faculty = loadFacultyFromSession()
		setCoverageByPlanId(new Map())
		setIsPlanCoverageLoading(true)
		loadEducPlanCoveragesForTimetable({
			timetableId: props.timetableId,
			timetableName: props.timetableName,
			facultyId: props.nFirm,
			facultyName: faculty?.name ?? null,
			educPlanIds: plans.map((plan) => plan.id),
			academicYearStart: props.academicYearStart,
			kurs: props.kurs,
			semestr: props.semestr
		})
			.then((rows) => {
				if (cancelled) return
				setCoverageByPlanId(new Map(rows.map((row) => [row.educPlanId, row])))
			})
			.catch((error) => {
				if (cancelled) return
				console.error('Failed to load education plan coverages', error)
				setCoverageByPlanId(new Map())
			})
			.finally(() => {
				if (!cancelled) setIsPlanCoverageLoading(false)
			})

		return () => {
			cancelled = true
		}
	}, [
		mode,
		plans,
		loadedPlansRequestKey,
		plansRequestKey,
		props.timetableId,
		props.timetableName,
		props.nFirm,
		props.academicYearStart,
		props.kurs,
		props.semestr
	])

	const currentActivePlan = activePlan
		? plans.find((plan) => plan.id === activePlan.id) ?? activePlan
		: null
	const activePlanForLegacyBlock = false ? currentActivePlan : null

	const setPlanNavigationContext = (plan: EducPlanListRow, subplan: SubPlanRow | null) => {
		if (props.timetableId == null) return false

		const faculty = loadFacultyFromSession()
		const typeBusinessName = plan.typeName ?? plan.typeShortName ?? null
		const formEducName = plan.formName ?? plan.formShortName ?? null
		const subPlanNumber = subplan?.subPlanNumber ?? null
		const studentCount = String(subPlanNumber ?? '').trim() === '0'
			? plan.activeStudentsCnt ?? subplan?.activeStudents ?? null
			: subplan?.activeStudents ?? plan.activeStudentsCnt ?? null

		setSeriesContext({
			faculty,
			academicYearStart: props.academicYearStart,
			semestr: props.semestr,
			kurs: props.kurs,
			formEducId: plan.formId ?? null,
			formEducName,
			educationLevelId: plan.educationLevelId ?? null,
			educationLevelName: plan.educationLevelName ?? null,
			typeBusinessId: plan.typeId ?? null,
			typeBusinessName,
			educPlanId: plan.id,
			educPlanName: plan.name,
			subPlanId: subplan?.subPlanId ?? null,
			subPlanName: subplan?.subPlanName ?? null,
			subPlanNumber,
			studentCount,
			subjectId: null,
			subjectName: null,
			lessonTypeId: null,
			lessonTypeName: null,
			compTermId: null,
			hoursPerWeek: null,
			weeksCount: null,
			totalHours: null,
			defaultPrepodId: null,
			defaultPrepodName: null,
			defaultPrepodLoadKey: null,
			timetableId: props.timetableId,
			timetableName: props.timetableName ?? null
		})

		return true
	}

	const goToPlanLoads = (plan: EducPlanListRow) => {
		if (!setPlanNavigationContext(plan, null) || props.timetableId == null) return

		router.push(buildPlanFlowsHref(props.timetableId, { educPlanId: plan.id, kurs: props.kurs }))
	}

	const openCoverageExplanation = async (planId: number, subPlanId: number | null = null, summary?: CoverageSummary) => {
		if (props.timetableId == null) return
		const request = { summary, plan: null, loading: true }
		setCoverageExplanation(request)
		let plan: EducPlanCoverageExplanation | null = null
		try {
			plan = await loadEducPlanCoverageExplanation({
				timetableId: props.timetableId,
				educPlanId: planId,
				subPlanId,
				academicYearStart: props.academicYearStart,
				kurs: props.kurs,
				semestr: props.semestr
			})
		} catch (error) {
			console.error('Failed to load education plan coverage explanation', error)
		}
		setCoverageExplanation((current) => current === request ? { summary, plan, loading: false } : current)
	}

	const goToSeriesList = (plan: EducPlanListRow, subplan: SubPlanRow | null) => {
		if (!setPlanNavigationContext(plan, subplan)) return
		router.push('/schedule/series')
	}

	const loadPlanSubplans = (plan: EducPlanListRow) => {
		setActivePlan(plan)
		setSubplans([])
		setCoverageBySubplanId(new Map())
		setSubplansError('')
		setIsSubplansLoading(true)

		fetchSchedulableSubplans({
			nFirm: Number(props.nFirm),
			planId: plan.id,
			academicYearStart: props.academicYearStart,
			course: props.kurs,
			semesterInCourse: props.semestr,
			planActiveStudents: plan.activeStudentsCnt ?? 0
		})
			.then(async (items) => {
				const loadedSubplans = items || []
				setSubplans(loadedSubplans)
				const faculty = loadFacultyFromSession()
				if (!faculty || !props.timetableId || !loadedSubplans.length) return

				try {
					const coverages = await loadSubplanCoverages({
						scheduleId: props.timetableId,
						facultyId: faculty.id,
						educPlanId: plan.id,
						subPlanIds: loadedSubplans.map((subplan) => subplan.subPlanId),
						academicYearStart: props.academicYearStart,
						kurs: props.kurs,
						semestr: props.semestr,
						formEducId: plan.formId,
						typeBusinessId: plan.typeId
					})
					setCoverageBySubplanId(new Map(coverages.map((coverage) => [coverage.subPlanId, coverage])))
				} catch (coverageError) {
					console.error('Failed to load subplan coverages', coverageError)
					setCoverageBySubplanId(new Map())
				}
			})
			.catch((error) => {
				console.error('Failed to load subplans', error)
				setSubplans([])
				setSubplansError('Не удалось загрузить подпланы.')
			})
			.finally(() => setIsSubplansLoading(false))
	}

	const togglePlanSubplans = (plan: EducPlanListRow) => {
		if (currentActivePlan?.id === plan.id) {
			setActivePlan(null)
			setSubplans([])
			setCoverageBySubplanId(new Map())
			setSubplansError('')
			return
		}

		loadPlanSubplans(plan)
	}

	const handleSubplanClick = (plan: EducPlanListRow, subplan: SubPlanRow) => {
		if (subplan.canSchedule === false) return
		goToSeriesList(plan, subplan)
	}

	useEffect(() => {
		if (!currentActivePlan || mode !== 'series') return
		loadPlanSubplans(currentActivePlan)
	}, [props.academicYearStart, props.kurs, props.semestr])

	return (
		<div>
			<div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
				<div>
					<h2 className="text-lg font-semibold text-black">Учебные планы</h2>
				</div>
				<div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-center">
					<div className="flex items-center gap-2">
						<div className="text-sm font-semibold text-[#475569]">Курс:</div>
						<input
							type="number"
							className={`${fieldClassName} w-16`}
							min={1}
							max={6}
							step={1}
							value={props.kurs}
							onChange={(e) => {
								const v = Number.parseInt(e.target.value, 10)
								props.setKurs(Number.isFinite(v) ? Math.min(6, Math.max(1, v)) : 1)
							}}
						/>
					</div>

					<div className="flex items-center gap-2">
						<div className="text-sm font-semibold text-[#475569]">Уровень образования:</div>
						<select
							className={fieldClassName}
							value={String(educLevelFilter)}
							onChange={(e) => {
								const v = Number.parseInt(e.target.value, 10)
								setEducLevelFilter(Number.isFinite(v) ? v : 0)
							}}
						>
							<option value="0">Все</option>
							{dictionaryEducLevelOptions.map((opt) => (
								<option key={opt.value} value={opt.value}>
									{opt.label}
								</option>
							))}
						</select>
					</div>

					<div className="flex items-center gap-2">
						<div className="text-sm font-semibold text-[#475569]">Форма обучения:</div>
						<select
							className={`${fieldClassName} min-w-[240px]`}
							value={String(fkFormEducFilter)}
							onChange={(e) => {
								const v = Number.parseInt(e.target.value, 10)
								setFkFormEducFilter(Number.isFinite(v) ? v : 0)
							}}
						>
							<option value="0">Все</option>
							{dictionaryFormOptions.map((opt) => (
								<option key={opt.value} value={opt.value}>
									{opt.label}
								</option>
							))}
						</select>
					</div>
				</div>
			</div>

			<div className="mt-3 overflow-x-auto rounded-lg border border-[#e2e8f0] bg-white">
				<table className="w-full">
					<thead className="border-b border-[#e2e8f0] bg-[#f8fafc]">
						<tr>
							<th className="w-12 px-2 py-3" aria-label="Подпланы" />
							<th aria-sort={planSort.column === 'name' ? (planSort.direction === 'asc' ? 'ascending' : 'descending') : 'none'} className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-[#64748b]">
								<button type="button" onClick={() => changePlanSort('name')} className="inline-flex items-center gap-1 hover:text-[#2f6f9f]">Название учебного плана <span aria-hidden>{planSortArrow('name')}</span></button>
							</th>
							<th aria-sort={planSort.column === 'level' ? (planSort.direction === 'asc' ? 'ascending' : 'descending') : 'none'} className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-[#64748b]">
								<button type="button" onClick={() => changePlanSort('level')} className="inline-flex items-center gap-1 hover:text-[#2f6f9f]">Уровень <span aria-hidden>{planSortArrow('level')}</span></button>
							</th>
							<th aria-sort={planSort.column === 'form' ? (planSort.direction === 'asc' ? 'ascending' : 'descending') : 'none'} className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-[#64748b]">
								<button type="button" onClick={() => changePlanSort('form')} className="inline-flex items-center gap-1 hover:text-[#2f6f9f]">Форма <span aria-hidden>{planSortArrow('form')}</span></button>
							</th>
							<th aria-sort={planSort.column === 'standard' ? (planSort.direction === 'asc' ? 'ascending' : 'descending') : 'none'} className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-[#64748b]">
								<button type="button" onClick={() => changePlanSort('standard')} className="inline-flex items-center gap-1 hover:text-[#2f6f9f]">Стандарт <span aria-hidden>{planSortArrow('standard')}</span></button>
							</th>
							<th aria-sort={planSort.column === 'students' ? (planSort.direction === 'asc' ? 'ascending' : 'descending') : 'none'} className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-[#64748b]">
												<button type="button" onClick={() => changePlanSort('students')} className="inline-flex items-center gap-1 hover:text-[#2f6f9f]" title="Численность из внешней учебной системы; не участвует в проценте покрытия">Студенты (внешние) <span aria-hidden>{planSortArrow('students')}</span></button>
							</th>
						</tr>
					</thead>
					<tbody className="divide-y divide-[#e2e8f0]">
						{isPlansLoading || loadedPlansRequestKey !== plansRequestKey ? (
							<tr>
								<td className="px-4 py-6 text-sm text-[#64748b]" colSpan={6}>
									Загрузка…
								</td>
							</tr>
						) : plans.length === 0 ? (
							<tr>
								<td className="px-4 py-4 text-sm text-[#64748b]" colSpan={6}>
									{props.nFirm && props.academicYearStart ? 'Нет учебных планов для выбранного периода.' : 'Выберите корректный учебный год.'}
								</td>
							</tr>
						) : (
							sortedPlans.map((p) => {
								const isSelected = activePlan?.id === p.id || (props.selectedEducPlanId != null && p.id === props.selectedEducPlanId)
								const planCoverage = coverageByPlanId.get(p.id)
								const planCoverageLabel = isPlanCoverageLoading && !planCoverage
									? '…'
									: planCoverage?.coveragePercent == null
										? '—'
										: `${planCoverage.coveragePercent}%`
								return (
									<Fragment key={p.id}>
									<tr
										className={isSelected ? 'cursor-pointer bg-[#3b7fb3]/10' : 'cursor-pointer transition-colors hover:bg-[#f8fafc]'}
										onClick={() => {
											if (mode === 'select') {
												props.onSelectEducPlanId?.(p.id)
												return
											}
											goToPlanLoads(p)
										}}
										onKeyDown={(event) => {
											if (event.target !== event.currentTarget || (event.key !== 'Enter' && event.key !== ' ')) return
											event.preventDefault()
											if (mode === 'select') props.onSelectEducPlanId?.(p.id)
											else goToPlanLoads(p)
										}}
										tabIndex={0}
										role={mode === 'select' ? 'button' : 'link'}
										title={mode === 'select' ? 'Выбрать учебный план' : 'Открыть плановые нагрузки всего учебного плана'}
									>
										<td className="w-12 px-2 py-3 text-center">
											{mode === 'series' ? (
												<button
													type="button"
													onClick={(event) => {
														event.stopPropagation()
														togglePlanSubplans(p)
													}}
													onKeyDown={(event) => event.stopPropagation()}
													aria-expanded={currentActivePlan?.id === p.id}
													aria-label={currentActivePlan?.id === p.id ? 'Скрыть подпланы' : 'Показать подпланы'}
													title={currentActivePlan?.id === p.id ? 'Скрыть подпланы' : 'Показать подпланы'}
													className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#315f85] transition-colors hover:bg-[#e6f2fb] focus:outline-none focus:ring-2 focus:ring-[#3b82b6]"
												>
													{currentActivePlan?.id === p.id ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
												</button>
											) : null}
										</td>
										<td className="px-4 py-3">
										<div className="text-sm font-semibold text-[#020817]">{p.name}</div>
										<div className="text-xs text-[#64748b]">
											ID: {p.id} · Заполнено:{' '}
											{planCoverage ? (
												<button
													type="button"
													className="cursor-pointer font-semibold text-[#315f85] underline decoration-dotted underline-offset-2 hover:text-[#020817]"
													aria-haspopup="dialog"
													aria-label={`Пояснение покрытия плана ${p.name}: ${planCoverage.coveragePercent == null ? 'не определено' : planCoverageLabel}`}
													onClick={(event) => {
														event.stopPropagation()
														void openCoverageExplanation(p.id, null, {
															...planCoverage,
															title: 'Покрытие учебного плана',
															name: p.name
														})
													}}
												>{planCoverageLabel}</button>
											) : planCoverageLabel}
										</div>
										</td>
										<td className="px-4 py-3">
											<div className="text-sm text-[#020817]">{p.typeName ?? '—'}</div>
											<div className="text-xs text-[#64748b]">{p.typeShortName ?? ''}</div>
										</td>
										<td className="px-4 py-3">
											<div className="text-sm text-[#020817]">{p.formName ?? '—'}</div>
											<div className="text-xs text-[#64748b]">{p.formShortName ?? ''}</div>
										</td>
										<td className="px-4 py-3 text-sm text-[#020817]">
											{formatStandardShort(p.standartNameShort, p.standartGeneration)}
										</td>
										<td className="px-4 py-3 text-sm text-[#020817]">{p.activeStudentsCnt ?? 0}</td>
									</tr>
									{mode === 'series' && currentActivePlan?.id === p.id ? (
										<tr className="bg-white">
											<td className="px-4 pb-4 pt-0" colSpan={6}>
												<div className="bg-white">
													{isSubplansLoading ? (
														<div className="py-6 text-center">
															<div className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-2 border-[#dbeafe] border-b-[#3b7fb3]"></div>
															<p className="text-[#64748b]">Загрузка подпланов...</p>
														</div>
													) : subplansError ? (
														<p className="text-sm text-red-500">{subplansError}</p>
													) : subplans.length === 0 ? (
														<div className="rounded-lg border border-dashed border-[#cbd5e1] bg-[#f8fafc] px-4 py-5">
													<p className="text-sm text-[#475569]">Для выбранного плана нет доступных подпланов.</p>
																<p className="mt-1 text-xs text-[#64748b]">Нагрузки всего плана открываются кликом по строке учебного плана.</p>
														</div>
													) : (
														<div className="overflow-x-auto rounded-lg border border-[#e2e8f0] bg-white">
															<table className="w-full">
																<thead className="border-b border-[#e2e8f0] bg-[#f8fafc]">
																	<tr>
																		<th className="px-4 py-2 text-left text-xs font-semibold uppercase tracking-wider text-[#64748b]">Номер</th>
																		<th className="px-4 py-2 text-left text-xs font-semibold uppercase tracking-wider text-[#64748b]">Название подплана</th>
																					<th className="px-4 py-2 text-left text-xs font-semibold uppercase tracking-wider text-[#64748b]">Студенты (внешние)</th>
																		<th className="px-4 py-2 text-left text-xs font-semibold uppercase tracking-wider text-[#64748b]">Предметы</th>
																						<th className="px-4 py-2 text-left text-xs font-semibold uppercase tracking-wider text-[#64748b]">Покрытие</th>
																	</tr>
																</thead>
																<tbody className="divide-y divide-[#e2e8f0]">
																	{subplans.map((subplan) => {
																		const isSelectedSubPlan = seriesContext.subPlanId != null && subplan.subPlanId === seriesContext.subPlanId
																		const activeStudents = String(subplan.subPlanNumber ?? '').trim() === '0'
																			? currentActivePlan.activeStudentsCnt ?? 0
																			: subplan.activeStudents
																		const canSchedule = subplan.canSchedule !== false
																		return (
																			<tr
																				key={subplan.subPlanId}
																				className={canSchedule
																					? isSelectedSubPlan ? 'cursor-pointer bg-[#3b7fb3]/10' : 'cursor-pointer transition-colors hover:bg-[#f8fafc]'
																					: 'cursor-not-allowed bg-[#f8fafc] text-[#94a3b8] opacity-75'}
																				onClick={() => handleSubplanClick(currentActivePlan, subplan)}
																				title={canSchedule ? 'Открыть занятия по подплану' : subplan.reason ?? 'Подплан недоступен для создания занятий'}
																			>
																				<td className="px-4 py-2 text-sm">{subplan.subPlanNumber || '—'}</td>
																				<td className="px-4 py-2 text-sm font-semibold">{subplan.subPlanName}</td>
														<td className="px-4 py-2 text-sm"><SubplanStudentsCell subplan={subplan} activeStudents={activeStudents} /></td>
																				<td className="px-4 py-2 text-sm">{subplan.subjectCount ?? 0}</td>
																						<td className="px-4 py-2 text-sm">
																						<CoverageCell coverage={coverageBySubplanId.get(subplan.subPlanId)} onClick={() => void openCoverageExplanation(currentActivePlan.id, subplan.subPlanId)} />
																						</td>
																			</tr>
																		)
																	})}
																</tbody>
															</table>
														</div>
													)}
												</div>
											</td>
										</tr>
									) : null}
									</Fragment>
								)
							})
						)}
					</tbody>
				</table>
			</div>

			{activePlanForLegacyBlock && mode === 'series' ? (
				<div className="mt-6 border-t border-[#e2e8f0] pt-6">
					<div>
						<div className="mb-4 flex flex-wrap items-end justify-between gap-2">
							<div>
								<h3 className="text-lg font-semibold text-black">Подпланы</h3>
								<p className="text-sm text-[#64748b]">{activePlanForLegacyBlock.name}</p>
							</div>
							<div className="text-sm text-[#64748b]">Plan ID: {activePlanForLegacyBlock.id}</div>
						</div>
						{isSubplansLoading ? (
							<div className="py-8 text-center">
								<div className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-2 border-[#dbeafe] border-b-[#3b7fb3]"></div>
								<p className="text-[#64748b]">Загрузка подпланов...</p>
							</div>
						) : subplansError ? (
							<p className="text-sm text-red-500">{subplansError}</p>
						) : subplans.length === 0 ? (
							<div className="rounded-lg border border-dashed border-[#cbd5e1] bg-[#f8fafc] px-4 py-5">
								<p className="text-sm text-[#475569]">Для выбранного плана нет доступных подпланов.</p>
								<button
									type="button"
									onClick={() => goToSeriesList(activePlanForLegacyBlock, null)}
									className={`${primaryButtonClassName} mt-3`}
								>
									Открыть занятия общего плана
								</button>
							</div>
						) : (
							<div className="overflow-x-auto rounded-lg border border-[#e2e8f0] bg-white">
								<table className="w-full">
									<thead className="border-b border-[#e2e8f0] bg-[#f8fafc]">
										<tr>
											<th className="px-4 py-2 text-left text-xs font-semibold uppercase tracking-wider text-[#64748b]">Номер</th>
											<th className="px-4 py-2 text-left text-xs font-semibold uppercase tracking-wider text-[#64748b]">Название подплана</th>
															<th className="px-4 py-2 text-left text-xs font-semibold uppercase tracking-wider text-[#64748b]">Студенты (внешние)</th>
											<th className="px-4 py-2 text-left text-xs font-semibold uppercase tracking-wider text-[#64748b]">Предметы</th>
											<th className="px-4 py-2 text-left text-xs font-semibold uppercase tracking-wider text-[#64748b]">Покрытие</th>
										</tr>
									</thead>
									<tbody className="divide-y divide-[#e2e8f0]">
										{subplans.map((subplan) => {
											const isSelectedSubPlan = seriesContext.subPlanId != null && subplan.subPlanId === seriesContext.subPlanId
											const activeStudents = String(subplan.subPlanNumber ?? '').trim() === '0'
												? activePlanForLegacyBlock.activeStudentsCnt ?? 0
												: subplan.activeStudents
											const canSchedule = subplan.canSchedule !== false
											return (
												<tr
													key={subplan.subPlanId}
													className={canSchedule
														? isSelectedSubPlan ? 'cursor-pointer bg-[#3b7fb3]/10' : 'cursor-pointer transition-colors hover:bg-[#f8fafc]'
														: 'cursor-not-allowed bg-[#f8fafc] text-[#94a3b8] opacity-75'}
													onClick={() => handleSubplanClick(activePlanForLegacyBlock, subplan)}
													title={canSchedule ? 'Открыть занятия по подплану' : subplan.reason ?? 'Подплан недоступен для создания занятий'}
												>
													<td className="px-4 py-2 text-sm">{subplan.subPlanNumber || '—'}</td>
													<td className="px-4 py-2 text-sm font-semibold">{subplan.subPlanName}</td>
											<td className="px-4 py-2 text-sm"><SubplanStudentsCell subplan={subplan} activeStudents={activeStudents} /></td>
													<td className="px-4 py-2 text-sm">{subplan.subjectCount ?? 0}</td>
											<td className="px-4 py-2 text-sm">
														<CoverageCell coverage={coverageBySubplanId.get(subplan.subPlanId)} onClick={() => void openCoverageExplanation(activePlanForLegacyBlock.id, subplan.subPlanId)} />
											</td>
												</tr>
											)
										})}
									</tbody>
								</table>
							</div>
						)}
					</div>
				</div>
			) : null}
			{coverageExplanation ? (
				<CoverageExplanationDialog
					open
					onClose={() => setCoverageExplanation(null)}
					plan={coverageExplanation.plan}
					summary={coverageExplanation.summary}
					isPlanLoading={coverageExplanation.loading}
				/>
			) : null}
		</div>
	)
}
