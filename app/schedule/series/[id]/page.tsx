import { notFound } from 'next/navigation'
import SeriesEditor from '../components/seriesEditor'

function parseId(value: string): number {
  const parsed = Number.parseInt(value, 10)
  return Number.isFinite(parsed) ? parsed : NaN
}

export default async function EditSeriesPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const seriesId = String(id ?? '').trim()
  const numericId = parseId(seriesId)

  if (!seriesId || !Number.isFinite(numericId) || numericId <= 0) {
    notFound()
  }

  return <SeriesEditor mode="edit" seriesId={seriesId} />
}
