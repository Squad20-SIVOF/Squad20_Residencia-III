import { useState } from 'react'
import type { FormEvent } from 'react'
import { Check, Info, Route, Wrench } from 'lucide-react'
import { Alert } from '@/components/Alert'
import { Button } from '@/components/Button'
import { Card } from '@/components/Card'
import { CheckboxField } from '@/components/CheckboxField'
import { StateMessage } from '@/components/StateMessage'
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

      <Card className={styles.section}>
        <div className={styles.sectionHeading}>
          <span className={styles.sectionIcon} aria-hidden="true">
            <Wrench size={19} />
          </span>
          <div>
            <h2>Alertas de manutenção</h2>
            <p>Defina o intervalo entre revisões e a antecedência dos alertas.</p>
          </div>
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
      </Card>

      <Card className={styles.section}>
        <div className={styles.sectionHeading}>
          <span className={styles.sectionIcon} aria-hidden="true">
            <Route size={19} />
          </span>
          <div>
            <h2>Compartilhamento de viagens</h2>
            <p>
              Defina quando solicitações podem usar o mesmo veículo em uma única rota.
            </p>
          </div>
        </div>
        <div className={styles.options}>
          <CheckboxField
            className={styles.option}
            label="Ativar busca de viagens compatíveis"
            description="Compara horários, trajetos, assentos e economia estimada."
            checked={settings.routeSharing.enabled}
            onChange={(checked) => updateSharing('enabled', checked)}
            variant="plain"
            appearance="rounded"
          />
          <CheckboxField
            className={styles.option}
            label="Exigir validação manual do gestor"
            description="Permite revisar exceções aos limites. Com a opção desativada, o sistema aceita combinações dentro dos limites automaticamente, e o gestor escolhe veículo e motorista."
            checked={settings.routeSharing.manualValidation}
            onChange={(checked) => updateSharing('manualValidation', checked)}
            variant="plain"
            appearance="rounded"
          />
        </div>
        <fieldset className={styles.thresholds}>
          <legend>Limites do compartilhamento</legend>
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
        </fieldset>
        <p className={styles.help}>
          <Info size={16} aria-hidden="true" />
          <span>
            A economia considera a distância e o tempo da rota. Os valores em litros e
            reais são estimados pelo hodômetro e pelo histórico de abastecimentos.
          </span>
        </p>
      </Card>

      <footer className={styles.actions}>
        <Button type="submit" isLoading={saving} iconStart={<Check size={16} />}>
          Salvar configurações
        </Button>
      </footer>
    </form>
  )
}

export function FleetSettingsPage() {
  useDocumentTitle('Configurações da frota')
  const settings = useAsync(getFleetSettings)

  if (settings.status === 'loading')
    return (
      <PageSkeleton layout="fleetSettings" label="Carregando configurações da frota..." />
    )

  return (
    <div className={styles.page}>
      <PageHeader
        title="Configurações da frota"
        subtitle="Ajuste os critérios de manutenção e de compartilhamento de viagens."
      />
      {settings.status === 'error' ? (
        <StateMessage
          variant="error"
          title="Não foi possível carregar as configurações da frota"
          action={
            <Button variant="secondary" onClick={settings.reload}>
              Tentar novamente
            </Button>
          }
        />
      ) : (
        <SettingsForm key={JSON.stringify(settings.data)} initial={settings.data} />
      )}
    </div>
  )
}
