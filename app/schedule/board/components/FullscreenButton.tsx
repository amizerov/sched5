'use client'

import { Maximize2, Minimize2 } from 'lucide-react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useEffect } from 'react'

export default function FullscreenButton({ presentation }: { presentation: boolean }) {
  const router = useRouter()
  const searchParams = useSearchParams()

  const navigate = (nextPresentation: boolean) => {
    const params = new URLSearchParams(searchParams.toString())
    if (nextPresentation) params.set('presentation', '1')
    else params.delete('presentation')
    router.replace(`/schedule/board${params.size ? `?${params.toString()}` : ''}`)
  }

  const handleClick = async () => {
    if (presentation) {
      if (document.fullscreenElement) await document.exitFullscreen().catch(() => undefined)
      navigate(false)
      return
    }

    navigate(true)
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen().catch(() => undefined)
    }
  }

  useEffect(() => {
    if (!presentation) return

    const handleFullscreenChange = () => {
      if (!document.fullscreenElement) navigate(false)
    }

    document.addEventListener('fullscreenchange', handleFullscreenChange)
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange)
    // searchParams changes together with the presentation route.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presentation])

  return (
    <button
      type="button"
      onClick={() => void handleClick()}
      className="app-focus-ring inline-flex h-9 items-center gap-2 rounded-md border border-[#b8c7d8] bg-white px-3 text-sm font-semibold text-[#174f7a] shadow-sm hover:bg-[#f3f8fc]"
    >
      {presentation ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
      {presentation ? 'Выйти' : 'На весь экран'}
    </button>
  )
}
