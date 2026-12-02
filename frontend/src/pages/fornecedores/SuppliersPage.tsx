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
  const load = useCallback(async () => {
    const user = await currentUser()
    const canRead = user.permissoes.includes('fornecedores:ler')
    const canManage = user.permissoes.includes('fornecedores:gerenciar')
    return { canRead, canManage, rows: canRead ? await supplierService.list() : [] }
  }, [])
  const request = useAsync(load)
  const data = request.status === 'success' ? request.data : null
  const filtered = useMemo(() => {
    const query = search.trim().toLocaleLowerCase('pt-BR')
    return (data?.rows ?? []).filter((row) => {
      const matchesContract = contract === 'todos' || row.tipo_contrato === contract
      const matchesSearch =
        !query ||
        `${row.nome} ${row.cnpj ?? ''} ${row.contrato_referencia ?? ''}`
          .toLocaleLowerCase('pt-BR')
          .includes(query)
      return matchesContract && matchesSearch
    })
  }, [contract, data?.rows, search])

  async function save(input: SupplierInput) {
    if (!data?.canManage || saving) return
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
    if (!deleting || !data?.canManage || saving) return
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
      render: (row) => (row.ativo ? 'Ativo' : 'Inativo'),
    },
  ]

  if (request.status === 'loading')
    return <LoadingState label="Carregando fornecedores" />
  if (request.status === 'error') {
    return (
      <StateMessage
        variant="error"
        title="Não foi possível carregar fornecedores"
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
        description="Seu perfil não tem a permissão fornecedores:ler."
      />
    )
  }

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <PageHeader
          title="Fornecedores"
          subtitle="Consulte contratos e mantenha os contatos de prestadores da frota."
        />
        {data.canManage && editing === undefined && (
          <Button onClick={() => setEditing(null)}>Novo fornecedor</Button>
        )}
      </div>
      {mutationError && <Alert variant="danger">{mutationError}</Alert>}
      {editing !== undefined && data.canManage && (
        <SupplierForm
          supplier={editing}
          onCancel={() => setEditing(undefined)}
          onSave={save}
        />
      )}
      {editing === undefined && (
        <>
          <div className={styles.toolbar}>
            <TextField
              className={styles.filter}
              label="Buscar fornecedor"
              type="search"
              value={search}
              onChange={setSearch}
            />
            <SelectField
              className={styles.filter}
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
              onChange={setContract}
            />
          </div>
          {filtered.length === 0 ? (
            <StateMessage
              title={
                data.rows.length
                  ? 'Nenhum fornecedor encontrado'
                  : 'Nenhum fornecedor cadastrado'
              }
              description={
                data.rows.length
                  ? 'Ajuste a busca ou o filtro.'
                  : 'Cadastre fornecedores para associá-los aos veículos.'
              }
            />
          ) : (
            <DataTable
              caption="Fornecedores cadastrados"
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
                          Remover
                        </Button>
                      </div>
                    )
                  : undefined
              }
            />
          )}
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
