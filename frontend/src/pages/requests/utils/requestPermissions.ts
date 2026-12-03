export function canManageRequests(permissions: string[]): boolean {
  return (
    permissions.includes('viagens:gerenciar') &&
    permissions.includes('solicitacoes:gerenciar')
  )
}

export function canManageSvo(permissions: string[]): boolean {
  return (
    permissions.includes('svo:gerenciar') ||
    (permissions.includes('viagens:gerenciar') && permissions.includes('svo:ler'))
  )
}

export function canReadSvo(permissions: string[]): boolean {
  return permissions.includes('svo:ler')
}

export function canMonitorTrips(permissions: string[]): boolean {
  return (
    permissions.includes('viagens:gerenciar') ||
    permissions.includes('viagens:acompanhar-svo')
  )
}

export function canReadRequests(permissions: string[]): boolean {
  return (
    canManageRequests(permissions) ||
    permissions.includes('solicitacoes:ler-proprias') ||
    permissions.includes('solicitacoes:ler-setor')
  )
}
