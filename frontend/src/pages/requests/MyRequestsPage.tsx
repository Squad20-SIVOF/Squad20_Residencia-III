import { useCallback, useState } from 'react'
import { Link } from 'react-router-dom'
import { Badge } from '@/components/Badge'
import { Button } from '@/components/Button'
import { ButtonLink } from '@/components/ButtonLink'
import { LoadingState } from '@/components/LoadingState/LoadingState'
import { PageHeader } from '@/components/PageHeader'
import { Pagination, TABLE_PAGE_SIZE } from '@/components/Pagination'
import { StateMessage } from '@/components/StateMessage'
import { useAsync } from '@/hooks/useAsync'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { formatShortDateTime } from '@/utils/format'
import { listOwnRequests } from './services/requestApi'
import type { RequestRecord } from './services/requestApi'
import styles from './MyRequestsPage.module.scss'

const statusVariant = (status: string) => {
  if (status === 'Pendente') return 'warning'
  if (status === 'Agendada' || status === 'Aprovada') return 'success'
  if (status === 'Recusada') return 'danger'
  return 'neutral'
}

function RequestItem({ request }: { request: RequestRecord }) {
  const code = request.id.slice(0, 8).toUpperCase()
  return (
    <article className={styles.item}>
      <div className={styles.itemHeader}>
        <div>
          <h2>Solicitação #{code}</h2>
          <p>{formatShortDateTime(request.criado_em)}</p>
        </div>
        <Badge variant={statusVariant(request.status)}>{request.status}</Badge>
      </div>
      <dl className={styles.details}>
        <div>
          <dt>Origem</dt>
          <dd>{request.origem || 'Não informada'}</dd>
        </div>
        <div>
          <dt>Destino</dt>
          <dd>{request.destino || 'Não informado'}</dd>
        </div>
        <div>
          <dt>Data necessária</dt>
          <dd>{formatShortDateTime(request.data_necessidade)}</dd>
        </div>
        <div>
          <dt>Setor</dt>
          <dd>{request.setor_nome || request.setor || 'Não informado'}</dd>
        </div>
      </dl>
      <ButtonLink
        variant="secondary"
        to={`/viagens/solicitacoes/${encodeURIComponent(request.id)}`}
      >
        Ver detalhes e histórico
      </ButtonLink>
    </article>
  )
}

export function MyRequestsPage() {
  useDocumentTitle('Histórico das minhas solicitações')
  const [page, setPage] = useState(1)
  const load = useCallback(() => listOwnRequests(page, TABLE_PAGE_SIZE), [page])
  const result = useAsync(load)

  if (result.status === 'loading')
    return <LoadingState label="Carregando seu histórico de solicitações" />

  return (
    <section className={styles.page}>
      <PageHeader
        title="Minhas solicitações"
        subtitle="Histórico dos pedidos enviados pela sua conta."
        breadcrumb={<Link to="/">Voltar ao resumo</Link>}
      />
      {result.status === 'error' ? (
        <StateMessage
          variant="error"
          title="Não foi possível carregar o histórico."
          description={
            result.error instanceof Error ? result.error.message : 'Tente novamente.'
          }
          action={<Button onClick={result.reload}>Tentar novamente</Button>}
        />
      ) : result.data.total === 0 ? (
        <StateMessage
          title="Você ainda não enviou solicitações."
          action={<ButtonLink to="/viagens/solicitar">Criar solicitação</ButtonLink>}
        />
      ) : (
        <>
          <div className={styles.list}>
            {result.data.dados.map((request) => (
              <RequestItem key={request.id} request={request} />
            ))}
          </div>
          <Pagination
            itemLabel="solicitações"
            shownCount={result.data.dados.length}
            totalCount={result.data.total}
            currentPage={result.data.pagina}
            totalPages={Math.max(1, Math.ceil(result.data.total / result.data.limite))}
            hasPrevious={result.data.pagina > 1}
            hasNext={
              result.data.pagina < Math.ceil(result.data.total / result.data.limite)
            }
            onPrevious={() => setPage((current) => Math.max(1, current - 1))}
            onNext={() => setPage((current) => current + 1)}
          />
        </>
      )}
    </section>
  )
}
