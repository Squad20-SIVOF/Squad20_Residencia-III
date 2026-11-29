import { useCallback, useMemo, useState } from 'react'
import { Alert } from '@/components/Alert'
import { Button } from '@/components/Button'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { DataTable, type DataTableColumn } from '@/components/DataTable'
import { LoadingState } from '@/components/LoadingState/LoadingState'
import { PageHeader } from '@/components/PageHeader'
import { SelectField } from '@/components/SelectField'
import { StateMessage } from '@/components/StateMessage'
import { TextField } from '@/components/TextField'
import { currentUser } from '@/service/authService'
import { useAsync } from '@/hooks/useAsync'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { FineForm } from './FineForm'
import { fineService } from './services/fineService'
import type { Fine, FineInput, FineOptions, FineStatus } from './types'
import styles from './FinesPage.module.scss'

type FineFilter = 'Todas' | FineStatus
interface PageData {
  canRead: boolean
  canManage: boolean
  rows: Fine[]
  options: FineOptions | null
}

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
  const load = useCallback(async (): Promise<PageData> => {
    const user = await currentUser()
    const canRead = user.permissoes.includes('multas:ler')
    const canManage = user.permissoes.includes('multas:gerenciar')
    if (!canRead) return { canRead, canManage, rows: [], options: null }
    const [rows, options] = await Promise.all([
      fineService.list(),
      canManage ? fineService.options() : Promise.resolve(null),
    ])
    return { canRead, canManage, rows, options }
  }, [])
  const request = useAsync(load)
  const data = request.status === 'success' ? request.data : null
  const filtered = useMemo(() => {
    const query = search.trim().toLocaleLowerCase('pt-BR')
    return (data?.rows ?? []).filter((row) => {
      const matchesStatus = status === 'Todas' || row.status === status
      const matchesSearch =
        !query ||
        `${row.placa ?? ''} ${row.modelo ?? ''} ${row.motorista_nome ?? ''} ${row.descricao} ${row.auto_infracao ?? ''}`
          .toLocaleLowerCase('pt-BR')
          .includes(query)
      return matchesStatus && matchesSearch
    })
  }, [data?.rows, search, status])

  async function save(input: FineInput) {
    if (!data?.canManage || saving) return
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
    if (!deleting || !data?.canManage || saving) return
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
      render: (row) => <span className={styles.status}>{row.status}</span>,
    },
  ]

  if (request.status === 'loading') return <LoadingState label="Carregando multas" />
  if (request.status === 'error') {
    return (
      <StateMessage
        variant="error"
        title="Não foi possível carregar multas"
        description={request.error instanceof Error ? request.error.message : undefined}
        action={<Button onClick={request.reload}>Tentar novamente</Button>}
      />
    )
  }
  if (!data?.canRead) {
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
      <div className={styles.header}>
        <PageHeader
          title="Multas"
          subtitle="Registre infrações e acompanhe pagamentos e recursos."
        />
        {data.canManage && editing === undefined && (
          <Button onClick={() => setEditing(null)}>Registrar multa</Button>
        )}
      </div>
      {mutationError && <Alert variant="danger">{mutationError}</Alert>}
      {editing !== undefined && data.canManage && data.options && (
        <FineForm
          fine={editing}
          options={data.options}
          onCancel={() => setEditing(undefined)}
          onSave={save}
        />
      )}
      <div className={styles.toolbar}>
        <TextField
          className={styles.filter}
          label="Buscar multa"
          type="search"
          value={search}
          onChange={setSearch}
        />
        <SelectField
          className={styles.filter}
          label="Situação"
          value={status}
          options={[
            { value: 'Todas', label: 'Todas as situações' },
            ...(['Pendente', 'Paga', 'Recurso', 'Cancelada'] as const).map((value) => ({
              value,
              label: value,
            })),
          ]}
          onChange={setStatus}
        />
      </div>
      {filtered.length === 0 ? (
        <StateMessage
          title={
            data.rows.length ? 'Nenhuma multa encontrada' : 'Nenhuma multa registrada'
          }
          description={
            data.rows.length
              ? 'Ajuste a busca ou o filtro.'
              : 'Registre uma infração para acompanhar sua situação.'
          }
        />
      ) : (
        <DataTable
          caption="Multas registradas"
          rows={filtered}
          columns={columns}
          getRowKey={(row) => row.id}
          renderActions={
            data.canManage
              ? (row) => (
                  <div className={styles.actions}>
                    <Button variant="secondary" onClick={() => setEditing(row)}>
                      Editar
                    </Button>
                    <Button variant="danger" onClick={() => setDeleting(row)}>
                      Excluir
                    </Button>
                  </div>
                )
              : undefined
          }
        />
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
