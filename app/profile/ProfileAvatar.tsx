'use client'

import { ChangeEvent, useId, useRef } from 'react'
import { Camera } from 'lucide-react'

import { saveAvatarAction } from './actions'

type ProfileAvatarProps = {
  initials: string
  avatarSrc: string | null
}

export default function ProfileAvatar({ initials, avatarSrc }: ProfileAvatarProps) {
  const inputId = useId()
  const formRef = useRef<HTMLFormElement>(null)

  const handleAvatarChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    formRef.current?.requestSubmit()
  }

  return (
    <form ref={formRef} action={saveAvatarAction} className="flex flex-col items-center">
      <div className="relative">
        {avatarSrc ? (
          <img src={avatarSrc} alt="Аватар пользователя" className="h-24 w-24 rounded-full border-4 border-white object-cover shadow-[0_18px_34px_rgba(11,43,80,0.18)]" />
        ) : (
          <div className="flex h-24 w-24 items-center justify-center rounded-full border-4 border-white bg-gradient-to-br from-[#fee7bc] to-[#b87842] text-4xl font-extrabold text-white shadow-[0_18px_34px_rgba(11,43,80,0.18)]">
            {initials}
          </div>
        )}

        <label htmlFor={inputId} className="app-focus-ring absolute -bottom-1 -right-1 inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border-2 border-white bg-[#0b2b50] text-white shadow-md transition-colors hover:bg-[#061f3a]" title={avatarSrc ? 'Изменить аватар' : 'Добавить аватар'}>
          <Camera aria-hidden="true" size={17} />
        </label>
        <input id={inputId} name="avatar" type="file" accept="image/*" className="sr-only" onChange={handleAvatarChange} />
      </div>
    </form>
  )
}