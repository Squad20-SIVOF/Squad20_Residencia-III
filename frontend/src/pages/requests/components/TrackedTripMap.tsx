import { useMemo, type ReactNode } from 'react'
import { Navigation } from 'lucide-react'
import { StateMessage } from '@/components/StateMessage'
import { classNames } from '@/utils/classNames'
import type { TrackedTrip } from '../types'
import type { DemoRoute } from '../monitoramento/services/demoRoutes'
import type { GeoPoint } from '../utils/routeGeometry'
import { RouteMap } from './RouteMap'
import styles from './TrackedTripMap.module.scss'

interface TrackedTripPreviewProps {
  trip: TrackedTrip
  route?: DemoRoute | undefined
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
            <dt className={styles.visuallyHidden}>Distância restante</dt>
            <dd>
              <Navigation size={14} aria-hidden="true" />
              {remainingDistance} restantes
            </dd>
          </div>
        )}
      </dl>
    </section>
  )
}

export function TrackedTripPreview({ trip, route, className }: TrackedTripPreviewProps) {
  const points = useMemo(() => route?.path.map(([lat, lng]) => ({ lat, lng })), [route])

  return (
    <TripRoutePreview
      origin={trip.origin}
      destination={trip.destination}
      points={points}
      mapLabel={`Mapa demonstrativo da rota #${trip.routeCode}`}
      className={className}
      {...(route && {
        badge: `Rota #${trip.routeCode} · atualização ${route.updatedLabel}`,
        remainingDistance: route.remainingDistance,
      })}
    />
  )
}
