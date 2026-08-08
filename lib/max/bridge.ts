export type MaxPlatform = 'ios' | 'android' | 'desktop' | 'web' | string

type MaxBackButton = {
  isVisible: boolean
  show(): void
  hide(): void
  onClick(callback: () => void): void
  offClick(callback: () => void): void
}

type MaxHapticFeedback = {
  selectionChanged(disableVibrationFallback?: boolean): void
}

export type MaxWebApp = {
  initData: string
  platform: MaxPlatform
  version: string
  deviceName?: string
  BackButton?: MaxBackButton
  HapticFeedback?: MaxHapticFeedback
  getViewportSize?(): Promise<{ height: string; width: string }>
  requestContact?(): Promise<{ phone: string; authDate?: string; hash?: string }>
}

export type MaxBridgeAdapter = {
  readonly available: true
  readonly platform: MaxPlatform
  readonly version: string
  getInitData(): string
  requestContact(): Promise<{ phone: string; authDate?: string; hash?: string }>
  notifySelectionChanged(): void
}

type WindowWithMaxBridge = Window & typeof globalThis & {
  WebApp?: MaxWebApp
}

/**
 * Returns the narrow MAX API used by sched5. The function is intentionally
 * safe during SSR and never trusts initDataUnsafe for identification.
 */
export function getMaxBridge(): MaxBridgeAdapter | null {
  if (typeof window === 'undefined') return null

  const webApp = (window as WindowWithMaxBridge).WebApp
  if (!webApp) return null

  return {
    available: true,
    platform: webApp.platform,
    version: webApp.version,
    getInitData: () => webApp.initData,
    requestContact: async () => {
      if (!webApp.requestContact) throw new Error('Текущая версия MAX не поддерживает передачу контакта.')
      return await webApp.requestContact()
    },
    notifySelectionChanged: () => webApp.HapticFeedback?.selectionChanged()
  }
}
