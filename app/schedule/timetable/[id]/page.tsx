import Link from 'next/link'
import { notFound } from 'next/navigation'
import TimetableEditorClient from './TimetableEditor'
import { getTimetableById } from '../actions'

function AppHeader() {
	return (
		<header className="border-b border-[#e2e8f0] bg-white">
			<div className="mx-auto flex h-16 w-full max-w-[1120px] items-center justify-between px-4">
				<div className="flex min-w-0 items-center gap-7">
					<Link href="/schedule/timetable" className="flex min-w-0 items-center gap-3 rounded-md focus:outline-none focus:ring-2 focus:ring-[#3b82b6] focus:ring-offset-2">
						<img
							src="/images/logo/znak-NIVC-110x100.jpg"
							alt="Логотип НИВЦ МГУ"
							className="h-10 w-11 object-contain"
						/>
						<span className="hidden min-w-0 text-sm font-semibold leading-5 text-black sm:block">
							АИС &quot;Расписание&quot;
						</span>
					</Link>

					<nav className="flex items-center gap-1 text-sm font-medium">
						<Link
							href="/schedule/timetable"
							className="rounded-md px-3 py-2 text-[#475569] transition-colors hover:bg-[#f1f5f9] hover:text-[#020817] focus:outline-none focus:ring-2 focus:ring-[#3b82b6] focus:ring-offset-2"
						>
							Главная
						</Link>
						<Link
							href="/schedule/audiences"
							className="rounded-md px-3 py-2 text-[#475569] transition-colors hover:bg-[#f1f5f9] hover:text-[#020817] focus:outline-none focus:ring-2 focus:ring-[#3b82b6] focus:ring-offset-2"
						>
							Группы
						</Link>
						<Link
							href="/audfond"
							className="rounded-md px-3 py-2 text-[#475569] transition-colors hover:bg-[#f1f5f9] hover:text-[#020817] focus:outline-none focus:ring-2 focus:ring-[#3b82b6] focus:ring-offset-2"
						>
							Аудитории
						</Link>
						<Link
							href="/educplans"
							className="rounded-md px-3 py-2 text-[#475569] transition-colors hover:bg-[#f1f5f9] hover:text-[#020817] focus:outline-none focus:ring-2 focus:ring-[#3b82b6] focus:ring-offset-2"
						>
							Учебные планы
						</Link>
					</nav>
				</div>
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

