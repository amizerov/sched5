'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { OperationMessageCloud } from '@/components/InfoCloud'
import type { Semestr, TimetableDetails, TimetableStatus, WorkingTimetableCoverage } from '../actions'

export function parseAcademicYearStart(academicYear: string): number | null {
	const m = String(academicYear || '').trim().match(/^(\d{4})\s*-/)
	if (!m) return null
	const y = Number(m[1])
	return Number.isFinite(y) ? y : null
}

export function toAcademicYearString(yearStart: number): string {
	const y = Number(yearStart)
	if (!Number.isFinite(y) || y < 1900) return ''
	return `${y}-${y + 1}`
}

export function getCurrentAcademicYearStart(now: Date = new Date()): number {
	const year = now.getFullYear()
	const month = now.getMonth() // 0..11
	// Учебный год обычно начинается в сентябре.
	return month >= 8 ? year : year - 1
}

function statusLabel(status: TimetableStatus): string {
	switch (status) {
		case 'draft':
			return 'draft'
		case 'active':
			return 'active'
		case 'archived':
			return 'archived'
	}
}

export type TimetableFormState = {
	name: string
	description: string
	educPlanId: number | null
	yearStart: number
	semestr: Semestr
	startDate: string
	endDate: string
	status: TimetableStatus
}

const SEMESTR_OPTIONS: Array<{ value: Semestr; label: string }> = [
	{ value: 1, label: 'Первый (осенний)' },
	{ value: 2, label: 'Второй (весенний)' }
]

const fieldClassName = 'h-10 w-full rounded-md border border-[#cbd5e1] bg-white px-3 py-2 text-sm text-[#020817] shadow-sm transition-colors focus:border-[#3b82b6] focus:outline-none focus:ring-2 focus:ring-[#3b82b6]/25 disabled:cursor-not-allowed disabled:bg-gray-100'
const textareaClassName = 'w-full rounded-md border border-[#cbd5e1] bg-white px-3 py-2 text-sm text-[#020817] shadow-sm transition-colors focus:border-[#3b82b6] focus:outline-none focus:ring-2 focus:ring-[#3b82b6]/25'
const primaryButtonClassName = 'inline-flex h-10 cursor-pointer items-center justify-center rounded-md bg-[#3b7fb3] px-4 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#326f9d] focus:outline-none focus:ring-2 focus:ring-[#3b82b6] focus:ring-offset-2 disabled:cursor-not-allowed disabled:bg-[#7fb0d4] disabled:opacity-70'
const secondaryButtonClassName = 'inline-flex h-10 cursor-pointer items-center justify-center rounded-md border border-[#cbd5e1] bg-white px-4 text-sm font-semibold text-[#020817] shadow-sm transition-colors hover:bg-[#f8fafc] focus:outline-none focus:ring-2 focus:ring-[#3b82b6] focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50'
const labelClassName = 'mb-1 block text-xs font-semibold text-[#475569]'
const readonlyFieldClassName = 'flex h-9 w-full items-center rounded-md border border-[#d7dee8] bg-[#f8fafc] px-3 text-sm font-semibold text-[#334155] shadow-sm'
const readonlyCreateFieldClassName = 'flex h-10 w-full items-center rounded-md border border-[#d7dee8] bg-[#f8fafc] px-3 text-sm font-semibold text-[#334155] shadow-sm'

export function TimetableDetailsForm(props: {
	timetable: TimetableDetails
	form: TimetableFormState
	setForm: React.Dispatch<React.SetStateAction<TimetableFormState>>
	message: string
	messageVariant?: 'success' | 'error'
	onCloseMessage: () => void
	isPending: boolean
	isDirty: boolean
	onSave: () => void
	onDelete: () => void
	onCancel?: () => void
	onMakeWorking?: () => void
	isMakingWorking?: boolean
	onOpenHistory: () => void
	coverage: WorkingTimetableCoverage | null | undefined
	showHeader?: boolean
	readOnly?: boolean
	inlineDescription?: boolean
	fillAvailableHeight?: boolean
}) {
	const [isDescriptionOpen, setIsDescriptionOpen] = useState(false)
	const coveragePercent = props.coverage?.coveragePercent ?? null
	const [descriptionDraft, setDescriptionDraft] = useState('')
	const currentSemesterLabel = SEMESTR_OPTIONS.find((option) => option.value === props.form.semestr)?.label ?? '—'

	useEffect(() => {
		if (!isDescriptionOpen) return
		const onKeyDown = (e: KeyboardEvent) => {
			if (e.key === 'Escape') setIsDescriptionOpen(false)
		}
		window.addEventListener('keydown', onKeyDown)
		return () => window.removeEventListener('keydown', onKeyDown)
	}, [isDescriptionOpen])

	const openDescription = () => {
		if (props.readOnly) return
		setDescriptionDraft(props.form.description || '')
		setIsDescriptionOpen(true)
	}

	const applyDescription = () => {
		props.setForm((s) => ({ ...s, description: descriptionDraft }))
		setIsDescriptionOpen(false)
	}

	return (
		<div className={props.fillAvailableHeight ? 'flex min-h-0 flex-1 flex-col' : ''}>
			{props.showHeader !== false ? <div className="flex items-start justify-between gap-4 px-1">
				<div>
					<h1 className="text-2xl font-bold leading-8 text-black">Параметры расписания ID: {props.timetable.id}</h1>
					<div className="mt-0.5 text-xs font-medium uppercase tracking-wide text-[#94a3b8]">{props.timetable.facultyName ?? '—'} ID: {props.timetable.facultetId ?? '—'}</div>
				</div>

				<div className="flex flex-col items-end gap-2">
					<Link
						href="/schedule/timetable"
						className="inline-flex items-center rounded-md text-sm font-semibold text-[#475569] transition-colors hover:text-[#020817] focus:outline-none focus:ring-2 focus:ring-[#3b82b6] focus:ring-offset-2"
					>
						← Назад
					</Link>
					<button
						type="button"
						onClick={props.onOpenHistory}
						className="text-[11px] font-normal text-[#a0aec0] transition-colors hover:text-[#64748b] focus:outline-none focus:underline"
					>
						История изменений
					</button>
				</div>
			</div> : null}

			<OperationMessageCloud
				isVisible={!!props.message}
				message={props.message}
				variant={props.messageVariant}
				onClose={props.onCloseMessage}
				autoClose
				autoCloseDelay={15000}
			/>

			<div className="mt-5 shrink-0 rounded-xl border border-[#dbe3ec] bg-white px-5 pb-5 pt-1 shadow-sm">
			<div className={`mt-3 grid grid-cols-1 gap-3 lg:items-end ${props.inlineDescription ? 'lg:grid-cols-[minmax(260px,1fr)_160px]' : 'lg:grid-cols-[minmax(260px,1fr)_180px_160px]'}`}>
				<div>
					<label className={labelClassName}>Название расписания</label>
					<input
						className={fieldClassName}
						value={props.form.name}
						onChange={(e) => props.setForm((s) => ({ ...s, name: e.target.value }))}
						disabled={props.readOnly}
					/>
				</div>

				{!props.inlineDescription ? <div>
					<label className={labelClassName}>Описание</label>
					<button
						type="button"
						onClick={openDescription}
						disabled={props.readOnly}
						className={`${secondaryButtonClassName} w-full`}
					>
						Описание
					</button>
				</div> : null}

				<div>
					<label className={labelClassName}>Статус</label>
					<select
						className={fieldClassName}
						value={props.form.status}
						onChange={(e) => props.setForm((s) => ({ ...s, status: e.target.value as TimetableStatus }))}
						disabled={props.readOnly}
					>
						<option value="draft">{statusLabel('draft')}</option>
						<option value="active">{statusLabel('active')}</option>
						<option value="archived">{statusLabel('archived')}</option>
					</select>
				</div>
			</div>

			<div className="mt-3 flex flex-wrap items-center justify-between gap-3">
				<div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-5 gap-y-1 rounded-md border border-[#e2e8f0] bg-[#f8fafc] px-3 py-2 text-sm text-[#020817]">
					<span><span className="mr-1 text-xs font-semibold uppercase tracking-wider text-[#64748b]">Учебный год</span><span className="font-semibold">{toAcademicYearString(props.form.yearStart)}</span></span>
					<span><span className="mr-1 text-xs font-semibold uppercase tracking-wider text-[#64748b]">Семестр</span><span className="font-semibold">{currentSemesterLabel}</span></span>
					<span>
						<span className="mr-1 text-xs font-semibold uppercase tracking-wider text-[#64748b]">Заполненность</span>
						<span className="font-semibold">{props.coverage === undefined ? 'рассчитывается…' : coveragePercent == null ? '—' : `${coveragePercent}%`}</span>
						{coveragePercent != null && props.coverage?.coverageReason ? ' · неполная оценка' : null}
					</span>
				</div>
				{props.onMakeWorking ? (
					<button
						type="button"
						onClick={props.onMakeWorking}
						disabled={props.isPending || props.isMakingWorking || props.readOnly}
						className={`${secondaryButtonClassName} ml-auto shrink-0`}
					>
						{props.isMakingWorking ? 'Назначение…' : 'Сделать рабочим'}
					</button>
				) : null}
			</div>
			
			</div>

			{props.inlineDescription ? (
				<label className="mt-4 flex min-h-[140px] flex-1 flex-col text-sm font-medium text-[#334155]">
					Описание
					<textarea
						className={`${textareaClassName} mt-1 min-h-0 flex-1 resize-none disabled:cursor-not-allowed disabled:bg-gray-100`}
						value={props.form.description}
						onChange={(event) => props.setForm((current) => ({ ...current, description: event.target.value }))}
						disabled={props.readOnly}
						placeholder="Описание расписания"
					/>
				</label>
			) : null}

			{props.inlineDescription ? (
				<div className="mt-4 flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[#e2e8f0] pt-4">
					<button
						type="button"
						onClick={props.onDelete}
						disabled={props.isPending || props.readOnly}
						className={secondaryButtonClassName}
					>
						Удалить
					</button>
					<div className="ml-auto flex gap-2">
						{props.onCancel ? (
							<button
								type="button"
								onClick={props.onCancel}
								disabled={props.isPending || props.isMakingWorking}
								className={secondaryButtonClassName}
							>
								Отмена
							</button>
						) : null}
						<button
							type="button"
							onClick={props.onSave}
							disabled={props.isPending || !props.isDirty || props.readOnly}
							className={primaryButtonClassName}
						>
							{props.isPending ? 'Сохранение…' : 'Сохранить'}
						</button>
					</div>
				</div>
			) : null}

			{isDescriptionOpen ? (
				<div
					className="fixed inset-0 bg-black/30 flex items-center justify-center p-4 z-50"
					onClick={() => setIsDescriptionOpen(false)}
				>
					<div className="w-full max-w-2xl rounded-lg border border-[#e2e8f0] bg-white shadow-[0_1px_3px_rgba(15,23,42,0.12),0_1px_2px_rgba(15,23,42,0.06)]" onClick={(e) => e.stopPropagation()}>
						<div className="flex items-center justify-between border-b border-[#e2e8f0] px-5 py-4">
							<div className="text-sm font-semibold text-black">Описание расписания</div>
							<button
								type="button"
								onClick={() => setIsDescriptionOpen(false)}
								className={secondaryButtonClassName}
							>
								Закрыть
							</button>
						</div>

						<div className="p-5">
							<textarea
								className={`${textareaClassName} min-h-[160px]`}
								value={descriptionDraft}
								onChange={(e) => setDescriptionDraft(e.target.value)}
							/>

							<div className="mt-4 flex justify-end gap-2">
								<button
									type="button"
									onClick={() => setIsDescriptionOpen(false)}
									className={secondaryButtonClassName}
								>
									Отмена
								</button>
								<button
									type="button"
									onClick={applyDescription}
									className={primaryButtonClassName}
								>
									Готово
								</button>
							</div>
						</div>
					</div>
				</div>
			) : null}
		</div>
	)
}

export function NewTimetableDetailsForm(props: {
	facultyName: string
	nFirm: number
	form: TimetableFormState
	setForm: React.Dispatch<React.SetStateAction<TimetableFormState>>
	isPending: boolean
	onCreate: () => void
	showHeader?: boolean
	bellSchemes?: Array<{ id: number; name: string }>
	selectedBellSchemeIds?: number[]
	defaultBellSchemeId?: number | null
	onBellSchemesChange?: (ids: number[], defaultId: number | null) => void
}) {
	const academicYearOptions = useMemo(() => {
		const currentStart = getCurrentAcademicYearStart()
		let minYear = currentStart - 6
		let maxYear = currentStart + 1

		if (Number.isFinite(props.form.yearStart) && props.form.yearStart > 1900) {
			minYear = Math.min(minYear, props.form.yearStart)
			maxYear = Math.max(maxYear, props.form.yearStart)
		}

		const years: number[] = []
		for (let y = maxYear; y >= minYear; y--) years.push(y)
		return years
	}, [props.form.yearStart])

	return (
		<>
			{props.showHeader !== false ? (
				<div className="flex items-start justify-between gap-4">
					<div>
						<h1 className="text-2xl font-bold leading-8 text-black">Новое расписание</h1>
						<div className="mt-2 text-sm text-[#64748b]">
							<span className="font-medium">{props.facultyName}</span>
							<span className="ml-2">(NFirm: {props.nFirm})</span>
						</div>
					</div>

					<div className="flex items-start gap-2">
						<button
							onClick={props.onCreate}
							disabled={props.isPending}
							className={primaryButtonClassName}
						>
							{props.isPending ? 'Сохранение…' : 'Создать'}
						</button>
					</div>
				</div>
			) : null}

			<div className={`${props.showHeader === false ? '' : 'mt-6 '}grid grid-cols-1 gap-3 md:grid-cols-4`}>
				<div className="md:col-span-4">
					<label className={labelClassName}>Название расписания</label>
					<input
						className={fieldClassName}
						value={props.form.name}
						onChange={(e) => props.setForm((s) => ({ ...s, name: e.target.value }))}
					/>
				</div>

				<div>
					<label className={labelClassName}>Учебный год</label>
					<select
						className={fieldClassName}
						value={Number.isFinite(props.form.yearStart) ? String(props.form.yearStart) : String(getCurrentAcademicYearStart())}
						onChange={(e) => {
							const v = Number.parseInt(e.target.value, 10)
							props.setForm((s) => ({ ...s, yearStart: Number.isFinite(v) ? v : getCurrentAcademicYearStart() }))
						}}
					>
						{academicYearOptions.map((y) => (
							<option key={y} value={String(y)}>
								{toAcademicYearString(y)}
							</option>
						))}
					</select>
				</div>

				<div>
					<label className={labelClassName}>Семестр</label>
					<select
						className={fieldClassName}
						value={String(props.form.semestr)}
						onChange={(e) => {
							const v = Number.parseInt(e.target.value, 10)
							props.setForm((s) => ({ ...s, semestr: v === 1 ? 1 : 2 }))
						}}
					>
						{SEMESTR_OPTIONS.map((opt) => (
							<option key={opt.value} value={String(opt.value)}>
								{opt.label}
							</option>
						))}
					</select>
				</div>

				<div>
					<label className={labelClassName}>Дата начала</label>
					<div className={readonlyCreateFieldClassName}>{props.form.startDate || '—'}</div>
				</div>

				<div>
					<label className={labelClassName}>Дата окончания</label>
					<div className={readonlyCreateFieldClassName}>{props.form.endDate || '—'}</div>
				</div>
			</div>

			<div className="mt-4 rounded-md border border-[#dbe4ee] bg-[#f8fbff] px-4 py-3">
				<div className="flex items-center justify-between gap-3">
					<div className="text-sm font-bold leading-5 text-[#0b2b50]">Схемы звонков</div>
					{props.bellSchemes?.length === 1 ? <span className="text-xs text-[#64748b]">Выбрана автоматически</span> : null}
				</div>
				{props.bellSchemes?.length ? (
					<div className="mt-2 flex flex-wrap gap-x-5 gap-y-2">
						{props.bellSchemes.map((scheme) => {
							const selected = props.selectedBellSchemeIds?.includes(scheme.id) ?? false
							return (
								<div key={scheme.id} className="flex items-center gap-2 text-xs text-[#334155]">
									<input
										type="checkbox"
										checked={selected}
										onChange={(event) => {
										const ids = event.target.checked
											? [...(props.selectedBellSchemeIds ?? []), scheme.id]
											: (props.selectedBellSchemeIds ?? []).filter((id) => id !== scheme.id)
											const defaultId = ids.includes(props.defaultBellSchemeId ?? -1)
												? (props.defaultBellSchemeId ?? null)
												: (event.target.checked ? scheme.id : null)
										props.onBellSchemesChange?.(ids, defaultId)
										}}
									/>
									<span>{scheme.name}</span>
									{selected ? (
										<label className="ml-1 flex items-center gap-1 text-[#64748b]">
											<input
												type="radio"
												name="new-timetable-default-bell"
												checked={props.defaultBellSchemeId === scheme.id}
												onChange={() => props.onBellSchemesChange?.(props.selectedBellSchemeIds ?? [], scheme.id)}
											/>
												по умолчанию
										</label>
									) : null}
								</div>
							)
						})}
					</div>
				) : <p className="mt-2 text-xs text-[#64748b]">Для факультета схемы звонков не созданы.</p>}
			</div>

			<div className="mt-6">
				<label className={labelClassName}>Описание</label>
				<textarea
					className={`${textareaClassName} min-h-[120px]`}
					value={props.form.description}
					onChange={(e) => props.setForm((s) => ({ ...s, description: e.target.value }))}
					placeholder="Описание (необязательно)"
				/>
			</div>
		</>
	)
}

