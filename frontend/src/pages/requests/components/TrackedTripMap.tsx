import type { ReactNode } from 'react'
import { Navigation } from 'lucide-react'
import { Badge } from '@/components/Badge'
import { StateMessage } from '@/components/StateMessage'
import { classNames } from '@/utils/classNames'
import type { TrackedTrip } from '../types'
import type { GeoPoint } from '../utils/routeGeometry'
import { RouteMap } from './RouteMap'
import styles from './TrackedTripMap.module.scss'

interface TrackedTripPreviewProps {
  trip: TrackedTrip
  checkedAt: number | undefined
  className?: string | undefined
}

const STALE_LOCATION_MS = 60_000

export function TripRoutePreview({
  origin,
  destination,
  points,
  livePosition,
  mapLabel,
  mapKey,
  className,
  notice,
  badge,
  remainingDistance,
}: {
  origin: string
  destination: string
  points: GeoPoint[] | undefined
  livePosition?: GeoPoint | undefined
  mapLabel: string
  mapKey?: string
  className?: string | undefined
  notice?: ReactNode
  badge?: string | undefined
  remainingDistance?: string
}) {
  return (
    <section className={styles.preview} aria-label="Prévia do trajeto">
      {notice}
      {points || livePosition ? (
        <div className={styles.panel}>
          <RouteMap
            key={mapKey}
            label={mapLabel}
            points={points}
            livePosition={livePosition}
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

export function TrackedTripPreview({
  trip,
  checkedAt,
  className,
}: TrackedTripPreviewProps) {
  const points = (trip.routePoints?.length ?? 0) >= 2 ? trip.routePoints : undefined
  const location = trip.location
  const measuredAt = location ? new Date(location.medido_em) : undefined
  const lastMeasurement = measuredAt?.getTime()
  const stale =
    lastMeasurement != null &&
    checkedAt != null &&
    checkedAt - lastMeasurement > STALE_LOCATION_MS
  const livePosition = location
    ? { lat: location.latitude, lng: location.longitude }
    : undefined
  const active = trip.status === 'a_caminho' || trip.status === 'em_viagem'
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
      points={points}
      livePosition={livePosition}
      mapLabel={'Mapa da rota #' + trip.routeCode}
      mapKey={trip.id}
      className={className}
      badge={points ? 'Rota #' + trip.routeCode + ' · rota planejada' : undefined}
      remainingDistance={distance}
      notice={
        location && measuredAt ? (
          <div className={styles.locationNotice}>
            <Badge variant={stale ? 'warning' : 'success'}>
              {stale ? 'GPS desatualizado' : 'GPS recebido'}
            </Badge>
            <span>
              Última posição em{' '}
              <time dateTime={location.medido_em}>
                {measuredAt.toLocaleString('pt-BR')}
              </time>
              {' · precisão de '}
              {Math.round(location.precisao_m).toLocaleString('pt-BR')} m
            </span>
          </div>
        ) : active ? (
          <p className={styles.locationNotice}>
            Aguardando o compartilhamento do motorista.
          </p>
        ) : undefined
      }
    />
  )
}
