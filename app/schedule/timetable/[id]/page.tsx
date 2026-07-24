import { notFound, redirect } from 'next/navigation'
import TimetableEditorClient from './TimetableEditor'
import { getTimetableById } from '../actions'
import AppShell from '@/components/AppShell'

function parseId(value: string): number {
	const n = Number.parseInt(value, 10)
	return Number.isFinite(n) ? n : NaN
}

export default async function TimetableEditorPage({ params }: { params: Promise<{ id: string }> }) {
	const { id } = await params
	const idNum = parseId(id)
	if (!Number.isFinite(idNum) || idNum <= 0) notFound()

	const timetable = await getTimetableById(idNum)
	if (!timetable) notFound()
	if (!timetable.isWorking) redirect('/schedule/timetable')

	return (
		<AppShell mainClassName="px-4 pb-8">
				<TimetableEditorClient timetable={timetable} />
		</AppShell>
	)
}

