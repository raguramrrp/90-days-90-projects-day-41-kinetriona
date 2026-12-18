import React from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AppProvider } from './context/AppContext'
import { AppLayout } from './components/AppLayout'
import { PlantMapPage } from './pages/PlantMapPage'
import { AssetsPage, AssetDetailPage, AssetRegistrationPage } from './pages/AssetsPages'
import { SensorsPage, SensorDetailPage, SensorRegistrationPage } from './pages/SensorsPages'
import { AlertsPage, AlertDetailPage } from './pages/AlertsPages'
import { WorkOrdersPage, WorkOrderDetailPage } from './pages/WorkOrdersPages'
import { MaintenancePage, MaintenanceCalendarPage, TechnicianWorkspacePage } from './pages/MaintenancePages'
import { SparePartsPage, SparePartDetailPage } from './pages/SparePartsPages'
import { ReportsPage, ModelsPage, DataIngestionPage } from './pages/ReportsModelsIngestionPages'
import {
  AuditLogPage,
  NotificationsPage,
  PlantSettingsPage,
  ProfilePage,
  SettingsPage,
  UsersPage,
} from './pages/AdminPages'
import { LoginPage } from './pages/LoginPage'
import { DigitalTwinConsolePage } from './pages/DigitalTwinConsolePage'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
})

class ErrorBoundary extends React.Component<{ children: React.ReactNode }, { hasError: boolean; message: string }> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { hasError: false, message: '' }
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="p-6 text-xs text-[#DC2626]">
          <div className="font-bold text-sm mb-1">Workspace Render Error</div>
          <div>{this.state.message}</div>
        </div>
      )
    }
    return this.props.children
  }
}

export function AppRoutes() {
  return (
    <AppLayout>
      <ErrorBoundary>
        <Routes>
          <Route path="/" element={<Navigate to="/plant-map" replace />} />
          <Route path="/plant-map" element={<PlantMapPage />} />
          <Route path="/assets" element={<AssetsPage />} />
          <Route path="/assets/:id" element={<AssetDetailPage />} />
          <Route path="/asset-registration" element={<AssetRegistrationPage />} />
          <Route path="/sensors" element={<SensorsPage />} />
          <Route path="/sensors/:id" element={<SensorDetailPage />} />
          <Route path="/sensor-registration" element={<SensorRegistrationPage />} />
          <Route path="/alerts" element={<AlertsPage />} />
          <Route path="/alerts/:id" element={<AlertDetailPage />} />
          <Route path="/work-orders" element={<WorkOrdersPage />} />
          <Route path="/work-orders/:id" element={<WorkOrderDetailPage />} />
          <Route path="/maintenance" element={<MaintenancePage />} />
          <Route path="/maintenance-calendar" element={<MaintenanceCalendarPage />} />
          <Route path="/technician-workspace" element={<TechnicianWorkspacePage />} />
          <Route path="/spare-parts" element={<SparePartsPage />} />
          <Route path="/spare-parts/:id" element={<SparePartDetailPage />} />
          <Route path="/reports" element={<ReportsPage />} />
          <Route path="/models" element={<ModelsPage />} />
          <Route path="/process-monitoring" element={<DigitalTwinConsolePage initialTab="process" />} />
          <Route path="/production-analytics" element={<DigitalTwinConsolePage initialTab="analytics" />} />
          <Route path="/data-ingestion" element={<DataIngestionPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/plant-settings" element={<PlantSettingsPage />} />
          <Route path="/users" element={<UsersPage />} />
          <Route path="/audit-log" element={<AuditLogPage />} />
          <Route path="/notifications" element={<NotificationsPage />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="*" element={<Navigate to="/plant-map" replace />} />
        </Routes>
      </ErrorBoundary>
    </AppLayout>
  )
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AppProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </AppProvider>
    </QueryClientProvider>
  )
}
