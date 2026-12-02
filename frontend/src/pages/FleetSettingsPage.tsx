import { useState } from 'react'
import type { FormEvent } from 'react'
import { Alert } from '@/components/Alert'
import { Button } from '@/components/Button'
import { CheckboxField } from '@/components/CheckboxField'
import { PageHeader } from '@/components/PageHeader'
import { PageSkeleton } from '@/components/PageSkeleton/PageSkeleton'
import { TextField } from '@/components/TextField'
import { useAsync } from '@/hooks/useAsync'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import type { FleetSettings } from './fleetSettingsService'
import { getFleetSettings, updateFleetSettings } from './fleetSettingsService'
import styles from './FleetSettingsPage.module.scss'

function SettingsForm({ initial }: { initial: FleetSettings }) {
  const [settings, setSettings] = useState(initial)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)

  function updateMaintenance(field: keyof FleetSettings['maintenance'], raw: string) {
    setSettings((current) => ({
      ...current,
      maintenance: { ...current.maintenance, [field]: Number(raw) },
    }))
    setSaved(false)
  }

  function updateSharing(
    field: keyof FleetSettings['routeSharing'],
    raw: string | boolean,
  ) {
    setSettings((current) => ({
      ...current,
      routeSharing: {
        ...current.routeSharing,
        [field]: typeof raw === 'boolean' ? raw : Number(raw),
      },
    }))
    setSaved(false)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      setSettings(await updateFleetSettings(settings))
      setSaved(true)
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Não foi possível salvar as configurações.',
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className={styles.form} onSubmit={submit}>
      {error && <Alert variant="danger">{error}</Alert>}
      {saved && <Alert variant="success">Configurações da frota salvas.</Alert>}

      <section className={styles.section} aria-labelledby="maintenance-settings-title">
        <div className={styles.sectionHeading}>
          <h2 id="maintenance-settings-title">Alertas de manutenção</h2>
          <p>O gestor define o ciclo e a antecedência dos alertas por quilometragem.</p>
        </div>
        <div className={styles.fields}>
          <TextField
            label="Intervalo entre manutenções (km)"
            type="number"
            min={1}
            max={100000}
            step={1}
            required
            value={String(settings.maintenance.intervalKm)}
            onChange={(value) => updateMaintenance('intervalKm', value)}
          />
          <TextField
            label="Avisar com antecedência (km)"
            type="number"
            min={0}
            max={99999}
            step={50}
            required
            value={String(settings.maintenance.warningKm)}
            onChange={(value) => updateMaintenance('warningKm', value)}
          />
        </div>
        <p className={styles.help}>
          Os valores iniciais vêm de MAINTENANCE_INTERVAL_KM e MAINTENANCE_WARN_KM. Após
          salvar, o banco passa a ser a configuração ativa.
        </p>
      </section>

      <section className={styles.section} aria-labelledby="sharing-settings-title">
        <div className={styles.sectionHeading}>
          <h2 id="sharing-settings-title">Compartilhamento de viagens</h2>
          <p>
            Define quando solicitações podem usar um único veículo e uma rota com paradas.
          </p>
        </div>
        <CheckboxField
          label="Ativar busca de viagens compatíveis"
          description="O sistema compara horários, origens, destinos, assentos e economia estimada."
          checked={settings.routeSharing.enabled}
          onChange={(checked) => updateSharing('enabled', checked)}
          variant="plain"
          appearance="rounded"
        />
        <CheckboxField
          label="Exigir validação manual do gestor"
          description="Desativada: combinações dentro dos limites são aceitas automaticamente; o gestor só escolhe veículo e motorista. Ativada: o gestor pode revisar também exceções aos limites."
          checked={settings.routeSharing.manualValidation}
          onChange={(checked) => updateSharing('manualValidation', checked)}
          variant="plain"
          appearance="rounded"
        />
        <div className={styles.fields}>
          <TextField
            label="Distância máxima entre embarques (km)"
            type="number"
            min={1}
            max={100}
            step={1}
            required
            value={String(settings.routeSharing.maxPickupDistanceKm)}
            onChange={(value) => updateSharing('maxPickupDistanceKm', value)}
          />
          <TextField
            label="Diferença máxima de saída (minutos)"
            type="number"
            min={0}
            max={240}
            step={5}
            required
            value={String(settings.routeSharing.maxDepartureGapMinutes)}
            onChange={(value) => updateSharing('maxDepartureGapMinutes', value)}
          />
          <TextField
            label="Desvio máximo da rota (%)"
            type="number"
            min={0}
            max={100}
            step={5}
            required
            value={String(settings.routeSharing.maxDetourPercent)}
            onChange={(value) => updateSharing('maxDetourPercent', value)}
          />
          <TextField
            label="Tempo adicional máximo (minutos)"
            type="number"
            min={0}
            max={240}
            step={5}
            required
            value={String(settings.routeSharing.maxExtraMinutes)}
            onChange={(value) => updateSharing('maxExtraMinutes', value)}
          />
          <TextField
            label="Economia mínima estimada (%)"
            type="number"
            min={0}
            max={80}
            step={1}
            required
            value={String(settings.routeSharing.minSavingsPercent)}
            onChange={(value) => updateSharing('minSavingsPercent', value)}
          />
        </div>
        <p className={styles.help}>
          A economia considera distância e tempo do roteador. Litros e reais são
          estimativas calculadas pelo hodômetro e pelos abastecimentos registrados; como o
          sistema não marca tanque cheio, esses valores não substituem uma medição de
          consumo.
        </p>
      </section>

      <div className={styles.actions}>
        <Button type="submit" isLoading={saving}>
          Salvar configurações
        </Button>
      </div>
    </form>
  )
}

export function FleetSettingsPage() {
  useDocumentTitle('Configurações da frota')
  const settings = useAsync(getFleetSettings)

  if (settings.status === 'loading')
    return <PageSkeleton layout="profile" label="Carregando configurações da frota..." />
  if (settings.status === 'error')
    return (
      <div className={styles.page}>
        <PageHeader
          title="Configurações da frota"
          subtitle="Parâmetros operacionais e de compartilhamento."
        />
        <Alert
          variant="danger"
          action={
            <Button variant="secondary" onClick={settings.reload}>
              Tentar novamente
            </Button>
          }
        >
          Não foi possível carregar as configurações.
        </Alert>
      </div>
    )

  return (
    <div className={styles.page}>
      <PageHeader
        title="Configurações da frota"
        subtitle="Ajuste os critérios de manutenção e de compartilhamento de viagens."
      />
      <SettingsForm key={JSON.stringify(settings.data)} initial={settings.data} />
    </div>
  )
}
