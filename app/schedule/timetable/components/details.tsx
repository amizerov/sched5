'use client'

import { useEffect, useMemo, useState } from 'react'
import { OperationMessageCloud } from '@/components/InfoCloud'
import type { Semestr, TimetableDetails, TimetableStatus } from '../actions'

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

export function TimetableDetailsForm(props: {
	timetable: TimetableDetails
	form: TimetableFormState
	setForm: React.Dispatch<React.SetStateAction<TimetableFormState>>
	message: string
	onCloseMessage: () => void
	isPending: boolean
	isDirty: boolean
	onSave: () => void
	onDelete: () => void
}) {
	const [isDescriptionOpen, setIsDescriptionOpen] = useState(false)
	const [descriptionDraft, setDescriptionDraft] = useState('')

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

	useEffect(() => {
		if (!isDescriptionOpen) return
		const onKeyDown = (e: KeyboardEvent) => {
			if (e.key === 'Escape') setIsDescriptionOpen(false)
		}
		window.addEventListener('keydown', onKeyDown)
		return () => window.removeEventListener('keydown', onKeyDown)
	}, [isDescriptionOpen])

	const openDescription = () => {
		setDescriptionDraft(props.form.description || '')
		setIsDescriptionOpen(true)
	}

	const applyDescription = () => {
		props.setForm((s) => ({ ...s, description: descriptionDraft }))
		setIsDescriptionOpen(false)
	}

	return (
		<>
			<div className="flex items-start justify-between gap-4">
				<div>
					<h1 className="text-2xl font-bold text-gray-900">Редактор расписания ID: {props.timetable.id}</h1>
					<div className="mt-1 text-base font-semibold text-gray-800">{props.timetable.facultyName ?? '—'} ID: {props.timetable.facultetId ?? '—'}</div>
					<div className="mt-1 text-xs text-gray-500">
						Создано:{' '}
						{props.timetable.createdAt ? new Date(props.timetable.createdAt).toLocaleString('ru-RU') : '—'}
						{' • '}Обновлено:{' '}
						{props.timetable.updatedAt ? new Date(props.timetable.updatedAt).toLocaleString('ru-RU') : '—'}
					</div>
				</div>

				<div className="flex flex-col items-end gap-3">
					<div className="flex gap-2">
						<button
							onClick={props.onDelete}
							disabled={props.isPending}
							className="px-4 py-2 bg-gray-100 text-gray-800 font-medium rounded-md hover:bg-gray-200 transition-colors disabled:opacity-50"
						>
							Удалить
						</button>
						<button
							onClick={props.onSave}
							disabled={props.isPending || !props.isDirty}
							className="px-4 py-2 bg-blue-600 text-white font-medium rounded-md hover:bg-blue-700 transition-colors disabled:opacity-50"
						>
							{props.isPending ? 'Сохранение…' : 'Сохранить'}
						</button>
					</div>

					<div className="flex items-center gap-3">
						<label className="block text-xs font-medium text-gray-600">Статус</label>
						<select
							className="px-3 py-2 border rounded-md bg-white min-w-[160px]"
							value={props.form.status}
							onChange={(e) => props.setForm((s) => ({ ...s, status: e.target.value as TimetableStatus }))}
						>
							<option value="draft">{statusLabel('draft')}</option>
							<option value="active">{statusLabel('active')}</option>
							<option value="archived">{statusLabel('archived')}</option>
						</select>
					</div>
				</div>
			</div>

			<OperationMessageCloud
				isVisible={!!props.message}
				message={props.message}
				onClose={props.onCloseMessage}
				autoClose
				autoCloseDelay={15000}
			/>

			<div className="mt-6 grid grid-cols-1 md:grid-cols-4 gap-3">
				<div className="md:col-span-3">
					<label className="block text-xs font-medium text-gray-600 mb-1">Название</label>
					<input
						className="w-full px-3 py-2 border rounded-md"
						value={props.form.name}
						onChange={(e) => props.setForm((s) => ({ ...s, name: e.target.value }))}
					/>
				</div>

				<div className="md:col-span-1 flex items-end">
					<button
						type="button"
						onClick={openDescription}
						className="w-full px-4 py-2 bg-gray-100 text-gray-800 font-medium rounded-md hover:bg-gray-200 transition-colors"
					>
						Описание
					</button>
				</div>

				<div>
					<label className="block text-xs font-medium text-gray-600 mb-1">Учебный год</label>
					<select
						className="w-full px-3 py-2 border rounded-md bg-white"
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
					<label className="block text-xs font-medium text-gray-600 mb-1">Семестр</label>
					<select
						className="w-full px-3 py-2 border rounded-md bg-white"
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
					<label className="block text-xs font-medium text-gray-600 mb-1">Дата начала</label>
					<input
						type="date"
						className="w-full px-3 py-2 border rounded-md"
						value={props.form.startDate}
						onChange={(e) => props.setForm((s) => ({ ...s, startDate: e.target.value }))}
					/>
				</div>

				<div>
					<label className="block text-xs font-medium text-gray-600 mb-1">Дата окончания</label>
					<input
						type="date"
						className="w-full px-3 py-2 border rounded-md"
						value={props.form.endDate}
						onChange={(e) => props.setForm((s) => ({ ...s, endDate: e.target.value }))}
					/>
				</div>
			</div>

			{isDescriptionOpen ? (
				<div
					className="fixed inset-0 bg-black/30 flex items-center justify-center p-4 z-50"
					onClick={() => setIsDescriptionOpen(false)}
				>
					<div className="bg-white rounded-lg shadow-md w-full max-w-2xl" onClick={(e) => e.stopPropagation()}>
						<div className="px-5 py-4 border-b border-gray-200 flex items-center justify-between">
							<div className="text-sm font-semibold text-gray-900">Описание расписания</div>
							<button
								type="button"
								onClick={() => setIsDescriptionOpen(false)}
								className="px-3 py-2 bg-gray-100 text-gray-800 font-medium rounded-md hover:bg-gray-200 transition-colors"
							>
								Закрыть
							</button>
						</div>

						<div className="p-5">
							<textarea
								className="w-full px-3 py-2 border rounded-md min-h-[160px]"
								value={descriptionDraft}
								onChange={(e) => setDescriptionDraft(e.target.value)}
							/>

							<div className="mt-4 flex justify-end gap-2">
								<button
									type="button"
									onClick={() => setIsDescriptionOpen(false)}
									className="px-4 py-2 bg-gray-100 text-gray-800 font-medium rounded-md hover:bg-gray-200 transition-colors"
								>
									Отмена
								</button>
								<button
									type="button"
									onClick={applyDescription}
									className="px-4 py-2 bg-blue-600 text-white font-medium rounded-md hover:bg-blue-700 transition-colors"
								>
									Готово
								</button>
							</div>
						</div>
					</div>
				</div>
			) : null}
		</>
	)
}

export function NewTimetableDetailsForm(props: {
	facultyName: string
	nFirm: number
	form: TimetableFormState
	setForm: React.Dispatch<React.SetStateAction<TimetableFormState>>
	isPending: boolean
	onCreate: () => void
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
			<div className="flex items-start justify-between gap-4">
				<div>
					<h1 className="text-2xl font-bold text-gray-900">Новое расписание</h1>
					<div className="mt-2 text-sm text-gray-600">
						<span className="font-medium">{props.facultyName}</span>
						<span className="ml-2">(NFirm: {props.nFirm})</span>
					</div>
				</div>

				<div className="flex items-start gap-2">
					<button
						onClick={props.onCreate}
						disabled={props.isPending}
						className="px-4 py-2 bg-blue-600 text-white font-medium rounded-md hover:bg-blue-700 transition-colors disabled:opacity-50 cursor-pointer"
					>
						{props.isPending ? 'Сохранение…' : 'Создать'}
					</button>
				</div>
			</div>

			<div className="mt-6 grid grid-cols-1 md:grid-cols-4 gap-3">
				<div className="md:col-span-4">
					<label className="block text-xs font-medium text-gray-600 mb-1">Название</label>
					<input
						className="w-full px-3 py-2 border rounded-md"
						value={props.form.name}
						onChange={(e) => props.setForm((s) => ({ ...s, name: e.target.value }))}
					/>
				</div>

				<div>
					<label className="block text-xs font-medium text-gray-600 mb-1">Учебный год</label>
					<select
						className="w-full px-3 py-2 border rounded-md bg-white"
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
					<label className="block text-xs font-medium text-gray-600 mb-1">Семестр</label>
					<select
						className="w-full px-3 py-2 border rounded-md bg-white"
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
					<label className="block text-xs font-medium text-gray-600 mb-1">Дата начала</label>
					<input
						type="date"
						className="w-full px-3 py-2 border rounded-md"
						value={props.form.startDate}
						onChange={(e) => props.setForm((s) => ({ ...s, startDate: e.target.value }))}
					/>
				</div>

				<div>
					<label className="block text-xs font-medium text-gray-600 mb-1">Дата окончания</label>
					<input
						type="date"
						className="w-full px-3 py-2 border rounded-md"
						value={props.form.endDate}
						onChange={(e) => props.setForm((s) => ({ ...s, endDate: e.target.value }))}
					/>
				</div>
			</div>

			<div className="mt-6">
				<label className="block text-xs font-medium text-gray-600 mb-1">Описание</label>
				<textarea
					className="w-full px-3 py-2 border rounded-md min-h-[120px]"
					value={props.form.description}
					onChange={(e) => props.setForm((s) => ({ ...s, description: e.target.value }))}
					placeholder="Описание (необязательно)"
				/>
			</div>
		</>
	)
}

