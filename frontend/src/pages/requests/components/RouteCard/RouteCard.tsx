import { useId } from 'react'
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
          <TextField
            id={originId}
            form={formId}
            label="Origem"
            placeholder="Digite a origem..."
            className={styles.field}
            value={origin}
            onChange={onOriginChange}
            autoComplete="off"
            aria-required="true"
            disabled={isDisabled}
            isInvalid={!!originError}
            errorMessage={originError}
          />
          <span className={styles.line} aria-hidden="true" />
          <span className={styles.destinationMarker} aria-hidden="true" />
          <TextField
            id={destinationId}
            form={formId}
            label="Destino"
            placeholder="Digite o destino..."
            className={styles.field}
            value={destination}
            onChange={onDestinationChange}
            autoComplete="off"
            aria-required="true"
            disabled={isDisabled}
            isInvalid={!!destinationError}
            errorMessage={destinationError}
          />
        </div>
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
