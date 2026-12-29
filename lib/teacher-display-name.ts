export function compactTeacherName(fullName: string): string {
  const name = fullName.trim().replace(/\s+/g, ' ')
  const leadingInitials = name.match(/^((?:\p{L}\.\s*){1,2})(.+)$/u)
  const [surname, ...parts] = (leadingInitials?.[2] ?? name).split(' ')
  const displaySurname = surname === surname.toLocaleUpperCase('ru')
    ? surname.toLocaleLowerCase('ru').replace(/(^|[-'’])\p{L}/gu, (value) => value.toLocaleUpperCase('ru'))
    : surname
  const initials = leadingInitials
    ? leadingInitials[1].replace(/\s+/g, '').toLocaleUpperCase('ru')
    : parts.flatMap((part) => part.match(/\p{L}(?=\.)/gu) ?? (part[0] ? [part[0]] : []))
        .map((initial) => `${initial.toLocaleUpperCase('ru')}.`).join('')

  return initials ? `${displaySurname} ${initials}` : displaySurname
}
