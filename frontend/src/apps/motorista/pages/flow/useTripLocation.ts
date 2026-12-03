import { useEffect, useState } from 'react'
import { ApiError } from '@/service/ApiError'
import { sendTripLocation } from '../../services/driverAppService'
import type { GeoPoint } from '@/pages/requests/utils/routeGeometry'

const SEND_INTERVAL_MS = 15_000
const MAX_SAMPLE_AGE_MS = 60_000

export function useTripLocation(tripId: string | undefined) {
  const [sharedTripId, setSharedTripId] = useState<string | null>(null)
  const [feedback, setFeedback] = useState('Localização não compartilhada.')
  const [error, setError] = useState('')
  const [position, setPosition] = useState<GeoPoint | null>(null)
  const sharing = Boolean(tripId && sharedTripId === tripId)

  useEffect(() => {
    if (!sharing || !tripId) return
    const activeTripId = tripId
    const geo = navigator.geolocation
    let watch: number | null = null
    let currentRequest: AbortController | null = null
    let latest: GeolocationPosition | null = null
    let lastAttempt = 0
    let sentMeasurement = 0

    function sendLatest() {
      if (
        watch === null ||
        currentRequest ||
        !latest ||
        latest.timestamp <= sentMeasurement ||
        Date.now() - latest.timestamp > MAX_SAMPLE_AGE_MS ||
        Date.now() - lastAttempt < SEND_INTERVAL_MS
      )
        return
      const { coords, timestamp } = latest
      if (!Number.isFinite(coords.accuracy)) return
      const request = new AbortController()
      currentRequest = request
      lastAttempt = Date.now()
      void sendTripLocation(
        activeTripId,
        {
          latitude: coords.latitude,
          longitude: coords.longitude,
          precisao_m: coords.accuracy,
          medido_em: new Date(timestamp).toISOString(),
        },
        request.signal,
      )
        .then(() => {
          if (currentRequest !== request) return
          sentMeasurement = timestamp
          setError('')
          setFeedback(
            `Última posição enviada às ${new Date(timestamp).toLocaleTimeString('pt-BR')}.`,
          )
        })
        .catch((cause: unknown) => {
          if (currentRequest !== request) return
          if (cause instanceof ApiError && [401, 403, 404, 409].includes(cause.status)) {
            setSharedTripId(null)
            setFeedback('Compartilhamento interrompido.')
            setError(cause.message)
            return
          }
          setError(
            cause instanceof ApiError && cause.status === 400
              ? cause.message
              : 'Falha ao enviar a posição. O app vai tentar novamente.',
          )
        })
        .finally(() => {
          if (currentRequest === request) currentRequest = null
        })
    }

    function stopWatch() {
      if (watch !== null) geo.clearWatch(watch)
      watch = null
      latest = null
      currentRequest?.abort()
      currentRequest = null
    }

    function updateWatch() {
      if (document.hidden) {
        stopWatch()
        setFeedback('Envio pausado enquanto o app está em segundo plano.')
        return
      }
      if (watch !== null) return
      setFeedback('Aguardando posição do aparelho…')
      watch = geo.watchPosition(
        (sampledPosition) => {
          if (watch === null || document.hidden) return
          if (!latest || sampledPosition.timestamp > latest.timestamp)
            latest = sampledPosition
          setPosition({
            lat: sampledPosition.coords.latitude,
            lng: sampledPosition.coords.longitude,
          })
          sendLatest()
        },
        (issue) => {
          if (watch === null || document.hidden) return
          if (issue.code === 1) {
            stopWatch()
            setSharedTripId(null)
            setFeedback('Localização não compartilhada.')
            setError('Permita o acesso à localização nas configurações do navegador.')
          } else {
            setError('Sinal de localização indisponível. Confira se o GPS está ligado.')
          }
        },
        { enableHighAccuracy: true, maximumAge: 0, timeout: 20_000 },
      )
    }

    updateWatch()
    const interval = window.setInterval(sendLatest, SEND_INTERVAL_MS)
    document.addEventListener('visibilitychange', updateWatch)
    return () => {
      document.removeEventListener('visibilitychange', updateWatch)
      window.clearInterval(interval)
      stopWatch()
    }
  }, [sharing, tripId])

  function start() {
    if (!window.isSecureContext || !navigator.geolocation) {
      setError('Abra o app em HTTPS em um navegador com acesso à localização.')
      return
    }
    if (!tripId) return
    setError('')
    setSharedTripId(tripId)
  }

  function stop() {
    setSharedTripId(null)
    setPosition(null)
    setError('')
    setFeedback('Compartilhamento encerrado.')
  }

  return { sharing, feedback, error, position: sharing ? position : null, start, stop }
}
