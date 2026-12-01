import AbastecimentosPage from '@/pages/abastecimentos/historico/AbastecimentosPage'
import RegistrarAbastecimento from '@/pages/abastecimentos/registrar/RegistrarAbastecimento'
import { AtendimentoSVOPage } from '@/pages/requests/atendimento-svo/formulario/AtendimentoSVOPage'
import { AtendimentoSVODetailsPage } from '@/pages/requests/atendimento-svo/detalhes/AtendimentoSVODetailsPage'
import SolicitacoesPendentesPage from '@/pages/requests/solicitacoes/pendentes/SolicitacoesPendentesPage'
import { UsersPage } from '@/pages/users/UsersPage'
import { RequireAuth } from '@/components/RequireAuth/RequireAuth'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { AppLayout } from '@/layouts/AppLayout'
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
import {
  ManutencoesPage,
  RegistrarManutencaoPage,
} from '@/pages/manutencoes/ManutencoesPage'
import { FeatureFlagRoute } from '@/features/feature-flags/FeatureFlagRoute'
import { isDevFeatureFlagsEnabled } from '@/features/feature-flags/featureFlags'
import { lazy, Suspense } from 'react'
import { NotificationsPage } from '@/pages/notifications/NotificationsPage'
import { LoadingState } from '@/components/LoadingState/LoadingState'
import { PageSkeleton } from '@/components/PageSkeleton/PageSkeleton'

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

/** Rotas da aplicação (separadas do BrowserRouter para poderem ser testadas). */
export function AppRoutes() {
  return (
    <Routes>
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
                <SolicitacoesPendentesPage />
              </FeatureFlagRoute>
            }
          />
          <Route
            index
            element={
              <FeatureFlagRoute flag="gestor_dashboard">
                <HomePage />
              </FeatureFlagRoute>
            }
          />
          <Route
            path="veiculos"
            element={
              <FeatureFlagRoute flag="gestor_veiculos">
                <VehiclesPage />
              </FeatureFlagRoute>
            }
          />
          <Route
            path="manutencoes"
            element={
              <FeatureFlagRoute flag="gestor_manutencoes">
                <ManutencoesPage />
              </FeatureFlagRoute>
            }
          />
          <Route
            path="manutencoes/nova"
            element={
              <FeatureFlagRoute flag="gestor_manutencoes">
                <RegistrarManutencaoPage />
              </FeatureFlagRoute>
            }
          />
          <Route
            path="manutencoes/editar/:id"
            element={
              <FeatureFlagRoute flag="gestor_manutencoes">
                <RegistrarManutencaoPage />
              </FeatureFlagRoute>
            }
          />
          <Route
            path="motoristas"
            element={
              <FeatureFlagRoute flag="gestor_motoristas">
                <DriversPage />
              </FeatureFlagRoute>
            }
          />
          <Route
            path="motoristas/novo"
            element={
              <FeatureFlagRoute flag="gestor_motoristas">
                <DriverFormPage />
              </FeatureFlagRoute>
            }
          />
          <Route
            path="motoristas/editar/:id"
            element={
              <FeatureFlagRoute flag="gestor_motoristas">
                <DriverFormPage />
              </FeatureFlagRoute>
            }
          />
          <Route
            path="motoristas/:id"
            element={
              <FeatureFlagRoute flag="gestor_motoristas">
                <DriverDetailsPage />
              </FeatureFlagRoute>
            }
          />
          <Route
            path="viagens"
            element={
              <FeatureFlagRoute flag="gestor_viagens">
                <TripsPanelPage />
              </FeatureFlagRoute>
            }
          />
          <Route
            path="viagens/monitoramento"
            element={
              <FeatureFlagRoute flag="gestor_route_monitoring">
                <Suspense
                  fallback={
                    <PageSkeleton layout="monitoring" label="Carregando monitoramento…" />
                  }
                >
                  <RouteMonitoringPage />
                </Suspense>
              </FeatureFlagRoute>
            }
          />
          <Route
            path="viagens/monitoramento/:tripId"
            element={
              <FeatureFlagRoute flag="gestor_route_details">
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
              </FeatureFlagRoute>
            }
          />
          <Route
            path="viagens/solicitar"
            element={
              <FeatureFlagRoute flag="gestor_viagens">
                <RequestFormPage />
              </FeatureFlagRoute>
            }
          />
          <Route
            path="viagens/atendimento-svo"
            element={
              <FeatureFlagRoute flag="gestor_viagens">
                <AtendimentoSVOPage />
              </FeatureFlagRoute>
            }
          />
          <Route
            path="viagens/atendimento-svo/:id"
            element={
              <FeatureFlagRoute flag="gestor_viagens">
                <AtendimentoSVODetailsPage />
              </FeatureFlagRoute>
            }
          />
          <Route
            path="viagens/atendimento-svo/:id/atribuir"
            element={
              <FeatureFlagRoute flag="gestor_viagens">
                <AssignTripPage isSvo />
              </FeatureFlagRoute>
            }
          />
          <Route
            path="viagens/solicitacoes/:id"
            element={
              <FeatureFlagRoute flag="gestor_viagens">
                <RequestDetailsPage />
              </FeatureFlagRoute>
            }
          />
          <Route
            path="viagens/solicitacoes/:id/atribuir"
            element={
              <FeatureFlagRoute flag="gestor_viagens">
                <AssignTripPage />
              </FeatureFlagRoute>
            }
          />
          <Route
            path="viagens/:id"
            element={
              <FeatureFlagRoute flag="gestor_viagens">
                <RequestTrackingPage />
              </FeatureFlagRoute>
            }
          />
          <Route
            path="relatorios"
            element={
              <FeatureFlagRoute flag="gestor_relatorios">
                <Suspense
                  fallback={
                    <PageSkeleton layout="reports" label="Carregando relatórios…" />
                  }
                >
                  <RelatoriosPage />
                </Suspense>
              </FeatureFlagRoute>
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
                <NotificationsPage />
              </FeatureFlagRoute>
            }
          />
          <Route
            path="usuarios"
            element={
              <FeatureFlagRoute flag="gestor_usuarios">
                <UsersPage />
              </FeatureFlagRoute>
            }
          />
          <Route
            path="abastecimentos"
            element={
              <FeatureFlagRoute flag="gestor_abastecimentos">
                <AbastecimentosPage />
              </FeatureFlagRoute>
            }
          />
          <Route
            path="abastecimentos/registrar"
            element={
              <FeatureFlagRoute flag="gestor_abastecimentos">
                <RegistrarAbastecimento />
              </FeatureFlagRoute>
            }
          />
          <Route
            path="abastecimentos/editar/:id"
            element={
              <FeatureFlagRoute flag="gestor_abastecimentos">
                <RegistrarAbastecimento />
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
