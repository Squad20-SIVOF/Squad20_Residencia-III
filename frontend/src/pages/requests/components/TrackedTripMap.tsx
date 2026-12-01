import type { ReactNode } from 'react'
import { Navigation } from 'lucide-react'
import { StateMessage } from '@/components/StateMessage'
import { classNames } from '@/utils/classNames'
import type { TrackedTrip } from '../types'
import type { GeoPoint } from '../utils/routeGeometry'
import { RouteMap } from './RouteMap'
import styles from './TrackedTripMap.module.scss'

interface TrackedTripPreviewProps {
  trip: TrackedTrip
  className?: string | undefined
}

export function TripRoutePreview({
  origin,
  destination,
  points,
  mapLabel,
  className,
  notice,
  badge,
  remainingDistance,
}: {
  origin: string
  destination: string
  points: GeoPoint[] | undefined
  mapLabel: string
  className?: string | undefined
  notice?: ReactNode
  badge?: string
  remainingDistance?: string
}) {
  return (
    <section className={styles.preview} aria-label="Prévia do trajeto">
      {notice}
      {points ? (
        <div className={styles.panel}>
          <RouteMap
            label={mapLabel}
            points={points}
            className={classNames(styles.map, className)}
          >
            {badge && <output className={styles.mapBadge}>{badge}</output>}
          </RouteMap>
        </div>
      ) : (
        <StateMessage title="Trajeto indisponível" />
      )}
      <dl className={styles.summary}>
        <div>
          <dt>Origem</dt>
          <dd>{origin}</dd>
        </div>
        <div>
          <dt>Destino</dt>
          <dd>{destination}</dd>
        </div>
        {remainingDistance && (
          <div className={styles.distance}>
            <dt className={styles.visuallyHidden}>Distância do trajeto</dt>
            <dd>
              <Navigation size={14} aria-hidden="true" />
              {remainingDistance}
            </dd>
          </div>
        )}
      </dl>
    </section>
  )
}

export function TrackedTripPreview({ trip, className }: TrackedTripPreviewProps) {
  const points = trip.routePoints ?? []
  const distance =
    trip.distanceMeters == null
      ? undefined
      : new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(
          trip.distanceMeters / 1000,
        ) + ' km planejados'
  return (
    <TripRoutePreview
      origin={trip.origin}
      destination={trip.destination}
      points={points.length >= 2 ? points : undefined}
      mapLabel={'Mapa da rota #' + trip.routeCode}
      className={className}
      badge={'Rota #' + trip.routeCode + ' · rota planejada'}
      remainingDistance={distance}
    />
  )
}
