'use client'

import { useEffect, useState, type CSSProperties, type MouseEvent as ReactMouseEvent, type RefObject } from 'react'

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
  startMaximized?: boolean
  fitContentRef?: RefObject<HTMLElement | null>
}

const VIEWPORT_MARGIN = 8
const MIN_CONTENT_WINDOW_HEIGHT = 160

function isInteractiveTarget(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && Boolean(target.closest('button,input,select,textarea,a,[data-no-window-drag]'))
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

function clampWindowToViewport(state: WindowState): WindowState {
  if (typeof window === 'undefined') return state

  const maxWidth = Math.max(1, window.innerWidth - VIEWPORT_MARGIN * 2)
  const maxHeight = Math.max(1, window.innerHeight - VIEWPORT_MARGIN * 2)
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

function positiveSize(value: number, fallback: number): number {
  return Number.isFinite(value) && value > 0 ? value : fallback
}

function centeredMinimumWindowState(minWidth: number, minHeight: number): WindowState {
  const safeMinWidth = positiveSize(minWidth, 320)
  const safeMinHeight = positiveSize(minHeight, 240)
  if (typeof window === 'undefined') {
    return { x: VIEWPORT_MARGIN, y: VIEWPORT_MARGIN, width: safeMinWidth, height: safeMinHeight }
  }

  const width = Math.min(safeMinWidth, Math.max(1, window.innerWidth - VIEWPORT_MARGIN * 2))
  const height = Math.min(safeMinHeight, Math.max(1, window.innerHeight - VIEWPORT_MARGIN * 2))
  return {
    x: Math.max(VIEWPORT_MARGIN, Math.round((window.innerWidth - width) / 2)),
    y: Math.max(VIEWPORT_MARGIN, Math.round((window.innerHeight - height) / 2)),
    width,
    height
  }
}

function maximizedWindowState(): WindowState {
  if (typeof window === 'undefined') {
    return { x: VIEWPORT_MARGIN, y: VIEWPORT_MARGIN, width: 1024, height: 720 }
  }

  return {
    x: VIEWPORT_MARGIN,
    y: VIEWPORT_MARGIN,
    width: Math.max(320, window.innerWidth - VIEWPORT_MARGIN * 2),
    height: Math.max(240, window.innerHeight - VIEWPORT_MARGIN * 2)
  }
}

function normalizeSavedWindowState(value: Partial<WindowState>, minWidth: number, minHeight: number): WindowState {
  const centered = centeredMinimumWindowState(minWidth, minHeight)
  return clampWindowToViewport({
    x: Number.isFinite(value.x) ? Number(value.x) : centered.x,
    y: Number.isFinite(value.y) ? Number(value.y) : centered.y,
    width: Math.max(centered.width, positiveSize(Number(value.width), centered.width)),
    height: Math.max(centered.height, positiveSize(Number(value.height), centered.height))
  })
}

export function useWindowChrome({ defaultState, minWidth, minHeight, storageKey, startMaximized = false, fitContentRef }: UseWindowChromeOptions) {
  const minimumHeight = fitContentRef ? Math.min(minHeight, MIN_CONTENT_WINDOW_HEIGHT) : minHeight
  const [windowState, setWindowState] = useState<WindowState>(() => ({
    x: defaultState.x,
    y: defaultState.y,
    width: positiveSize(minWidth, defaultState.width),
    height: positiveSize(minHeight, defaultState.height)
  }))
  const [isDragging, setIsDragging] = useState(false)
  const [resizeEdge, setResizeEdge] = useState<ResizeEdge | null>(null)
  const [dragStart, setDragStart] = useState({ x: 0, y: 0, state: defaultState })
  const [resizeStart, setResizeStart] = useState({ x: 0, y: 0, state: defaultState })
  const [isInitialized, setIsInitialized] = useState(false)
  const [isCustomized, setIsCustomized] = useState(false)

  useEffect(() => {
    const centeredMinimum = centeredMinimumWindowState(minWidth, minHeight)
    const initialState = startMaximized ? maximizedWindowState() : centeredMinimum
    let restoredState: WindowState | null = null
    try {
      const saved = storageKey ? window.localStorage.getItem(storageKey) : null
      if (saved) {
        const value: Partial<WindowState> & { customized?: boolean } = JSON.parse(saved)
        const matchesOldDefault = value.width === initialState.width && value.height === initialState.height
          && value.x === initialState.x && value.y === initialState.y
        if (!fitContentRef || value.customized || !matchesOldDefault) {
          restoredState = normalizeSavedWindowState(value, minWidth, minimumHeight)
        }
      }
    } catch {
      // The dialog must remain usable even when browser storage is unavailable.
    }
    setWindowState(restoredState ?? initialState)
    setIsCustomized(restoredState != null)
    setIsInitialized(true)
  }, [defaultState.x, defaultState.y, defaultState.width, defaultState.height, fitContentRef, minHeight, minimumHeight, minWidth, startMaximized, storageKey])

  useEffect(() => {
    if (!storageKey || !isInitialized || !isCustomized || isDragging || resizeEdge) return
    try {
      window.localStorage.setItem(storageKey, JSON.stringify({ ...windowState, customized: true }))
    } catch {
      // The dialog must remain usable even when browser storage is unavailable.
    }
  }, [isCustomized, isDragging, isInitialized, resizeEdge, storageKey, windowState])

  const getRenderedState = (): WindowState => {
    const bounds = fitContentRef?.current?.getBoundingClientRect()
    return bounds ? { x: bounds.left, y: bounds.top, width: bounds.width, height: bounds.height } : windowState
  }

  const handleHeaderMouseDown = (event: ReactMouseEvent<HTMLElement>) => {
    if (isInteractiveTarget(event.target)) return

    event.preventDefault()
    setIsDragging(true)
    setDragStart({
      x: event.clientX,
      y: event.clientY,
      state: getRenderedState()
    })
  }

  const handleResizeMouseDown = (edge: ResizeEdge, event: ReactMouseEvent<HTMLElement>) => {
    event.preventDefault()
    event.stopPropagation()
    setResizeEdge(edge)
    setResizeStart({
      x: event.clientX,
      y: event.clientY,
      state: getRenderedState()
    })
  }

  useEffect(() => {
    if (!isDragging && !resizeEdge) return

    let hasMoved = false
    const handleMouseMove = (event: MouseEvent) => {
      if (isDragging) {
        const deltaX = event.clientX - dragStart.x
        const deltaY = event.clientY - dragStart.y
        if (!deltaX && !deltaY && !hasMoved) return
        hasMoved = true
        setIsCustomized(true)
        setWindowState(clampWindowToViewport({
          ...dragStart.state,
          x: dragStart.state.x + deltaX,
          y: dragStart.state.y + deltaY
        }))
        return
      }

      if (!resizeEdge) return

      const deltaX = event.clientX - resizeStart.x
      const deltaY = event.clientY - resizeStart.y
      if (!deltaX && !deltaY && !hasMoved) return
      hasMoved = true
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
      if (nextHeight < minimumHeight) {
        if (resizeEdge.includes('top')) nextY -= minimumHeight - nextHeight
        nextHeight = minimumHeight
      }

      setIsCustomized(true)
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
  }, [dragStart, isDragging, minimumHeight, minWidth, resizeEdge, resizeStart])

  const fitContent = Boolean(fitContentRef && !isCustomized && !startMaximized)
  const windowStyle: CSSProperties = {
    position: 'absolute',
    left: fitContent ? '50%' : `clamp(${VIEWPORT_MARGIN}px, ${windowState.x}px, calc(100vw - ${windowState.width + VIEWPORT_MARGIN}px))`,
    top: fitContent ? '50%' : `clamp(${VIEWPORT_MARGIN}px, ${windowState.y}px, calc(100dvh - ${windowState.height + VIEWPORT_MARGIN}px))`,
    transform: fitContent ? 'translate(-50%, -50%)' : undefined,
    width: fitContent ? minWidth : windowState.width,
    height: fitContent ? 'auto' : windowState.height,
    maxWidth: `calc(100vw - ${VIEWPORT_MARGIN * 2}px)`,
    maxHeight: `calc(100dvh - ${VIEWPORT_MARGIN * 2}px)`,
    visibility: isInitialized ? 'visible' : 'hidden'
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

export const oneCPrimaryButtonClassName =
  'inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-md border border-[#b58a00] bg-[#f0c419] px-5 text-sm font-semibold text-[#2b2410] shadow-sm transition-colors hover:bg-[#e5b914] focus:outline-none focus:ring-2 focus:ring-[#d8a600]/35 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50'

export const oneCSecondaryButtonClassName =
  'inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-md border border-[#aeb8c4] bg-white px-4 text-sm font-semibold text-[#334155] shadow-sm transition-colors hover:bg-[#f8fafc] focus:outline-none focus:ring-2 focus:ring-[#94a3b8]/30 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50'
