/* oxlint-disable jsx-a11y/prefer-tag-over-role, jsx-a11y/click-events-have-key-events -- The custom listbox supports rich options and handles keyboard events on the focused combobox. */
import { Check, ChevronDown } from 'lucide-react'
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react'
import { createPortal } from 'react-dom'
import { classNames } from '@/utils/classNames'
import styles from './SelectField.module.scss'

export interface SelectOption<TValue extends string> {
  value: TValue
  label: string
  description?: string
}

export interface SelectFieldProps<TValue extends string> {
  label: string
  value: TValue
  options: SelectOption<TValue>[]
  onChange: (value: TValue) => void
  isLabelHidden?: boolean
  errorMessage?: string
  placeholder?: string
  required?: boolean
  disabled?: boolean
  showInitials?: boolean
  id?: string
  className?: string
}

export function SelectField<TValue extends string>(props: SelectFieldProps<TValue>) {
  return document.documentElement.dataset.app === 'motorista' ? (
    <NativeSelectField {...props} />
  ) : (
    <CustomSelectField {...props} />
  )
}

function NativeSelectField<TValue extends string>({
  label,
  value,
  options,
  onChange,
  placeholder = 'Selecione...',
  isLabelHidden,
  errorMessage,
  required,
  disabled,
  id,
  className,
}: SelectFieldProps<TValue>) {
  const generatedId = useId()
  const selectId = id ?? generatedId

  return (
    <div className={classNames(styles.field, className)}>
      <label
        htmlFor={selectId}
        className={classNames(styles.label, isLabelHidden && styles.labelHidden)}
      >
        {label}
      </label>
      <select
        id={selectId}
        className={styles.native}
        value={value}
        required={required}
        disabled={disabled}
        aria-invalid={errorMessage ? true : undefined}
        aria-errormessage={errorMessage ? `${selectId}-error` : undefined}
        onChange={(event) => {
          const option = options.find((item) => item.value === event.target.value)
          if (option) onChange(option.value)
        }}
      >
        <option value="" disabled>
          {placeholder}
        </option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.description
              ? `${option.label} · ${option.description}`
              : option.label}
          </option>
        ))}
      </select>
      {errorMessage && (
        <span id={`${selectId}-error`} className={styles.errorMessage} role="alert">
          {errorMessage}
        </span>
      )}
    </div>
  )
}

function CustomSelectField<TValue extends string>({
  label,
  value,
  options,
  onChange,
  isLabelHidden = false,
  errorMessage,
  placeholder = 'Selecione...',
  required = false,
  disabled = false,
  showInitials = false,
  id,
  className,
}: SelectFieldProps<TValue>) {
  const generatedId = useId()
  const selectId = id ?? generatedId
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const search = useRef({ text: '', time: 0 })
  const [menuHost, setMenuHost] = useState<HTMLElement | null>(null)
  const [active, setActive] = useState(0)
  const [missing, setMissing] = useState(false)
  const selectedIndex = options.findIndex((option) => option.value === value)
  const selected = options[selectedIndex]
  const expanded = menuHost !== null && !disabled && options.length > 0
  const activeIndex = Math.min(active, options.length - 1)
  const optionId = (index: number) => `${selectId}-option-${index}`
  const error =
    errorMessage ||
    (missing && (!selected || !value) ? 'Selecione uma opção.' : undefined)

  useEffect(() => {
    if (!expanded) return
    function dismiss(event: PointerEvent) {
      const target = event.target
      if (
        target instanceof Node &&
        !root.current?.contains(target) &&
        !menu.current?.contains(target)
      )
        setMenuHost(null)
    }
    document.addEventListener('pointerdown', dismiss)
    return () => document.removeEventListener('pointerdown', dismiss)
  }, [expanded])

  useLayoutEffect(() => {
    const button = trigger.current
    const list = menu.current
    if (!expanded || !button || !list) return

    function positionMenu() {
      if (!button || !list) return
      const bounds = button.getBoundingClientRect()
      const viewportWidth = document.documentElement.clientWidth || window.innerWidth
      const viewportHeight = document.documentElement.clientHeight || window.innerHeight
      const gutter = 8
      const gap = 4
      if (bounds.height > 0 && (bounds.bottom <= 0 || bounds.top >= viewportHeight)) {
        setMenuHost(null)
        return
      }

      const width = Math.min(bounds.width, viewportWidth - 2 * gutter)
      const left = Math.max(gutter, Math.min(bounds.left, viewportWidth - gutter - width))
      list.style.width = `${width}px`
      list.style.left = `${left}px`

      const below = viewportHeight - bounds.bottom - gap - gutter
      const above = bounds.top - gap - gutter
      const desiredHeight = Math.min(list.scrollHeight + 2, 304, viewportHeight / 2)
      const opensUp = below < desiredHeight && above > below
      list.style.maxHeight = `${Math.max(0, Math.min(desiredHeight, opensUp ? above : below))}px`
      list.style.top = opensUp ? 'auto' : `${bounds.bottom + gap}px`
      list.style.bottom = opensUp ? `${viewportHeight - bounds.top + gap}px` : 'auto'
    }

    positionMenu()
    window.addEventListener('resize', positionMenu)
    window.addEventListener('scroll', positionMenu, true)
    const observer =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(positionMenu)
    observer?.observe(button)
    observer?.observe(list)
    return () => {
      window.removeEventListener('resize', positionMenu)
      window.removeEventListener('scroll', positionMenu, true)
      observer?.disconnect()
    }
  }, [expanded])

  useEffect(() => {
    const list = menu.current
    const option = list?.children[activeIndex]
    if (!expanded || !list || !(option instanceof HTMLElement)) return
    const top = option.offsetTop
    const bottom = top + option.offsetHeight
    if (top < list.scrollTop) list.scrollTop = top
    else if (bottom > list.scrollTop + list.clientHeight)
      list.scrollTop = bottom - list.clientHeight
  }, [expanded, activeIndex])

  function openList(index = Math.max(0, selectedIndex)) {
    if (!options.length) return
    setActive(index)
    // Keep a menu opened inside a native modal in the modal's top layer.
    setMenuHost(trigger.current?.closest('dialog[open]') ?? document.body)
  }

  function choose(option: SelectOption<TValue>) {
    onChange(option.value)
    setMissing(false)
    setMenuHost(null)
    trigger.current?.focus()
  }

  function handleKey(event: KeyboardEvent<HTMLButtonElement>) {
    switch (event.key) {
      case 'ArrowDown':
      case 'ArrowUp': {
        event.preventDefault()
        const next = event.key === 'ArrowDown'
        if (expanded)
          setActive(
            Math.max(0, Math.min(activeIndex + (next ? 1 : -1), options.length - 1)),
          )
        else openList(selectedIndex >= 0 ? selectedIndex : next ? 0 : options.length - 1)
        break
      }
      case 'Home':
      case 'End':
        if (!expanded) break
        event.preventDefault()
        setActive(event.key === 'Home' ? 0 : options.length - 1)
        break
      case 'Enter':
      case ' ': {
        if (!expanded) break
        event.preventDefault()
        const option = options[activeIndex]
        if (option) choose(option)
        break
      }
      case 'Escape':
        if (!expanded) break
        event.preventDefault()
        event.stopPropagation()
        setMenuHost(null)
        break
      default: {
        if (event.key.length !== 1 || event.ctrlKey || event.altKey || event.metaKey)
          break
        const time = Date.now()
        const text =
          (time - search.current.time < 600 ? search.current.text : '') + event.key
        search.current = { text, time }
        const match = options.findIndex((option) =>
          option.label
            .toLocaleLowerCase('pt-BR')
            .startsWith(text.toLocaleLowerCase('pt-BR')),
        )
        if (match >= 0) {
          event.preventDefault()
          if (expanded) setActive(match)
          else openList(match)
        }
      }
    }
  }

  return (
    <div className={classNames(styles.field, className)} ref={root}>
      <label
        id={`${selectId}-label`}
        htmlFor={selectId}
        className={classNames(styles.label, isLabelHidden && styles.labelHidden)}
      >
        {label}
      </label>
      <div className={styles.picker}>
        <button
          id={selectId}
          ref={trigger}
          type="button"
          role="combobox"
          aria-labelledby={`${selectId}-label`}
          aria-describedby={
            error ? `${selectId}-value ${selectId}-error` : `${selectId}-value`
          }
          aria-expanded={expanded}
          aria-controls={expanded ? `${selectId}-list` : undefined}
          aria-activedescendant={expanded ? optionId(activeIndex) : undefined}
          aria-required={required || undefined}
          aria-invalid={error ? true : undefined}
          aria-errormessage={error ? `${selectId}-error` : undefined}
          className={styles.trigger}
          disabled={disabled}
          onClick={() => (expanded ? setMenuHost(null) : openList())}
          onKeyDown={handleKey}
          onBlur={() => setMenuHost(null)}
        >
          <span id={`${selectId}-value`} className={styles.optionText}>
            <strong>{selected?.label ?? placeholder}</strong>
            {selected?.description && <small>{selected.description}</small>}
          </span>
          <span className={styles.arrow} aria-hidden="true">
            <ChevronDown size={16} />
          </span>
        </button>
        {required && (
          // Keep native form validation for required fields, with focus on the visible control.
          <input
            className={styles.validationInput}
            aria-hidden="true"
            tabIndex={-1}
            required
            disabled={disabled}
            value={selected ? value : ''}
            onChange={() => {}}
            onInvalid={(event) => {
              event.preventDefault()
              const input = event.currentTarget
              setMissing(true)
              const firstInvalid = Array.from(input.form?.elements ?? []).find(
                (field) =>
                  (field instanceof HTMLInputElement ||
                    field instanceof HTMLSelectElement ||
                    field instanceof HTMLTextAreaElement) &&
                  field.willValidate &&
                  !field.validity.valid,
              )
              if (firstInvalid === input)
                window.setTimeout(() => trigger.current?.focus(), 0)
            }}
          />
        )}
        {expanded &&
          menuHost &&
          createPortal(
            <div
              ref={menu}
              id={`${selectId}-list`}
              role="listbox"
              aria-labelledby={`${selectId}-label`}
              className={styles.menu}
              data-initials={showInitials || undefined}
            >
              {options.map((option, index) => (
                <div
                  id={optionId(index)}
                  key={option.value}
                  role="option"
                  tabIndex={-1}
                  aria-selected={index === selectedIndex}
                  data-active={index === activeIndex || undefined}
                  className={styles.option}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => choose(option)}
                >
                  {showInitials && (
                    <span className={styles.initial} aria-hidden="true">
                      {option.value
                        ? option.label.trim().slice(0, 1).toLocaleUpperCase('pt-BR')
                        : '–'}
                    </span>
                  )}
                  <span className={styles.optionText}>
                    <strong>{option.label}</strong>
                    {option.description && <small>{option.description}</small>}
                  </span>
                  {index === selectedIndex && <Check size={16} aria-hidden="true" />}
                </div>
              ))}
            </div>,
            menuHost,
          )}
      </div>
      {error && (
        <span id={`${selectId}-error`} className={styles.errorMessage} role="alert">
          {error}
        </span>
      )}
    </div>
  )
}
