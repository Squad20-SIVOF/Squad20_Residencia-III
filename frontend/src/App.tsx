import AbastecimentosPage from '@/pages/abastecimentos/historico/AbastecimentosPage'
import RegistrarAbastecimento from '@/pages/abastecimentos/registrar/RegistrarAbastecimento'
import { FuelCardsPage } from '@/pages/abastecimentos/cartoes/FuelCardsPage'
import { AtendimentoSVOPage } from '@/pages/requests/atendimento-svo/formulario/AtendimentoSVOPage'
import { AtendimentoSVODetailsPage } from '@/pages/requests/atendimento-svo/detalhes/AtendimentoSVODetailsPage'
import SolicitacoesPendentesPage from '@/pages/requests/solicitacoes/pendentes/SolicitacoesPendentesPage'
import { UsersPage } from '@/pages/users/UsersPage'
import { RequireAuth } from '@/components/RequireAuth/RequireAuth'
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useOutletContext,
  useSearchParams,
} from 'react-router-dom'
import { AppLayout } from '@/layouts/AppLayout'
import type { AppLayoutContext } from '@/layouts/AppLayout/AppLayout'
import { LoginPage } from '@/pages/auth/login/LoginPage'
import { ForgotPasswordPage } from '@/pages/auth/recuperacao/ForgotPasswordPage'
import { DriverDetailsPage } from '@/pages/drivers/detalhes/DriverDetailsPage'
import { DriverFormPage } from '@/pages/drivers/formulario/DriverFormPage'
import { DriversPage } from '@/pages/drivers/lista/DriversPage'
import { HomePage } from '@/pages/home/HomePage'
import { ComingSoonPage } from '@/pages/placeholder/ComingSoonPage'
import { NotFoundPage } from '@/pages/placeholder/NotFoundPage'
import ProfilePage from '@/pages/perfil/ProfilePage.module'
import { RequestFormPage } from '@/pages/requests/solicitacoes/formulario/RequestFormPage'
import { RequestTrackingPage } from '@/pages/requests/solicitacoes/acompanhamento/RequestTrackingPage'
import { RequestDetailsPage } from '@/pages/requests/solicitacoes/detalhes/RequestDetailsPage'
import { AssignTripPage } from '@/pages/requests/atribuicao/AssignTripPage'
import { TripsPanelPage } from '@/pages/requests/painel/TripsPanelPage'
import { VehiclesPage } from '@/pages/vehicles/lista/VehiclesPage'
import { MyRequestsPage } from '@/pages/requests/solicitacoes/minhas/MyRequestsPage'
import {
  ManutencoesPage,
  RegistrarManutencaoPage,
} from '@/pages/manutencoes/ManutencoesPage'
import { FeatureFlagRoute } from '@/features/feature-flags/FeatureFlagRoute'
import { isDevFeatureFlagsEnabled } from '@/features/feature-flags/featureFlags'
import { lazy, Suspense } from 'react'
import { NotificationsPage } from '@/pages/notifications/NotificationsPage'
import {
  canReadSvoPendingNotifications,
  ownTripDecisionsPermission,
} from '@/pages/notifications/notificationFeed'
import { LoadingState } from '@/components/LoadingState/LoadingState'
import { PermissionRoute } from '@/components/PermissionRoute'
import { SuppliersPage } from '@/pages/fornecedores/SuppliersPage'
import { FinesPage } from '@/pages/multas/FinesPage'
import { FleetSettingsPage } from '@/pages/FleetSettingsPage'
import { SharedTripsPage } from '@/pages/requests/SharedTripsPage'
import { PageSkeleton } from '@/components/PageSkeleton/PageSkeleton'
import {
  canManageRequests,
  canManageSvo,
  canMonitorTrips,
  canReadSvo,
  canReadRequests,
} from '@/pages/requests/utils/requestPermissions'

const RelatoriosPage = lazy(() =>
  import('@/pages/relatorios/RelatoriosPage').then((module) => ({
    default: module.RelatoriosPage,
  })),
)

const RouteMonitoringPage = lazy(() =>
  import('@/pages/requests/monitoramento/RouteMonitoringPage').then((module) => ({
    default: module.RouteMonitoringPage,
  })),
)
const RouteDetailsPage = lazy(() =>
  import('@/pages/requests/monitoramento/RouteDetailsPage').then((module) => ({
    default: module.RouteDetailsPage,
  })),
)

const DevFeatureFlagsPage = lazy(() =>
  import('@/features/feature-flags/DevFeatureFlagsPage').then((module) => ({
    default: module.DevFeatureFlagsPage,
  })),
)

// Módulos ainda sem tela própria: mesma página provisória, só muda o título.
const COMING_SOON_ROUTES = [
  { path: 'abastecimentos', title: 'Abastecimentos' },
  { path: 'manutencoes', title: 'Manutenções' },
]

function RequestQueueRoute() {
  const [params] = useSearchParams()
  const hasAccess = params.get('tipo') === 'SVO' ? canReadSvo : canManageRequests
  return (
    <PermissionRoute hasAccess={hasAccess}>
      <SolicitacoesPendentesPage />
    </PermissionRoute>
  )
}

const DASHBOARD_ACCESS = [
  'solicitacoes:ler-proprias',
  'solicitacoes:ler-setor',
  'viagens:gerenciar',
  'veiculos:ler',
  'manutencoes:ler',
]

function HomeRoute() {
  const user = useOutletContext<AppLayoutContext | null>()?.user
  if (!user) return <PageSkeleton layout="dashboard" label="Carregando dashboard" />

  if (!DASHBOARD_ACCESS.some((permission) => user.permissoes.includes(permission))) {
    if (canReadSvo(user.permissoes)) {
      return <Navigate to="/viagens/solicitacoes?tipo=SVO" replace />
    }
    if (user.permissoes.includes('svo:registrar')) {
      return <Navigate to="/viagens/atendimento-svo" replace />
    }
  }

  return (
    <FeatureFlagRoute flag="gestor_dashboard">
      <PermissionRoute anyPermission={DASHBOARD_ACCESS}>
        <HomePage permissions={user.permissoes} />
      </PermissionRoute>
    </FeatureFlagRoute>
  )
}

/** Rotas da aplicação (separadas do BrowserRouter para poderem ser testadas). */
export function AppRoutes() {
  return (
    <Routes>
      <Route path="/svo/externo/:token" element={<PublicSvoRequestPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/esqueci-minha-senha" element={<ForgotPasswordPage />} />

      <Route element={<RequireAuth />}>
        <Route
          path="dev/feature-flags"
          element={
            isDevFeatureFlagsEnabled() ? (
              <Suspense fallback={<LoadingState label="Carregando configurações…" />}>
                <DevFeatureFlagsPage />
              </Suspense>
            ) : (
              <NotFoundPage />
            )
          }
        />
        <Route element={<AppLayout />}>
          <Route
            path="viagens/solicitacoes"
            element={
              <FeatureFlagRoute flag="gestor_viagens">
                <RequestQueueRoute />
              </FeatureFlagRoute>
            }
          />
          <Route
            path="viagens/minhas-solicitacoes"
            element={
              <FeatureFlagRoute flag="gestor_viagens">
                <PermissionRoute
                  anyPermission={['solicitacoes:ler-proprias', 'solicitacoes:ler-setor']}
                >
                  <MyRequestsPage />
                </PermissionRoute>
              </FeatureFlagRoute>
            }
          />
          <Route index element={<HomeRoute />} />
          <Route
            path="veiculos"
            element={
              <FeatureFlagRoute flag="gestor_veiculos">
                <PermissionRoute anyPermission={['veiculos:ler', 'veiculos:gerenciar']}>
                  <VehiclesPage />
                </PermissionRoute>
              </FeatureFlagRoute>
            }
          />
          <Route
            path="fornecedores"
            element={
              <PermissionRoute permission="fornecedores:ler">
                <SuppliersPage />
              </PermissionRoute>
            }
          />
          <Route
            path="multas"
            element={
              <PermissionRoute permission="multas:ler">
                <FinesPage />
              </PermissionRoute>
            }
          />
          <Route
            path="manutencoes"
            element={
              <FeatureFlagRoute flag="gestor_manutencoes">
                <PermissionRoute permission="manutencoes:ler">
                  <ManutencoesPage />
                </PermissionRoute>
              </FeatureFlagRoute>
            }
          />
          <Route
            path="manutencoes/nova"
            element={
              <FeatureFlagRoute flag="gestor_manutencoes">
                <PermissionRoute permission="manutencoes:gerenciar">
                  <RegistrarManutencaoPage />
                </PermissionRoute>
              </FeatureFlagRoute>
            }
          />
          <Route
            path="manutencoes/editar/:id"
            element={
              <FeatureFlagRoute flag="gestor_manutencoes">
                <PermissionRoute permission="manutencoes:gerenciar">
                  <RegistrarManutencaoPage />
                </PermissionRoute>
              </FeatureFlagRoute>
            }
          />
          <Route
            path="motoristas"
            element={
              <FeatureFlagRoute flag="gestor_motoristas">
                <PermissionRoute
                  anyPermission={['motoristas:ler', 'motoristas:gerenciar']}
                >
                  <DriversPage />
                </PermissionRoute>
              </FeatureFlagRoute>
            }
          />
          <Route
            path="motoristas/novo"
            element={
              <FeatureFlagRoute flag="gestor_motoristas">
                <PermissionRoute permission="motoristas:gerenciar">
                  <DriverFormPage />
                </PermissionRoute>
              </FeatureFlagRoute>
            }
          />
          <Route
            path="motoristas/editar/:id"
            element={
              <FeatureFlagRoute flag="gestor_motoristas">
                <PermissionRoute permission="motoristas:gerenciar">
                  <DriverFormPage />
                </PermissionRoute>
              </FeatureFlagRoute>
            }
          />
          <Route
            path="motoristas/:id"
            element={
              <FeatureFlagRoute flag="gestor_motoristas">
                <PermissionRoute
                  anyPermission={['motoristas:ler', 'motoristas:gerenciar']}
                >
                  <DriverDetailsPage />
                </PermissionRoute>
              </FeatureFlagRoute>
            }
          />
          <Route
            path="viagens"
            element={
              <FeatureFlagRoute flag="gestor_viagens">
                <PermissionRoute permission="viagens:gerenciar">
                  <TripsPanelPage />
                </PermissionRoute>
              </FeatureFlagRoute>
            }
          />
          <Route
            path="viagens/monitoramento"
            element={
              <FeatureFlagRoute flag="gestor_route_monitoring">
                <PermissionRoute hasAccess={canMonitorTrips}>
                  <Suspense
                    fallback={
                      <PageSkeleton
                        layout="monitoring"
                        label="Carregando monitoramento…"
                      />
                    }
                  >
                    <RouteMonitoringPage />
                  </Suspense>
                </PermissionRoute>
              </FeatureFlagRoute>
            }
          />
          <Route
            path="viagens/compartilhamento"
            element={
              <FeatureFlagRoute flag="gestor_viagens">
                <PermissionRoute permission="viagens:gerenciar">
                  <SharedTripsPage />
                </PermissionRoute>
              </FeatureFlagRoute>
            }
          />
          <Route
            path="viagens/monitoramento/:tripId"
            element={
              <FeatureFlagRoute flag="gestor_route_details">
                <PermissionRoute hasAccess={canMonitorTrips}>
                  <Suspense
                    fallback={
                      <PageSkeleton
                        layout="routeDetails"
                        label="Carregando detalhes da rota…"
                      />
                    }
                  >
                    <RouteDetailsPage />
                  </Suspense>
                </PermissionRoute>
              </FeatureFlagRoute>
            }
          />
          <Route
            path="viagens/solicitar"
            element={
              <FeatureFlagRoute flag="gestor_viagens">
                <PermissionRoute permission="solicitacoes:criar">
                  <RequestFormPage />
                </PermissionRoute>
              </FeatureFlagRoute>
            }
          />
          <Route
            path="viagens/atendimento-svo"
            element={
              <FeatureFlagRoute flag="gestor_viagens">
                <PermissionRoute permission="svo:registrar">
                  <AtendimentoSVOPage />
                </PermissionRoute>
              </FeatureFlagRoute>
            }
          />
          <Route
            path="viagens/atendimento-svo/:id"
            element={
              <FeatureFlagRoute flag="gestor_viagens">
                <PermissionRoute permission="svo:ler">
                  <AtendimentoSVODetailsPage />
                </PermissionRoute>
              </FeatureFlagRoute>
            }
          />
          <Route
            path="viagens/atendimento-svo/:id/atribuir"
            element={
              <FeatureFlagRoute flag="gestor_viagens">
                <PermissionRoute hasAccess={canManageSvo}>
                  <AssignTripPage isSvo />
                </PermissionRoute>
              </FeatureFlagRoute>
            }
          />
          <Route
            path="viagens/solicitacoes/:id"
            element={
              <FeatureFlagRoute flag="gestor_viagens">
                <PermissionRoute hasAccess={canReadRequests}>
                  <RequestDetailsPage />
                </PermissionRoute>
              </FeatureFlagRoute>
            }
          />
          <Route
            path="viagens/solicitacoes/:id/atribuir"
            element={
              <FeatureFlagRoute flag="gestor_viagens">
                <PermissionRoute hasAccess={canManageRequests}>
                  <AssignTripPage />
                </PermissionRoute>
              </FeatureFlagRoute>
            }
          />
          <Route
            path="viagens/:id"
            element={
              <FeatureFlagRoute flag="gestor_viagens">
                <PermissionRoute hasAccess={canReadRequests}>
                  <RequestTrackingPage />
                </PermissionRoute>
              </FeatureFlagRoute>
            }
          />
          <Route
            path="relatorios"
            element={
              <FeatureFlagRoute flag="gestor_relatorios">
                <PermissionRoute permission="viagens:gerenciar">
                  <Suspense
                    fallback={
                      <PageSkeleton layout="reports" label="Carregando relatórios…" />
                    }
                  >
                    <RelatoriosPage />
                  </Suspense>
                </PermissionRoute>
              </FeatureFlagRoute>
            }
          />
          <Route
            path="configuracoes-frota"
            element={
              <PermissionRoute permission="viagens:gerenciar">
                <FleetSettingsPage />
              </PermissionRoute>
            }
          />
          <Route
            path="perfil"
            element={
              <ProfilePage
                loadingFallback={
                  <PageSkeleton layout="profile" label="Carregando perfil" />
                }
              />
            }
          />
          <Route
            path="notificacoes"
            element={
              <FeatureFlagRoute flag="gestor_notificacoes">
                <PermissionRoute
                  hasAccess={(permissions) =>
                    canReadSvoPendingNotifications(permissions) ||
                    [
                      'manutencoes:ler',
                      'abastecimentos:ler',
                      'notificacoes:ler',
                      ownTripDecisionsPermission,
                    ].some((permission) => permissions.includes(permission))
                  }
                >
                  <NotificationsPage />
                </PermissionRoute>
              </FeatureFlagRoute>
            }
          />
          <Route
            path="usuarios"
            element={
              <FeatureFlagRoute flag="gestor_usuarios">
                <PermissionRoute
                  anyPermission={[
                    'usuarios:delegar-permissoes',
                    'usuarios:gerenciar',
                    'usuarios:gerenciar-perfis',
                  ]}
                >
                  <UsersPage />
                </PermissionRoute>
              </FeatureFlagRoute>
            }
          />
          <Route
            path="abastecimentos"
            element={
              <FeatureFlagRoute flag="gestor_abastecimentos">
                <PermissionRoute
                  anyPermission={['abastecimentos:ler', 'abastecimentos:gerenciar']}
                >
                  <AbastecimentosPage />
                </PermissionRoute>
              </FeatureFlagRoute>
            }
          />
          <Route
            path="abastecimentos/cartoes"
            element={
              <FeatureFlagRoute flag="gestor_abastecimentos">
                <PermissionRoute permission="abastecimentos:gerenciar">
                  <FuelCardsPage />
                </PermissionRoute>
              </FeatureFlagRoute>
            }
          />
          <Route
            path="abastecimentos/registrar"
            element={
              <FeatureFlagRoute flag="gestor_abastecimentos">
                <PermissionRoute permission="abastecimentos:gerenciar">
                  <RegistrarAbastecimento />
                </PermissionRoute>
              </FeatureFlagRoute>
            }
          />
          <Route
            path="abastecimentos/editar/:id"
            element={
              <FeatureFlagRoute flag="gestor_abastecimentos">
                <PermissionRoute permission="abastecimentos:gerenciar">
                  <RegistrarAbastecimento />
                </PermissionRoute>
              </FeatureFlagRoute>
            }
          />
          {COMING_SOON_ROUTES.map(({ path, title }) => (
            <Route
              key={path}
              path={path}
              element={
                path === 'relatorios' ? (
                  <FeatureFlagRoute flag="gestor_relatorios">
                    <ComingSoonPage title={title} />
                  </FeatureFlagRoute>
                ) : (
                  <ComingSoonPage title={title} />
                )
              }
            />
          ))}
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Route>
    </Routes>
  )
}

export function App() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  )
}
import { PublicSvoRequestPage } from '@/pages/requests/atendimento-svo/formulario/PublicSvoRequestPage'
