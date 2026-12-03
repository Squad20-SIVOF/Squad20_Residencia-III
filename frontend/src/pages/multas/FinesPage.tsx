import { useCallback, useMemo, useState } from 'react'
import { Badge } from '@/components/Badge'
import { Alert } from '@/components/Alert'
import { Button } from '@/components/Button'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { DataTable, TablePanel, type DataTableColumn } from '@/components/DataTable'
import { PageSkeleton } from '@/components/PageSkeleton/PageSkeleton'
import { Pagination, TABLE_PAGE_SIZE } from '@/components/Pagination'
import { PageHeader } from '@/components/PageHeader'
import headerStyles from '@/components/PageHeader/PageHeader.module.scss'
import { SelectField } from '@/components/SelectField'
import { StateMessage } from '@/components/StateMessage'
import { TextField } from '@/components/TextField'
import { Toolbar } from '@/components/Toolbar'
import { useSessionUser } from '@/layouts/AppLayout/useSessionUser'
import { useAsync } from '@/hooks/useAsync'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { FineForm } from './FineForm'
import { fineService } from './services/fineService'
import type { Fine, FineInput, FineStatus } from './types'
import styles from './FinesPage.module.scss'

type FineFilter = 'Todas' | FineStatus
const statusVariant = {
  Pendente: 'warning',
  Paga: 'success',
  Recurso: 'info',
  Cancelada: 'neutral',
} as const

const money = (value: number | string) =>
  Number(value).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

export function FinesPage() {
  useDocumentTitle('Multas')
  const [editing, setEditing] = useState<Fine | null | undefined>(undefined)
  const [deleting, setDeleting] = useState<Fine | null>(null)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<FineFilter>('Todas')
  const [mutationError, setMutationError] = useState('')
  const [saving, setSaving] = useState(false)
  const [page, setPage] = useState(1)
  const permissions = useSessionUser()?.permissoes
  const canRead = permissions?.includes('multas:ler') === true
  const canManage = permissions?.includes('multas:gerenciar') === true
  const load = useCallback(
    () => (canRead ? fineService.list() : Promise.resolve([])),
    [canRead],
  )
  const request = useAsync(load)
  const data = request.status === 'success' ? request.data : null
  const isEditing = editing !== undefined && canManage
  const loadOptions = useCallback(
    () => (isEditing ? fineService.options() : Promise.resolve(null)),
    [isEditing],
  )
  const options = useAsync(loadOptions)
  const filtered = useMemo(() => {
    const query = search.trim().toLocaleLowerCase('pt-BR')
    return (data ?? []).filter((row) => {
      const matchesStatus = status === 'Todas' || row.status === status
      const matchesSearch =
        !query ||
        `${row.placa ?? ''} ${row.modelo ?? ''} ${row.motorista_nome ?? ''} ${row.descricao} ${row.auto_infracao ?? ''}`
          .toLocaleLowerCase('pt-BR')
          .includes(query)
      return matchesStatus && matchesSearch
    })
  }, [data, search, status])

  const totalPages = Math.max(1, Math.ceil(filtered.length / TABLE_PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const visibleRows = filtered.slice(
    (currentPage - 1) * TABLE_PAGE_SIZE,
    currentPage * TABLE_PAGE_SIZE,
  )

  async function save(input: FineInput) {
    if (!canManage || saving) return
    setSaving(true)
    setMutationError('')
    try {
      if (editing) await fineService.update(editing.id, input)
      else await fineService.create(input)
      setEditing(undefined)
      request.reload()
    } catch (cause) {
      setMutationError(
        cause instanceof Error ? cause.message : 'Não foi possível salvar.',
      )
      throw cause
    } finally {
      setSaving(false)
    }
  }

  async function remove() {
    if (!deleting || !canManage || saving) return
    setSaving(true)
    setMutationError('')
    try {
      await fineService.remove(deleting.id)
      setDeleting(null)
      request.reload()
    } catch (cause) {
      setMutationError(
        cause instanceof Error ? cause.message : 'Não foi possível remover.',
      )
      setDeleting(null)
    } finally {
      setSaving(false)
    }
  }

  const columns: DataTableColumn<Fine>[] = [
    {
      key: 'date',
      header: 'Infração',
      minWidth: 8,
      isPrimary: true,
      isRowHeader: true,
      render: (row) => (
        <>
          <strong>
            {new Date(`${row.data_infracao.slice(0, 10)}T12:00:00`).toLocaleDateString(
              'pt-BR',
            )}
          </strong>
          <span className={styles.muted}>{row.auto_infracao || row.descricao}</span>
        </>
      ),
    },
    {
      key: 'vehicle',
      header: 'Veículo',
      minWidth: 8,
      render: (row) => `${row.placa ?? 'Veículo removido'} · ${row.modelo ?? ''}`,
    },
    {
      key: 'driver',
      header: 'Motorista',
      render: (row) => row.motorista_nome ?? 'Não informado',
    },
    {
      key: 'severity',
      header: 'Gravidade',
      render: (row) => `${row.gravidade} · ${row.pontos} pts`,
    },
    {
      key: 'amount',
      header: 'Valor',
      render: (row) => <span className={styles.value}>{money(row.valor)}</span>,
    },
    {
      key: 'status',
      header: 'Situação',
      render: (row) => <Badge variant={statusVariant[row.status]}>{row.status}</Badge>,
    },
  ]

  if (request.status === 'loading')
    return <PageSkeleton layout="operationalList" label="Carregando multas" />
  if (request.status === 'error') {
    return (
      <div className={styles.page}>
        <PageHeader title="Multas" />
        <StateMessage
          variant="error"
          title="Não foi possível carregar multas"
          description={request.error instanceof Error ? request.error.message : undefined}
          action={<Button onClick={request.reload}>Tentar novamente</Button>}
        />
      </div>
    )
  }
  if (!canRead || !data) {
    return (
      <StateMessage
        variant="error"
        title="Acesso não autorizado"
        description="Seu perfil não tem a permissão multas:ler."
      />
    )
  }

  return (
    <div className={styles.page}>
      <div className={headerStyles.withAction}>
        <PageHeader
          title="Multas"
          subtitle="Registre infrações e acompanhe pagamentos e recursos."
        />
        {isEditing && options.status !== 'success' && (
          <Button variant="secondary" onClick={() => setEditing(undefined)}>
            Voltar à lista
          </Button>
        )}
        {canManage && editing === undefined && (
          <Button className={headerStyles.primaryAction} onClick={() => setEditing(null)}>
            + Registrar multa
          </Button>
        )}
      </div>
      {mutationError && <Alert variant="danger">{mutationError}</Alert>}
      {isEditing && options.status === 'loading' && (
        <PageSkeleton layout="maintenanceForm" label="Carregando formulário de multa" />
      )}
      {isEditing && options.status === 'error' && (
        <Alert
          variant="danger"
          action={
            <Button variant="secondary" onClick={options.reload}>
              Tentar novamente
            </Button>
          }
        >
          Não foi possível carregar os veículos e motoristas para o formulário.
        </Alert>
      )}
      {isEditing && options.status === 'success' && options.data && (
        <FineForm
          fine={editing ?? null}
          options={options.data}
          onCancel={() => setEditing(undefined)}
          onSave={save}
        />
      )}
      {!isEditing && (
        <>
          <Toolbar label="Filtros de multas">
            <TextField
              label="Buscar multa"
              type="search"
              placeholder="Buscar nos registros..."
              value={search}
              onChange={(value) => {
                setSearch(value)
                setPage(1)
              }}
            />
            <SelectField
              label="Situação"
              value={status}
              options={[
                { value: 'Todas', label: 'Todas as situações' },
                ...(['Pendente', 'Paga', 'Recurso', 'Cancelada'] as const).map(
                  (value) => ({
                    value,
                    label: value,
                  }),
                ),
              ]}
              onChange={(value) => {
                setStatus(value)
                setPage(1)
              }}
            />
          </Toolbar>
          <TablePanel
            title="Multas registradas"
            recordCount={filtered.length}
            footer={
              <Pagination
                itemLabel="multas"
                shownCount={visibleRows.length}
                totalCount={filtered.length}
                currentPage={currentPage}
                totalPages={totalPages}
                hasPrevious={currentPage > 1}
                hasNext={currentPage < totalPages}
                onPrevious={() => setPage(currentPage - 1)}
                onNext={() => setPage(currentPage + 1)}
              />
            }
          >
            {filtered.length === 0 ? (
              <StateMessage
                title={
                  data.length ? 'Nenhuma multa encontrada' : 'Nenhuma multa registrada'
                }
                description={
                  data.length
                    ? 'Ajuste a busca ou o filtro.'
                    : 'Registre uma infração para acompanhar sua situação.'
                }
              />
            ) : (
              <DataTable
                caption="Multas registradas"
                rows={visibleRows}
                columns={columns}
                getRowKey={(row) => row.id}
                renderActions={
                  canManage
                    ? (row) => (
                        <>
                          <Button variant="secondary" onClick={() => setEditing(row)}>
                            Editar
                          </Button>
                          <Button
                            variant="danger-outline"
                            data-table-destructive
                            onClick={() => setDeleting(row)}
                          >
                            Excluir
                          </Button>
                        </>
                      )
                    : undefined
                }
              />
            )}
          </TablePanel>
        </>
      )}
      <ConfirmDialog
        isOpen={deleting !== null}
        title="Excluir multa?"
        description={`A multa ${deleting?.auto_infracao || deleting?.id.slice(0, 8) || ''} será removida permanentemente.`}
        confirmLabel={saving ? 'Excluindo…' : 'Excluir multa'}
        isDestructive
        onConfirm={remove}
        onCancel={() => setDeleting(null)}
      />
    </div>
  )
}
