export const HEADER_PROFILE_CACHE_UPDATED_EVENT = 'sched5:header-profile-cache-updated'

const HEADER_PROFILE_CACHE_KEY = 'sched5.headerProfile.v1'

export interface CachedHeaderProfile {
  authenticated: true
  login: string
  displayName: string
  roleLabel: string
  avatarSrc: string | null
  sectionPermissions: string[]
  canSelectAnyFaculty: boolean
}

function isCachedHeaderProfile(value: unknown): value is CachedHeaderProfile {
  if (!value || typeof value !== 'object') return false

  const profile = value as Partial<CachedHeaderProfile>
  return profile.authenticated === true
    && typeof profile.login === 'string'
    && profile.login.length > 0
    && typeof profile.displayName === 'string'
    && typeof profile.roleLabel === 'string'
    && (profile.avatarSrc == null || typeof profile.avatarSrc === 'string')
    && Array.isArray(profile.sectionPermissions)
    && profile.sectionPermissions.every((permission) => typeof permission === 'string')
    && typeof profile.canSelectAnyFaculty === 'boolean'
}

export function loadHeaderProfileCache(): CachedHeaderProfile | null {
  if (typeof window === 'undefined') return null

  try {
    const rawValue = window.sessionStorage.getItem(HEADER_PROFILE_CACHE_KEY)
    if (!rawValue) return null

    const parsed = JSON.parse(rawValue) as unknown
    if (isCachedHeaderProfile(parsed)) return parsed

    window.sessionStorage.removeItem(HEADER_PROFILE_CACHE_KEY)
    return null
  } catch {
    return null
  }
}

export function saveHeaderProfileCache(profile: CachedHeaderProfile): void {
  if (typeof window === 'undefined') return

  try {
    window.sessionStorage.setItem(HEADER_PROFILE_CACHE_KEY, JSON.stringify(profile))
  } catch {
    // The avatar can be a large data URL. The header still works without persistence.
  }

  window.dispatchEvent(new CustomEvent<CachedHeaderProfile>(
    HEADER_PROFILE_CACHE_UPDATED_EVENT,
    { detail: profile }
  ))
}

export function clearHeaderProfileCache(): void {
  if (typeof window === 'undefined') return

  try {
    window.sessionStorage.removeItem(HEADER_PROFILE_CACHE_KEY)
  } catch {
    // Ignore unavailable storage during logout.
  }

  window.dispatchEvent(new Event(HEADER_PROFILE_CACHE_UPDATED_EVENT))
}
