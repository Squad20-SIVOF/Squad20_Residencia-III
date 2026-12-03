import type { ReactNode } from 'react'
import { Alert } from '@/components/Alert'
import { Button } from '@/components/Button'
import { CheckboxField } from '@/components/CheckboxField'
import { SelectField } from '@/components/SelectField'
import type { SelectOption } from '@/components/SelectField'
import { TextAreaField } from '@/components/TextAreaField'
import { TextField } from '@/components/TextField'
import type { Vehicle } from '@/pages/vehicles/types'
import { classNames } from '@/utils/classNames'
import { maskDate, maskTime, onlyDigits } from '@/utils/masks'
import { requestFieldId } from '../../hooks/useRequestForm'
import type { RequestFormState } from '../../hooks/useRequestForm'
import type { RequestSectorOption } from '../../types'
import { RequestIcon } from '../RequestIcon'
import styles from './RequestForm.module.scss'

export interface RequestFormProps {
  id: string
  form: RequestFormState
  sectors: RequestSectorOption[]
  /** Veículos disponíveis para o campo "Veículo preferencial". */
  vehicles: Vehicle[]
  canSelectVehicle?: boolean
  vehiclesStatus: 'idle' | 'error' | 'loading' | 'success'
  onReloadVehicles: () => void
  onVehicleChange: (vehicleId: string) => void
  canSubmit?: boolean
  /** Aviso exibido acima dos campos (ex.: confirmação de envio). */
  notice?: ReactNode
  className?: string
}

export function RequestForm({
  id,
  form,
  sectors,
  vehicles,
  canSelectVehicle = true,
  vehiclesStatus,
  onReloadVehicles,
  onVehicleChange,
  canSubmit = true,
  notice,
  className,
}: RequestFormProps) {
  const { values, errors, setField } = form
  const sectorOptions: SelectOption<string>[] = sectors.map((sector) => ({
    value: sector.id,
    label: sector.nome,
  }))
  const vehicleOptions: SelectOption<string>[] = [
    ...vehicles.map((vehicle) => ({
      value: vehicle.id,
      label: `${vehicle.model} · ${vehicle.plate} (${vehicle.maxCapacity} lugares; ${Math.max(0, vehicle.maxCapacity - Number(values.passengers || 0))} livres após este grupo)`,
    })),
  ]

  return (
    <form
      id={id}
      onSubmit={form.handleSubmit}
      noValidate
      className={classNames(styles.form, className)}
      aria-busy={form.isSubmitting}
    >
      {notice && <div className={styles.notice}>{notice}</div>}
      <fieldset disabled={form.isSubmitting} className={styles.fields}>
        {(form.hasErrors || form.submitError) && (
          <Alert variant="danger">
            {form.submitError ?? 'Corrija os campos destacados.'}
          </Alert>
        )}

        <SelectField
          id={requestFieldId('sector')}
          label="Setor solicitante"
          value={values.sector}
          options={sectorOptions}
          placeholder="Selecione..."
          onChange={(value) => setField('sector', value)}
          errorMessage={errors.sector}
        />

        <div className={styles.grid2}>
          <TextField
            id={requestFieldId('date')}
            label="Data da solicitação"
            calendarFormat="br"
            inputMode="numeric"
            placeholder="DD/MM/AAAA"
            aria-required="true"
            value={values.date}
            onChange={(value) => setField('date', maskDate(value))}
            isInvalid={!!errors.date}
            errorMessage={errors.date}
          />
          <TextField
            id={requestFieldId('departureTime')}
            label="Horário de saída"
            timePicker
            inputMode="numeric"
            placeholder="00:00"
            aria-required="true"
            value={values.departureTime}
            onChange={(value) => setField('departureTime', maskTime(value))}
            isInvalid={!!errors.departureTime}
            errorMessage={errors.departureTime}
          />
          <TextField
            id={requestFieldId('returnTime')}
            label="Horário retorno previsto"
            timePicker
            inputMode="numeric"
            placeholder="00:00"
            value={values.returnTime}
            onChange={(value) => setField('returnTime', maskTime(value))}
            isInvalid={!!errors.returnTime}
            errorMessage={errors.returnTime}
          />
          <TextField
            id={requestFieldId('passengers')}
            label="Nº de passageiros"
            inputMode="numeric"
            placeholder="Ex: 2"
            aria-required="true"
            value={values.passengers}
            onChange={(value) => setField('passengers', onlyDigits(value).slice(0, 2))}
            isInvalid={!!errors.passengers}
            errorMessage={errors.passengers}
          />
        </div>

        {canSelectVehicle && (
          <>
            <SelectField
              id={requestFieldId('vehicleId')}
              label="Veículo preferencial"
              value={values.vehicleId}
              options={vehicleOptions}
              placeholder={
                vehiclesStatus === 'idle'
                  ? 'Informe saída, retorno e passageiros'
                  : vehiclesStatus === 'loading'
                    ? 'Atualizando disponibilidade...'
                    : vehiclesStatus === 'error'
                      ? 'Disponibilidade indisponível'
                      : 'Selecione...'
              }
              onChange={onVehicleChange}
              errorMessage={errors.vehicleId}
              disabled={vehiclesStatus !== 'success'}
            />
            {vehiclesStatus === 'idle' && (
              <p className={styles.helper}>
                Informe saída, retorno e passageiros para consultar veículos livres no
                período.
              </p>
            )}
            {vehiclesStatus === 'success' && vehicles.length === 0 && (
              <p className={styles.helper}>
                Nenhum veículo com capacidade e disponibilidade para esse período.
              </p>
            )}
            {vehiclesStatus === 'success' && vehicles.length > 0 && (
              <p className={styles.helper}>
                Disponibilidade atualizada periodicamente. A preferência não reserva o
                veículo; o gestor confirma ao agendar.
              </p>
            )}
            {vehiclesStatus === 'error' && (
              <Alert
                variant="warning"
                action={
                  <Button variant="secondary" onClick={onReloadVehicles}>
                    Tentar novamente
                  </Button>
                }
              >
                Não foi possível carregar os veículos. Você pode enviar sem preferência.
              </Alert>
            )}
          </>
        )}

        <TextAreaField
          id={requestFieldId('reason')}
          label="Motivo da solicitação"
          placeholder="Escreva o motivo detalhado..."
          aria-required="true"
          value={values.reason}
          onChange={(value) => setField('reason', value)}
          isInvalid={!!errors.reason}
          errorMessage={errors.reason}
        />

        <CheckboxField
          variant="plain"
          appearance="rounded"
          label="Marcar como importante"
          iconStart={<RequestIcon name="flag" className={styles.flag} />}
          checked={values.isImportant}
          onChange={(checked) => setField('isImportant', checked)}
        />

        <p className={styles.status}>
          <span className={styles.statusDot} aria-hidden="true" />
          Status: Aguardando aprovação
        </p>
        <p className={styles.notice}>
          A solicitação será enviada para aprovação do gestor.
        </p>

        <Button
          type="submit"
          isFullWidth
          isLoading={form.isSubmitting}
          disabled={!canSubmit}
          iconStart={<RequestIcon name="send" />}
        >
          Enviar Solicitação
        </Button>
      </fieldset>
    </form>
  )
}
