import { useCallback, useEffect, useId, useState } from 'react'
import { searchAddresses } from '../../services/routeService'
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
  const [options, setOptions] = useState<string[]>([])
  const [searchMessage, setSearchMessage] = useState('')
  const [activeField, setActiveField] = useState<'origin' | 'destination' | null>(null)
  const activeQuery = activeField === 'origin' ? origin : destination

  const search = useCallback(
    async (field: 'origin' | 'destination') => {
      setSearching(true)
      setOptions([])
      setSearchMessage('')
      try {
        const results = await searchAddresses(field === 'origin' ? origin : destination)
        setOptions(results)
        if (!results.length)
          setSearchMessage(
            'Nenhum endereço encontrado em Sergipe. Informe rua, número e município.',
          )
      } catch (error) {
        setSearchMessage(
          error instanceof Error ? error.message : 'Não foi possível buscar endereços.',
        )
      } finally {
        setSearching(false)
      }
    },
    [origin, destination],
  )

  useEffect(() => {
    if (!activeField || activeQuery.trim().length < 3) return
    const timer = window.setTimeout(() => void search(activeField), 500)
    return () => window.clearTimeout(timer)
  }, [activeField, activeQuery, search])

  return (
    <section className={classNames(styles.route, className)} aria-labelledby={titleId}>
      <RouteMap
        className={styles.map}
        variant="minimal"
        label="Mapa da rota entre a origem e o destino"
        points={routePoints}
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
              placeholder="Selecione..."
              className={styles.field}
              value={origin}
              onChange={(value) => {
                setActiveField('origin')
                setOptions([])
                setSearchMessage('')
                onOriginChange(value)
              }}
              autoComplete="off"
              aria-required="true"
              disabled={isDisabled}
              isInvalid={!!originError}
              errorMessage={originError}
            />
            {activeField === 'origin' && options.length > 0 && (
              <ul className={styles.suggestions} aria-label="Sugestões de origem">
                {options.map((address) => (
                  <li key={address}>
                    <button
                      type="button"
                      onClick={() => {
                        onOriginChange(address)
                        setActiveField(null)
                        setOptions([])
                      }}
                    >
                      {address}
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
              placeholder="Selecione..."
              className={styles.field}
              value={destination}
              onChange={(value) => {
                setActiveField('destination')
                setOptions([])
                setSearchMessage('')
                onDestinationChange(value)
              }}
              autoComplete="off"
              aria-required="true"
              disabled={isDisabled}
              isInvalid={!!destinationError}
              errorMessage={destinationError}
            />
            {activeField === 'destination' && options.length > 0 && (
              <ul className={styles.suggestions} aria-label="Sugestões de destino">
                {options.map((address) => (
                  <li key={address}>
                    <button
                      type="button"
                      onClick={() => {
                        onDestinationChange(address)
                        setActiveField(null)
                        setOptions([])
                      }}
                    >
                      {address}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
        {searching && (
          <output aria-live="polite">Buscando endereços em Sergipe...</output>
        )}
        {searchMessage && <output aria-live="polite">{searchMessage}</output>}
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
