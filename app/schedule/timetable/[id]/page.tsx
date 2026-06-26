import Link from 'next/link'
import { notFound } from 'next/navigation'
import TimetableEditorClient from './TimetableEditor'
import { getTimetableById } from '../actions'
import AppHeader from '@/components/AppHeader'

function AppFooter() {
	return (
		<footer className="mx-auto w-full max-w-[1120px] px-4 py-6 text-center text-xs leading-5 text-[#64748b]">
			© 2025 НИВЦ МГУ имени М.В.Ломоносова
		</footer>
	)
}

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

	return (
		<div className="flex min-h-screen flex-col bg-white text-[#020817]">
			<AppHeader />
			<main className="mx-auto w-full max-w-[1120px] flex-1 px-4 pb-8">
				<TimetableEditorClient timetable={timetable} />
			</main>
			<AppFooter />
		</div>
	)
}

