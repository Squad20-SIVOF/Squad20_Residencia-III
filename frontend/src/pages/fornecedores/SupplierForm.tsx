import { useState, type FormEvent } from 'react'
import { Alert } from '@/components/Alert'
import { Button } from '@/components/Button'
import { Card } from '@/components/Card'
import { SelectField } from '@/components/SelectField'
import { TextField } from '@/components/TextField'
import type { Supplier, SupplierInput, ContractType } from './types'
import styles from './SuppliersPage.module.scss'

const CONTRACT_TYPES: ContractType[] = ['Locação', 'Manutenção', 'Combustível', 'Outro']

interface Props {
  supplier: Supplier | null
  onCancel: () => void
  onSave: (input: SupplierInput) => Promise<void>
}

export function SupplierForm({ supplier, onCancel, onSave }: Props) {
  const [values, setValues] = useState({
    nome: supplier?.nome ?? '',
    cnpj: supplier?.cnpj ?? '',
    telefone: supplier?.telefone ?? '',
    email: supplier?.email ?? '',
    endereco: supplier?.endereco ?? '',
    tipo_contrato: supplier?.tipo_contrato ?? 'Outro',
    contrato_referencia: supplier?.contrato_referencia ?? '',
  })
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (saving) return
    setSaving(true)
    setError('')
    const clean = (value: string) => value.trim() || null
    try {
      await onSave({
        nome: values.nome.trim(),
        tipo_contrato: values.tipo_contrato as ContractType,
        cnpj: clean(values.cnpj)?.replace(/\D/g, '') ?? null,
        telefone: clean(values.telefone)?.replace(/\D/g, '') ?? null,
        email: clean(values.email),
        endereco: clean(values.endereco),
        contrato_referencia: clean(values.contrato_referencia),
      })
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Não foi possível salvar o fornecedor.',
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card title={supplier ? 'Editar fornecedor' : 'Novo fornecedor'}>
      <form className={styles.form} onSubmit={submit}>
        {error && <Alert variant="danger">{error}</Alert>}
        <div className={styles.formGrid}>
          <TextField
            label="Nome do fornecedor *"
            placeholder="Ex.: Oficina Modelo Ltda."
            value={values.nome}
            maxLength={150}
            required
            onChange={(nome) => setValues((current) => ({ ...current, nome }))}
          />
          <SelectField
            label="Tipo de contrato *"
            value={values.tipo_contrato}
            options={CONTRACT_TYPES.map((value) => ({ value, label: value }))}
            onChange={(tipo_contrato) =>
              setValues((current) => ({ ...current, tipo_contrato }))
            }
          />
          <TextField
            label="CNPJ"
            placeholder="Ex.: 00.000.000/0001-00"
            inputMode="numeric"
            maxLength={18}
            value={values.cnpj}
            onChange={(cnpj) => setValues((current) => ({ ...current, cnpj }))}
          />
          <TextField
            label="Telefone"
            placeholder="Ex.: (79) 99999-0000"
            inputMode="tel"
            maxLength={20}
            value={values.telefone}
            onChange={(telefone) => setValues((current) => ({ ...current, telefone }))}
          />
          <TextField
            label="E-mail"
            placeholder="Ex.: contato@example.com"
            type="email"
            maxLength={150}
            value={values.email}
            onChange={(email) => setValues((current) => ({ ...current, email }))}
          />
          <TextField
            label="Referência do contrato"
            placeholder="Ex.: Contrato nº 014/2026"
            maxLength={100}
            value={values.contrato_referencia}
            onChange={(contrato_referencia) =>
              setValues((current) => ({ ...current, contrato_referencia }))
            }
          />
          <TextField
            className={styles.fullWidth}
            label="Endereço"
            placeholder="Ex.: Rua das Flores, 120, Centro, Aracaju/SE"
            maxLength={300}
            value={values.endereco}
            onChange={(endereco) => setValues((current) => ({ ...current, endereco }))}
          />
        </div>
        <div className={styles.formActions}>
          <Button variant="secondary" onClick={onCancel} disabled={saving}>
            Cancelar
          </Button>
          <Button type="submit" isLoading={saving}>
            {supplier ? 'Salvar alterações' : 'Cadastrar fornecedor'}
          </Button>
        </div>
      </form>
    </Card>
  )
}
