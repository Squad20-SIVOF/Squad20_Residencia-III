import { useState } from 'react'
import { GeoapifyAttribution } from './components/GeoapifyAttribution'
import { useNavigate } from 'react-router-dom'
import { Alert } from '@/components/Alert'
import { BackLink } from '@/components/BackLink/BackLink'
import { Badge } from '@/components/Badge'
import { Button } from '@/components/Button'
import { ButtonLink } from '@/components/ButtonLink'
import { PageHeader } from '@/components/PageHeader'
import { PageSkeleton } from '@/components/PageSkeleton/PageSkeleton'
import { SelectField } from '@/components/SelectField'
import { StateMessage } from '@/components/StateMessage'
import { useAsync } from '@/hooks/useAsync'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import {
  getSharedTripSuggestions,
  scheduleSharedTrip,
} from './services/sharedTripService'
import styles from './SharedTripsPage.module.scss'

function departureLabel(value: string) {
  return new Date(value).toLocaleString('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
  })
}

export function SharedTripsPage() {
  useDocumentTitle('Compartilhamento de viagens')
  const navigate = useNavigate()
  const result = useAsync(getSharedTripSuggestions)
  const [selected, setSelected] = useState<
    Record<string, { vehicleId: string; driverId: string }>
  >({})
  const [savingId, setSavingId] = useState('')
  const [actionError, setActionError] = useState<Record<string, string>>({})

  async function schedule(suggestionId: string, requestIds: string[]) {
    const choice = selected[suggestionId]
    if (!choice?.vehicleId || !choice.driverId) return
    setSavingId(suggestionId)
    setActionError((current) => ({ ...current, [suggestionId]: '' }))
    try {
      const trip = await scheduleSharedTrip({
        requestIds,
        vehicleId: choice.vehicleId,
        driverId: choice.driverId,
      })
      navigate(`/viagens/monitoramento/${trip.viagem_id}`)
    } catch (cause) {
      setActionError((current) => ({
        ...current,
        [suggestionId]:
          cause instanceof Error ? cause.message : 'Não foi possível agendar o grupo.',
      }))
    } finally {
      setSavingId('')
    }
  }
  if (result.status === 'loading')
    return <PageSkeleton layout="sharedTrips" label="Analisando rotas compatíveis…" />

  return (
    <div className={styles.page}>
      <PageHeader
        title="Compartilhamento de viagens"
        subtitle="O sistema busca solicitações próximas no horário e na origem, calcula uma rota com paradas e estima a economia."
        breadcrumb={
          <BackLink to="/viagens" showWhenInSidebar>
            Voltar para o Painel de Viagens
          </BackLink>
        }
      />
      {result.status === 'error' && (
        <StateMessage
          variant="error"
          title="Não foi possível analisar as rotas"
          action={
            <Button variant="secondary" onClick={result.reload}>
              Tentar novamente
            </Button>
          }
        />
      )}
      {result.status === 'success' && result.data.length === 0 && (
        <StateMessage
          title="Nenhuma combinação dentro dos limites"
          description="As solicitações pendentes ainda não atendem aos critérios de horário, distância, capacidade e economia configurados."
          action={
            <Button variant="secondary" onClick={result.reload}>
              Atualizar sugestões
            </Button>
          }
        />
      )}
      {result.status === 'success' && result.data.length > 0 && (
        <>
          <div className={styles.toolbar}>
            <Badge variant="info">
              {result.data.length === 1
                ? '1 combinação compatível'
                : `${result.data.length} combinações compatíveis`}
            </Badge>
            <Button variant="secondary" onClick={result.reload}>
              Atualizar análise
            </Button>
          </div>
          <div className={styles.list}>
            {result.data.map((suggestion) => (
              <article
                className={styles.card}
                key={suggestion.requests.map(({ id }) => id).join(':')}
              >
                <div className={styles.cardHeading}>
                  <div>
                    <h2>Oportunidade de compartilhamento</h2>
                    <p>
                      {suggestion.totalPassengers} passageiros · saídas{' '}
                      {departureLabel(suggestion.requests[0].departureAt)} e{' '}
                      {departureLabel(suggestion.requests[1].departureAt)}
                    </p>
                  </div>
                  <Badge
                    variant={suggestion.requiresManagerReview ? 'warning' : 'success'}
                  >
                    {suggestion.requiresManagerReview
                      ? 'Revisão do gestor'
                      : 'Critérios automáticos atendidos'}
                  </Badge>
                </div>
                <div className={styles.requests}>
                  {suggestion.requests.map((request, index) => (
                    <div className={styles.request} key={request.id}>
                      <strong>
                        Solicitação {index + 1} · {request.requester}
                      </strong>
                      <span>
                        {request.sector ?? 'Setor não informado'} · {request.passengers}{' '}
                        passageiros
                      </span>
                      <span>
                        {request.origin} → {request.destination}
                      </span>
                      <ButtonLink
                        to={`/viagens/solicitacoes/${request.id}`}
                        variant="secondary"
                      >
                        Ver solicitação
                      </ButtonLink>
                    </div>
                  ))}
                </div>
                <div className={styles.metrics}>
                  <div>
                    <strong>{suggestion.savedDistanceKm} km</strong>
                    <span>
                      distância estimada economizada ({suggestion.savingsPercent}%)
                    </span>
                  </div>
                  <div>
                    <strong>{suggestion.extraMinutes} min</strong>
                    <span>tempo adicional estimado ({suggestion.detourPercent}%)</span>
                  </div>
                  <div>
                    <strong>
                      {suggestion.estimatedFuelLiters === null
                        ? '—'
                        : `${suggestion.estimatedFuelLiters} L`}
                    </strong>
                    <span>
                      combustível estimado
                      {suggestion.fuelEstimateAvailable ? '' : ' (sem dados suficientes)'}
                    </span>
                  </div>
                  <div>
                    <strong>
                      {suggestion.estimatedFuelCost === null
                        ? '—'
                        : suggestion.estimatedFuelCost.toLocaleString('pt-BR', {
                            style: 'currency',
                            currency: 'BRL',
                          })}
                    </strong>
                    <span>custo estimado poupado</span>
                  </div>
                </div>
                <p className={styles.routeSummary}>
                  Rota conjunta: {suggestion.sharedDistanceKm} km ·{' '}
                  {suggestion.availableVehicles} veículo(s) disponível(is) para{' '}
                  {suggestion.totalPassengers} passageiros · embarques separados por{' '}
                  {suggestion.pickupDistanceKm} km.
                </p>
                <ol className={styles.stops} aria-label="Ordem prevista das paradas">
                  {suggestion.stops.map((stop, index) => (
                    <li key={`${stop.requestId}:${stop.tipo}`}>
                      <span>
                        {index + 1}.{' '}
                        {stop.tipo === 'embarque' ? 'Embarque' : 'Desembarque'}
                      </span>
                      <strong>{stop.endereco}</strong>
                    </li>
                  ))}
                </ol>
                {suggestion.provider === 'Geoapify' && <GeoapifyAttribution />}
                {suggestion.exceptionReasons.length > 0 && (
                  <Alert variant="warning">
                    Esta combinação excede alguns parâmetros. A validação manual está
                    ativa: {suggestion.exceptionReasons.join('; ')}.
                  </Alert>
                )}
                <div className={styles.assignment}>
                  <SelectField
                    label="Veículo para a rota conjunta"
                    placeholder="Selecione um veículo disponível..."
                    value={selected[suggestion.id]?.vehicleId ?? ''}
                    options={suggestion.vehicleOptions.map((vehicle) => ({
                      value: vehicle.id,
                      label: `${vehicle.model} · ${vehicle.plate} · ${vehicle.capacity} lugares`,
                    }))}
                    onChange={(vehicleId) =>
                      setSelected((current) => ({
                        ...current,
                        [suggestion.id]: {
                          vehicleId,
                          driverId: current[suggestion.id]?.driverId ?? '',
                        },
                      }))
                    }
                  />
                  <SelectField
                    label="Motorista para a rota conjunta"
                    placeholder="Selecione um motorista disponível..."
                    value={selected[suggestion.id]?.driverId ?? ''}
                    options={suggestion.driverOptions.map((driver) => ({
                      value: driver.id,
                      label: `${driver.nome} · CNH ${driver.categoria} válida até ${new Date(`${driver.validade_cnh}T12:00:00`).toLocaleDateString('pt-BR')}`,
                    }))}
                    onChange={(driverId) =>
                      setSelected((current) => ({
                        ...current,
                        [suggestion.id]: {
                          vehicleId: current[suggestion.id]?.vehicleId ?? '',
                          driverId,
                        },
                      }))
                    }
                  />
                </div>
                {actionError[suggestion.id] && (
                  <Alert variant="danger">{actionError[suggestion.id]}</Alert>
                )}
                <div className={styles.actions}>
                  <Button
                    isLoading={savingId === suggestion.id}
                    disabled={
                      !selected[suggestion.id]?.vehicleId ||
                      !selected[suggestion.id]?.driverId
                    }
                    onClick={() =>
                      void schedule(
                        suggestion.id,
                        suggestion.requests.map((request) => request.id),
                      )
                    }
                  >
                    Agendar viagem compartilhada
                  </Button>
                </div>
              </article>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
