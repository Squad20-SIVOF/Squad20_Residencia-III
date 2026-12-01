import { ArrowLeft, KeyRound } from 'lucide-react'
import { Alert } from '@/components/Alert'
import { ButtonLink } from '@/components/ButtonLink'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { AuthLayout } from '@/layouts/AuthLayout'
import { AuthCard } from '../components/AuthCard/AuthCard'
import { BrandPanel } from '../components/BrandPanel'
import styles from './ForgotPasswordPage.module.scss'

export function ForgotPasswordPage() {
  useDocumentTitle('Esqueci minha senha')

  return (
    <AuthLayout brand={<BrandPanel />}>
      <AuthCard
        title="Esqueci minha senha"
        subtitle="Solicite a redefinição da sua senha ao administrador do SIVOF Manager."
        icon={<KeyRound size={24} />}
      >
        <div className={styles.actions}>
          <Alert>Informe ao administrador o e-mail cadastrado na sua conta.</Alert>
          <ButtonLink to="/login" iconStart={<ArrowLeft size={16} />} isFullWidth>
            Voltar para o login
          </ButtonLink>
        </div>
      </AuthCard>
    </AuthLayout>
  )
}
