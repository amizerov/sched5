import Link from 'next/link'
import { notFound } from 'next/navigation'
import TimetableEditorClient from './TimetableEditor'
import { getTimetableById, listSeriesByTimetable } from '../actions'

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

	const series = await listSeriesByTimetable(idNum)

	return (
		<div className="min-h-screen bg-gray-50 p-4">
			<div className="max-w-5xl mx-auto">
				<div className="mb-4">
					<Link href="/schedule/timetable" className="text-gray-600 hover:text-gray-900 flex items-center mb-2">
						← К списку расписаний
					</Link>
				</div>

				<TimetableEditorClient timetable={timetable} series={series} />
			</div>
		</div>
	)
}

