import { useCallback } from 'react'
import { useAsync } from '@/hooks/useAsync'
import { getRequestTracking } from '../services/requestService'

/** Mantido para compatibilidade com consumidores que expõem o intervalo de atualização. */
export const TRACKING_POLL_MS = 3_000

/** Carrega o status real e o trajeto planejado da solicitação. */
export function useRequestTracking(id: string) {
  const loadTracking = useCallback(() => getRequestTracking(id), [id])
  const request = useAsync(loadTracking)
  const tracking = request.status === 'success' ? request.data : null
  return { request, tracking }
}
