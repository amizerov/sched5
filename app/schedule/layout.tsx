import { SeriesContextProvider } from './SeriesContext'

export default function ScheduleLayout(props: { children: React.ReactNode }) {
	return <SeriesContextProvider>{props.children}</SeriesContextProvider>
}
