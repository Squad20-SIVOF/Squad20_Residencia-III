import { Navigation } from 'lucide-react'
import { StateMessage } from '@/components/StateMessage'
import { classNames } from '@/utils/classNames'
import type { TrackedTrip } from '../types'
import { RouteMap } from './RouteMap'
import styles from './TrackedTripMap.module.scss'

interface TrackedTripPreviewProps {
  trip: TrackedTrip
  className?: string | undefined
}

export function TrackedTripPreview({ trip, className }: TrackedTripPreviewProps) {
  const points = trip.routePoints ?? []
  return (
    <section className={styles.preview} aria-label="Prévia do trajeto">
      {points.length >= 2 ? (
        <div className={styles.panel}>
          <RouteMap
            label={`Mapa da rota #${trip.routeCode}`}
            points={points}
            className={classNames(styles.map, className)}
          >
            <output className={styles.mapBadge}>
              Rota #{trip.routeCode} · rota planejada
            </output>
          </RouteMap>
        </div>
      ) : (
        <StateMessage title="Trajeto não informado para esta viagem" />
      )}
      <dl className={styles.summary}>
        <div>
          <dt>Origem</dt>
          <dd>{trip.origin}</dd>
        </div>
        <div>
          <dt>Destino</dt>
          <dd>{trip.destination}</dd>
        </div>
        {trip.distanceMeters != null && (
          <div className={styles.distance}>
            <dt className={styles.visuallyHidden}>Distância restante</dt>
            <dd>
              <Navigation size={14} aria-hidden="true" />
              {new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(
                trip.distanceMeters / 1000,
              )}{' '}
              km planejados
            </dd>
          </div>
        )}
      </dl>
    </section>
  )
}
