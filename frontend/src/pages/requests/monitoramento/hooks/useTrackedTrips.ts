import { useCallback, useEffect, useRef, useState } from 'react'
import type { AsyncState } from '@/hooks/useAsync'
import { ApiError } from '@/service/ApiError'
import type { TrackedTrip } from '../../types'
import { listTrackedTrips } from '../services/trackedTripService'

const REFRESH_INTERVAL_MS = 15_000

function keepUnchangedRoutes(trips: TrackedTrip[], previous: TrackedTrip[]) {
  const routes = new Map(previous.map((trip) => [trip.id, trip.routePoints]))
  return trips.map((trip) => {
    const points = trip.routePoints
    const previousPoints = routes.get(trip.id)
    // Mantém o enquadramento do mapa quando apenas a posição do motorista mudou.
    const sameRoute =
      points &&
      previousPoints &&
      points.length === previousPoints.length &&
      points.every(
        (point, index) =>
          point.lat === previousPoints[index]?.lat &&
          point.lng === previousPoints[index]?.lng,
      )
    return sameRoute ? { ...trip, routePoints: previousPoints } : trip
  })
}

export function useTrackedTrips() {
  const [result, setResult] = useState<
    AsyncState<TrackedTrip[]> & { refreshFailed?: boolean; checkedAt?: number }
  >({ status: 'loading' })
  const refreshRef = useRef<(() => void) | null>(null)
  const reload = useCallback(() => refreshRef.current?.(), [])

  useEffect(() => {
    let active = true
    let loading = false
    let timeout: number | undefined

    async function refresh() {
      if (loading) return
      if (!document.hidden) {
        loading = true
        try {
          const trips = await listTrackedTrips()
          const checkedAt = Date.now()
          if (active)
            setResult((previous) => ({
              status: 'success',
              checkedAt,
              data:
                previous.status === 'success'
                  ? keepUnchangedRoutes(trips, previous.data)
                  : trips,
            }))
        } catch (error) {
          const checkedAt = Date.now()
          if (active)
            setResult((previous) =>
              previous.status === 'success' &&
              !(error instanceof ApiError && [401, 403].includes(error.status))
                ? { ...previous, checkedAt, refreshFailed: true }
                : { status: 'error', error },
            )
        } finally {
          loading = false
        }
      }
      if (active) timeout = window.setTimeout(() => void refresh(), REFRESH_INTERVAL_MS)
    }

    function refreshNow() {
      window.clearTimeout(timeout)
      void refresh()
    }

    refreshRef.current = refreshNow
    document.addEventListener('visibilitychange', refreshNow)
    void refresh()
    return () => {
      active = false
      window.clearTimeout(timeout)
      document.removeEventListener('visibilitychange', refreshNow)
      refreshRef.current = null
    }
  }, [])

  return { ...result, reload }
}
