'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { loadFacultyFromSession } from '@/lib/facultySession'
import { useSeriesContext } from '@/app/schedule/SeriesContext'
import type { EducPlanListRow, Semestr } from '../actions'
import { listEducPlansForTimetable } from '../actions'

const FILTERS_STORAGE_KEY = 'sched5.educPlans.filters.v1'

type StoredEducPlanFilters = {
	fkTypeFilter: number
	fkFormEducFilter: number
}

function loadStoredFilters(): StoredEducPlanFilters | null {
	if (typeof window === 'undefined') return null

	try {
		const raw = window.sessionStorage.getItem(FILTERS_STORAGE_KEY)
		if (!raw) return null

		const parsed = JSON.parse(raw) as Partial<StoredEducPlanFilters> | null
		if (!parsed || typeof parsed !== 'object') return null

		const fkTypeFilter = Number(parsed.fkTypeFilter)
		const fkFormEducFilter = Number(parsed.fkFormEducFilter)

		return {
			fkTypeFilter: Number.isFinite(fkTypeFilter) && fkTypeFilter >= 0 ? fkTypeFilter : 0,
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

function formatStandardShort(standartName: string | null, generation: number | null): string {
	const s = String(standartName ?? '').trim()
	const gen = generation == null ? null : Number(generation)

	if (!s) return '—'

	const short = s
		.replace(/образовательный стандарт Московского университета/gi, 'ОС МГУ')
		.replace(
			/федеральный государственный образовательный стандарт высшего профессионального образования/gi,
			'ФГОСВПО'
		)

	return gen ? `${short} (${gen} пок)` : short
}

export function EducPlansTable(props: {
	timetableId?: number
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
	const { setState: setSeriesContext } = useSeriesContext()
	const mode = props.mode ?? 'series'
	const [didHydrateStoredFilters, setDidHydrateStoredFilters] = useState(false)
	const [plans, setPlans] = useState<EducPlanListRow[]>([])
	const [facetPlans, setFacetPlans] = useState<EducPlanListRow[]>([])
	const [isPlansLoading, setIsPlansLoading] = useState(false)
	const [fkTypeFilter, setFkTypeFilter] = useState<number>(() => loadStoredFilters()?.fkTypeFilter ?? 0)
	const [fkFormEducFilter, setFkFormEducFilter] = useState<number>(() => loadStoredFilters()?.fkFormEducFilter ?? 0)

	const numTerm = useMemo(() => {
		const k = Number(props.kurs)
		if (!Number.isFinite(k) || k < 1) return NaN
		return (k - 1) * 2 + props.semestr
	}, [props.kurs, props.semestr])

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

	useEffect(() => {
		setDidHydrateStoredFilters(true)
	}, [])

	useEffect(() => {
		if (!didHydrateStoredFilters) return
		if (!facetPlans.length) return

		const stored = loadStoredFilters()
		if (stored) return

		const defaultTypeId = findDefaultTypeFilterId(facetPlans)
		const defaultFormId = findDefaultFormFilterId(facetPlans)

		if (defaultTypeId !== fkTypeFilter) setFkTypeFilter(defaultTypeId)
		if (defaultFormId !== fkFormEducFilter) setFkFormEducFilter(defaultFormId)
	}, [didHydrateStoredFilters, facetPlans, fkTypeFilter, fkFormEducFilter])

	useEffect(() => {
		if (!didHydrateStoredFilters) return

		try {
			window.sessionStorage.setItem(
				FILTERS_STORAGE_KEY,
				JSON.stringify({
					fkTypeFilter,
					fkFormEducFilter
				} satisfies StoredEducPlanFilters)
			)
		} catch {
			// ignore storage errors
		}
	}, [didHydrateStoredFilters, fkTypeFilter, fkFormEducFilter])

	useEffect(() => {
		if (!props.nFirm || !Number.isFinite(props.academicYearStart) || props.academicYearStart <= 1900 || !Number.isFinite(numTerm)) {
			setFacetPlans([])
			return
		}

		// Отдельно подгружаем список без фильтров — только чтобы собрать варианты для фильтров.
		listEducPlansForTimetable({
			nFirm: props.nFirm,
			yearStudy: props.academicYearStart,
			numTerm,
			fkType: 0,
			fkFormEduc: 0
		})
			.then((items) => setFacetPlans(items || []))
			.catch(() => setFacetPlans([]))
	}, [props.nFirm, props.academicYearStart, numTerm])

	useEffect(() => {
		if (!props.nFirm || !Number.isFinite(props.academicYearStart) || props.academicYearStart <= 1900 || !Number.isFinite(numTerm)) {
			setPlans([])
			return
		}

		setIsPlansLoading(true)
		listEducPlansForTimetable({
			nFirm: props.nFirm,
			yearStudy: props.academicYearStart,
			numTerm,
			fkType: fkTypeFilter,
			fkFormEduc: fkFormEducFilter
		})
			.then((items) => {
				const list = items || []
				setPlans(list)
				props.onPlansLoaded?.(list)
			})
			.catch((e) => {
				console.error('Failed to load study plans', e)
				setPlans([])
			})
			.finally(() => setIsPlansLoading(false))
	}, [props.nFirm, props.academicYearStart, numTerm, fkTypeFilter, fkFormEducFilter])

	const goToSeriesList = (plan?: EducPlanListRow) => {
		if (props.timetableId == null) return
		const faculty = loadFacultyFromSession()
		const typeBusinessName = plan?.typeName ?? plan?.typeShortName ?? null
		const formEducName = plan?.formName ?? plan?.formShortName ?? null
		setSeriesContext({
			faculty,
			academicYearStart: props.academicYearStart,
			semestr: props.semestr,
			kurs: props.kurs,
			formEducId: plan?.formId ?? null,
			formEducName,
			typeBusinessId: plan?.typeId ?? null,
			typeBusinessName,
			educPlanId: plan?.id ?? null,
			educPlanName: plan?.name ?? null,
			subjectId: null,
			subjectName: null,
			lessonTypeId: null,
			lessonTypeName: null,
			timetableId: props.timetableId
		})
		router.push('/schedule/series')
	}

	return (
		<div className="mt-6">
			<div className="flex items-center justify-between gap-3">
				<h2 className="text-lg font-semibold text-gray-900">Учебные планы</h2>
				<div className="flex items-center gap-3">
					<div className="flex items-center gap-2">
						<div className="text-sm text-gray-700">Курс:</div>
						<input
							type="number"
							className="w-[80px] px-3 py-2 border rounded-md"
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
						<div className="text-sm text-gray-700">Тип обучения:</div>
						<select
							className="px-3 py-2 border rounded-md bg-white min-w-[220px]"
							value={String(fkTypeFilter)}
							onChange={(e) => {
								const v = Number.parseInt(e.target.value, 10)
								setFkTypeFilter(Number.isFinite(v) ? v : 0)
							}}
						>
							<option value="0">Все</option>
							{typeOptions.map((opt) => (
								<option key={opt.value} value={String(opt.value)}>
									{opt.label}
								</option>
							))}
						</select>
					</div>

					<div className="flex items-center gap-2">
						<div className="text-sm text-gray-700">Форма обучения:</div>
						<select
							className="px-3 py-2 border rounded-md bg-white min-w-[240px]"
							value={String(fkFormEducFilter)}
							onChange={(e) => {
								const v = Number.parseInt(e.target.value, 10)
								setFkFormEducFilter(Number.isFinite(v) ? v : 0)
							}}
						>
							<option value="0">Все</option>
							{formOptions.map((opt) => (
								<option key={opt.value} value={String(opt.value)}>
									{opt.label}
								</option>
							))}
						</select>
					</div>
				</div>
			</div>

			<div className="mt-3 overflow-x-auto bg-white rounded-lg border border-gray-200">
				<table className="w-full">
					<thead className="bg-gray-50 border-b border-gray-200">
						<tr>
							<th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Название</th>
							<th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Тип</th>
							<th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Форма</th>
							<th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Стандарт</th>
							<th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Студенты</th>
						</tr>
					</thead>
					<tbody className="divide-y divide-gray-200">
						{isPlansLoading ? (
							<tr>
								<td className="px-4 py-6 text-sm text-gray-600" colSpan={5}>
									Загрузка…
								</td>
							</tr>
						) : plans.length === 0 ? (
							<tr>
								<td className="px-4 py-4 text-sm text-gray-600" colSpan={5}>
									{props.nFirm && props.academicYearStart ? 'Нет учебных планов для выбранного периода.' : 'Выберите корректный учебный год.'}
								</td>
							</tr>
						) : (
							plans.map((p) => {
								const isSelected = props.selectedEducPlanId != null && p.id === props.selectedEducPlanId
								return (
									<tr
										key={p.id}
										className={isSelected ? 'bg-blue-50 cursor-pointer' : 'hover:bg-gray-50 cursor-pointer'}
										onClick={() => {
											if (mode === 'select') {
												props.onSelectEducPlanId?.(p.id)
												return
											}
											goToSeriesList(p)
										}}
										title={mode === 'select' ? 'Выбрать учебный план' : 'Открыть список серий'}
									>
										<td className="px-4 py-3">
											<div className="text-sm font-medium text-gray-900">{p.name}</div>
											<div className="text-xs text-gray-500">ID: {p.id}</div>
										</td>
										<td className="px-4 py-3">
											<div className="text-sm text-gray-700">{p.typeName ?? '—'}</div>
											<div className="text-xs text-gray-500">{p.typeShortName ?? ''}</div>
										</td>
										<td className="px-4 py-3">
											<div className="text-sm text-gray-700">{p.formName ?? '—'}</div>
											<div className="text-xs text-gray-500">{p.formShortName ?? ''}</div>
										</td>
										<td className="px-4 py-3 text-sm text-gray-700">
											{formatStandardShort(p.standartName, p.standartGeneration)}
										</td>
										<td className="px-4 py-3 text-sm text-gray-700">{p.activeStudentsCnt ?? 0}</td>
									</tr>
								)
							})
						)}
					</tbody>
				</table>
			</div>
		</div>
	)
}

