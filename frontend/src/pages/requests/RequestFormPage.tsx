import { useEffect, useState } from 'react'
import { PageSkeleton } from '@/components/PageSkeleton/PageSkeleton'
import { useNavigate } from 'react-router-dom'
import { Alert } from '@/components/Alert'
import { PageHeader } from '@/components/PageHeader'
import { BackLink } from '@/components/BackLink/BackLink'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useSessionUser } from '@/layouts/AppLayout/useSessionUser'
import { useVehicles } from '@/pages/vehicles/hooks/useVehicles'
import { RequestForm } from './components/RequestForm'
import { RouteCard } from './components/RouteCard'
import { REQUEST_FORM_ID, requestFieldId, useRequestForm } from './hooks/useRequestForm'
import { createRequest } from './services/requestService'
import type { RequestInput } from './types'
import styles from './RequestFormPage.module.scss'

// Tempo para o aviso de envio ser lido (e anunciado) antes do redirecionamento.
export const REDIRECT_DELAY_MS = 2000

/** Solicitação de veículo (`/viagens/solicitar`). */
export function RequestFormPage() {
  useDocumentTitle('Solicitar Veículo')
  const navigate = useNavigate()
  const user = useSessionUser()
  const canSelectVehicle = user?.permissoes.includes('veiculos:ler') ?? false
  const canManageTrips = user?.permissoes.includes('viagens:gerenciar') ?? false
  const canReadOwnRequests =
    user?.permissoes.includes('solicitacoes:ler-proprias') ?? false
  const requestHistoryPath =
    !canManageTrips && canReadOwnRequests
      ? '/viagens/minhas-solicitacoes'
      : '/viagens/solicitacoes'
  const backPath = canManageTrips ? '/viagens' : requestHistoryPath
  const backLabel = canManageTrips
    ? 'Voltar para o Painel de Viagens'
    : canReadOwnRequests
      ? 'Voltar ao histórico das minhas solicitações'
      : 'Voltar para as solicitações pendentes'
  const [isSent, setIsSent] = useState(false)
  const vehiclesRequest = useVehicles(canSelectVehicle)
  // Só veículos disponíveis podem ser indicados como preferência.
  const vehicles =
    vehiclesRequest.status === 'success'
      ? vehiclesRequest.data.filter((vehicle) => vehicle.status === 'ativo')
      : []

  async function handleSubmit(input: RequestInput) {
    await createRequest(input)
    setIsSent(true)
  }

  const form = useRequestForm(vehicles, handleSubmit)

  useEffect(() => {
    if (!isSent) return
    const timer = setTimeout(() => navigate(requestHistoryPath), REDIRECT_DELAY_MS)
    return () => clearTimeout(timer)
  }, [isSent, navigate, requestHistoryPath])

  if (!user || vehiclesRequest.status === 'loading')
    return <PageSkeleton layout="requestForm" label="Carregando veículos..." />

  return (
    <div className={styles.page}>
      <PageHeader
        className={styles.header}
        title="Solicitar Veículo"
        breadcrumb={<BackLink to={backPath}>{backLabel}</BackLink>}
        subtitle="Preencha os dados abaixo para solicitar uma viagem institucional."
      />

      <RouteCard
        className={styles.route}
        formId={REQUEST_FORM_ID}
        originId={requestFieldId('origin')}
        destinationId={requestFieldId('destination')}
        origin={form.values.origin}
        destination={form.values.destination}
        onOriginChange={(value) => form.setField('origin', value)}
        onDestinationChange={(value) => form.setField('destination', value)}
        originError={form.errors.origin}
        destinationError={form.errors.destination}
        isDisabled={form.isSubmitting}
      />

      <RequestForm
        id={REQUEST_FORM_ID}
        className={styles.form}
        form={form}
        vehicles={vehicles}
        canSelectVehicle={canSelectVehicle}
        vehiclesStatus={vehiclesRequest.status}
        onReloadVehicles={vehiclesRequest.reload}
        notice={
          isSent && (
            <Alert variant="success">
              Solicitação enviada! Aguardando aprovação do gestor.
            </Alert>
          )
        }
      />
    </div>
  )
}
