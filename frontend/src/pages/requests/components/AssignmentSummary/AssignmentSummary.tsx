import { useId } from 'react'
import type { AssignmentRequestSummary } from '../../types'
import styles from './AssignmentSummary.module.scss'

export interface AssignmentSummaryProps {
  request: AssignmentRequestSummary
  isSvo?: boolean
}

const EMPTY = '—'

function formatRoute({ origin, destination }: AssignmentRequestSummary): string {
  if (!origin && !destination) return EMPTY
  return `${origin ?? EMPTY} → ${destination ?? EMPTY}`
}

/** Resumo da solicitação que receberá o veículo e o motorista. */
export function AssignmentSummary({ request, isSvo = false }: AssignmentSummaryProps) {
  const titleId = useId()

  return (
    <section className={styles.summary} aria-labelledby={titleId}>
      <div className={styles.main}>
        <h2 id={titleId} className={styles.title}>
          Solicitação #{request.code} · {request.sector ?? EMPTY}
        </h2>
        <p className={styles.route}>
          <span className={styles.hidden}>
            {isSvo ? 'Endereço da remoção: ' : 'Trajeto: '}
          </span>
          {isSvo ? (request.origin ?? EMPTY) : formatRoute(request)}
        </p>
      </div>
      {!isSvo && (
        <div className={styles.extra}>
          <p className={styles.cargo}>
            <span className={styles.hidden}>Carga / categoria: </span>
            {request.cargo ?? EMPTY}
          </p>
          <p className={styles.stops}>
            <span>Paradas: </span>
            {request.stops?.length ? request.stops.join(', ') : EMPTY}
          </p>
          <p className={styles.stops}>
            <span>Passageiros: </span>
            {request.passengers ?? EMPTY}
          </p>
          <p className={styles.stops}>
            <span>Preferência: </span>
            {request.preferredVehicle
              ? `${request.preferredVehicle.model} · ${request.preferredVehicle.plate} · capacidade ${request.preferredVehicle.capacity} (${Math.max(0, request.preferredVehicle.capacity - (request.passengers ?? 0))} lugares após o grupo) · ${request.preferredVehicle.available ? 'disponível' : 'indisponível'}`
              : 'Nenhuma informada'}
          </p>
        </div>
      )}
    </section>
  )
}
