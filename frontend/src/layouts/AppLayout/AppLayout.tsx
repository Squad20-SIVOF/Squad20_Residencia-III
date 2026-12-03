import { logout, type SessionUser } from '@/service/authService'
import { useCallback, useEffect, useId, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { NavLink, Outlet, useNavigate, useLocation } from 'react-router-dom'
import { Avatar } from '@/components/Avatar'
import { useAsync } from '@/hooks/useAsync'
import { useTheme } from '@/hooks/useTheme'
import {
  canReadSvoPendingNotifications,
  loadNotifications,
  ownTripDecisionsPermission,
  type NotificationOutletContext,
} from '@/pages/notifications/notificationFeed'
import { useReadNotifications } from '@/pages/notifications/useReadNotifications'
import { canReadSvo, canManageRequests } from '@/pages/requests/utils/requestPermissions'
import { classNames } from '@/utils/classNames'
import { SidebarIcon, type SidebarIconName } from './SidebarIcon'
import styles from './AppLayout.module.scss'
import { useFeatureFlag } from '@/features/feature-flags/useFeatureFlags'
import { useSessionUser } from './useSessionUser'

interface NavItem {
  to: string
  label: string
  icon: SidebarIconName
  permission?: string
  anyPermission?: string[]
  excludePermission?: string
  hasAccess?: (permissions: string[]) => boolean
  availableInTripsPanel?: boolean
}

export type AppLayoutContext = NotificationOutletContext & { user: SessionUser | null }

const NAV_ITEMS: NavItem[] = [
  {
    to: '/',
    label: 'Início',
    icon: 'home',
    anyPermission: [
      'solicitacoes:ler-proprias',
      'solicitacoes:ler-setor',
      'viagens:gerenciar',
      'veiculos:ler',
      'manutencoes:ler',
    ],
  },
  { to: '/veiculos', label: 'Veículos', icon: 'vehicles', permission: 'veiculos:ler' },
  {
    to: '/fornecedores',
    label: 'Fornecedores',
    icon: 'vehicles',
    permission: 'fornecedores:ler',
  },
  { to: '/multas', label: 'Multas', icon: 'alert', permission: 'multas:ler' },
  {
    to: '/motoristas',
    label: 'Motoristas',
    icon: 'drivers',
    permission: 'motoristas:ler',
  },
  {
    to: '/abastecimentos',
    label: 'Abastecimentos',
    icon: 'fuel',
    permission: 'abastecimentos:ler',
  },
  {
    to: '/manutencoes',
    label: 'Manutenções',
    icon: 'maintenance',
    permission: 'manutencoes:ler',
  },
  {
    to: '/viagens',
    label: 'Viagens',
    icon: 'trips',
    permission: 'viagens:gerenciar',
  },
  {
    to: '/viagens/solicitacoes',
    label: 'Fila de solicitações',
    icon: 'trips',
    hasAccess: canManageRequests,
    availableInTripsPanel: true,
  },
  {
    to: '/viagens/compartilhamento',
    label: 'Compartilhamento de viagens',
    icon: 'trips',
    permission: 'viagens:gerenciar',
    availableInTripsPanel: true,
  },
  {
    to: '/viagens/solicitacoes?tipo=SVO',
    label: 'Fila SVO',
    icon: 'trips',
    hasAccess: canReadSvo,
  },
  {
    to: '/viagens/monitoramento',
    label: 'Acompanhar rotas SVO',
    icon: 'trips',
    permission: 'viagens:acompanhar-svo',
  },
  {
    to: '/viagens/atendimento-svo',
    label: 'Atendimento SVO',
    icon: 'trips',
    permission: 'svo:registrar',
    excludePermission: 'viagens:gerenciar',
  },
  {
    to: '/relatorios',
    label: 'Relatórios',
    icon: 'reports',
    permission: 'viagens:gerenciar',
  },
  {
    to: '/configuracoes-frota',
    label: 'Configurações da frota',
    icon: 'maintenance',
    permission: 'viagens:gerenciar',
  },
  {
    to: '/viagens/solicitar',
    label: 'Solicitar veículo',
    icon: 'trips',
    permission: 'solicitacoes:criar',
    availableInTripsPanel: true,
  },
  {
    to: '/viagens/minhas-solicitacoes',
    label: 'Minhas solicitações',
    icon: 'trips',
    anyPermission: ['solicitacoes:ler-proprias', 'solicitacoes:ler-setor'],
    hasAccess: (permissions) => !canManageRequests(permissions),
  },
  { to: '/perfil', label: 'Perfil', icon: 'profile' },
  {
    to: '/usuarios',
    label: 'Usuários e permissões',
    icon: 'users',
    anyPermission: [
      'usuarios:delegar-permissoes',
      'usuarios:gerenciar',
      'usuarios:gerenciar-perfis',
    ],
  },
]

// A escolha de recolher vale só para a sessão da aba.
const COLLAPSED_KEY = 'sivof:menu-recolhido'

function readIsCollapsed(): boolean {
  try {
    return sessionStorage.getItem(COLLAPSED_KEY) === '1'
  } catch {
    return false
  }
}

function saveIsCollapsed(isCollapsed: boolean) {
  try {
    sessionStorage.setItem(COLLAPSED_KEY, isCollapsed ? '1' : '0')
  } catch {
    // Sem armazenamento (aba privada): a escolha vale só até recarregar.
  }
}

export interface AppLayoutProps {
  /** Sem `children`, renderiza a rota filha (<Outlet />). */
  children?: ReactNode
}

export function AppLayout({ children }: AppLayoutProps) {
  const user = useSessionUser()
  const canReadAlerts = Boolean(user?.permissoes.includes('manutencoes:ler'))
  const canReadFuel = Boolean(user?.permissoes.includes('abastecimentos:ler'))
  const fuelEnabled = useFeatureFlag('gestor_abastecimentos')
  const driversEnabled = useFeatureFlag('gestor_motoristas')
  const maintenanceEnabled = useFeatureFlag('gestor_manutencoes')
  const tripsEnabled = useFeatureFlag('gestor_viagens')
  const routeMonitoringEnabled = useFeatureFlag('gestor_route_monitoring')
  const notificationsEnabled = useFeatureFlag('gestor_notificacoes')
  const canReadSvoPending =
    notificationsEnabled && canReadSvoPendingNotifications(user?.permissoes ?? [])
  const canViewNotifications =
    notificationsEnabled &&
    (canReadSvoPending ||
      canReadAlerts ||
      (canReadFuel && fuelEnabled) ||
      Boolean(
        user?.permissoes.some(
          (permission) =>
            permission === 'notificacoes:ler' ||
            permission === ownTripDecisionsPermission,
        ),
      ))
  const loadFeed = useCallback(
    async () =>
      user && canViewNotifications
        ? loadNotifications(user, fuelEnabled, driversEnabled, maintenanceEnabled)
        : null,
    [user, canViewNotifications, fuelEnabled, driversEnabled, maintenanceEnabled],
  )
  const notificationFeed = useAsync(loadFeed, { keepPreviousData: canReadSvoPending })
  const { reload: reloadNotifications } = notificationFeed
  const notificationData =
    notificationFeed.status === 'success' ? notificationFeed.data : null
  const { readIds, markAsRead } = useReadNotifications(notificationData?.storageKey)
  const notificationCount =
    notificationData?.notifications.filter(({ id }) => !readIds.has(id)).length ?? 0
  const outletContext: AppLayoutContext = {
    user,
    result: notificationFeed,
    readIds,
    markAsRead,
  }
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const [isCollapsed, setIsCollapsed] = useState(readIsCollapsed)
  const { theme, toggleTheme } = useTheme()
  const themeLabel = theme === 'dark' ? 'Modo claro' : 'Modo escuro'
  const panelId = useId()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const onNotificationsPage = pathname === '/notificacoes'
  const wasOnNotificationsPage = useRef(onNotificationsPage)
  const userName = user?.nome ?? 'Usuário'
  const permissions = user?.permissoes ?? []
  const compactTravelMenu = permissions.includes('usuarios:gerenciar-perfis')
  const hasInstitutionalTripsPanel = tripsEnabled && canManageRequests(permissions)

  useEffect(() => {
    if (onNotificationsPage && !wasOnNotificationsPage.current) reloadNotifications()
    wasOnNotificationsPage.current = onNotificationsPage
  }, [onNotificationsPage, reloadNotifications])

  useEffect(() => {
    if (!canReadSvoPending) return
    const refreshVisibleTab = () => {
      if (document.visibilityState === 'visible') reloadNotifications()
    }
    const timer = window.setInterval(refreshVisibleTab, 60_000)
    document.addEventListener('visibilitychange', refreshVisibleTab)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', refreshVisibleTab)
    }
  }, [canReadSvoPending, reloadNotifications])

  useEffect(() => {
    if (!isMenuOpen) return

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setIsMenuOpen(false)
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [isMenuOpen])

  function handleToggleCollapsed() {
    const next = !isCollapsed
    setIsCollapsed(next)
    saveIsCollapsed(next)
  }

  async function handleLogout() {
    setIsMenuOpen(false)
    try {
      await logout()
    } finally {
      navigate('/login')
    }
  }

  return (
    <div className={classNames(styles.layout, isCollapsed && styles.layoutCollapsed)}>
      <aside className={styles.sidebar}>
        <div className={styles.brandRow}>
          <div className={styles.brand}>
            <span className={styles.logo} aria-hidden="true">
              SM
            </span>
            <span className={styles.brandText}>
              <span className={styles.brandName}>SIVOF Manager</span>
              <span className={styles.brandTagline}>Gestão de Frota · FSPH</span>
            </span>
          </div>

          <button
            type="button"
            className={styles.collapseToggle}
            aria-expanded={!isCollapsed}
            aria-controls={panelId}
            aria-label={isCollapsed ? 'Expandir menu lateral' : 'Recolher menu lateral'}
            title={isCollapsed ? 'Expandir menu' : 'Recolher menu'}
            onClick={handleToggleCollapsed}
          >
            <SidebarIcon name={isCollapsed ? 'expand' : 'collapse'} />
          </button>

          <button
            type="button"
            className={styles.menuToggle}
            aria-expanded={isMenuOpen}
            aria-controls={panelId}
            aria-label={isMenuOpen ? 'Fechar menu' : 'Abrir menu'}
            onClick={() => setIsMenuOpen((isOpen) => !isOpen)}
          >
            <SidebarIcon name={isMenuOpen ? 'close' : 'menu'} className={styles.icon} />
          </button>
        </div>

        <div
          id={panelId}
          className={classNames(styles.panel, isMenuOpen && styles.panelOpen)}
        >
          <nav aria-label="Menu principal">
            <ul className={styles.navList}>
              {NAV_ITEMS.filter(
                (item) =>
                  (tripsEnabled ||
                    (item.to !== '/viagens/atendimento-svo' &&
                      item.to !== '/viagens/compartilhamento' &&
                      !item.to.startsWith('/viagens/solicitacoes'))) &&
                  (item.to !== '/viagens/monitoramento' || routeMonitoringEnabled) &&
                  (!compactTravelMenu || !item.to.startsWith('/viagens/')) &&
                  (!hasInstitutionalTripsPanel || !item.availableInTripsPanel) &&
                  (!item.hasAccess || item.hasAccess(permissions)) &&
                  (!item.permission || permissions.includes(item.permission)) &&
                  (!item.excludePermission ||
                    !permissions.includes(item.excludePermission)) &&
                  (!item.anyPermission ||
                    item.anyPermission.some((p) => permissions.includes(p))),
              ).map((item) => {
                const label =
                  item.to === '/viagens/minhas-solicitacoes' &&
                  permissions.includes('solicitacoes:ler-setor')
                    ? 'Solicitações do setor'
                    : item.label

                return (
                  <li key={item.to}>
                    <NavLink
                      to={item.to}
                      end={item.to === '/' || item.to === '/viagens'}
                      aria-label={isCollapsed ? label : undefined}
                      title={isCollapsed ? label : undefined}
                      className={({ isActive }) =>
                        classNames(styles.navItem, isActive && styles.navItemActive)
                      }
                      onClick={() => setIsMenuOpen(false)}
                    >
                      <SidebarIcon name={item.icon} className={styles.icon} />
                      <span className={styles.label}>{label}</span>
                    </NavLink>
                  </li>
                )
              })}
            </ul>
          </nav>

          <div className={styles.footer}>
            <button
              type="button"
              className={styles.footerItem}
              aria-label={isCollapsed ? themeLabel : undefined}
              title={isCollapsed ? themeLabel : undefined}
              onClick={toggleTheme}
            >
              <SidebarIcon
                name={theme === 'dark' ? 'sun' : 'moon'}
                className={styles.icon}
              />
              <span className={styles.label}>{themeLabel}</span>
            </button>

            {canViewNotifications ? (
              <NavLink
                to="/notificacoes"
                title={isCollapsed ? 'Notificações' : undefined}
                onClick={() => setIsMenuOpen(false)}
                className={({ isActive }) =>
                  classNames(
                    styles.footerItem,
                    notificationCount > 0
                      ? styles.footerItemStrong
                      : styles.notificationsRead,
                    isActive && styles.navItemActive,
                  )
                }
              >
                <span className={styles.iconWrap}>
                  <SidebarIcon name="alert" className={styles.icon} />
                  {notificationCount > 0 ? (
                    <span className={styles.badge}>
                      {notificationCount}
                      <span className={styles.visuallyHidden}>
                        {notificationCount === 1
                          ? ' notificação não lida'
                          : ' notificações não lidas'}
                      </span>
                    </span>
                  ) : null}
                </span>
                <span className={styles.label}>Notificações</span>
              </NavLink>
            ) : (
              <p
                className={styles.footerItem}
                title={isCollapsed ? 'Notificações' : undefined}
              >
                <SidebarIcon name="alert" className={styles.icon} />
                <span className={styles.label}>Notificações</span>
              </p>
            )}

            <div className={styles.userBox}>
              <Avatar name={userName} className={styles.avatar} />
              <span className={styles.userText}>
                <span className={styles.userName}>{userName}</span>
                <button
                  type="button"
                  className={styles.logout}
                  title={isCollapsed ? 'Sair' : undefined}
                  onClick={handleLogout}
                >
                  <SidebarIcon name="logout" className={styles.logoutIcon} />
                  <span className={styles.label}>Sair</span>
                </button>
              </span>
            </div>
          </div>
        </div>
      </aside>

      <main className={styles.main}>
        <div key={pathname} className={styles.content}>
          {children ?? <Outlet context={outletContext} />}
        </div>
      </main>
    </div>
  )
}
