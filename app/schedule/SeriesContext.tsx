'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { Semestr } from '@/app/schedule/timetable/actions'
import {
	FACULTY_CHANGED_EVENT,
	loadFacultyFromSession,
	type FacultyChangedEventDetail,
	type SelectedFaculty
} from '@/lib/facultySession'
import type { PlanFlowSeriesContext } from '@/lib/plan-flow-types'
import {
	loadPersistedSeriesContext,
	savePersistedSeriesContext
} from '@/lib/series-context-storage'

export type SeriesContextState = {
	editorSessionKey: string | null
	source: 'subplan' | 'plan-flow'
	planFlow: PlanFlowSeriesContext | null
	faculty: SelectedFaculty | null
	academicYearStart: number | null
	semestr: Semestr | null
	kurs: number | null
	formEducId: number | null
	formEducName: string | null
	typeBusinessId: number | null
	typeBusinessName: string | null
	educationLevelId: number | null
	educationLevelName: string | null
	educPlanId: number | null
	educPlanName: string | null
	subPlanId: number | null
	subPlanName: string | null
	subPlanNumber: string | null
	studentCount: number | null
	subjectId: number | null
	subjectName: string | null
	lessonTypeId: number | null
	lessonTypeName: string | null
	compTermId: number | null
	hoursPerWeek: number | null
	weeksCount: number | null
	totalHours: number | null
	defaultPrepodId: number | null
	defaultPrepodName: string | null
	defaultPrepodLoadKey: string | null
	timetableId: number | null
	timetableName: string | null
}

const DEFAULT_STATE: SeriesContextState = {
	editorSessionKey: null,
	source: 'subplan',
	planFlow: null,
	faculty: null,
	academicYearStart: null,
	semestr: null,
	kurs: null,
	formEducId: null,
	formEducName: null,
	typeBusinessId: null,
	typeBusinessName: null,
	educationLevelId: null,
	educationLevelName: null,
	educPlanId: null,
	educPlanName: null,
	subPlanId: null,
	subPlanName: null,
	subPlanNumber: null,
	studentCount: null,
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
	timetableId: null,
	timetableName: null
}

export function createSeriesEditorSessionKey(): string {
	if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
		return crypto.randomUUID()
	}
	return `${Date.now()}-${Math.random().toString(36).slice(2)}`
}

function loadStoredState(): SeriesContextState | null {
	const data = loadPersistedSeriesContext()
	return data ? { ...DEFAULT_STATE, ...data } as SeriesContextState : null
}

type SeriesContextValue = {
	state: SeriesContextState
	isHydrated: boolean
	setState: (patch: Partial<SeriesContextState> | ((prev: SeriesContextState) => Partial<SeriesContextState>)) => void
	reset: () => void
}

const SeriesContext = createContext<SeriesContextValue | null>(null)

export function SeriesContextProvider(props: { children: React.ReactNode }) {
	const [state, setStateInternal] = useState<SeriesContextState>(() => {
		// SSR-safe init
		return DEFAULT_STATE
	})
	const [isHydrated, setIsHydrated] = useState(false)

	// Hydrate from sessionStorage and faculty session
	useEffect(() => {
		const stored = loadStoredState()
		const faculty = loadFacultyFromSession()

		setStateInternal((prev) => {
			const next: SeriesContextState = {
				...prev,
				...(stored ?? {}),
				faculty: stored?.faculty ?? faculty ?? prev.faculty
			}
			return next
		})
		setIsHydrated(true)
	}, [])

	useEffect(() => {
		const handleFacultyChanged = (event: Event) => {
			const detail = event instanceof CustomEvent
				? event.detail as FacultyChangedEventDetail | null
				: null
			if (!detail?.didChange) return

			setStateInternal({
				...DEFAULT_STATE,
				faculty: { id: detail.id, name: detail.name }
			})
		}

		window.addEventListener(FACULTY_CHANGED_EVENT, handleFacultyChanged)
		return () => window.removeEventListener(FACULTY_CHANGED_EVENT, handleFacultyChanged)
	}, [])

	// Persist to sessionStorage only after the initial hydration.
	useEffect(() => {
		if (!isHydrated) return
		savePersistedSeriesContext(state)
	}, [isHydrated, state])


	const setState = useCallback<SeriesContextValue['setState']>((patch) => {
		setStateInternal((prev) => {
			const nextPatch = typeof patch === 'function' ? patch(prev) : patch
			return { ...prev, ...nextPatch }
		})
	}, [])

	const reset = useCallback(() => setStateInternal(DEFAULT_STATE), [])

	const api = useMemo<SeriesContextValue>(() => ({ state, isHydrated, setState, reset }), [state, isHydrated, setState, reset])

	return <SeriesContext.Provider value={api}>{props.children}</SeriesContext.Provider>
}

export function useSeriesContext(): SeriesContextValue {
	const ctx = useContext(SeriesContext)
	if (!ctx) throw new Error('useSeriesContext must be used within SeriesContextProvider')
	return ctx
}
