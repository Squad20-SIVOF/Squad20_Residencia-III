import { useState } from 'react'
import { Badge } from '@/components/Badge'
import { Button } from '@/components/Button'
import { ButtonLink } from '@/components/ButtonLink'
import { Card } from '@/components/Card'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { formatKm } from '@/utils/format'
import { confirmArrival } from '../../services/driverAppService'
import { RouteMap } from '@/pages/requests/components/RouteMap'
import { useDriverTrip } from './useDriverTrip'
import { TripState } from './TripState'
import { useTripLocation } from './useTripLocation'
import styles from './DriverFlow.module.scss'
export function MobileTripPage() {
  useDocumentTitle('Minha viagem')
  const result = useDriverTrip()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const activeTrip =
    result.status === 'success' &&
    ['Em deslocamento', 'Em andamento'].includes(result.data.status)
      ? result.data.id
      : undefined
  const location = useTripLocation(activeTrip)
  if (result.status !== 'success')
    return (
      <TripState
        error={result.status === 'error' ? result.error : undefined}
        reload={result.reload}
      />
    )
  const trip = result.data
  const routePoints =
    trip.geometria?.coordinates.map(([lng, lat]) => ({ lat, lng })) ?? []
  async function arrive() {
    if (saving) return
    setSaving(true)
    setError('')
    try {
      await confirmArrival(trip.id)
      result.reload()
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Não foi possível alterar o status.',
      )
    } finally {
      setSaving(false)
    }
  }
  return (
    <section className={styles.content}>
      <div className={styles.summary}>
        <h1>Viagem #{trip.id.slice(0, 8)}</h1>
        <Badge variant="info">{trip.status}</Badge>
      </div>
      <Card title="Veículo atribuído">
        <p>
          {trip.modelo} · {trip.placa}
        </p>
        <p>{trip.categoria ?? 'Categoria não informada'}</p>
        {trip.data_necessidade && (
          <p>Necessidade: {new Date(trip.data_necessidade).toLocaleString('pt-BR')}</p>
        )}
        {trip.origem && <p>Local de atendimento: {trip.origem}</p>}
        {trip.destino && <p>Destino: {trip.destino}</p>}
        {trip.numero_passageiros != null && trip.numero_passageiros > 0 && (
          <p>Passageiros nesta viagem: {trip.numero_passageiros}</p>
        )}
      </Card>
      {routePoints.length >= 2 && (
        <Card title="Rota planejada">
          {trip.distancia_m != null && trip.duracao_s != null && (
            <p className={styles.muted}>
              {(trip.distancia_m / 1000).toLocaleString('pt-BR', {
                maximumFractionDigits: 1,
              })}{' '}
              km · {Math.ceil(trip.duracao_s / 60)} min estimados
            </p>
          )}
          <RouteMap
            className={styles.routeMap}
            label="Rota planejada da viagem"
            points={routePoints}
            livePosition={location.position ?? undefined}
          />
        </Card>
      )}
      {(trip.paradas?.length ?? 0) > 2 && (
        <Card title="Roteiro compartilhado">
          <ol className={styles.panel}>
            {trip.paradas?.map((stop, index) => (
              <li key={`${stop.requestId}:${stop.tipo}`}>
                {index + 1}. {stop.tipo === 'embarque' ? 'Embarque' : 'Desembarque'} —{' '}
                {stop.endereco}
              </li>
            ))}
          </ol>
        </Card>
      )}
      {activeTrip && (
        <Card title="Localização da viagem">
          <div className={styles.panel}>
            <p className={styles.muted}>
              Compartilhe sua posição com a gestão. Mantenha esta tela aberta para
              continuar enviando.
            </p>
            <output>{location.feedback}</output>
            {location.error && (
              <p role="alert" className={styles.error}>
                {location.error}
              </p>
            )}
            <Button
              variant={location.sharing ? 'secondary' : 'primary'}
              onClick={location.sharing ? location.stop : location.start}
            >
              {location.sharing ? 'Parar compartilhamento' : 'Compartilhar localização'}
            </Button>
          </div>
        </Card>
      )}
      <Card title="Quilometragem">
        <p>
          Inicial:{' '}
          {trip.km_inicial === null ? 'Não registrada' : formatKm(trip.km_inicial)}
        </p>
        <p>
          Final: {trip.km_final === null ? 'Não registrada' : formatKm(trip.km_final)}
        </p>
        {trip.km_final !== null && trip.km_inicial !== null && (
          <p>Percorrido: {formatKm(trip.km_final - trip.km_inicial)}</p>
        )}
      </Card>
      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
      <div className={styles.actions}>
        {trip.status === 'Agendada' && (
          <ButtonLink to={`/viagens/${trip.id}/inicio/identificar`}>
            Identificar veículo
          </ButtonLink>
        )}
        {trip.status === 'Em deslocamento' && (
          <Button isLoading={saving} onClick={() => void arrive()}>
            Confirmar chegada
          </Button>
        )}
        {trip.status === 'Em andamento' && (
          <ButtonLink to={`/viagens/${trip.id}/fim/painel`}>Finalizar viagem</ButtonLink>
        )}
        <ButtonLink to="/abastecimento" variant="secondary">
          Abastecer
        </ButtonLink>
        <Button variant="secondary" onClick={result.reload}>
          Atualizar viagem
        </Button>
      </div>
    </section>
  )
}
