import { useEffect, useState } from 'react'
import { PageSkeleton } from '@/components/PageSkeleton/PageSkeleton'
import { Link, useNavigate } from 'react-router-dom'
import { Alert } from '@/components/Alert'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/Button'
import { BackLink } from '@/components/BackLink/BackLink'
import { useAsync } from '@/hooks/useAsync'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useSessionUser } from '@/layouts/AppLayout/useSessionUser'
import { useVehicles } from '@/pages/vehicles/hooks/useVehicles'
import { RequestForm } from '../../components/RequestForm'
import { RouteCard } from '../../components/RouteCard'
import {
  REQUEST_FORM_ID,
  requestFieldId,
  useRequestForm,
} from '../../hooks/useRequestForm'
import { createRequest, getRequestOptions } from '../../services/requestService'
import { planRoute, type RoutePlan } from '../../services/routeService'
import type { GeoPoint } from '../../utils/routeGeometry'
import { canManageRequests } from '../../utils/requestPermissions'
import type { RequestInput } from '../../types'
import styles from './RequestFormPage.module.scss'

// Tempo para o aviso de envio ser lido (e anunciado) antes do redirecionamento.
export const REDIRECT_DELAY_MS = 2000
const EMPTY_ROUTE_POINTS: GeoPoint[] = []

/** Solicitação de veículo (`/viagens/solicitar`). */
export function RequestFormPage() {
  useDocumentTitle('Solicitar Veículo')
  const navigate = useNavigate()
  const user = useSessionUser()
  const canSelectVehicle = user?.permissoes.includes('veiculos:ler') ?? false
  const canManageTrips = user?.permissoes.includes('viagens:gerenciar') ?? false
  const managesRequests = canManageRequests(user?.permissoes ?? [])
  const canReadOwnRequests =
    user?.permissoes.some((permission) =>
      ['solicitacoes:ler-proprias', 'solicitacoes:ler-setor'].includes(permission),
    ) ?? false
  const requestHistoryPath = managesRequests
    ? '/viagens/solicitacoes'
    : canReadOwnRequests
      ? '/viagens/minhas-solicitacoes'
      : null
  const backPath = canManageTrips ? '/viagens' : (requestHistoryPath ?? '/perfil')
  const backLabel = canManageTrips
    ? 'Voltar para o Painel de Viagens'
    : canReadOwnRequests
      ? 'Voltar ao histórico das minhas solicitações'
      : 'Voltar para o perfil'
  const [isSent, setIsSent] = useState(false)
  const [routePlan, setRoutePlan] = useState<RoutePlan | null>(null)
  const [isPlanningRoute, setIsPlanningRoute] = useState(false)
  const [routeError, setRouteError] = useState('')
  const vehiclesRequest = useVehicles(canSelectVehicle)
  const optionsRequest = useAsync(getRequestOptions)
  // Só veículos disponíveis podem ser indicados como preferência.
  const vehicles =
    vehiclesRequest.status === 'success'
      ? vehiclesRequest.data.filter((vehicle) => vehicle.status === 'ativo')
      : []

  const form = useRequestForm(vehicles, async (input: RequestInput) => {
    if (!routePlan || new Date(routePlan.expiresAt).getTime() <= Date.now()) {
      setRoutePlan(null)
      throw new Error('Calcule a rota novamente antes de enviar a solicitação.')
    }
    await createRequest(input, routePlan.id)
    setIsSent(true)
  })

  async function calculateRoute() {
    setIsPlanningRoute(true)
    setRouteError('')
    setRoutePlan(null)
    try {
      setRoutePlan(await planRoute(form.values.origin, form.values.destination))
    } catch (cause) {
      setRouteError(
        cause instanceof Error ? cause.message : 'Não foi possível calcular a rota.',
      )
    } finally {
      setIsPlanningRoute(false)
    }
  }

  function changeAddress(field: 'origin' | 'destination', value: string) {
    setRoutePlan(null)
    setRouteError('')
    form.setField(field, value)
  }

  useEffect(() => {
    if (!isSent || !requestHistoryPath) return
    const timer = setTimeout(() => navigate(requestHistoryPath), REDIRECT_DELAY_MS)
    return () => clearTimeout(timer)
  }, [isSent, navigate, requestHistoryPath])

  if (
    !user ||
    vehiclesRequest.status === 'loading' ||
    optionsRequest.status === 'loading'
  )
    return (
      <PageSkeleton layout="requestForm" label="Carregando dados da solicitação..." />
    )
  const sectors = optionsRequest.status === 'success' ? optionsRequest.data.setores : []

  return (
    <div className={styles.page}>
      <PageHeader
        className={styles.header}
        title="Solicitar Veículo"
        breadcrumb={<BackLink to={backPath}>{backLabel}</BackLink>}
        subtitle="Preencha os dados abaixo para solicitar uma viagem institucional."
      />
      {requestHistoryPath && (
        <Link to={requestHistoryPath}>
          {managesRequests
            ? 'Ver solicitações pendentes'
            : 'Acompanhar minhas solicitações'}
        </Link>
      )}

      <RouteCard
        className={styles.route}
        formId={REQUEST_FORM_ID}
        originId={requestFieldId('origin')}
        destinationId={requestFieldId('destination')}
        origin={form.values.origin}
        destination={form.values.destination}
        onOriginChange={(value) => changeAddress('origin', value)}
        onDestinationChange={(value) => changeAddress('destination', value)}
        originError={form.errors.origin}
        destinationError={form.errors.destination}
        isDisabled={form.isSubmitting || isPlanningRoute}
        isCalculating={isPlanningRoute}
        canCalculate={
          form.values.origin.trim().length >= 3 &&
          form.values.destination.trim().length >= 3
        }
        routePoints={routePlan?.points ?? EMPTY_ROUTE_POINTS}
        routeSummary={
          routePlan
            ? `${(routePlan.distanceMeters / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} km · ${Math.ceil(routePlan.durationSeconds / 60)} min · ${routePlan.origin.address} → ${routePlan.destination.address}`
            : undefined
        }
        routeError={routeError}
        onCalculate={calculateRoute}
      />

      <RequestForm
        id={REQUEST_FORM_ID}
        className={styles.form}
        form={form}
        sectors={sectors}
        vehicles={vehicles}
        canSelectVehicle={canSelectVehicle}
        vehiclesStatus={vehiclesRequest.status}
        onReloadVehicles={vehiclesRequest.reload}
        canSubmit={Boolean(routePlan) && optionsRequest.status === 'success'}
        notice={
          isSent ? (
            <Alert variant="success">
              Solicitação enviada! Aguardando aprovação do gestor.
            </Alert>
          ) : optionsRequest.status === 'error' ? (
            <Alert
              variant="warning"
              action={
                <Button variant="secondary" onClick={optionsRequest.reload}>
                  Tentar novamente
                </Button>
              }
            >
              Não foi possível carregar setores e categorias do banco. O envio ficará
              indisponível até a conexão ser restabelecida.
            </Alert>
          ) : undefined
        }
      />
    </div>
  )
}
