import { useCallback } from 'react'
import { useParams } from 'react-router-dom'
import { useAsync } from '@/hooks/useAsync'
import { api } from '@/service/api'
import { LoadingState } from '@/components/LoadingState/LoadingState'
import { Alert } from '@/components/Alert'
import { AtendimentoSVOPage } from './AtendimentoSVOPage'
import styles from './AtendimentoSVOPage.module.scss'

export function PublicSvoRequestPage() {
  const { token = '' } = useParams()
  const load = useCallback(() => api(`/public/svo/${encodeURIComponent(token)}`), [token])
  const link = useAsync(load)
  return (
    <main className={styles.publicPage}>
      {link.status === 'loading' && (
        <LoadingState label="Validando link de solicitação" />
      )}
      {link.status === 'error' && (
        <Alert variant="danger">
          Link indisponível, expirado ou já utilizado. Peça um novo link ao atendimento
          SVO.
        </Alert>
      )}
      {link.status === 'success' && <AtendimentoSVOPage publicToken={token} />}
    </main>
  )
}
