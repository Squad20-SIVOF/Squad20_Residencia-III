import { useState } from 'react'

function readNotificationIds(storageKey: string | undefined): ReadonlySet<string> {
  if (!storageKey) return new Set()
  try {
    const stored: unknown = JSON.parse(sessionStorage.getItem(storageKey) ?? '[]')
    return new Set(
      Array.isArray(stored)
        ? stored.filter((value): value is string => typeof value === 'string')
        : [],
    )
  } catch {
    return new Set()
  }
}

export function useReadNotifications(storageKey: string | undefined) {
  const [local, setLocal] = useState<{ key: string; ids: ReadonlySet<string> }>()
  const readIds =
    local && local.key === storageKey ? local.ids : readNotificationIds(storageKey)

  function markAsRead(ids: string[]) {
    if (!storageKey) return
    const next = new Set([...readIds, ...ids])
    setLocal({ key: storageKey, ids: next })
    try {
      sessionStorage.setItem(storageKey, JSON.stringify([...next]))
    } catch {
      // O estado da leitura continua disponível na aplicação.
    }
  }

  return { readIds, markAsRead }
}
