'use client'

import { createContext, useContext, useState, type ReactNode } from 'react'
import InfoCloud from '@/components/InfoCloud'

const RoomCapacityWarningContext = createContext<(
  outcome: string, warnings: string[] | undefined
) => void>(() => {})

export function useRoomCapacityWarning() {
  return useContext(RoomCapacityWarningContext)
}

export default function RoomCapacityWarningProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState('')

  const showWarning = (outcome: string, warnings: string[] | undefined) => {
    setMessage(warnings?.length ? [outcome, 'Недостаточно мест', ...warnings].join('\n') : '')
  }

  return (
    <RoomCapacityWarningContext.Provider value={showWarning}>
      {children}
      <InfoCloud
        isVisible={Boolean(message)}
        message={message}
        type="warning"
        autoClose={false}
        onClose={() => setMessage('')}
      />
    </RoomCapacityWarningContext.Provider>
  )
}
