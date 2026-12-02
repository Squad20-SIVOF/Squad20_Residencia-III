export function canManageRequests(permissions: string[]): boolean {
  return (
    permissions.includes('viagens:gerenciar') &&
    permissions.includes('solicitacoes:gerenciar')
  )
}

export function canManageSvo(permissions: string[]): boolean {
  return permissions.includes('viagens:gerenciar') && permissions.includes('svo:ler')
}

export function canReadRequests(permissions: string[]): boolean {
  return (
    canManageRequests(permissions) ||
    permissions.includes('solicitacoes:ler-proprias') ||
    permissions.includes('solicitacoes:ler-setor')
  )
}
