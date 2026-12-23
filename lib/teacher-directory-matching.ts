export function teacherNameWords(name: string): string[] {
  return name.normalize('NFKC').toLowerCase().replaceAll('ё', 'е').match(/[\p{L}\p{M}]+/gu) ?? []
}

export function teacherDirectoryNameKey(name: string): string {
  return teacherNameWords(name).sort().join(' ')
}

function isWithinOneEdit(left: string, right: string): boolean {
  if (Math.abs(left.length - right.length) > 1) return false
  const [shorter, longer] = left.length <= right.length ? [left, right] : [right, left]
  let index = 0
  while (index < shorter.length && shorter[index] === longer[index]) index++

  if (shorter.length < longer.length) {
    return shorter.slice(index) === longer.slice(index + 1)
  }

  // Замена одного символа или перестановка двух соседних.
  return shorter.slice(index + 1) === longer.slice(index + 1)
    || (shorter[index] === longer[index + 1]
      && shorter[index + 1] === longer[index]
      && shorter.slice(index + 2) === longer.slice(index + 2))
}

export function teacherNameMatch(query: string[], name: string[]): number | null {
  if (query.length > name.length) return null

  const remaining = [...name]
  const unmatched = query.filter((word) => {
    const index = remaining.indexOf(word)
    if (index < 0) return true
    remaining.splice(index, 1)
    return false
  })

  let score = remaining.length
  for (const word of unmatched.sort((a, b) => b.length - a.length)) {
    const prefix = remaining.findIndex((part) => part.startsWith(word))
    if (prefix >= 0) {
      remaining.splice(prefix, 1)
      score += 4
      continue
    }

    if (word.length < 4) return null
    const fuzzy = remaining.findIndex((part) => isWithinOneEdit(word, part))
    if (fuzzy < 0) return null
    remaining.splice(fuzzy, 1)
    score += 12
  }
  return score
}
