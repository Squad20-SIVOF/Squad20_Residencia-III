import { useEffect, useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import { currentUser, type SessionUser } from '@/service/authService'

/** Reads the authenticated user from the layout, with a fallback for standalone routes. */
export function useSessionUser() {
  const context = useOutletContext<SessionUser | { user?: SessionUser | null } | null>()
  const contextUser =
    context && 'permissoes' in context ? context : (context?.user ?? null)
  const [fallbackUser, setFallbackUser] = useState<SessionUser | null>(null)

  useEffect(() => {
    if (contextUser) return
    let active = true
    Promise.resolve(currentUser())
      .then((user) => {
        if (active && user) setFallbackUser(user)
      })
      .catch(() => {
        if (active) setFallbackUser(null)
      })
    return () => {
      active = false
    }
  }, [contextUser])

  return contextUser ?? fallbackUser
}
