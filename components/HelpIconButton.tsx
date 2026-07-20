'use client'

import { CircleHelp } from 'lucide-react'

export default function HelpIconButton({ onClick, title }: { onClick: () => void; title: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-haspopup="dialog"
      aria-label={title}
      title={title}
      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[#bfd8eb] bg-white text-[#2f6f9f] shadow-sm transition-colors hover:bg-[#eef7fd] focus:outline-none focus:ring-2 focus:ring-[#3b82b6] focus:ring-offset-2"
    >
      <CircleHelp className="h-[18px] w-[18px]" aria-hidden="true" />
    </button>
  )
}
