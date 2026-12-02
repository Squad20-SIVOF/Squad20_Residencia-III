import type { ReactNode } from 'react'
import { PageHeader } from '@/components/PageHeader'
import { LoadingState } from '@/components/LoadingState/LoadingState'
import { StateMessage } from '@/components/StateMessage'
import { useSessionUser } from '@/layouts/AppLayout/useSessionUser'

/** Keeps direct URL access aligned with the same permissions enforced by the API. */
export function PermissionRoute({
  permission,
  anyPermission,
  hasAccess,
  children,
}: {
  permission?: string
  anyPermission?: string[]
  hasAccess?: (permissions: string[]) => boolean
  children: ReactNode
}) {
  const user = useSessionUser()
  if (!user) return <LoadingState label="Carregando seu acesso" />
  const allowed =
    (!permission || user.permissoes.includes(permission)) &&
    (!anyPermission || anyPermission.some((item) => user.permissoes.includes(item))) &&
    (!hasAccess || hasAccess(user.permissoes))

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
