import { useCallback, useMemo, useState, type FormEvent } from 'react'
import { Car, Eye } from 'lucide-react'
import { useParams } from 'react-router-dom'
import { Alert } from '@/components/Alert'
import { BackLink } from '@/components/BackLink/BackLink'
import { Badge } from '@/components/Badge'
import { Button } from '@/components/Button'
import { ButtonLink } from '@/components/ButtonLink'
import { Card } from '@/components/Card'
import { PageHeader } from '@/components/PageHeader'
import { PageSkeleton } from '@/components/PageSkeleton/PageSkeleton'
import { StateMessage } from '@/components/StateMessage'
import { TextAreaField } from '@/components/TextAreaField'
import { useAsync } from '@/hooks/useAsync'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useSessionUser } from '@/layouts/AppLayout/useSessionUser'
import { canManageSvo } from '@/pages/requests/utils/requestPermissions'
import layout from '@/pages/requests/components/TripDetailsLayout.module.scss'
import { TripRoutePreview } from '@/pages/requests/components/TrackedTripMap'
import { svoAssignmentExamples } from '../data/svoExamples'
import { formatDate } from '@/utils/format'
import {
  cancelSvoAttendance,
  approveSvoAttendanceAutomatically,
  getSvoAttendance,
  rejectSvoAttendance,
  svoAssignmentPath,
} from '../services/svoApi'
import { steps } from '../formulario/svoFormFields'
import { SvoDocumentPreview } from './SvoDocumentPreview'
import styles from './AtendimentoSVODetailsPage.module.scss'

const groups = [2, 0, 1].map((index) => steps[index]!)
const narrativeFields = new Set(['historico', 'circunstancias', 'observacoes'])

export function AtendimentoSVODetailsPage() {
  const { id = '' } = useParams()
  const [selectedDocument, setSelectedDocument] = useState<{
    id: string
    type: string
    name: string
  } | null>(null)
  const [decision, setDecision] = useState<'reject' | 'cancel' | null>(null)
  const [reason, setReason] = useState('')
  const [savingDecision, setSavingDecision] = useState(false)
  const [decisionError, setDecisionError] = useState('')
  const example = svoAssignmentExamples.find((item) => item.id === id)
  const load = useCallback(
    () => (example ? Promise.resolve(null) : getSvoAttendance(id)),
    [example, id],
  )
  const result = useAsync(load)
  const permissions = useSessionUser()?.permissoes ?? []
  const canManage = canManageSvo(permissions)
  const canRegister = permissions.includes('svo:registrar')
  const attendance = result.status === 'success' ? result.data : null
  const responses = attendance?.respostas_formulario
  const location = responses?.localizacao ?? example?.location
  const attachments = responses?.documentos ?? example?.attachments
  const points = useMemo(() => (location ? [location] : []), [location])
  const address = attendance?.endereco_ocorrencia ?? example?.origin
  const registeredAt = attendance?.criado_em ?? example?.registeredAt
  const status = attendance?.status ?? (example ? 'Pendente' : undefined)
  const code = example?.code ?? attendance?.id.slice(0, 8)
  const values: Record<string, string | null | undefined> = example?.formValues ?? {
    ...responses?.campos,
    solicitante: attendance?.solicitante_nome,
    telefone: attendance?.solicitante_telefone,
    nomeFalecido: attendance?.falecido_nome,
    observacoes: attendance?.observacoes,
  }
  const title = code
    ? `Detalhes do Atendimento SVO #${code}`
    : 'Detalhes do Atendimento SVO'
  useDocumentTitle(title)

  async function submitDecision(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!decision || savingDecision || reason.trim().length < 3) return
    setSavingDecision(true)
    setDecisionError('')
    try {
      if (decision === 'reject') await rejectSvoAttendance(id, reason.trim())
      else await cancelSvoAttendance(id, reason.trim())
      setDecision(null)
      setReason('')
      result.reload()
    } catch (cause) {
      setDecisionError(
        cause instanceof Error
          ? cause.message
          : 'Não foi possível atualizar o atendimento.',
      )
    } finally {
      setSavingDecision(false)
    }
  }

  if (result.status === 'loading')
    return <PageSkeleton layout="requestDetails" label="Carregando atendimento SVO" />

  return (
    <div className={layout.page}>
      <PageHeader
        title={title}
        className={layout.header}
        subtitle={
          registeredAt
            ? `Registrado em ${new Date(registeredAt).toLocaleString('pt-BR')}`
            : undefined
        }
        breadcrumb={
          canManage || example ? (
            <BackLink
              showWhenInSidebar={permissions.includes('viagens:gerenciar')}
              to={`/viagens/solicitacoes?tipo=SVO${example ? '&exemplos=1' : ''}`}
            >
              Voltar para solicitações SVO
            </BackLink>
          ) : canRegister ? (
            <BackLink to="/viagens/atendimento-svo">Voltar para o registro SVO</BackLink>
          ) : undefined
        }
      />
      {result.status === 'error' && (
        <StateMessage
          variant="error"
          title="Não foi possível carregar o atendimento SVO."
          description={
            result.error instanceof Error ? result.error.message : 'Tente novamente.'
          }
          action={
            <Button variant="secondary" onClick={result.reload}>
              Tentar novamente
            </Button>
          }
        />
      )}
      {status && (
        <>
          <div>
            <Badge
              variant={
                status === 'Pendente' || status === 'Registrada' ? 'warning' : 'info'
              }
            >
              {status}
            </Badge>
            {example && (
              <Badge className={styles.demoBadge} variant="info">
                Demonstração
              </Badge>
            )}
          </div>
          <TripRoutePreview
            origin={address || 'Não definida'}
            destination="Não definido"
            points={points}
            mapLabel="Mapa do local da remoção"
            className={layout.map}
            notice={
              <Alert variant="warning">
                O destino da remoção não foi definido.
                {!location && ' O ponto de remoção não foi marcado no mapa.'}
              </Alert>
            }
          />
          <section
            className={`${layout.cards} ${layout.structured} ${styles.cards}`}
            aria-label="Informações do atendimento SVO"
          >
            {groups.map((group, index) => {
              const fields = group.fields.filter((field) => values[field.name])
              const isLocation = index === 0
              return (
                <Card
                  key={group.title}
                  title={group.title}
                  className={index === 2 ? layout.wide : undefined}
                >
                  {isLocation && fields.length === 0 && (
                    <p>{address || 'Endereço não informado.'}</p>
                  )}
                  {!isLocation && fields.length === 0 && <p>Nenhum dado informado.</p>}
                  {(fields.length > 0 || (isLocation && location)) && (
                    <dl className={layout.details}>
                      {fields.map(({ name, label, type }) => (
                        <div
                          key={name}
                          className={
                            narrativeFields.has(name)
                              ? `${layout.fullField} ${layout.callout} ${styles.narrative}`
                              : undefined
                          }
                        >
                          <dt>{label}</dt>
                          <dd>
                            {type === 'date' ? formatDate(values[name]!) : values[name]}
                          </dd>
                        </div>
                      ))}
                      {isLocation && location && (
                        <div>
                          <dt>Localização no mapa</dt>
                          <dd>
                            {location.lat.toFixed(5)}, {location.lng.toFixed(5)}
                          </dd>
                        </div>
                      )}
                    </dl>
                  )}
                </Card>
              )
            })}
            <Card title="Documentação">
              {attachments?.length ? (
                <dl className={layout.details}>
                  {attachments.map(({ tipo, nome }) => (
                    <div key={tipo} className={layout.callout}>
                      <dt>{tipo}</dt>
                      <dd>
                        {example || attendance?.documentos_disponiveis?.includes(tipo) ? (
                          <button
                            type="button"
                            className={styles.documentLink}
                            aria-label={`Visualizar ${nome}`}
                            aria-haspopup="dialog"
                            onClick={() =>
                              setSelectedDocument({ id, type: tipo, name: nome })
                            }
                          >
                            <Eye size={16} aria-hidden="true" />
                            <span>{nome}</span>
                          </button>
                        ) : (
                          <>
                            {nome}
                            <p>Arquivo indisponível</p>
                          </>
                        )}
                      </dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <p>Nenhum documento informado.</p>
              )}
            </Card>
            <Card
              title="Veículo atribuído"
              className={`${layout.assignment} ${styles.assignment}`}
              action={
                canManage && (example || status === 'Registrada') ? (
                  example ? (
                    <ButtonLink
                      variant={example ? 'primary-outline' : 'success'}
                      to={svoAssignmentPath(id)}
                      aria-label={
                        example
                          ? 'Atribuir veículo e motorista'
                          : 'Aprovar atendimento e atribuir veículo e motorista'
                      }
                      iconStart={<Car size={16} />}
                    >
                      {example ? 'Atribuir' : 'Aprovar e atribuir'}
                    </ButtonLink>
                  ) : (
                    <Button
                      disabled={savingDecision}
                      isLoading={savingDecision}
                      iconStart={<Car size={16} />}
                      onClick={async () => {
                        setSavingDecision(true)
                        setDecisionError('')
                        setDecision(null)
                        try {
                          await approveSvoAttendanceAutomatically(id)
                          result.reload()
                        } catch (cause) {
                          setDecisionError(
                            cause instanceof Error
                              ? cause.message
                              : 'Não foi possível aprovar e despachar o atendimento.',
                          )
                        } finally {
                          setSavingDecision(false)
                        }
                      }}
                    >
                      Aprovar e despachar automaticamente
                    </Button>
                  )
                ) : undefined
              }
            >
              {decisionError && !decision && (
                <Alert variant="danger">{decisionError}</Alert>
              )}
              {status === 'Registrada' && !example && (
                <p>
                  Aceite a solicitação após analisar os dados. O sistema escolherá o
                  primeiro motorista SVO ou coringa disponível e um veículo exclusivo SVO.
                </p>
              )}
              {attendance?.placa || attendance?.motorista_nome ? (
                <dl className={layout.details}>
                  <div>
                    <dt>Veículo</dt>
                    <dd>
                      {attendance.modelo} · {attendance.placa}
                    </dd>
                  </div>
                  <div>
                    <dt>Motorista</dt>
                    <dd>{attendance.motorista_nome}</dd>
                  </div>
                  <div>
                    <dt>Status da viagem</dt>
                    <dd>{attendance.viagem_status}</dd>
                  </div>
                </dl>
              ) : (
                <p className={layout.callout}>Veículo e motorista não informados.</p>
              )}
              {attendance?.motivo_recusa && (
                <p className={layout.callout}>
                  Motivo da recusa: {attendance.motivo_recusa}
                </p>
              )}
              {canManage &&
                !example &&
                !['Finalizada', 'Cancelada', 'Recusada'].includes(status ?? '') && (
                  <div className={styles.assignmentActions}>
                    {status === 'Registrada' && !example && (
                      <Button
                        variant="danger-outline"
                        disabled={savingDecision}
                        onClick={() => {
                          setDecision('reject')
                          setReason('')
                          setDecisionError('')
                        }}
                      >
                        Recusar atendimento
                      </Button>
                    )}
                    <Button
                      variant="danger"
                      disabled={savingDecision}
                      onClick={() => {
                        setDecision('cancel')
                        setReason('')
                        setDecisionError('')
                      }}
                    >
                      Cancelar atendimento
                    </Button>
                  </div>
                )}
              {decision && (
                <form className={styles.decisionForm} onSubmit={submitDecision}>
                  <p>
                    {decision === 'reject'
                      ? 'Informe o motivo da recusa.'
                      : 'Informe o motivo do cancelamento. A viagem vinculada também será cancelada.'}
                  </p>
                  <TextAreaField
                    label={
                      decision === 'reject'
                        ? 'Motivo da recusa'
                        : 'Motivo do cancelamento'
                    }
                    value={reason}
                    onChange={setReason}
                    maxLength={500}
                    required
                    disabled={savingDecision}
                  />
                  {decisionError && <p role="alert">{decisionError}</p>}
                  <div className={styles.assignmentActions}>
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={savingDecision}
                      onClick={() => setDecision(null)}
                    >
                      Voltar
                    </Button>
                    <Button
                      type="submit"
                      variant="danger"
                      isLoading={savingDecision}
                      disabled={reason.trim().length < 3}
                    >
                      Confirmar {decision === 'reject' ? 'recusa' : 'cancelamento'}
                    </Button>
                  </div>
                </form>
              )}
            </Card>
            <Card title="Histórico do atendimento" className={layout.wide}>
              {attendance?.historico?.length ? (
                <ol className={styles.history}>
                  {attendance.historico.map((entry) => (
                    <li key={entry.id}>
                      <strong>
                        {entry.status_anterior ? `${entry.status_anterior} → ` : ''}
                        {entry.status_novo}
                      </strong>
                      <time dateTime={entry.criado_em}>
                        {new Date(entry.criado_em).toLocaleString('pt-BR')}
                      </time>
                      {entry.motivo && <p>{entry.motivo}</p>}
                    </li>
                  ))}
                </ol>
              ) : (
                <p>Nenhuma mudança de status registrada.</p>
              )}
            </Card>
          </section>
        </>
      )}
      {selectedDocument?.id === id && (
        <SvoDocumentPreview
          key={`${id}:${selectedDocument.type}`}
          {...selectedDocument}
          example={example && { values: example.formValues, address: example.origin }}
          onClose={() => setSelectedDocument(null)}
        />
      )}
    </div>
  )
}
