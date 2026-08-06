'use client'

import Script from 'next/script'
import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { getMaxBridge, type MaxBridgeAdapter } from '@/lib/max/bridge'

const MaxBridgeContext = createContext<MaxBridgeAdapter | null>(null)

export function MaxBridgeProvider({ children }: { children: React.ReactNode }) {
  const [bridge, setBridge] = useState<MaxBridgeAdapter | null>(null)
  const syncBridge = useCallback(() => setBridge(getMaxBridge()), [])

  useEffect(syncBridge, [syncBridge])

  return (
    <MaxBridgeContext.Provider value={bridge}>
      <Script
        id="max-web-app-bridge"
        src="https://st.max.ru/js/max-web-app.js"
        strategy="afterInteractive"
        onReady={syncBridge}
      />
      {children}
    </MaxBridgeContext.Provider>
  )
}

export function useMaxBridge(): MaxBridgeAdapter | null {
  return useContext(MaxBridgeContext)
}
