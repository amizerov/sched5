'use client'

import { Suspense, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import Link from 'next/link'
import AppShell from '@/components/AppShell'
import { FACULTY_CHANGED_EVENT, loadFacultyFromSession, type SelectedFaculty } from '@/lib/facultySession'
import { listTimetablesByFaculty, type TimetableRow } from '@/app/schedule/timetable/actions'
import { loadTimetableCourse, saveTimetableCourse } from '@/lib/timetable-course-context'
import {
	fetchActivePlans,
	fetchEducPlanDictionaries,
	fetchPlanDisciplines,
	fetchSubplans,
	type PlanDisciplineRow,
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
type PlanModalTab = 'properties' | 'subplans' | 'disciplines'
type DictionaryOption = { value: string; label: string }
type ResizeEdge = 'top' | 'right' | 'bottom' | 'left' | 'top-left' | 'top-right' | 'bottom-right' | 'bottom-left'
type PlanSortKey = 'planName' | 'educLevelName' | 'formName' | 'standartName' | 'activeStudentsCnt'
type SubplanSortKey = 'subPlanNumber' | 'subPlanName' | 'specialtyCount' | 'activeStudents' | 'individualStudents'
type DisciplineSortKey = 'blockName' | 'disciplineName' | 'activityType' | 'hoursPerWeek' | 'subplanSpecialization' | 'studentCount' | 'groupCount'
type SortDirection = 'asc' | 'desc'
type PlanModalGeometry = {
	left?: number
	top?: number
	width?: number
	height?: number
}

const PLAN_MODAL_GEOMETRY_STORAGE_KEY = 'educplans.planModal.geometry'
const PLAN_MODAL_MIN_WIDTH = 640
const PLAN_MODAL_MIN_HEIGHT = 420

function isUnassignedSubplanContingent(subPlanNumber: string | number | null, groupCount: number, studentCount: number): boolean {
	return Number(subPlanNumber) > 0 && groupCount <= 0 && studentCount <= 0
}

function parseAcademicYearStart(value: string): number | null {
	const year = Number.parseInt(value.trim().slice(0, 4), 10)
	return Number.isFinite(year) && year > 1900 ? year : null
}

function buildYearOptions(anchorYear: number | null): number[] {
	if (anchorYear == null) return []
	return Array.from({ length: 5 }, (_, idx) => anchorYear - idx)
}

function readPlanModalGeometry(): { position: { left: number; top: number } | null; size: { width: number; height: number } | null } {
	if (typeof window === 'undefined') return { position: null, size: null }

	try {
		const rawValue = window.localStorage.getItem(PLAN_MODAL_GEOMETRY_STORAGE_KEY)
		if (!rawValue) return { position: null, size: null }

		const parsed = JSON.parse(rawValue) as PlanModalGeometry
		const hasPosition = Number.isFinite(parsed.left) && Number.isFinite(parsed.top)
		const hasSize = Number.isFinite(parsed.width) && Number.isFinite(parsed.height)

		return {
			position: hasPosition
				? {
					left: Math.max(0, Math.min(Number(parsed.left), window.innerWidth - 80)),
					top: Math.max(0, Math.min(Number(parsed.top), window.innerHeight - 40))
				}
				: null,
			size: hasSize
				? {
					width: Math.max(PLAN_MODAL_MIN_WIDTH, Number(parsed.width)),
					height: Math.max(PLAN_MODAL_MIN_HEIGHT, Number(parsed.height))
				}
				: null
		}
	} catch {
		return { position: null, size: null }
	}
}

function savePlanModalGeometry(position: { left: number; top: number } | null, size: { width: number; height: number } | null) {
	if (typeof window === 'undefined') return
	if (!position && !size) return

	const geometry: PlanModalGeometry = {}
	if (position) {
		geometry.left = Math.round(position.left)
		geometry.top = Math.round(position.top)
	}
	if (size) {
		geometry.width = Math.round(size.width)
		geometry.height = Math.round(size.height)
	}

	window.localStorage.setItem(PLAN_MODAL_GEOMETRY_STORAGE_KEY, JSON.stringify(geometry))
}

interface PlanModalProps {
	isOpen: boolean
	plan: StudyPlanRow | null
	subplans: SubPlanRow[]
	isLoadingSubplans: boolean
	subplansError: string
	disciplines: PlanDisciplineRow[]
	isLoadingDisciplines: boolean
	disciplinesError: string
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
	disciplines,
	isLoadingDisciplines,
	disciplinesError,
	activeTab,
	onTabChange,
	onClose
}: PlanModalProps) {
	const [position, setPosition] = useState<{ left: number; top: number } | null>(null)
	const [size, setSize] = useState<{ width: number; height: number } | null>(null)
	const [isMaximized, setIsMaximized] = useState(false)
	const [isSpecialtyAlertOpen, setIsSpecialtyAlertOpen] = useState(false)
	const [subplanSort, setSubplanSort] = useState<{ key: SubplanSortKey; direction: SortDirection } | null>(null)
	const [disciplineSort, setDisciplineSort] = useState<{ key: DisciplineSortKey; direction: SortDirection } | null>(null)
	const dragRef = useRef<{
		pointerId: number
		startX: number
		startY: number
		startLeft: number
		startTop: number
	} | null>(null)
	const resizeRef = useRef<{
		pointerId: number
		edge: ResizeEdge
		startX: number
		startY: number
		startLeft: number
		startTop: number
		startWidth: number
		startHeight: number
	} | null>(null)

	useEffect(() => {
		if (isOpen) {
			const savedGeometry = readPlanModalGeometry()
			setPosition(savedGeometry.position)
			setSize(savedGeometry.size)
			setIsMaximized(false)
			dragRef.current = null
			resizeRef.current = null
			setIsSpecialtyAlertOpen(false)
			setSubplanSort(null)
		}
	}, [isOpen, plan?.planId])

	useEffect(() => {
		if (!isOpen || isMaximized) return
		savePlanModalGeometry(position, size)
	}, [isOpen, isMaximized, position, size])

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

	const sortedSubplans = useMemo(() => {
		if (!subplanSort) return subplans

		return subplans
			.map((subplan, index) => ({ subplan, index }))
			.sort((left, right) => {
				const leftValue = left.subplan[subplanSort.key] ?? ''
				const rightValue = right.subplan[subplanSort.key] ?? ''
				const directionMultiplier = subplanSort.direction === 'asc' ? 1 : -1

				if (typeof leftValue === 'number' && typeof rightValue === 'number') {
					const diff = leftValue - rightValue
					return diff === 0 ? left.index - right.index : diff * directionMultiplier
				}

				const diff = String(leftValue).localeCompare(String(rightValue), 'ru', { sensitivity: 'base', numeric: true })
				return diff === 0 ? left.index - right.index : diff * directionMultiplier
			})
			.map(({ subplan }) => subplan)
	}, [subplanSort, subplans])

	const sortedDisciplines = useMemo(() => {
		if (!disciplineSort) return disciplines

		const getValue = (row: PlanDisciplineRow): string | number => {
			switch (disciplineSort.key) {
				case 'hoursPerWeek':
					return row.hoursPerWeek
				case 'studentCount':
					return row.studentCount
				case 'groupCount':
					return row.groupCount
				case 'blockName':
					return row.blockName || ''
				case 'disciplineName':
					return row.disciplineName || ''
				case 'activityType':
					return row.activityType || ''
				case 'subplanSpecialization':
					return row.subplanSpecialization || ''
				default:
					return ''
			}
		}

		return disciplines
			.map((discipline, index) => ({ discipline, index }))
			.sort((left, right) => {
				const leftValue = getValue(left.discipline)
				const rightValue = getValue(right.discipline)
				const directionMultiplier = disciplineSort.direction === 'asc' ? 1 : -1

				if (typeof leftValue === 'number' && typeof rightValue === 'number') {
					const diff = leftValue - rightValue
					return diff === 0 ? left.index - right.index : diff * directionMultiplier
				}

				const diff = String(leftValue).localeCompare(String(rightValue), 'ru', { sensitivity: 'base', numeric: true })
				return diff === 0 ? left.index - right.index : diff * directionMultiplier
			})
			.map(({ discipline }) => discipline)
	}, [disciplineSort, disciplines])

	if (!isOpen || !plan) return null

	const fieldClassName = 'h-7 w-full border border-[#aeb4bb] bg-white px-2 text-[13px] leading-7 text-[#1f2937] shadow-inner'
	const compactFieldClassName = 'h-7 w-36 border border-[#aeb4bb] bg-white px-2 text-[13px] leading-7 text-[#1f2937] shadow-inner'
	const yearFieldClassName = 'h-7 w-20 border border-[#aeb4bb] bg-white px-2 text-[13px] leading-7 text-[#1f2937] shadow-inner'
	const labelClassName = 'shrink-0 text-[13px] text-[#3f3f46]'
	const hasManualSize = Boolean(size)
	const useFlexibleModalBody = isMaximized || hasManualSize
	const tabClassName = (tab: PlanModalTab) =>
		`h-8 border border-[#aeb4bb] px-3 text-[13px] ${activeTab === tab ? 'border-b-white bg-white text-[#111827]' : 'bg-[#f3f4f6] text-[#374151] hover:bg-white'}`
	const tabPanelClassName = `border-x border-b border-[#aeb4bb] bg-white p-3 ${useFlexibleModalBody ? 'flex min-h-0 flex-1 flex-col' : 'min-h-[340px]'}`
	const tabContentClassName = useFlexibleModalBody ? 'flex min-h-0 flex-1 flex-col' : ''
	const tableScrollClassName = `overflow-auto border border-[#c8c8c8] ${useFlexibleModalBody ? 'min-h-0 flex-1' : 'max-h-[300px]'}`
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
	const resizeHandleClassName = isMaximized ? 'hidden' : 'absolute z-10'
	const resizeHandles: Array<{ edge: ResizeEdge; className: string }> = [
		{ edge: 'top', className: 'left-2 right-2 top-[-4px] h-2 cursor-n-resize' },
		{ edge: 'right', className: 'bottom-2 right-[-4px] top-2 w-2 cursor-e-resize' },
		{ edge: 'bottom', className: 'bottom-[-4px] left-2 right-2 h-2 cursor-s-resize' },
		{ edge: 'left', className: 'bottom-2 left-[-4px] top-2 w-2 cursor-w-resize' },
		{ edge: 'top-left', className: 'left-[-5px] top-[-5px] h-3 w-3 cursor-nw-resize' },
		{ edge: 'top-right', className: 'right-[-5px] top-[-5px] h-3 w-3 cursor-ne-resize' },
		{ edge: 'bottom-right', className: 'bottom-[-5px] right-[-5px] h-4 w-4 cursor-se-resize' },
		{ edge: 'bottom-left', className: 'bottom-[-5px] left-[-5px] h-3 w-3 cursor-sw-resize' }
	]

	const buildModalStyle = (): CSSProperties | undefined => {
		if (isMaximized) return undefined

		const basePosition: CSSProperties = position ? { left: position.left, top: position.top } : { left: '50%', top: '50%', transform: 'translate(-50%, -50%)' }
		return size ? { ...basePosition, width: size.width, height: size.height } : basePosition
	}

	const handleHeaderPointerDown = (event: PointerEvent<HTMLDivElement>) => {
		if (isMaximized) return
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

	const handleResizePointerDown = (edge: ResizeEdge) => (event: PointerEvent<HTMLDivElement>) => {
		if (isMaximized) return

		const modal = event.currentTarget.closest('[data-plan-modal]') as HTMLDivElement | null
		if (!modal) return

		event.preventDefault()
		event.stopPropagation()

		const rect = modal.getBoundingClientRect()
		resizeRef.current = {
			pointerId: event.pointerId,
			edge,
			startX: event.clientX,
			startY: event.clientY,
			startLeft: rect.left,
			startTop: rect.top,
			startWidth: rect.width,
			startHeight: rect.height
		}
		setPosition({ left: rect.left, top: rect.top })
		setSize({ width: rect.width, height: rect.height })
		event.currentTarget.setPointerCapture(event.pointerId)
	}

	const handleResizePointerMove = (event: PointerEvent<HTMLDivElement>) => {
		const resize = resizeRef.current
		if (!resize || resize.pointerId !== event.pointerId) return

		const deltaX = event.clientX - resize.startX
		const deltaY = event.clientY - resize.startY
		const fromLeft = resize.edge.includes('left')
		const fromRight = resize.edge.includes('right')
		const fromTop = resize.edge.includes('top')
		const fromBottom = resize.edge.includes('bottom')

		let nextLeft = resize.startLeft
		let nextTop = resize.startTop
		let nextWidth = resize.startWidth
		let nextHeight = resize.startHeight

		if (fromRight) {
			nextWidth = Math.max(PLAN_MODAL_MIN_WIDTH, resize.startWidth + deltaX)
		}

		if (fromBottom) {
			nextHeight = Math.max(PLAN_MODAL_MIN_HEIGHT, resize.startHeight + deltaY)
		}

		if (fromLeft) {
			nextWidth = Math.max(PLAN_MODAL_MIN_WIDTH, resize.startWidth - deltaX)
			nextLeft = resize.startLeft + resize.startWidth - nextWidth
		}

		if (fromTop) {
			nextHeight = Math.max(PLAN_MODAL_MIN_HEIGHT, resize.startHeight - deltaY)
			nextTop = resize.startTop + resize.startHeight - nextHeight
		}

		setPosition({ left: nextLeft, top: nextTop })
		setSize({ width: nextWidth, height: nextHeight })
	}

	const handleResizePointerUp = (event: PointerEvent<HTMLDivElement>) => {
		const resize = resizeRef.current
		if (!resize || resize.pointerId !== event.pointerId) return

		resizeRef.current = null
		event.currentTarget.releasePointerCapture(event.pointerId)
	}

	const handleDisciplineSort = (key: DisciplineSortKey) => {
		setDisciplineSort((current) => {
			if (current?.key !== key) {
				return { key, direction: 'asc' }
			}

			return {
				key,
				direction: current.direction === 'asc' ? 'desc' : 'asc'
			}
		})
	}

	const handleSubplanSort = (key: SubplanSortKey) => {
		setSubplanSort((current) => {
			if (current?.key !== key) {
				return { key, direction: 'asc' }
			}

			return {
				key,
				direction: current.direction === 'asc' ? 'desc' : 'asc'
			}
		})
	}

	const renderSubplanSortHeader = (key: SubplanSortKey, label: string, align: 'left' | 'right' = 'left') => {
		const isActive = subplanSort?.key === key
		const indicator = isActive ? (subplanSort.direction === 'asc' ? '▲' : '▼') : '↕'

		return (
			<button
				type="button"
				className={`flex w-full items-center gap-1 text-[13px] font-normal text-[#4b5563] hover:text-[#111827] ${align === 'right' ? 'justify-end text-right' : 'justify-start text-left'}`}
				onClick={() => handleSubplanSort(key)}
				title={`Сортировать: ${label}`}
			>
				<span>{label}</span>
				<span className={`text-[10px] ${isActive ? 'text-[#111827]' : 'text-[#9ca3af]'}`}>{indicator}</span>
			</button>
		)
	}

	const renderDisciplineSortHeader = (key: DisciplineSortKey, label: string, align: 'left' | 'right' = 'left') => {
		const isActive = disciplineSort?.key === key
		const indicator = isActive ? (disciplineSort.direction === 'asc' ? '▲' : '▼') : '↕'

		return (
			<button
				type="button"
				className={`flex w-full items-center gap-1 text-[13px] font-normal text-[#4b5563] hover:text-[#111827] ${align === 'right' ? 'justify-end text-right' : 'justify-start text-left'}`}
				onClick={() => handleDisciplineSort(key)}
				title={`Сортировать: ${label}`}
			>
				<span>{label}</span>
				<span className={`text-[10px] ${isActive ? 'text-[#111827]' : 'text-[#9ca3af]'}`}>{indicator}</span>
			</button>
		)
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
				className={`fixed flex flex-col overflow-hidden border border-[#9ca3af] bg-[#f8f8f8] shadow-2xl ${isMaximized ? 'inset-4 h-auto w-auto max-h-none' : hasManualSize ? 'min-h-[420px] min-w-[640px]' : 'max-h-[calc(100vh-96px)] w-[min(900px,calc(100vw-48px))]'}`}
				style={buildModalStyle()}
			>
				<div
					className="flex min-h-10 cursor-default select-none items-center justify-between gap-3 border-b border-[#d1d5db] bg-white px-3"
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
					<div className="flex shrink-0 items-center gap-1">
						<button
							type="button"
							onClick={() => setIsMaximized((value) => !value)}
							className="flex h-8 w-8 items-center justify-center border border-transparent text-lg leading-none text-[#374151] hover:border-[#cbd5e1] hover:bg-[#f3f4f6]"
							aria-label={isMaximized ? 'Вернуть размер формы' : 'Развернуть форму на весь экран'}
							title={isMaximized ? 'Вернуть размер' : 'Развернуть'}
						>
							{isMaximized ? '❐' : '□'}
						</button>
						<button
							type="button"
							onClick={onClose}
							className="flex h-8 w-8 items-center justify-center border border-transparent text-xl leading-none text-[#374151] hover:border-[#cbd5e1] hover:bg-[#f3f4f6]"
							aria-label="Закрыть"
						>
							×
						</button>
					</div>
				</div>

				<div className={`flex-1 overflow-auto p-3 ${useFlexibleModalBody ? 'flex min-h-0 flex-col' : ''}`}>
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
						<button type="button" className={tabClassName('disciplines')} onClick={() => onTabChange('disciplines')}>Дисциплины</button>
					</div>

					<div className={tabPanelClassName}>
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
						) : activeTab === 'subplans' ? (
							<div className={tabContentClassName}>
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
									<div className={tableScrollClassName}>
										<table className="w-full border-collapse text-[13px]">
											<thead className="sticky top-0 z-10 bg-[#eeeeee] text-[#4b5563]">
												<tr>
													<th className="border-b border-r border-[#c8c8c8] px-2 py-2 text-right font-normal">{renderSubplanSortHeader('subPlanNumber', '№', 'right')}</th>
													<th className="border-b border-r border-[#c8c8c8] px-2 py-2 text-left font-normal">{renderSubplanSortHeader('subPlanName', 'Наименование')}</th>
													<th className="border-b border-r border-[#c8c8c8] px-2 py-2 text-right font-normal">{renderSubplanSortHeader('specialtyCount', 'Специализаций', 'right')}</th>
													<th className="border-b border-r border-[#c8c8c8] px-2 py-2 text-right font-normal">{renderSubplanSortHeader('activeStudents', 'Студенты', 'right')}</th>
													<th className="border-b border-[#c8c8c8] px-2 py-2 text-right font-normal">{renderSubplanSortHeader('individualStudents', 'Индив.', 'right')}</th>
												</tr>
											</thead>
											<tbody>
											{sortedSubplans.map((subplan) => {
												const isContingentUnassigned = isUnassignedSubplanContingent(
													subplan.subPlanNumber,
													subplan.activeGroups,
													subplan.activeStudents
												)
												return (
													<tr key={subplan.subPlanId} className="even:bg-[#fafafa] hover:bg-[#fff5c7]">
														<td className="border-b border-r border-[#dddddd] px-2 py-2 text-right">{subplan.subPlanNumber || '—'}</td>
														<td className="border-b border-r border-[#dddddd] px-2 py-2">{subplan.subPlanName}</td>
														<td className="border-b border-r border-[#dddddd] px-2 py-2 text-right">{subplan.specialtyCount}</td>
														<td className={`border-b border-r border-[#dddddd] px-2 py-2 ${isContingentUnassigned ? 'text-left text-xs text-[#64748b]' : 'text-right'}`}>
															{isContingentUnassigned ? 'Контингент не распределён' : subplan.activeStudents}
														</td>
														<td className="border-b border-[#dddddd] px-2 py-2 text-right">{subplan.individualStudents}</td>
													</tr>
												)
											})}
											</tbody>
										</table>
									</div>
								)}
							</div>
						) : (
							<div className={tabContentClassName}>
								{isLoadingDisciplines ? (
									<div className="py-12 text-center">
										<div className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-b-2 border-blue-600"></div>
										<p className="text-sm text-gray-600">Загрузка дисциплин...</p>
									</div>
								) : disciplinesError ? (
									<p className="text-sm text-red-500">{disciplinesError}</p>
								) : disciplines.length === 0 ? (
									<p className="text-sm text-gray-500">Для выбранного семестра дисциплины не найдены.</p>
								) : (
									<div className={tableScrollClassName}>
										<table className="w-full min-w-[980px] border-collapse text-[13px]">
											<thead className="sticky top-0 z-10 bg-[#eeeeee] text-[#4b5563]">
												<tr>
													<th className="border-b border-r border-[#c8c8c8] px-2 py-2 text-left font-normal">{renderDisciplineSortHeader('blockName', 'Блок')}</th>
													<th className="border-b border-r border-[#c8c8c8] px-2 py-2 text-left font-normal">{renderDisciplineSortHeader('disciplineName', 'Дисциплина')}</th>
													<th className="border-b border-r border-[#c8c8c8] px-2 py-2 text-left font-normal">{renderDisciplineSortHeader('activityType', 'Тип занятия')}</th>
													<th className="border-b border-r border-[#c8c8c8] px-2 py-2 text-right font-normal">{renderDisciplineSortHeader('hoursPerWeek', 'Часы', 'right')}</th>
													<th className="border-b border-r border-[#c8c8c8] px-2 py-2 text-left font-normal">{renderDisciplineSortHeader('subplanSpecialization', 'Подплан/специализация')}</th>
													<th className="border-b border-r border-[#c8c8c8] px-2 py-2 text-right font-normal">{renderDisciplineSortHeader('studentCount', 'Студентов', 'right')}</th>
													<th className="border-b border-[#c8c8c8] px-2 py-2 text-right font-normal">{renderDisciplineSortHeader('groupCount', 'Групп', 'right')}</th>
												</tr>
											</thead>
											<tbody>
											{sortedDisciplines.map((discipline, index) => {
												const isContingentUnassigned = isUnassignedSubplanContingent(
													discipline.subPlanNumber,
													discipline.groupCount,
													discipline.studentCount
												)
												return (
													<tr key={`${discipline.componentId}-${discipline.activityType}-${index}`} className="even:bg-[#fafafa] hover:bg-[#fff5c7]">
														<td className="border-b border-r border-[#dddddd] px-2 py-2">{discipline.blockName || '—'}</td>
														<td className="border-b border-r border-[#dddddd] px-2 py-2">{discipline.disciplineName || '—'}</td>
														<td className="border-b border-r border-[#dddddd] px-2 py-2">{discipline.activityType || '—'}</td>
														<td className="border-b border-r border-[#dddddd] px-2 py-2 text-right">{discipline.hoursPerWeek}</td>
														<td className="border-b border-r border-[#dddddd] px-2 py-2">{discipline.subplanSpecialization || '—'}</td>
														{isContingentUnassigned ? (
															<td colSpan={2} className="border-b border-[#dddddd] px-2 py-2 text-left text-xs text-[#64748b]">
																Контингент подплана не распределён
															</td>
														) : (
															<>
																<td className="border-b border-r border-[#dddddd] px-2 py-2 text-right">{discipline.studentCount}</td>
																<td className="border-b border-[#dddddd] px-2 py-2 text-right">{discipline.groupCount}</td>
															</>
														)}
													</tr>
												)
											})}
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
				{resizeHandles.map((handle) => (
					<div
						key={handle.edge}
						className={`${resizeHandleClassName} ${handle.className}`}
						onPointerDown={handleResizePointerDown(handle.edge)}
						onPointerMove={handleResizePointerMove}
						onPointerUp={handleResizePointerUp}
						onPointerCancel={handleResizePointerUp}
						aria-hidden="true"
					/>
				))}
			</div>
		</div>
	)
}

function EducPlansContent() {
	const [selectedFaculty, setSelectedFaculty] = useState<SelectedFaculty | null>(null)
	const [isLoadingFaculty, setIsLoadingFaculty] = useState(true)
	const [workingTimetable, setWorkingTimetable] = useState<TimetableRow | null>(null)
	const [isLoadingScheduleContext, setIsLoadingScheduleContext] = useState(false)
	const [scheduleContextError, setScheduleContextError] = useState('')
	const [isScheduleContextResolved, setIsScheduleContextResolved] = useState(false)

	const [yearStart, setYearStart] = useState<string>('')
	const [semester, setSemester] = useState<'1' | '2'>('1')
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
	const [disciplines, setDisciplines] = useState<PlanDisciplineRow[]>([])
	const [isLoadingDisciplines, setIsLoadingDisciplines] = useState(false)
	const [disciplinesError, setDisciplinesError] = useState('')
	const [plans, setPlans] = useState<StudyPlanRow[]>([])
	const [isLoadingPlans, setIsLoadingPlans] = useState(false)
	const [plansError, setPlansError] = useState<string>('')
	const [planSort, setPlanSort] = useState<{ key: PlanSortKey; direction: SortDirection } | null>(null)

	const selectedPlanIdRef = useRef<number | null>(null)

	const workingAcademicYearStart = useMemo(
		() => workingTimetable ? parseAcademicYearStart(workingTimetable.academicYear) : null,
		[workingTimetable]
	)
	const yearOptions = useMemo(() => buildYearOptions(workingAcademicYearStart), [workingAcademicYearStart])
	const activePlanDetails = useMemo(
		() => plans.find((plan) => plan.planId === activePlan?.id) ?? null,
		[activePlan?.id, plans]
	)
	const sortedPlans = useMemo(() => {
		if (!planSort) return plans

		return plans
			.map((plan, index) => ({ plan, index }))
			.sort((left, right) => {
				const leftValue = left.plan[planSort.key] ?? ''
				const rightValue = right.plan[planSort.key] ?? ''
				const directionMultiplier = planSort.direction === 'asc' ? 1 : -1

				if (typeof leftValue === 'number' && typeof rightValue === 'number') {
					const diff = leftValue - rightValue
					return diff === 0 ? left.index - right.index : diff * directionMultiplier
				}

				const diff = String(leftValue).localeCompare(String(rightValue), 'ru', { sensitivity: 'base', numeric: true })
				return diff === 0 ? left.index - right.index : diff * directionMultiplier
			})
			.map(({ plan }) => plan)
	}, [planSort, plans])

	useEffect(() => {
		setSelectedFaculty(loadFacultyFromSession())
		setIsLoadingFaculty(false)

		const handleFacultyChanged = () => {
			setSelectedFaculty(loadFacultyFromSession())
		}

		window.addEventListener(FACULTY_CHANGED_EVENT, handleFacultyChanged)
		window.addEventListener('storage', handleFacultyChanged)

		return () => {
			window.removeEventListener(FACULTY_CHANGED_EVENT, handleFacultyChanged)
			window.removeEventListener('storage', handleFacultyChanged)
		}
	}, [])

	useEffect(() => {
		let cancelled = false
		setWorkingTimetable(null)
		setScheduleContextError('')
		setIsScheduleContextResolved(false)
		setIsLoadingScheduleContext(false)
		setPlans([])
		setIsLoadingPlans(false)

		if (!selectedFaculty) {
			setYearStart('')
			setIsScheduleContextResolved(true)
			return
		}

		setIsLoadingScheduleContext(true)
		listTimetablesByFaculty(selectedFaculty.id)
			.then((result) => {
				if (cancelled) return
				if (!result.success) {
					setYearStart('')
					setScheduleContextError(result.message)
					return
				}

				const timetable = result.rows.find((row) => row.isWorking) ?? null
				if (!timetable) {
					setYearStart('')
					setScheduleContextError('Для выбранного факультета не назначено рабочее расписание.')
					return
				}

				const academicYearStart = parseAcademicYearStart(timetable.academicYear)
				if (academicYearStart == null) {
					setYearStart('')
					setScheduleContextError(`В рабочем расписании «${timetable.name}» некорректно указан учебный год.`)
					return
				}

				setWorkingTimetable(timetable)
				setYearStart(String(academicYearStart))
				setSemester(String(timetable.semestr) as '1' | '2')
				setCourse(String(loadTimetableCourse(timetable.id)))
			})
			.catch((error) => {
				if (cancelled) return
				console.error('Failed to load working timetable context', error)
				setYearStart('')
				setScheduleContextError('Не удалось загрузить контекст рабочего расписания.')
			})
			.finally(() => {
				if (cancelled) return
				setIsLoadingScheduleContext(false)
				setIsScheduleContextResolved(true)
			})

		return () => {
			cancelled = true
		}
	}, [selectedFaculty])

	useEffect(() => {
		if (!workingTimetable || !isScheduleContextResolved) return
		saveTimetableCourse(workingTimetable.id, course)
	}, [workingTimetable, isScheduleContextResolved, course])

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
		setDisciplines([])
		setDisciplinesError('')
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
		if (!selectedFaculty || !workingTimetable || !isScheduleContextResolved) return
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
	}, [selectedFaculty, workingTimetable, isScheduleContextResolved, yearStart, semester, planType, course, formEduc])

	const handlePlanRowClick = (plan: StudyPlanRow) => {
		if (!selectedFaculty) return

		const planMeta = { id: plan.planId, name: plan.planName }
		const semesterInCourse: 1 | 2 = semester === '1' ? 1 : 2
		setActivePlan(planMeta)
		setActivePlanModalTab('properties')
		setIsPlanModalOpen(true)
		selectedPlanIdRef.current = planMeta.id
		setIsLoadingSubplans(true)
		setSubplans([])
		setSubplansError('')
		setIsLoadingDisciplines(true)
		setDisciplines([])
		setDisciplinesError('')

		fetchSubplans(selectedFaculty.id, planMeta.id, Number(yearStart), Number(course))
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

		fetchPlanDisciplines({
			nFirm: selectedFaculty.id,
			planId: planMeta.id,
			academicYear: Number(yearStart),
			course: Number(course),
			semesterInCourse
		})
			.then((rows) => {
				if (selectedPlanIdRef.current !== planMeta.id) return
				setDisciplines(rows)
			})
			.catch(() => {
				if (selectedPlanIdRef.current !== planMeta.id) return
				setDisciplines([])
				setDisciplinesError('Не удалось загрузить дисциплины')
			})
			.finally(() => {
				if (selectedPlanIdRef.current === planMeta.id) {
					setIsLoadingDisciplines(false)
				}
			})
	}

	const handlePlanSort = (key: PlanSortKey) => {
		setPlanSort((current) => {
			if (current?.key !== key) {
				return { key, direction: 'asc' }
			}

			return {
				key,
				direction: current.direction === 'asc' ? 'desc' : 'asc'
			}
		})
	}

	const renderPlanSortHeader = (key: PlanSortKey, label: string, align: 'left' | 'center' = 'left') => {
		const isActive = planSort?.key === key
		const indicator = isActive ? (planSort.direction === 'asc' ? '▲' : '▼') : '↕'

		return (
			<button
				type="button"
				className={`flex w-full items-center gap-1 text-xs font-medium uppercase tracking-wider text-gray-500 hover:text-gray-800 ${align === 'center' ? 'justify-center text-center' : 'justify-start text-left'}`}
				onClick={() => handlePlanSort(key)}
				title={`Сортировать: ${label}`}
			>
				<span>{label}</span>
				<span className={`text-[10px] ${isActive ? 'text-gray-800' : 'text-gray-400'}`}>{indicator}</span>
			</button>
		)
	}

	if (isLoadingFaculty) {
		return (
			<AppShell mainClassName="flex items-center justify-center px-4 py-12">
					<div className="text-center">
						<div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-2 border-[#dbeafe] border-b-[#3b7fb3]"></div>
						<p className="text-sm text-[#64748b]">Загрузка...</p>
					</div>
			</AppShell>
		)
	}

	return (
		<>
			<AppShell mainClassName="px-4 pb-8 pt-6">
				<div className="mx-auto w-full max-w-[1080px]">
					{isLoadingScheduleContext ? (
						<div className="mb-3 px-1 text-sm text-[#64748b]">
							Загрузка контекста рабочего расписания...
						</div>
					) : workingTimetable ? (
						<div className="mb-3 flex flex-wrap gap-x-1 px-1 text-sm text-[#667a96]">
							<span>Учебный год: <strong className="font-semibold text-[#17395f]">{workingTimetable.academicYear}</strong></span>
							<span aria-hidden="true">·</span>
							<span>Семестр: <strong className="font-semibold text-[#17395f]">{workingTimetable.semestr === 1 ? 'Осенний' : 'Весенний'}</strong></span>
							<span aria-hidden="true">·</span>
							<span>Курс: <strong className="font-semibold text-[#17395f]">{course}</strong></span>
						</div>
					) : scheduleContextError ? (
						<div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#f3c7c7] bg-[#fff7f7] px-4 py-3 text-sm text-[#991b1b]">
							<span>{scheduleContextError}</span>
							<Link className="font-semibold text-[#2f6f9f] underline underline-offset-2" href="/schedule/timetable">
								Перейти к расписаниям
							</Link>
						</div>
					) : null}
					<div className={`${cardClassName} mb-3 p-3`}>
						<div className="grid grid-cols-1 gap-3 md:grid-cols-[130px_110px_160px_minmax(180px,1fr)_minmax(180px,1fr)] md:items-end md:gap-3">
						<div className="flex flex-col">
						<label className="mb-1 block text-xs font-semibold uppercase text-[#667a96]">Учебный год</label>
						<select
							className={inputClassName}
							value={yearStart}
							onChange={(e) => setYearStart(e.target.value)}
							disabled={!workingTimetable || isLoadingScheduleContext}
						>
							{yearOptions.map((year) => (
								<option key={year} value={year}>
									{year} - {year + 1}
								</option>
							))}
						</select>
					</div>

					<div className="flex flex-col">
						<label className="mb-1 block text-xs font-semibold uppercase text-[#667a96]">Курс</label>
						<select
							className={inputClassName}
							value={course}
							onChange={(e) => setCourse(e.target.value)}
							disabled={!workingTimetable || isLoadingScheduleContext}
						>
							{(COURSE_OPTIONS[planType] ?? COURSE_OPTIONS['1']).map((value) => (
								<option key={value} value={value}>
									{value}
								</option>
							))}
						</select>
					</div>

					<div className="flex flex-col">
						<label className="mb-1 block text-xs font-semibold uppercase text-[#667a96]">Семестр</label>
						<select
							className={inputClassName}
							value={semester}
							onChange={(e) => setSemester(e.target.value as '1' | '2')}
							disabled={!workingTimetable || isLoadingScheduleContext}
						>
							<option value="1">1 (осенний)</option>
							<option value="2">2 (весенний)</option>
						</select>
					</div>

					<div className="flex flex-col">
						<label className="mb-1 block text-xs font-semibold uppercase text-[#667a96]">Уровень образования</label>
						<select
							className={inputClassName}
							value={planType}
							onChange={(e) => setPlanType(e.target.value)}
							disabled={!workingTimetable || isLoadingScheduleContext}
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
						<label className="mb-1 block text-xs font-semibold uppercase text-[#667a96]">Форма обучения</label>
						<select
							className={inputClassName}
							value={formEduc}
							onChange={(e) => setFormEduc(e.target.value)}
							disabled={!workingTimetable || isLoadingScheduleContext}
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
					</div>

					<div className={cardClassName + ' overflow-hidden'}>
						{isLoadingScheduleContext ? (
							<div className="py-12 text-center text-sm text-[#64748b]">Загрузка контекста расписания...</div>
						) : scheduleContextError ? (
							<div className="py-12 text-center">
								<h3 className="mb-2 text-xl font-medium text-gray-900">Рабочее расписание не определено</h3>
								<p className="text-gray-500">Сначала выберите рабочее расписание факультета.</p>
							</div>
						) : isLoadingPlans ? (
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
											<th className="px-6 py-3">{renderPlanSortHeader('planName', 'Название')}</th>
											<th className="px-6 py-3">{renderPlanSortHeader('educLevelName', 'Уровень')}</th>
											<th className="px-6 py-3">{renderPlanSortHeader('formName', 'Форма')}</th>
											<th className="px-6 py-3">{renderPlanSortHeader('standartName', 'Стандарт')}</th>
											<th className="px-6 py-3">{renderPlanSortHeader('activeStudentsCnt', 'Студенты', 'center')}</th>
										</tr>
									</thead>
									<tbody className="divide-y divide-gray-200">
									{sortedPlans.map((plan) => {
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
			</AppShell>
			<PlanModal
				isOpen={isPlanModalOpen}
				plan={activePlanDetails}
				subplans={subplans}
				isLoadingSubplans={isLoadingSubplans}
				subplansError={subplansError}
				disciplines={disciplines}
				isLoadingDisciplines={isLoadingDisciplines}
				disciplinesError={disciplinesError}
				activeTab={activePlanModalTab}
				onTabChange={setActivePlanModalTab}
				onClose={() => setIsPlanModalOpen(false)}
			/>
		</>
	)
}

export default function EducPlansPage() {
	return (
		<Suspense fallback={<div className="p-6 text-sm text-[#667a96]">Загрузка учебных планов...</div>}>
			<EducPlansContent />
		</Suspense>
	)
}
