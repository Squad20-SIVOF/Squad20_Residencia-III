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
import { SupplierForm } from './SupplierForm'
import { supplierService } from './services/supplierService'
import type { ContractType, Supplier, SupplierInput } from './types'
import styles from './SuppliersPage.module.scss'

type ContractFilter = 'todos' | ContractType

export function SuppliersPage() {
  useDocumentTitle('Fornecedores')
  const [editing, setEditing] = useState<Supplier | null | undefined>(undefined)
  const [deleting, setDeleting] = useState<Supplier | null>(null)
  const [search, setSearch] = useState('')
  const [contract, setContract] = useState<ContractFilter>('todos')
  const [mutationError, setMutationError] = useState('')
  const [saving, setSaving] = useState(false)
  const [page, setPage] = useState(1)
  const permissions = useSessionUser()?.permissoes
  const canRead = permissions?.includes('fornecedores:ler') === true
  const canManage = permissions?.includes('fornecedores:gerenciar') === true
  const load = useCallback(
    () => (canRead ? supplierService.list() : Promise.resolve([])),
    [canRead],
  )
  const request = useAsync(load)
  const data = request.status === 'success' ? request.data : null
  const filtered = useMemo(() => {
    const query = search.trim().toLocaleLowerCase('pt-BR')
    return (data ?? []).filter((row) => {
      const matchesContract = contract === 'todos' || row.tipo_contrato === contract
      const matchesSearch =
        !query ||
        `${row.nome} ${row.cnpj ?? ''} ${row.contrato_referencia ?? ''}`
          .toLocaleLowerCase('pt-BR')
          .includes(query)
      return matchesContract && matchesSearch
    })
  }, [contract, data, search])

  const totalPages = Math.max(1, Math.ceil(filtered.length / TABLE_PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const visibleRows = filtered.slice(
    (currentPage - 1) * TABLE_PAGE_SIZE,
    currentPage * TABLE_PAGE_SIZE,
  )

  async function save(input: SupplierInput) {
    if (!canManage || saving) return
    setSaving(true)
    setMutationError('')
    try {
      if (editing) await supplierService.update(editing.id, input)
      else await supplierService.create(input)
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
      await supplierService.remove(deleting.id)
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

  const columns: DataTableColumn<Supplier>[] = [
    {
      key: 'name',
      header: 'Fornecedor',
      minWidth: 10,
      isPrimary: true,
      isRowHeader: true,
      render: (row) => (
        <>
          <strong>{row.nome}</strong>
          <span className={styles.muted}>{row.cnpj || 'CNPJ não informado'}</span>
        </>
      ),
    },
    { key: 'contract', header: 'Contrato', render: (row) => row.tipo_contrato },
    {
      key: 'reference',
      header: 'Referência',
      render: (row) => row.contrato_referencia || '—',
    },
    {
      key: 'contact',
      header: 'Contato',
      minWidth: 10,
      render: (row) => (
        <>
          <span>{row.telefone || '—'}</span>
          {row.email && <span className={styles.muted}>{row.email}</span>}
        </>
      ),
    },
    {
      key: 'state',
      header: 'Situação',
      render: (row) => (
        <Badge variant={row.ativo ? 'success' : 'neutral'}>
          {row.ativo ? 'Ativo' : 'Inativo'}
        </Badge>
      ),
    },
  ]

  if (request.status === 'loading')
    return <PageSkeleton layout="operationalList" label="Carregando fornecedores" />
  if (request.status === 'error') {
    return (
      <div className={styles.page}>
        <PageHeader title="Fornecedores" />
        <StateMessage
          variant="error"
          title="Não foi possível carregar fornecedores"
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
        description="Seu perfil não tem a permissão fornecedores:ler."
      />
    )
  }

  return (
    <div className={styles.page}>
      <div className={headerStyles.withAction}>
        <PageHeader
          title="Fornecedores"
          subtitle="Consulte contratos e mantenha os contatos de prestadores da frota."
        />
        {canManage && editing === undefined && (
          <Button className={headerStyles.primaryAction} onClick={() => setEditing(null)}>
            + Novo fornecedor
          </Button>
        )}
      </div>
      {mutationError && <Alert variant="danger">{mutationError}</Alert>}
      {editing !== undefined && canManage && (
        <SupplierForm
          supplier={editing}
          onCancel={() => setEditing(undefined)}
          onSave={save}
        />
      )}
      {editing === undefined && (
        <>
          <Toolbar label="Filtros de fornecedores">
            <TextField
              label="Buscar fornecedor"
              type="search"
              placeholder="Buscar nos registros..."
              value={search}
              onChange={(value) => {
                setSearch(value)
                setPage(1)
              }}
            />
            <SelectField
              label="Tipo de contrato"
              value={contract}
              options={[
                { value: 'todos', label: 'Todos os contratos' },
                ...(['Locação', 'Manutenção', 'Combustível', 'Outro'] as const).map(
                  (value) => ({
                    value,
                    label: value,
                  }),
                ),
              ]}
              onChange={(value) => {
                setContract(value)
                setPage(1)
              }}
            />
          </Toolbar>
          <TablePanel
            title="Fornecedores cadastrados"
            recordCount={filtered.length}
            footer={
              <Pagination
                itemLabel="fornecedores"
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
                  data.length
                    ? 'Nenhum fornecedor encontrado'
                    : 'Nenhum fornecedor cadastrado'
                }
                description={
                  data.length
                    ? 'Ajuste a busca ou o filtro.'
                    : 'Cadastre fornecedores para associá-los aos veículos.'
                }
              />
            ) : (
              <DataTable
                caption="Fornecedores cadastrados"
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
                            Remover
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
        title="Remover fornecedor?"
        description={`O fornecedor ${deleting?.nome ?? ''} será desativado e deixará de aparecer na lista.`}
        confirmLabel={saving ? 'Removendo…' : 'Remover fornecedor'}
        isDestructive
        onConfirm={remove}
        onCancel={() => setDeleting(null)}
      />
    </div>
  )
}
