import { useCallback, useEffect, useRef, useState } from 'react'
import { PageSkeleton } from '@/components/PageSkeleton/PageSkeleton'
import { useNavigate } from 'react-router-dom'
import { ButtonLink } from '@/components/ButtonLink'
import { Alert } from '@/components/Alert'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/Button'
import { BackLink } from '@/components/BackLink/BackLink'
import { useAsync } from '@/hooks/useAsync'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useSessionUser } from '@/layouts/AppLayout/useSessionUser'
import { getAvailableRequestVehicles } from '@/pages/vehicles/services/vehicleService'
import type { Vehicle } from '@/pages/vehicles/types'
import { RequestForm } from '../../components/RequestForm'
import { RouteCard } from '../../components/RouteCard'
import {
  REQUEST_FORM_ID,
  requestFieldId,
  useRequestForm,
} from '../../hooks/useRequestForm'
import { createRequest, getRequestOptions } from '../../services/requestService'
import {
  planRoute,
  type AddressSuggestion,
  type RoutePlan,
} from '../../services/routeService'
import type { GeoPoint } from '../../utils/routeGeometry'
import { canManageRequests } from '../../utils/requestPermissions'
import type { RequestInput } from '../../types'
import { toVehicleAvailabilityQuery } from '../../utils/requestRules'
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
  const [originSuggestion, setOriginSuggestion] = useState<AddressSuggestion | null>(null)
  const [destinationSuggestion, setDestinationSuggestion] =
    useState<AddressSuggestion | null>(null)
  const [isPlanningRoute, setIsPlanningRoute] = useState(false)
  const [routeError, setRouteError] = useState('')
  const optionsRequest = useAsync(getRequestOptions)
  const [availableVehicles, setAvailableVehicles] = useState<Vehicle[]>([])
  const [vehicleAvailabilityStatus, setVehicleAvailabilityStatus] = useState<
    'idle' | 'error' | 'loading' | 'success'
  >('idle')
  const [vehicleAvailabilityAttempt, setVehicleAvailabilityAttempt] = useState(0)
  const [preferenceNotice, setPreferenceNotice] = useState('')

  const form = useRequestForm(availableVehicles, async (input: RequestInput) => {
    if (!routePlan || new Date(routePlan.expiresAt).getTime() <= Date.now()) {
      setRoutePlan(null)
      throw new Error('Calcule a rota novamente antes de enviar a solicitação.')
    }
    await createRequest(input, routePlan.id)
    setIsSent(true)
  })

  const { date, departureTime, returnTime, passengers, vehicleId } = form.values
  const { setField } = form
  const vehicleIdRef = useRef(vehicleId)
  const availabilityQuery = toVehicleAvailabilityQuery({
    date,
    departureTime,
    returnTime,
    passengers,
  })
  const availabilityKey = availabilityQuery
    ? `${availabilityQuery.departureAt}|${availabilityQuery.returnAt}|${availabilityQuery.passengers}`
    : ''
  const [loadedAvailabilityKey, setLoadedAvailabilityKey] = useState('')
  const displayedAvailabilityStatus = !availabilityQuery
    ? 'idle'
    : loadedAvailabilityKey !== availabilityKey
      ? 'loading'
      : vehicleAvailabilityStatus
  const displayedVehicles =
    loadedAvailabilityKey === availabilityKey ? availableVehicles : []
  useEffect(() => {
    if (!canSelectVehicle || !availabilityKey) {
      return
    }

    let active = true
    let inFlight = false

    const refresh = async (attempt: number) => {
      if (inFlight) return
      inFlight = true
      setVehicleAvailabilityStatus('loading')
      try {
        const query = toVehicleAvailabilityQuery({
          date,
          departureTime,
          returnTime,
          passengers,
        })
        if (!query) return
        const vehicles = await getAvailableRequestVehicles(query)
        if (active && attempt === vehicleAvailabilityAttempt) {
          setAvailableVehicles(vehicles)
          setLoadedAvailabilityKey(availabilityKey)
          setVehicleAvailabilityStatus('success')
          if (
            vehicleIdRef.current &&
            !vehicles.some((vehicle) => vehicle.id === vehicleIdRef.current)
          ) {
            vehicleIdRef.current = ''
            setField('vehicleId', '')
            setPreferenceNotice(
              'O veículo escolhido deixou de estar disponível para esse período ou não comporta todos os passageiros. Escolha outra opção.',
            )
          } else setPreferenceNotice('')
        }
      } catch {
        if (active && attempt === vehicleAvailabilityAttempt) {
          setLoadedAvailabilityKey(availabilityKey)
          setVehicleAvailabilityStatus('error')
        }
      } finally {
        inFlight = false
      }
    }

    const initialRefresh = window.setTimeout(
      () => void refresh(vehicleAvailabilityAttempt),
      250,
    )
    const poll = window.setInterval(
      () => void refresh(vehicleAvailabilityAttempt),
      30_000,
    )
    return () => {
      active = false
      window.clearTimeout(initialRefresh)
      window.clearInterval(poll)
    }
  }, [
    canSelectVehicle,
    availabilityKey,
    date,
    departureTime,
    returnTime,
    passengers,
    vehicleAvailabilityAttempt,
    setField,
  ])

  const reloadVehicles = useCallback(
    () => setVehicleAvailabilityAttempt((attempt) => attempt + 1),
    [],
  )

  async function calculateRoute() {
    setIsPlanningRoute(true)
    setRouteError('')
    setRoutePlan(null)
    try {
      setRoutePlan(
        await planRoute(
          form.values.origin,
          form.values.destination,
          originSuggestion,
          destinationSuggestion,
        ),
      )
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
    if (field === 'origin') setOriginSuggestion(null)
    else setDestinationSuggestion(null)
    form.setField(field, value)
  }

  function selectAddress(field: 'origin' | 'destination', suggestion: AddressSuggestion) {
    setRoutePlan(null)
    setRouteError('')
    if (field === 'origin') setOriginSuggestion(suggestion)
    else setDestinationSuggestion(suggestion)
    form.setField(field, suggestion.label)
  }

  useEffect(() => {
    if (!isSent || !requestHistoryPath) return
    const timer = setTimeout(() => navigate(requestHistoryPath), REDIRECT_DELAY_MS)
    return () => clearTimeout(timer)
  }, [isSent, navigate, requestHistoryPath])

  if (!user || optionsRequest.status === 'loading')
    return (
      <PageSkeleton layout="requestForm" label="Carregando dados da solicitação..." />
    )
  const sectors = optionsRequest.status === 'success' ? optionsRequest.data.setores : []

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <PageHeader
          title="Solicitar Veículo"
          breadcrumb={
            <BackLink to={backPath} showWhenInSidebar={canManageTrips}>
              {backLabel}
            </BackLink>
          }
          subtitle="Preencha os dados abaixo para solicitar uma viagem institucional."
        />
        {user.perfis?.includes('gestor_frota') && managesRequests && (
          <ButtonLink variant="secondary" to="/viagens/solicitacoes">
            Ver solicitações pendentes
          </ButtonLink>
        )}
      </div>

      <RouteCard
        className={styles.route}
        formId={REQUEST_FORM_ID}
        originId={requestFieldId('origin')}
        destinationId={requestFieldId('destination')}
        origin={form.values.origin}
        destination={form.values.destination}
        onOriginChange={(value) => changeAddress('origin', value)}
        onDestinationChange={(value) => changeAddress('destination', value)}
        onOriginSelect={(suggestion) => selectAddress('origin', suggestion)}
        onDestinationSelect={(suggestion) => selectAddress('destination', suggestion)}
        originError={form.errors.origin}
        destinationError={form.errors.destination}
        isDisabled={form.isSubmitting || isPlanningRoute}
        isCalculating={isPlanningRoute}
        canCalculate={
          form.values.origin.trim().length >= 3 &&
          form.values.destination.trim().length >= 3
        }
        routePoints={routePlan?.points ?? EMPTY_ROUTE_POINTS}
        usesGeoapify={
          routePlan?.provider === 'Geoapify' ||
          originSuggestion?.provider === 'Geoapify' ||
          destinationSuggestion?.provider === 'Geoapify'
        }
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
        vehicles={displayedVehicles}
        canSelectVehicle={canSelectVehicle}
        vehiclesStatus={displayedAvailabilityStatus}
        onReloadVehicles={reloadVehicles}
        onVehicleChange={(id) => {
          vehicleIdRef.current = id
          setField('vehicleId', id)
        }}
        canSubmit={
          Boolean(routePlan) &&
          optionsRequest.status === 'success' &&
          (!form.values.vehicleId ||
            (displayedAvailabilityStatus === 'success' &&
              displayedVehicles.some((vehicle) => vehicle.id === form.values.vehicleId)))
        }
        notice={
          isSent ? (
            <Alert variant="success">
              Solicitação enviada! Aguardando aprovação do gestor.
            </Alert>
          ) : preferenceNotice ? (
            <Alert variant="warning">{preferenceNotice}</Alert>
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
