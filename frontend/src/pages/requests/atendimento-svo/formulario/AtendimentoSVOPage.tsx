import { useCallback, useMemo, useState, type FormEvent } from 'react'
import { Check, FileText, MapPin, Upload, X } from 'lucide-react'
import { useNavigate, useOutletContext } from 'react-router-dom'
import { Alert } from '@/components/Alert'
import { BackLink } from '@/components/BackLink/BackLink'
import { Button } from '@/components/Button'
import { ButtonLink } from '@/components/ButtonLink'
import { PageHeader } from '@/components/PageHeader'
import { SelectField } from '@/components/SelectField'
import { TextAreaField } from '@/components/TextAreaField'
import { TextField } from '@/components/TextField'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import type { AppLayoutContext } from '@/layouts/AppLayout/AppLayout'
import { RouteMap } from '@/pages/requests/components/RouteMap'
import { svoAssignmentExamples } from '../data/svoExamples'
import type { GeoPoint } from '@/pages/requests/utils/routeGeometry'
import { formatDate } from '@/utils/format'
import { createSvoAttendance, svoDetailsPath } from '../services/svoApi'
import { documents, steps } from './svoFormFields'
import styles from './AtendimentoSVOPage.module.scss'

const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024
const demoAttendance = svoAssignmentExamples[0]!

function readDocument(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '')
    reader.onerror = () =>
      reject(new Error(`Não foi possível ler o arquivo ${file.name}.`))
    reader.readAsDataURL(file)
  })
}

export function AtendimentoSVOPage() {
  useDocumentTitle('Atendimento SVO')
  const navigate = useNavigate()
  const permissions = useOutletContext<AppLayoutContext | null>()?.user?.permissoes ?? []
  const canManage = permissions.includes('viagens:gerenciar')
  const backPath = canManage
    ? '/viagens'
    : permissions.includes('svo:ler')
      ? '/viagens/solicitacoes?tipo=SVO'
      : undefined
  const [stepIndex, setStepIndex] = useState(0)
  const [data, setData] = useState<Record<string, string>>({})
  const [files, setFiles] = useState<Record<string, File | undefined>>({})
  const [location, setLocation] = useState<GeoPoint | null>(null)
  const [mapOpen, setMapOpen] = useState(false)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [demo, setDemo] = useState<'off' | 'active' | 'complete'>('off')
  const focusStep = useCallback((heading: HTMLHeadingElement | null) => {
    heading?.focus()
  }, [])
  const points = useMemo(() => (location ? [location] : []), [location])
  const step = steps[stepIndex]!
  const lastStep = stepIndex === steps.length - 1
  const usingDemo = demo !== 'off'

  function toggleDemo() {
    if (usingDemo) {
      setData({})
      setFiles({})
      setLocation(null)
      setMapOpen(false)
      setDemo('off')
    } else {
      setData(demoAttendance.formValues)
      setLocation(demoAttendance.location)
      setDemo('active')
    }
    setError('')
  }

  function update(name: string, value: string) {
    setData((current) => ({ ...current, [name]: value }))
    setError('')
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving || demo === 'complete') return
    const missing = step.fields.find(
      (field) => field.required && !data[field.name]?.trim(),
    )
    if (missing) {
      setError(`Preencha o campo “${missing.label}”.`)
      return
    }
    if (
      stepIndex === 0 &&
      !/^\d{10,11}$/.test((data.telefone ?? '').replace(/\D/g, ''))
    ) {
      setError('Informe o telefone com DDD e 10 ou 11 dígitos.')
      return
    }

    setError('')
    if (!lastStep) {
      setStepIndex((current) => current + 1)
      return
    }
    if (usingDemo) {
      setDemo('complete')
      return
    }

    const { solicitante, telefone, nomeFalecido, observacoes, ...fields } = data
    const address = [
      fields.logradouro,
      fields.numero,
      fields.bairro,
      fields.cidade,
      fields.uf,
    ]
      .map((part) => part?.trim())
      .filter(Boolean)
      .join(', ')
    const campos = Object.fromEntries(
      Object.entries(fields)
        .map(([key, value]) => [key, value.trim()])
        .filter(([, value]) => value),
    )
    setSaving(true)
    try {
      const selectedDocuments = documents.flatMap((tipo) => {
        const file = files[tipo]
        return file ? [{ tipo, file }] : []
      })
      const arquivos = await Promise.all(
        selectedDocuments.map(async ({ tipo, file }) => ({
          tipo,
          conteudo: await readDocument(file),
        })),
      )
      const attendance = await createSvoAttendance({
        solicitante_nome: solicitante?.trim() ?? '',
        solicitante_telefone: (telefone ?? '').replace(/\D/g, ''),
        falecido_nome: nomeFalecido?.trim() || null,
        observacoes: observacoes?.trim() || null,
        endereco_ocorrencia: address,
        respostas_formulario: {
          campos,
          ...(location && { localizacao: location }),
          documentos: selectedDocuments.map(({ tipo, file }) => ({
            tipo,
            nome: file.name,
          })),
        },
        arquivos,
      })
      await navigate(svoDetailsPath(attendance.id), { replace: true })
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Não foi possível registrar o atendimento SVO.',
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className={styles.page}>
      <PageHeader
        className={styles.heading}
        title="Atendimento SVO"
        subtitle="Preencha os dados da solicitação de remoção."
        breadcrumb={
          backPath && (
            <BackLink to={backPath}>
              {canManage ? 'Voltar para o Painel de Viagens' : 'Voltar para a fila SVO'}
            </BackLink>
          )
        }
      />

      <ol className={styles.steps} aria-label="Etapas da solicitação">
        {steps.map(({ title }, index) => (
          <li key={title} aria-current={index === stepIndex ? 'step' : undefined}>
            <span aria-hidden="true">
              {index < stepIndex ? <Check size={14} /> : index + 1}
            </span>
            {title}
          </li>
        ))}
      </ol>

      <form onSubmit={submit} className={styles.form}>
        {demo === 'active' && (
          <Alert variant="info">
            Demonstração. Os dados e arquivos selecionados ficam nesta tela.
          </Alert>
        )}
        <section className={styles.section} aria-labelledby="svo-step-title">
          <h2 key={step.title} id="svo-step-title" ref={focusStep} tabIndex={-1}>
            {step.title}
          </h2>
          {!lastStep && <p className={styles.hint}>Campos com * são obrigatórios.</p>}
          {stepIndex === 0 && (
            <div>
              <Button
                variant="secondary"
                onClick={toggleDemo}
                disabled={!usingDemo && Object.values(data).some(Boolean)}
              >
                {usingDemo ? 'Limpar dados fictícios' : 'Preencher com dados fictícios'}
              </Button>
            </div>
          )}
          <div className={styles.fields} key={stepIndex}>
            {step.fields.map((field) => {
              const label = `${field.label}${field.required ? ' *' : ''}`
              const value = data[field.name] ?? ''
              const onChange = (next: string) => update(field.name, next)
              if (field.options)
                return (
                  <SelectField
                    key={field.name}
                    label={label}
                    value={value}
                    onChange={onChange}
                    options={[
                      { value: '', label: 'Selecione…' },
                      ...field.options.map((option) => ({
                        value: option,
                        label: option,
                      })),
                    ]}
                    required={field.required === true}
                  />
                )
              if (field.multiline)
                return (
                  <TextAreaField
                    key={field.name}
                    className={styles.full}
                    label={label}
                    placeholder={field.placeholder}
                    value={value}
                    onChange={onChange}
                    required={field.required === true}
                    maxLength={2000}
                  />
                )
              return (
                <TextField
                  key={field.name}
                  label={label}
                  type={field.type ?? 'text'}
                  placeholder={field.placeholder}
                  value={value}
                  onChange={onChange}
                  required={field.required === true}
                  {...(field.type === 'number' && { min: 0, max: 130 })}
                />
              )
            })}
          </div>

          {stepIndex === 2 && (
            <div className={styles.location}>
              <Button
                variant="secondary"
                iconStart={<MapPin size={16} />}
                aria-expanded={mapOpen}
                onClick={() => setMapOpen(!mapOpen)}
              >
                {mapOpen ? 'Ocultar mapa' : 'Selecionar localização no mapa'}
              </Button>
              {mapOpen && (
                <>
                  <p className={styles.hint}>
                    Clique no mapa ou use as setas e Enter para marcar o ponto.
                  </p>
                  <RouteMap
                    points={points}
                    label="Mapa da localização da remoção"
                    className={styles.map}
                    onLocationSelect={setLocation}
                  />
                </>
              )}
              {location && (
                <div className={styles.locationStatus}>
                  <output>
                    Localização marcada: {location.lat.toFixed(5)},{' '}
                    {location.lng.toFixed(5)}
                  </output>
                  <Button variant="secondary" onClick={() => setLocation(null)}>
                    Remover ponto
                  </Button>
                </div>
              )}
            </div>
          )}

          {lastStep && (
            <>
              <p className={styles.hint}>
                Anexe os documentos disponíveis em PDF, JPG ou PNG. Limite de 5 MB por
                arquivo.
              </p>
              <div className={styles.fields}>
                {documents.map((document) => {
                  const selectedFile = files[document]
                  return (
                    <div className={styles.document} key={document}>
                      <div className={styles.documentHeader}>
                        <span className={styles.documentIcon} aria-hidden="true">
                          {selectedFile ? <Check size={18} /> : <FileText size={18} />}
                        </span>
                        <div className={styles.documentInfo}>
                          <strong>{document}</strong>
                          <p aria-live="polite">
                            {selectedFile?.name ?? 'Nenhum arquivo anexado'}
                          </p>
                        </div>
                      </div>
                      <div className={styles.documentActions}>
                        <label className={styles.documentPicker}>
                          <input
                            type="file"
                            aria-label={document}
                            accept=".pdf,.jpg,.jpeg,.png"
                            disabled={saving}
                            onChange={(event) => {
                              const file = event.target.files?.[0]
                              if (!file) return
                              if (!/\.(pdf|jpe?g|png)$/i.test(file.name)) {
                                setError('Selecione um documento em PDF, JPG ou PNG.')
                                event.target.value = ''
                                return
                              }
                              if (file.size === 0 || file.size > MAX_DOCUMENT_BYTES) {
                                setError('Selecione um arquivo de até 5 MB com conteúdo.')
                                event.target.value = ''
                                return
                              }
                              setFiles((current) => ({ ...current, [document]: file }))
                              setError('')
                              event.target.value = ''
                            }}
                          />
                          <span>
                            <Upload size={16} aria-hidden="true" />
                            {selectedFile ? 'Trocar arquivo' : 'Selecionar arquivo'}
                          </span>
                        </label>
                        {selectedFile && (
                          <Button
                            variant="secondary"
                            iconStart={<X size={16} />}
                            disabled={saving}
                            aria-label={`Remover ${document.toLowerCase()}`}
                            onClick={() => {
                              setFiles((current) => ({
                                ...current,
                                [document]: undefined,
                              }))
                            }}
                          >
                            Remover
                          </Button>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
              <h3>Confira os dados antes de confirmar</h3>
              <div className={styles.fields}>
                {steps.slice(0, -1).map((group) => (
                  <section
                    className={styles.review}
                    key={group.title}
                    aria-label={group.title}
                  >
                    <h4>{group.title}</h4>
                    <dl>
                      {group.fields
                        .filter((field) => data[field.name]?.trim())
                        .map((field) => (
                          <div key={field.name}>
                            <dt>{field.label}</dt>
                            <dd>
                              {field.type === 'date'
                                ? formatDate(data[field.name]!)
                                : data[field.name]}
                            </dd>
                          </div>
                        ))}
                      {group.title === steps[2]?.title && location && (
                        <div>
                          <dt>Localização no mapa</dt>
                          <dd>
                            {location.lat.toFixed(5)}, {location.lng.toFixed(5)}
                          </dd>
                        </div>
                      )}
                    </dl>
                  </section>
                ))}
              </div>
            </>
          )}
        </section>

        {error && <Alert variant="danger">{error}</Alert>}
        {demo === 'complete' && (
          <Alert variant="success">
            Demonstração concluída. Nenhum atendimento foi registrado.
          </Alert>
        )}

        <footer className={styles.actions}>
          {stepIndex > 0 ? (
            <Button
              variant="secondary"
              disabled={saving}
              onClick={() => {
                setError('')
                if (demo === 'complete') setDemo('active')
                setStepIndex((current) => current - 1)
              }}
            >
              Voltar
            </Button>
          ) : (
            backPath && (
              <ButtonLink variant="secondary" to={backPath}>
                Cancelar
              </ButtonLink>
            )
          )}
          <Button
            type="submit"
            isLoading={saving}
            disabled={demo === 'complete'}
            iconStart={lastStep ? <Check size={16} /> : undefined}
          >
            {!lastStep
              ? 'Continuar'
              : usingDemo
                ? 'Concluir demonstração'
                : saving
                  ? 'Registrando…'
                  : 'Registrar atendimento'}
          </Button>
        </footer>
      </form>
    </div>
  )
}
