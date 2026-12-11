import { notFound } from 'next/navigation'
import SeriesEditor from '../components/seriesEditor'

function parseId(value: string): number {
  const parsed = Number.parseInt(value, 10)
  return Number.isFinite(parsed) ? parsed : NaN
}

export default async function EditSeriesPage({
  params,
  searchParams
}: {
  params: Promise<{ id: string }>
  searchParams?: Promise<{ view?: string; from?: string }>
}) {
  const { id } = await params
  const query = searchParams ? await searchParams : {}
  const seriesId = String(id ?? '').trim()
  const numericId = parseId(seriesId)

  if (!seriesId || !Number.isFinite(numericId) || numericId <= 0) {
    notFound()
  }

  const origin = query.from === 'board' || query.from === 'plan-flow' ? query.from : undefined
  return <SeriesEditor mode="edit" seriesId={seriesId} initialStep={query.view === 'list' ? 'list' : 'template'} origin={origin} />
}
