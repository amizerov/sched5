export type TeacherHairstyle = 'male' | 'female'

export function TeacherIcon({
  size = 18,
  hairstyle = 'male'
}: {
  size?: number
  hairstyle?: TeacherHairstyle
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="8" cy="6.2" r="3.6" fill="currentColor" opacity="0.28" />
      {hairstyle === 'female' ? (
        <>
          <path d="M3.9 6.4C3.6 4.8 4.2 3.4 5.4 2.6C6.7 1.7 9.1 1.6 10.6 2.7C11.8 3.6 12.4 5 12.1 6.5C10.8 6 9.8 5.2 9 4.2C7.8 5.4 6.1 6.1 3.9 6.4Z" fill="currentColor" />
          <path d="M11 4.4C13.1 4.5 14.3 6 14 7.7C13.8 9.1 12.5 10.2 11.2 9.5C12.2 8.4 12.1 6.6 11 4.4Z" fill="currentColor" />
        </>
      ) : (
        <path d="M3.2 3.5L10.7 1.2L11.1 2.1L12.6 1.7L12.4 5.1C11.5 5.4 10.4 5.1 9.4 4.3C7.8 5.2 5.8 5.8 3.5 5.8L3.2 3.5Z" fill="currentColor" />
      )}
      <path d="M2.5 19.5V15.5C2.5 12.5 4.7 10.6 7.8 10.6C9.1 10.6 10.2 11 11 11.8V19.5H2.5Z" fill="currentColor" />
      <path d="M10.6 12.6L14.1 15.4L16.6 10.7" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M16.9 10.4L21.3 7.2" stroke="currentColor" strokeWidth="1.15" strokeLinecap="round" />
    </svg>
  )
}

export function TeacherAvatar({
  avatarSize = 24,
  iconSize = 18,
  hairstyle = 'male'
}: {
  avatarSize?: number
  iconSize?: number
  hairstyle?: TeacherHairstyle
}) {
  return (
    <span className="max-teacher-avatar" style={{ width: avatarSize, height: avatarSize }}>
      <TeacherIcon size={iconSize} hairstyle={hairstyle} />
    </span>
  )
}
