import { CarFront, UserRound } from 'lucide-react'
import { PageSkeleton } from '@/components/PageSkeleton/PageSkeleton'
import { useOutletContext, useParams } from 'react-router-dom'
import { useFeatureFlag } from '@/features/feature-flags/useFeatureFlags'
import { Badge } from '@/components/Badge'
import { Alert } from '@/components/Alert'
import { Button } from '@/components/Button'
import { PageHeader } from '@/components/PageHeader'
import { StateMessage } from '@/components/StateMessage'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import type { AppLayoutContext } from '@/layouts/AppLayout/AppLayout'
import { TrackedTripPreview } from '../components/TrackedTripMap'
import { BackLink } from '@/components/BackLink/BackLink'
import { useTrackedTrips } from './hooks/useTrackedTrips'
import {
  getTrackedTripStatusLabel,
  getTrackedTripStatusVariant,
} from '../utils/tripsPanelRules'
import styles from './RouteDetailsPage.module.scss'
import layout from '../components/TripDetailsLayout.module.scss'

function InfoCard({ title, rows }: { title: string; rows: [string, string][] }) {
  return (
    <article>
      <h2>{title}</h2>
      <dl>
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt>{label}:</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </article>
  )
}

export function RouteDetailsPage() {
  const { tripId = '' } = useParams()
  const panelAccess =
    useOutletContext<AppLayoutContext | null>()?.user?.permissoes.includes(
      'viagens:gerenciar',
    )
  const monitoringEnabled = useFeatureFlag('gestor_route_monitoring')
  const result = useTrackedTrips()
  const trip =
    result.status === 'success'
      ? result.data.find((item) => item.id === tripId)
      : undefined
  const title = trip ? `Detalhes da Rota #${trip.routeCode}` : 'Detalhes da Rota'
  const isAssigned = Boolean(trip?.driverAssigned && trip.plate)
  useDocumentTitle(title)

  if (result.status === 'loading')
    return <PageSkeleton layout="routeDetails" label="Carregando detalhes da rota…" />

  return (
    <div className={layout.page}>
      <PageHeader
        title={title}
        subtitle={
          trip?.requestedAt
            ? `Necessidade em ${new Date(trip.requestedAt).toLocaleString('pt-BR')}`
            : 'Dados registrados para esta viagem.'
        }
        className={layout.header}
        breadcrumb={
          <BackLink
            to={monitoringEnabled ? '/viagens/monitoramento' : '/viagens'}
            showWhenInSidebar={panelAccess ?? false}
          >
            {monitoringEnabled
              ? 'Voltar para o Monitoramento de Viagens'
              : 'Voltar para o Painel de Viagens'}
          </BackLink>
        }
      />
      {result.refreshFailed && (
        <Alert variant="warning">
          Não foi possível atualizar a viagem. O mapa mostra os últimos dados recebidos.
        </Alert>
      )}
      {result.status === 'error' && (
        <StateMessage
          variant="error"
          title="Não foi possível carregar os detalhes"
          action={
            <Button variant="secondary" onClick={result.reload}>
              Tentar novamente
            </Button>
          }
        />
      )}
      {result.status === 'success' && !trip && (
        <StateMessage title="Viagem não encontrada" />
      )}
      {trip && (
        <>
          <div title={getTrackedTripStatusLabel(trip)}>
            {isAssigned ? (
              <Badge variant="success">Atribuído</Badge>
            ) : (
              <Badge variant={getTrackedTripStatusVariant(trip.status)}>
                {getTrackedTripStatusLabel(trip)}
              </Badge>
            )}
          </div>
          <TrackedTripPreview
            trip={trip}
            checkedAt={result.checkedAt}
            className={layout.map}
          />
          <section className={layout.cards} aria-label="Informações da viagem">
            <InfoCard
              title="Rota"
              rows={[
                ['Origem', trip.origin],
                ['Destino', trip.destination],
                [
                  'Distância planejada',
                  trip.distanceMeters == null
                    ? 'Não informada'
                    : `${(trip.distanceMeters / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} km`,
                ],
                [
                  'Duração estimada',
                  trip.durationSeconds == null
                    ? 'Não informada'
                    : `${Math.round(trip.durationSeconds / 60)} min`,
                ],
              ]}
            />
            <InfoCard
              title="Solicitante"
              rows={[
                ['Nome', trip.requesterName ?? 'Não informado'],
                ['Setor', trip.requesterSector ?? 'Não informado'],
                ['Categoria', trip.category ?? 'Não informada'],
              ]}
            />
            <InfoCard
              title="Detalhes da Carga"
              rows={[
                ['Prioridade', trip.urgent ? 'Urgente' : 'Normal'],
                [
                  'Solicitada para',
                  trip.requestedAt
                    ? new Date(trip.requestedAt).toLocaleString('pt-BR')
                    : 'Não informado',
                ],
                ['Status', getTrackedTripStatusLabel(trip)],
              ]}
            />
            {trip.stops && trip.stops.length > 0 && (
              <InfoCard
                title="Paradas da rota compartilhada"
                rows={trip.stops.map((stop, index) => [
                  `${index + 1}. ${stop.type === 'embarque' ? 'Embarque' : 'Desembarque'}`,
                  stop.address,
                ])}
              />
            )}
            <article>
              <h2>Veículo Atribuído</h2>
              {isAssigned ? (
                <div className={styles.assignment}>
                  <span>
                    <UserRound size={16} aria-hidden="true" /> {trip.driverName}
                  </span>
                  <span>
                    <CarFront size={16} aria-hidden="true" />
                    {`${trip.vehicleModel ?? 'Veículo'} / ${trip.plate}`}
                  </span>
                </div>
              ) : (
                <p className={styles.unassigned}>Atribuição não informada.</p>
              )}
            </article>
          </section>
        </>
      )}
    </div>
  )
}
