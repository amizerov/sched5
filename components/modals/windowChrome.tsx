'use client'

import { useEffect, useState, type CSSProperties, type MouseEvent as ReactMouseEvent } from 'react'

export type WindowState = {
  x: number
  y: number
  width: number
  height: number
}

type ResizeEdge = 'top' | 'right' | 'bottom' | 'left' | 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right'

type UseWindowChromeOptions = {
  defaultState: WindowState
  minWidth: number
  minHeight: number
  storageKey?: string
}

const VIEWPORT_MARGIN = 8

function isInteractiveTarget(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && Boolean(target.closest('button,input,select,textarea,a,[data-no-window-drag]'))
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

function clampWindowToViewport(state: WindowState): WindowState {
  if (typeof window === 'undefined') return state

  const maxWidth = Math.max(320, window.innerWidth - VIEWPORT_MARGIN * 2)
  const maxHeight = Math.max(240, window.innerHeight - VIEWPORT_MARGIN * 2)
  const width = Math.min(state.width, maxWidth)
  const height = Math.min(state.height, maxHeight)

  return {
    ...state,
    width,
    height,
    x: clamp(state.x, VIEWPORT_MARGIN, Math.max(VIEWPORT_MARGIN, window.innerWidth - width - VIEWPORT_MARGIN)),
    y: clamp(state.y, VIEWPORT_MARGIN, Math.max(VIEWPORT_MARGIN, window.innerHeight - height - VIEWPORT_MARGIN))
  }
}

export function useWindowChrome({ defaultState, minWidth, minHeight, storageKey }: UseWindowChromeOptions) {
  const [windowState, setWindowState] = useState<WindowState>(defaultState)
  const [isDragging, setIsDragging] = useState(false)
  const [resizeEdge, setResizeEdge] = useState<ResizeEdge | null>(null)
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 })
  const [resizeStart, setResizeStart] = useState({ x: 0, y: 0, state: defaultState })
  const [isInitialized, setIsInitialized] = useState(false)

  useEffect(() => {
    if (!storageKey) {
      setWindowState(clampWindowToViewport(defaultState))
      setIsInitialized(true)
      return
    }

    const saved = localStorage.getItem(storageKey)
    if (saved) {
      try {
        setWindowState(clampWindowToViewport({ ...defaultState, ...JSON.parse(saved) }))
      } catch {
        setWindowState(clampWindowToViewport(defaultState))
      }
    } else {
      setWindowState(clampWindowToViewport(defaultState))
    }
    setIsInitialized(true)
  }, [defaultState.x, defaultState.y, defaultState.width, defaultState.height, storageKey])

  useEffect(() => {
    if (!storageKey || !isInitialized) return

    const timeoutId = window.setTimeout(() => {
      localStorage.setItem(storageKey, JSON.stringify(windowState))
    }, 100)

    return () => window.clearTimeout(timeoutId)
  }, [isInitialized, storageKey, windowState])

  const handleHeaderMouseDown = (event: ReactMouseEvent<HTMLElement>) => {
    if (isInteractiveTarget(event.target)) return

    event.preventDefault()
    setIsDragging(true)
    setDragStart({
      x: event.clientX - windowState.x,
      y: event.clientY - windowState.y
    })
  }

  const handleResizeMouseDown = (edge: ResizeEdge, event: ReactMouseEvent<HTMLElement>) => {
    event.preventDefault()
    event.stopPropagation()
    setResizeEdge(edge)
    setResizeStart({
      x: event.clientX,
      y: event.clientY,
      state: windowState
    })
  }

  useEffect(() => {
    if (!isDragging && !resizeEdge) return

    const handleMouseMove = (event: MouseEvent) => {
      if (isDragging) {
        setWindowState((current) => clampWindowToViewport({
          ...current,
          x: event.clientX - dragStart.x,
          y: event.clientY - dragStart.y
        }))
        return
      }

      if (!resizeEdge) return

      const deltaX = event.clientX - resizeStart.x
      const deltaY = event.clientY - resizeStart.y
      const start = resizeStart.state
      let nextX = start.x
      let nextY = start.y
      let nextWidth = start.width
      let nextHeight = start.height

      if (resizeEdge.includes('right')) nextWidth = start.width + deltaX
      if (resizeEdge.includes('bottom')) nextHeight = start.height + deltaY
      if (resizeEdge.includes('left')) {
        nextX = start.x + deltaX
        nextWidth = start.width - deltaX
      }
      if (resizeEdge.includes('top')) {
        nextY = start.y + deltaY
        nextHeight = start.height - deltaY
      }

      if (nextWidth < minWidth) {
        if (resizeEdge.includes('left')) nextX -= minWidth - nextWidth
        nextWidth = minWidth
      }
      if (nextHeight < minHeight) {
        if (resizeEdge.includes('top')) nextY -= minHeight - nextHeight
        nextHeight = minHeight
      }

      setWindowState(clampWindowToViewport({
        x: nextX,
        y: nextY,
        width: nextWidth,
        height: nextHeight
      }))
    }

    const handleMouseUp = () => {
      setIsDragging(false)
      setResizeEdge(null)
    }

    document.addEventListener('mousemove', handleMouseMove)
    document.addEventListener('mouseup', handleMouseUp)

    return () => {
      document.removeEventListener('mousemove', handleMouseMove)
      document.removeEventListener('mouseup', handleMouseUp)
    }
  }, [dragStart, isDragging, minHeight, minWidth, resizeEdge, resizeStart])

  const windowStyle: CSSProperties = {
    position: 'absolute',
    left: windowState.x,
    top: windowState.y,
    width: windowState.width,
    height: windowState.height,
    minWidth,
    minHeight
  }

  return {
    windowState,
    windowStyle,
    handleHeaderMouseDown,
    handleResizeMouseDown
  }
}

export function ResizeHandles({ onResizeMouseDown }: { onResizeMouseDown: (edge: ResizeEdge, event: ReactMouseEvent<HTMLElement>) => void }) {
  const handles: Array<{ edge: ResizeEdge; className: string }> = [
    { edge: 'top', className: 'left-3 right-3 -top-1 h-2 cursor-n-resize' },
    { edge: 'right', className: '-right-1 bottom-3 top-3 w-2 cursor-e-resize' },
    { edge: 'bottom', className: 'bottom-[-5px] left-3 right-3 h-2 cursor-s-resize' },
    { edge: 'left', className: '-left-1 bottom-3 top-3 w-2 cursor-w-resize' },
    { edge: 'top-left', className: '-left-1 -top-1 h-3 w-3 cursor-nw-resize' },
    { edge: 'top-right', className: '-right-1 -top-1 h-3 w-3 cursor-ne-resize' },
    { edge: 'bottom-left', className: 'bottom-[-5px] -left-1 h-3 w-3 cursor-sw-resize' },
    { edge: 'bottom-right', className: 'bottom-[-5px] right-[-5px] h-4 w-4 cursor-se-resize' }
  ]

  return (
    <>
      {handles.map((handle) => (
        <div
          key={handle.edge}
          className={`absolute z-30 ${handle.className}`}
          onMouseDown={(event) => onResizeMouseDown(handle.edge, event)}
          aria-hidden="true"
        />
      ))}
      <div className="pointer-events-none absolute bottom-1 right-1 h-2 w-2 border-b border-r border-[#9aa6b2]" />
    </>
  )
}

export const oneCWindowClassName =
  'rounded-sm border border-[#aeb8c4] bg-white shadow-[0_18px_46px_rgba(15,23,42,0.28)]'

export const oneCHeaderClassName =
  'select-none border-b border-[#cbd5e1] bg-[#f8f5e7] px-4 py-2.5'

export const oneCFooterClassName =
  'border-t border-[#d6dbe2] bg-[#f8f5e7]'

export const oneCPanelClassName =
  'border border-[#d6dbe2] bg-[#fffdf2]'

export const oneCSelectedRowClassName =
  'bg-[#fff3bd]'
