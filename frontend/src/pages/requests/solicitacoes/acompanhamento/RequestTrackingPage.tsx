import { useParams } from 'react-router-dom'
import { Badge } from '@/components/Badge'
import { Button } from '@/components/Button'
import { ButtonLink } from '@/components/ButtonLink'
import { PageHeader } from '@/components/PageHeader'
import { PageSkeleton } from '@/components/PageSkeleton/PageSkeleton'
import { StateMessage } from '@/components/StateMessage'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { RouteMap } from '../../components/RouteMap'
import { useRequestTracking } from '../../hooks/useRequestTracking'
import type { RequestTracking } from '../../types'
import styles from './RequestTrackingPage.module.scss'

/** Acompanhamento do status e do trajeto planejado da solicitação. */
export function RequestTrackingPage() {
  useDocumentTitle('Acompanhar rota')
  const { id = '' } = useParams()
  const { request, tracking } = useRequestTracking(id)

  function renderContent() {
    if (request.status === 'loading')
      return <PageSkeleton layout="tracking" label="Carregando acompanhamento..." />

    if (request.status === 'error' || !tracking) {
      return (
        <StateMessage
          variant="error"
          title="Não foi possível carregar o acompanhamento."
          description="Verifique sua conexão e tente de novo."
          action={
            <Button variant="secondary" onClick={request.reload}>
              Tentar novamente
            </Button>
          }
        />
      )
    }

    return <TrackingContent tracking={tracking} onRefresh={request.reload} />
  }

  return (
    <div className={styles.page}>
      <div className={styles.topBar}>
        <ButtonLink
          variant="secondary"
          className={styles.back}
          to={`/viagens/solicitacoes/${encodeURIComponent(id)}`}
        >
          Voltar para detalhes
        </ButtonLink>
        <PageHeader className={styles.header} title="SIVOF" subtitle="Acompanhar rota" />
        {tracking ? (
          <Badge variant="info" className={styles.code}>
            <span className={styles.hidden}>Solicitação </span>#{tracking.code}
          </Badge>
        ) : (
          <span className={styles.code} />
        )}
      </div>
      {renderContent()}
    </div>
  )
}

interface TrackingContentProps {
  tracking: RequestTracking
  onRefresh: () => void
}

function TrackingContent({ tracking, onRefresh }: TrackingContentProps) {
  const routePoints = tracking.routePoints ?? []
  return (
    <div className={styles.layout}>
      {routePoints.length >= 2 ? (
        <RouteMap
          className={styles.map}
          points={routePoints}
          label="Mapa da rota planejada"
        />
      ) : (
        <StateMessage
          title="Rota planejada indisponível"
          description="Esta solicitação não possui um trajeto salvo."
        />
      )}

      <div className={styles.panel}>
        <h2>Status da solicitação</h2>
        <Badge variant="info">{tracking.status ?? 'Status registrado'}</Badge>
        <p>Última atualização: {new Date(tracking.updatedAt).toLocaleString('pt-BR')}</p>
        <dl className={styles.details}>
          {tracking.tripStatus && (
            <>
              <dt>Status da viagem</dt>
              <dd>{tracking.tripStatus}</dd>
            </>
          )}
          {tracking.tripUpdatedAt && (
            <>
              <dt>Atualização da viagem</dt>
              <dd>{new Date(tracking.tripUpdatedAt).toLocaleString('pt-BR')}</dd>
            </>
          )}
          <dt>Solicitação</dt>
          <dd>#{tracking.code}</dd>
          <dt>Origem</dt>
          <dd>{tracking.origin}</dd>
          <dt>Destino</dt>
          <dd>{tracking.destination}</dd>
          <dt>Distância planejada</dt>
          <dd>
            {tracking.distanceMeters == null
              ? 'Não informada'
              : `${(tracking.distanceMeters / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} km`}
          </dd>
          <dt>Duração estimada</dt>
          <dd>
            {tracking.durationSeconds == null
              ? 'Não informada'
              : `${Math.round(tracking.durationSeconds / 60)} min`}
          </dd>
        </dl>
        <p>
          O sistema ainda não recebe localização GPS do veículo. O mapa e as estimativas
          mostram somente o trajeto planejado.
        </p>
        <Button variant="secondary" onClick={onRefresh}>
          Atualizar status
        </Button>
      </div>
    </div>
  )
}
