import { useEffect, useState } from 'react'
import { Badge } from '@/components/Badge'
import { Button } from '@/components/Button'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { StateMessage } from '@/components/StateMessage'
import { formatDate } from '@/utils/format'
import { getSvoDocument } from '../services/svoApi'
import { documents } from '../formulario/svoFormFields'
import styles from './AtendimentoSVODetailsPage.module.scss'

interface DocumentPreviewProps {
  id: string
  type: string
  name: string
  example?: { values: Record<string, string>; address: string } | undefined
  onClose: () => void
}

function getExampleRows(
  type: string,
  { values, address }: NonNullable<DocumentPreviewProps['example']>,
) {
  const rows: [string, string | undefined][][] = [
    [
      ['Nome completo', values.nomeFalecido],
      ['Documento de identificação', values.documentoFalecido],
      ['Nascimento', values.nascimento && formatDate(values.nascimento)],
      ['Nome da mãe', values.nomeMae],
    ],
    [
      ['Nome completo', values.solicitante],
      ['CPF', values.cpfSolicitante],
      ['Telefone', values.telefone],
      ['Vínculo', values.vinculo],
    ],
    [
      ['Pessoa encaminhada', values.nomeFalecido],
      ['Solicitante', values.solicitante],
      ['Endereço da remoção', address],
      ['Circunstâncias', values.circunstancias],
    ],
    [
      ['Pessoa atendida', values.nomeFalecido],
      ['Assistência médica', values.assistencia],
      ['Histórico informado', values.historico],
      ['Observações', values.observacoes],
    ],
  ]
  return rows[documents.indexOf(type)] ?? []
}

export function SvoDocumentPreview({
  id,
  type,
  name,
  example,
  onClose,
}: DocumentPreviewProps) {
  const [preview, setPreview] = useState<{ url: string; mime: string } | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [failure, setFailure] = useState<{ attempt: number; message: string } | null>(
    null,
  )
  const error = failure?.attempt === attempt ? failure.message : undefined

  useEffect(() => {
    if (example) return
    const controller = new AbortController()
    let url: string | undefined
    void getSvoDocument(id, type, controller.signal).then(
      (file) => {
        if (controller.signal.aborted) return
        url = URL.createObjectURL(file)
        setPreview({ url, mime: file.type })
      },
      (cause: unknown) => {
        if (!controller.signal.aborted) {
          setFailure({
            attempt,
            message:
              cause instanceof Error
                ? cause.message
                : 'Não foi possível abrir o documento.',
          })
        }
      },
    )
    return () => {
      controller.abort()
      if (url) URL.revokeObjectURL(url)
    }
  }, [attempt, example, id, type])

  return (
    <ConfirmDialog
      isOpen
      className={styles.documentPreview}
      title={type}
      description={name}
      titleAccessory={example && <Badge variant="info">Demonstração</Badge>}
      onCancel={onClose}
      onConfirm={onClose}
      footer={
        <footer className={styles.previewActions}>
          <Button variant="secondary" onClick={onClose}>
            Fechar
          </Button>
          {preview?.mime === 'application/pdf' && (
            <a href={preview.url} target="_blank" rel="noopener noreferrer">
              Abrir PDF em nova aba
            </a>
          )}
        </footer>
      }
    >
      {example ? (
        <div className={styles.exampleDocument}>
          <p>Documento fictício para demonstração do Atendimento SVO.</p>
          <dl>
            {getExampleRows(type, example).map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value || 'Não informado'}</dd>
              </div>
            ))}
          </dl>
        </div>
      ) : error ? (
        <StateMessage
          variant="error"
          title="Não foi possível abrir o documento"
          description={error}
          action={
            <Button
              variant="secondary"
              onClick={() => setAttempt((current) => current + 1)}
            >
              Tentar novamente
            </Button>
          }
        />
      ) : preview?.mime === 'application/pdf' ? (
        // O visualizador nativo de PDF exige um frame sem sandbox. A URL é local e o MIME vem validado pela API.
        // oxlint-disable-next-line react/iframe-missing-sandbox
        <iframe
          className={styles.pdfPreview}
          src={preview.url}
          title={`Prévia de ${name}`}
        />
      ) : preview ? (
        <img className={styles.imagePreview} src={preview.url} alt={type} />
      ) : (
        <StateMessage variant="loading" title="Carregando documento…" />
      )}
    </ConfirmDialog>
  )
}
