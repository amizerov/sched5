'use client'

import { useCallback, useEffect, useRef } from 'react'

type HelpHtmlFrameProps = {
  slug: string
  title: string
  onEscape?: () => void
}

export default function HelpHtmlFrame({ slug, title, onEscape }: HelpHtmlFrameProps) {
  const iframeRef = useRef<HTMLIFrameElement>(null)
  const attachedWindowRef = useRef<Window | null>(null)
  const onEscapeRef = useRef(onEscape)

  useEffect(() => {
    onEscapeRef.current = onEscape
  }, [onEscape])

  const handleFrameKeyDown = useCallback((event: KeyboardEvent) => {
    if (event.key === 'Escape') onEscapeRef.current?.()
  }, [])

  const detachFrameListener = useCallback(() => {
    attachedWindowRef.current?.removeEventListener('keydown', handleFrameKeyDown)
    attachedWindowRef.current = null
  }, [handleFrameKeyDown])

  const attachFrameListener = useCallback(() => {
    detachFrameListener()
    const frameWindow = iframeRef.current?.contentWindow ?? null
    if (!frameWindow) return
    frameWindow.addEventListener('keydown', handleFrameKeyDown)
    attachedWindowRef.current = frameWindow
  }, [detachFrameListener, handleFrameKeyDown])

  useEffect(() => {
    attachFrameListener()
    return detachFrameListener
  }, [attachFrameListener, detachFrameListener])

  return (
    <div className="min-h-0 flex-1 bg-[#f8fafc]">
      <iframe
        ref={iframeRef}
        src={`/api/help/${slug}`}
        title={title}
        onLoad={attachFrameListener}
        className="h-full w-full border-0 bg-white"
        sandbox="allow-scripts allow-same-origin allow-top-navigation-by-user-activation"
        allow="clipboard-write"
      />
    </div>
  )
}
