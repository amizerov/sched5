type TeacherSex = {
  sexId?: number | null
  sexName?: string | null
  sexShort?: string | null
}

const avatarSources = {
  male: '/max/teacher-male.svg',
  female: '/max/teacher-female.svg',
  neutral: '/max/teacher-neutral.svg'
} as const

function normalizeSexValue(value: string | null | undefined): string {
  return String(value ?? '').trim().toLocaleLowerCase('ru').replace(/\.$/, '')
}

export function resolveTeacherAvatarSource(sex: TeacherSex): string {
  const name = normalizeSexValue(sex.sexName)
  const short = normalizeSexValue(sex.sexShort)

  if (name.startsWith('муж') || name === 'male' || short === 'м') return avatarSources.male
  if (name.startsWith('жен') || name === 'female' || short === 'ж') return avatarSources.female
  return avatarSources.neutral
}

export function TeacherAvatar({
  sexId = null,
  sexName = null,
  sexShort = null,
  size = 24
}: TeacherSex & { size?: number }) {
  return (
    <span className="max-teacher-avatar" style={{ width: size, height: size }}>
      <img
        src={resolveTeacherAvatarSource({ sexId, sexName, sexShort })}
        width={size}
        height={size}
        alt=""
        aria-hidden="true"
      />
    </span>
  )
}
