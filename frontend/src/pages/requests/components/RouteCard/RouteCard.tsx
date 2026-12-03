import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { searchAddresses, type AddressSuggestion } from '../../services/routeService'
import { Route } from 'lucide-react'
import { Button } from '@/components/Button'
import { TextField } from '@/components/TextField'
import type { GeoPoint } from '../../utils/routeGeometry'
import { classNames } from '@/utils/classNames'
import { RouteMap } from '../RouteMap'
import styles from './RouteCard.module.scss'

export interface RouteCardProps {
  origin: string
  destination: string
  onOriginChange: (value: string) => void
  onDestinationChange: (value: string) => void
  onOriginSelect: (suggestion: AddressSuggestion) => void
  onDestinationSelect: (suggestion: AddressSuggestion) => void
  originError?: string | undefined
  destinationError?: string | undefined
  originId: string
  destinationId: string
  /** id do <form>: os campos ficam fora dele no layout, mas são enviados com ele. */
  formId: string
  isDisabled?: boolean
  isCalculating?: boolean
  canCalculate?: boolean
  routePoints?: GeoPoint[]
  routeSummary?: string | undefined
  routeError?: string | undefined
  onCalculate?: () => void
  className?: string
}

/** Card "Rota da Solicitação" sobre o mapa, com origem e destino. */
export function RouteCard({
  origin,
  destination,
  onOriginChange,
  onDestinationChange,
  onOriginSelect,
  onDestinationSelect,
  originError,
  destinationError,
  originId,
  destinationId,
  formId,
  isDisabled = false,
  isCalculating = false,
  canCalculate = false,
  routePoints = [],
  routeSummary,
  routeError,
  onCalculate,
  className,
}: RouteCardProps) {
  const titleId = useId()
  const [searching, setSearching] = useState(false)
  const [mapField, setMapField] = useState<'origin' | 'destination' | null>(null)
  const [selectedMapPoint, setSelectedMapPoint] = useState<GeoPoint | null>(null)
  const [options, setOptions] = useState<AddressSuggestion[]>([])
  const [searchMessage, setSearchMessage] = useState('')
  const [activeField, setActiveField] = useState<'origin' | 'destination' | null>(null)
  const searchController = useRef<AbortController | null>(null)
  const searchRequestId = useRef(0)
  const activeQuery = activeField === 'origin' ? origin : destination

  const search = useCallback(
    async (field: 'origin' | 'destination', requestId: number, signal: AbortSignal) => {
      setSearching(true)
      setOptions([])
      setSearchMessage('')
      try {
        const results = await searchAddresses(
          field === 'origin' ? origin : destination,
          signal,
        )
        if (requestId !== searchRequestId.current) return
        setOptions(results)
        if (!results.length)
          setSearchMessage(
            'Nenhum endereço encontrado em Sergipe. Informe rua, número e município.',
          )
      } catch (error) {
        if (signal.aborted || requestId !== searchRequestId.current) return
        setSearchMessage(
          error instanceof Error && error.name === 'TimeoutError'
            ? 'A busca demorou a responder. Tente novamente.'
            : error instanceof Error
              ? error.message
              : 'Não foi possível buscar endereços.',
        )
      } finally {
        if (requestId === searchRequestId.current) setSearching(false)
      }
    },
    [origin, destination],
  )

  useEffect(() => {
    if (!activeField || activeQuery.trim().length < 3) return
    const requestId = ++searchRequestId.current
    const controller = new AbortController()
    searchController.current = controller
    const timer = window.setTimeout(
      () => void search(activeField, requestId, controller.signal),
      800,
    )
    return () => {
      window.clearTimeout(timer)
      searchController.current?.abort()
      if (searchRequestId.current === requestId) searchRequestId.current += 1
    }
  }, [activeField, activeQuery, search])

  const selectMapPoint = useCallback(
    (point: GeoPoint) => {
      if (!mapField || isDisabled || isCalculating) return
      const suggestion = {
        label: `Ponto no mapa (${point.lat.toFixed(6)}, ${point.lng.toFixed(6)})`,
        latitude: point.lat,
        longitude: point.lng,
      }
      if (mapField === 'origin') onOriginSelect(suggestion)
      else onDestinationSelect(suggestion)
      setSelectedMapPoint(point)
      setMapField(null)
      setActiveField(null)
      setOptions([])
      setSearching(false)
      setSearchMessage('')
    },
    [mapField, isDisabled, isCalculating, onOriginSelect, onDestinationSelect],
  )
  const mapPoints = useMemo(
    () =>
      routePoints.length
        ? routePoints
        : selectedMapPoint
          ? [selectedMapPoint]
          : routePoints,
    [routePoints, selectedMapPoint],
  )

  return (
    <section
      className={classNames(styles.route, mapField && styles.choosingLocation, className)}
      aria-labelledby={titleId}
    >
      <RouteMap
        className={styles.map}
        variant="minimal"
        label="Mapa da rota entre a origem e o destino"
        points={mapPoints}
        onLocationSelect={mapField ? selectMapPoint : undefined}
      />

      <div className={styles.card}>
        <h2 id={titleId} className={styles.title}>
          Rota da Solicitação
        </h2>
        <div className={styles.stops}>
          <span className={styles.originMarker} aria-hidden="true" />
          <div className={styles.fieldWrapper}>
            <TextField
              id={originId}
              form={formId}
              label="Origem"
              placeholder="Digite a origem..."
              className={styles.field}
              value={origin}
              onChange={(value) => {
                setActiveField('origin')
                setOptions([])
                setSearchMessage('')
                setSearching(false)
                onOriginChange(value)
              }}
              autoComplete="off"
              aria-required="true"
              disabled={isDisabled || isCalculating}
              isInvalid={!!originError}
              errorMessage={originError}
            />
            {activeField === 'origin' && options.length > 0 && (
              <ul className={styles.suggestions} aria-label="Sugestões de origem">
                {options.map((suggestion) => (
                  <li key={`${suggestion.latitude},${suggestion.longitude}`}>
                    <button
                      type="button"
                      onClick={() => {
                        onOriginSelect(suggestion)
                        setActiveField(null)
                        setOptions([])
                        setSearching(false)
                        setSearchMessage('')
                      }}
                    >
                      {suggestion.label}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <span className={styles.line} aria-hidden="true" />
          <span className={styles.destinationMarker} aria-hidden="true" />
          <div className={styles.fieldWrapper}>
            <TextField
              id={destinationId}
              form={formId}
              label="Destino"
              placeholder="Digite o destino..."
              className={styles.field}
              value={destination}
              onChange={(value) => {
                setActiveField('destination')
                setOptions([])
                setSearchMessage('')
                setSearching(false)
                onDestinationChange(value)
              }}
              autoComplete="off"
              aria-required="true"
              disabled={isDisabled || isCalculating}
              isInvalid={!!destinationError}
              errorMessage={destinationError}
            />
            {activeField === 'destination' && options.length > 0 && (
              <ul className={styles.suggestions} aria-label="Sugestões de destino">
                {options.map((suggestion) => (
                  <li key={`${suggestion.latitude},${suggestion.longitude}`}>
                    <button
                      type="button"
                      onClick={() => {
                        onDestinationSelect(suggestion)
                        setActiveField(null)
                        setOptions([])
                        setSearching(false)
                        setSearchMessage('')
                      }}
                    >
                      {suggestion.label}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
        <div className={styles.mapActions}>
          <Button
            variant="secondary"
            disabled={isDisabled || isCalculating}
            aria-pressed={mapField === 'origin'}
            onClick={() => setMapField(mapField === 'origin' ? null : 'origin')}
          >
            {mapField === 'origin' ? 'Cancelar marcação' : 'Marcar origem no mapa'}
          </Button>
          <Button
            variant="secondary"
            disabled={isDisabled || isCalculating}
            aria-pressed={mapField === 'destination'}
            onClick={() => setMapField(mapField === 'destination' ? null : 'destination')}
          >
            {mapField === 'destination' ? 'Cancelar marcação' : 'Marcar destino no mapa'}
          </Button>
        </div>
        {mapField && (
          <output aria-live="polite">
            Clique no mapa para marcar {mapField === 'origin' ? 'a origem' : 'o destino'}.
          </output>
        )}
        {searching && (
          <output aria-live="polite">Buscando endereços em Sergipe...</output>
        )}
        {searchMessage && <output aria-live="polite">{searchMessage}</output>}
        {searchMessage && activeField && activeQuery.trim().length >= 3 && !searching && (
          <Button
            variant="secondary"
            onClick={() => {
              const requestId = ++searchRequestId.current
              searchController.current?.abort()
              const controller = new AbortController()
              searchController.current = controller
              void search(activeField, requestId, controller.signal)
            }}
          >
            Tentar buscar novamente
          </Button>
        )}
        <Button
          variant="secondary"
          className={styles.routeButton}
          disabled={!canCalculate || isDisabled}
          isLoading={isCalculating}
          iconStart={<Route size={16} />}
          onClick={onCalculate}
        >
          {isCalculating ? 'Calculando rota...' : 'Calcular rota real'}
        </Button>
        {routeSummary && <p className={styles.routeSummary}>{routeSummary}</p>}
        {routeError && (
          <p className={styles.routeError} role="alert">
            {routeError}
          </p>
        )}
      </div>

      <p className={styles.badge}>
        {routeSummary
          ? 'Trajeto calculado pela malha viária'
          : 'Informe origem e destino para traçar a rota'}
      </p>
    </section>
  )
}
