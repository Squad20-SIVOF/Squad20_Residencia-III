import { useState } from 'react'
import { Button } from '@/components/Button'
import { Alert } from '@/components/Alert'
import { api } from '@/service/api'
import { createSvoPublicLink } from '../services/svoApi'
import styles from './AtendimentoSVOPage.module.scss'

export function SvoPublicLinkPanel() {
  const [publicLink, setPublicLink] = useState('')
  const [publicLinkId, setPublicLinkId] = useState('')
  const [creatingLink, setCreatingLink] = useState(false)
  const [linkError, setLinkError] = useState('')
  return (
    <section className={styles.section} aria-label="Solicitação externa SVO">
      <h2>Solicitação externa</h2>
      <p>
        Gere um link de uso único, válido por 24 horas. A solicitação enviada por ele será
        analisada pelo atendente SVO.
      </p>
      <Button
        variant="secondary"
        isLoading={creatingLink}
        onClick={async () => {
          setCreatingLink(true)
          setLinkError('')
          try {
            const link = await createSvoPublicLink()
            setPublicLinkId(link.id)
            setPublicLink(`${window.location.origin}/svo/externo/${link.token}`)
          } catch (cause) {
            setLinkError(
              cause instanceof Error ? cause.message : 'Não foi possível gerar o link.',
            )
          } finally {
            setCreatingLink(false)
          }
        }}
      >
        Gerar link externo
      </Button>
      {publicLink && (
        <p>
          <strong>Compartilhe este link apenas com o solicitante:</strong>
          <br />
          <a href={publicLink}>{publicLink}</a>
        </p>
      )}
      {publicLink && (
        <Button
          variant="secondary"
          disabled={creatingLink}
          onClick={async () => {
            setCreatingLink(true)
            setLinkError('')
            try {
              await api(`/svo/links/${encodeURIComponent(publicLinkId)}`, {
                method: 'DELETE',
              })
              setPublicLink('')
              setPublicLinkId('')
            } catch (cause) {
              setLinkError(
                cause instanceof Error
                  ? cause.message
                  : 'Não foi possível revogar o link.',
              )
            } finally {
              setCreatingLink(false)
            }
          }}
        >
          Revogar link
        </Button>
      )}
      {linkError && <Alert variant="danger">{linkError}</Alert>}
    </section>
  )
}
