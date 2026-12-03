import { useState, type FormEvent } from 'react'
import { Alert } from '@/components/Alert'
import { Button } from '@/components/Button'
import { Card } from '@/components/Card'
import { SelectField } from '@/components/SelectField'
import { TextAreaField } from '@/components/TextAreaField'
import { TextField } from '@/components/TextField'
import type { Fine, FineInput, FineOptions, FineSeverity, FineStatus } from './types'
import styles from './FinesPage.module.scss'

const STATUSES: FineStatus[] = ['Pendente', 'Paga', 'Recurso', 'Cancelada']
const SEVERITIES: FineSeverity[] = ['Leve', 'Média', 'Grave', 'Gravíssima']

interface Props {
  fine: Fine | null
  options: FineOptions
  onCancel: () => void
  onSave: (input: FineInput) => Promise<void>
}

export function FineForm({ fine, options, onCancel, onSave }: Props) {
  const [values, setValues] = useState({
    veiculo_id: fine?.veiculo_id ?? '',
    motorista_id: fine?.motorista_id ?? '',
    auto_infracao: fine?.auto_infracao ?? '',
    data_infracao: fine?.data_infracao?.slice(0, 10) ?? '',
    local_infracao: fine?.local_infracao ?? '',
    descricao: fine?.descricao ?? '',
    gravidade: fine?.gravidade ?? 'Leve',
    pontos: String(fine?.pontos ?? 0),
    valor: String(fine?.valor ?? ''),
    status: fine?.status ?? 'Pendente',
    data_pagamento: fine?.data_pagamento?.slice(0, 10) ?? '',
    observacoes: fine?.observacoes ?? '',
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
        veiculo_id: values.veiculo_id,
        motorista_id: values.motorista_id || null,
        auto_infracao: clean(values.auto_infracao),
        data_infracao: values.data_infracao,
        local_infracao: clean(values.local_infracao),
        descricao: values.descricao.trim(),
        gravidade: values.gravidade as FineSeverity,
        pontos: Number(values.pontos),
        valor: Number(values.valor),
        status: values.status as FineStatus,
        data_pagamento: values.status === 'Paga' ? values.data_pagamento || null : null,
        observacoes: clean(values.observacoes),
      })
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Não foi possível salvar a multa.',
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card title={fine ? 'Editar multa' : 'Registrar multa'}>
      <form className={styles.form} onSubmit={submit}>
        {error && <Alert variant="danger">{error}</Alert>}
        <div className={styles.formGrid}>
          <SelectField
            label="Veículo *"
            value={values.veiculo_id}
            options={[
              { value: '', label: 'Selecione um veículo' },
              ...options.veiculos.map((vehicle) => ({
                value: vehicle.id,
                label: `${vehicle.placa} · ${vehicle.modelo}`,
              })),
            ]}
            onChange={(veiculo_id) =>
              setValues((current) => ({ ...current, veiculo_id }))
            }
          />
          <SelectField
            label="Motorista"
            value={values.motorista_id}
            options={[
              { value: '', label: 'Não informado' },
              ...options.motoristas.map((driver) => ({
                value: driver.id,
                label: driver.nome,
              })),
            ]}
            onChange={(motorista_id) =>
              setValues((current) => ({ ...current, motorista_id }))
            }
          />
          <TextField
            label="Data da infração *"
            type="date"
            value={values.data_infracao}
            required
            onChange={(data_infracao) =>
              setValues((current) => ({ ...current, data_infracao }))
            }
          />
          <TextField
            label="Auto de infração"
            placeholder="Ex.: A123456789"
            maxLength={50}
            value={values.auto_infracao}
            onChange={(auto_infracao) =>
              setValues((current) => ({ ...current, auto_infracao }))
            }
          />
          <SelectField
            label="Gravidade *"
            value={values.gravidade}
            options={SEVERITIES.map((value) => ({ value, label: value }))}
            onChange={(gravidade) => setValues((current) => ({ ...current, gravidade }))}
          />
          <TextField
            label="Pontos *"
            placeholder="Ex.: 4"
            type="number"
            min={0}
            max={7}
            step={1}
            required
            value={values.pontos}
            onChange={(pontos) => setValues((current) => ({ ...current, pontos }))}
          />
          <TextField
            label="Valor (R$) *"
            placeholder="Ex.: 195,23"
            type="number"
            min={0}
            max={99999999.99}
            step="0.01"
            required
            value={values.valor}
            onChange={(valor) => setValues((current) => ({ ...current, valor }))}
          />
          <SelectField
            label="Situação *"
            value={values.status}
            options={STATUSES.map((value) => ({ value, label: value }))}
            onChange={(status) => setValues((current) => ({ ...current, status }))}
          />
          {values.status === 'Paga' && (
            <TextField
              label="Data do pagamento *"
              type="date"
              required
              value={values.data_pagamento}
              onChange={(data_pagamento) =>
                setValues((current) => ({ ...current, data_pagamento }))
              }
            />
          )}
          <TextField
            className={styles.fullWidth}
            label="Local da infração"
            placeholder="Ex.: Av. Beira Mar, 1200, Aracaju/SE"
            maxLength={300}
            value={values.local_infracao}
            onChange={(local_infracao) =>
              setValues((current) => ({ ...current, local_infracao }))
            }
          />
          <TextAreaField
            className={styles.fullWidth}
            label="Descrição *"
            placeholder="Ex.: Estacionamento em local proibido"
            minLength={3}
            maxLength={500}
            required
            value={values.descricao}
            onChange={(descricao) => setValues((current) => ({ ...current, descricao }))}
          />
          <TextAreaField
            className={styles.fullWidth}
            label="Observações"
            placeholder="Ex.: Notificação recebida pelo correio"
            maxLength={1000}
            value={values.observacoes}
            onChange={(observacoes) =>
              setValues((current) => ({ ...current, observacoes }))
            }
          />
        </div>
        <div className={styles.formActions}>
          <Button variant="secondary" onClick={onCancel} disabled={saving}>
            Cancelar
          </Button>
          <Button type="submit" isLoading={saving}>
            {fine ? 'Salvar alterações' : 'Registrar multa'}
          </Button>
        </div>
      </form>
    </Card>
  )
}
