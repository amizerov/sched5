import { Suspense } from 'react'

import ScheduleWorkspaceTracker from '@/components/ScheduleWorkspaceTracker'
import { SeriesContextProvider } from './SeriesContext'

export default function ScheduleLayout(props: { children: React.ReactNode }) {
	return (
		<Suspense fallback={<div className="p-6 text-sm text-[#667a96]">Загрузка раздела расписания...</div>}>
			<SeriesContextProvider>
				<ScheduleWorkspaceTracker />
				{props.children}
			</SeriesContextProvider>
		</Suspense>
	)
}
