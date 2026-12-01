import { useCallback, useMemo, useState } from 'react'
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
import { useAsync } from '@/hooks/useAsync'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import layout from '@/pages/requests/components/TripDetailsLayout.module.scss'
import { TripRoutePreview } from '@/pages/requests/components/TrackedTripMap'
import { svoAssignmentExamples } from '../data/svoExamples'
import { formatDate } from '@/utils/format'
import { getSvoAttendance, svoAssignmentPath } from '../services/svoApi'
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
  const example = svoAssignmentExamples.find((item) => item.id === id)
  const load = useCallback(
    () => (example ? Promise.resolve(null) : getSvoAttendance(id)),
    [example, id],
  )
  const result = useAsync(load)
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
          <BackLink to={`/viagens/solicitacoes?tipo=SVO${example ? '&exemplos=1' : ''}`}>
            Voltar para solicitações SVO
          </BackLink>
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
                <ButtonLink
                  variant="secondary"
                  className={layout.assign}
                  to={svoAssignmentPath(id)}
                  aria-label="Atribuir veículo e motorista"
                  iconStart={<Car size={16} />}
                >
                  Atribuir
                </ButtonLink>
              }
            >
              <p className={layout.callout}>Veículo e motorista não informados.</p>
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
