import { useId } from 'react'
import type { InputHTMLAttributes } from 'react'
import { classNames } from '@/utils/classNames'
import { CalendarPicker, type CalendarFormat } from './pickers/CalendarPicker'
import { TimePicker } from './pickers/TimePicker'
import styles from './TextField.module.scss'

export interface TextFieldProps extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'onChange'
> {
  label: string
  isLabelHidden?: boolean
  isInvalid?: boolean
  errorMessage?: string
  onChange?: (value: string) => void
  calendarFormat?: 'br'
  timePicker?: boolean
}

function isCalendarInput(
  type: string | undefined,
): type is Exclude<CalendarFormat, 'br'> {
  return type === 'date' || type === 'datetime-local' || type === 'month'
}

export function TextField({
  label,
  isLabelHidden = false,
  isInvalid = false,
  errorMessage,
  onChange,
  className,
  id,
  calendarFormat,
  timePicker = false,
  ...rest
}: TextFieldProps) {
  const generatedId = useId()
  const inputId = id ?? generatedId
  const type = rest.type
  const format = calendarFormat ?? (isCalendarInput(type) ? type : undefined)
  const hasTimePicker = timePicker || type === 'time'
  const input = (
    <input
      id={inputId}
      className={classNames(styles.input, isInvalid && styles.inputInvalid)}
      aria-invalid={isInvalid}
      aria-errormessage={errorMessage ? `${inputId}-error` : undefined}
      onChange={(event) => onChange?.(event.target.value)}
      {...rest}
    />
  )

  return (
    <div className={classNames(styles.field, className)}>
      <label
        htmlFor={inputId}
        className={classNames(styles.label, isLabelHidden && styles.labelHidden)}
      >
        {label}
      </label>
      {(format || hasTimePicker) &&
      onChange &&
      typeof rest.value === 'string' &&
      !rest.readOnly ? (
        <div className={styles.calendarInput}>
          {input}
          {format ? (
            <CalendarPicker
              label={label}
              value={rest.value}
              format={format}
              min={typeof rest.min === 'string' ? rest.min : undefined}
              max={typeof rest.max === 'string' ? rest.max : undefined}
              disabled={rest.disabled}
              onChange={onChange}
            />
          ) : (
            <TimePicker
              label={label}
              value={rest.value}
              disabled={rest.disabled}
              onChange={onChange}
            />
          )}
        </div>
      ) : (
        input
      )}
      {errorMessage ? (
        <span id={`${inputId}-error`} className={styles.errorMessage} role="alert">
          {errorMessage}
        </span>
      ) : null}
    </div>
  )
}
