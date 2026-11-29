import type { ReactNode } from 'react'
import { useOutletContext } from 'react-router-dom'
import { PageHeader } from '@/components/PageHeader'
import { LoadingState } from '@/components/LoadingState/LoadingState'
import { StateMessage } from '@/components/StateMessage'
import type { SessionUser } from '@/service/authService'

interface PermissionContext {
  user?: SessionUser | null
}

/** Keeps direct URL access aligned with the same permissions enforced by the API. */
export function PermissionRoute({
  permission,
  anyPermission,
  children,
}: {
  permission?: string
  anyPermission?: string[]
  children: ReactNode
}) {
  const { user } = useOutletContext<PermissionContext>()
  if (!user) return <LoadingState label="Carregando seu acesso" />
  const allowed =
    (!permission || user.permissoes.includes(permission)) &&
    (!anyPermission || anyPermission.some((item) => user.permissoes.includes(item)))

  if (allowed) return children

  return (
    <>
      <PageHeader title="Acesso não permitido" />
      <StateMessage
        title="Seu perfil não tem permissão para acessar esta página."
        description="Se você precisa deste acesso, solicite a alteração ao administrador do sistema."
      />
    </>
  )
}
