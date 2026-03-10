import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuthStore } from './store/authStore';
import { useTokenRefresh } from './hooks/useTokenRefresh';
import { MainLayout } from './components/layout/MainLayout';
import { AuthLayout } from './components/layout/AuthLayout';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { DashboardPage } from './pages/DashboardPage';
import { WorkspacePage } from './pages/WorkspacePage';
import { ProjectPage } from './pages/ProjectPage';
import { ImportPage } from './pages/ImportPage';
import { ProfilePage } from './pages/ProfilePage';
import { WorkspaceSettingsPage } from './pages/WorkspaceSettingsPage';
import { AdminUsersPage } from './pages/AdminUsersPage';
import { AdminAzureUsersPage } from './pages/AdminAzureUsersPage';
import { AdminWorkspacesPage } from './pages/AdminWorkspacesPage';
import { AdminInvitesPage } from './pages/AdminInvitesPage';
import { AdminAccessPage } from './pages/AdminAccessPage';
import { AuthCallbackPage } from './pages/AuthCallbackPage';
import { InviteAcceptPage } from './pages/InviteAcceptPage';
import { AnalyticsDashboardPage } from './pages/AnalyticsDashboardPage';
import { AuditLogPage } from './pages/AuditLogPage';
import { ContactsListPage } from './pages/ContactsListPage';
import { ContactDetailPage } from './pages/ContactDetailPage';
import { CompaniesListPage } from './pages/CompaniesListPage';
import { CompanyDetailPage } from './pages/CompanyDetailPage';
import { DealsListPage } from './pages/DealsListPage';
import { DealDetailPage } from './pages/DealDetailPage';
import { DealsPipelinePage } from './pages/DealsPipelinePage';
import { WorklogPage } from './pages/WorklogPage';
import { ProductsListPage } from './pages/ProductsListPage';
import { ProductDetailPage } from './pages/ProductDetailPage';
import { InvestmentsListPage } from './pages/InvestmentsListPage';
import { InvestmentDetailPage } from './pages/InvestmentDetailPage';
import { ServiceTasksListPage } from './pages/ServiceTasksListPage';
import { ServiceTaskDetailPage } from './pages/ServiceTaskDetailPage';
import { DiaryScanPage } from './pages/DiaryScanPage';

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const isAuthenticated = useAuthStore(state => state.isAuthenticated);
  
  // Proactive token refresh to keep session alive while working
  useTokenRefresh();
  
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }
  
  return <>{children}</>;
}

function PublicRoute({ children }: { children: React.ReactNode }) {
  const isAuthenticated = useAuthStore(state => state.isAuthenticated);
  
  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }
  
  return <>{children}</>;
}

export default function App() {
  return (
    <Routes>
      <Route
        element={
          <PublicRoute>
            <AuthLayout />
          </PublicRoute>
        }
      >
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/auth/callback" element={<AuthCallbackPage />} />
        <Route path="/invite/:token" element={<InviteAcceptPage />} />
      </Route>

      <Route
        element={
          <ProtectedRoute>
            <MainLayout />
          </ProtectedRoute>
        }
      >
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/workspace/:workspaceId" element={<WorkspacePage />} />
        <Route path="/workspace/:workspaceId/import" element={<ImportPage />} />
        <Route path="/project/:projectId" element={<ProjectPage />} />
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/workspace/:workspaceId/settings" element={<WorkspaceSettingsPage />} />
        <Route path="/admin/users" element={<AdminUsersPage />} />
        <Route path="/admin/azure-users" element={<AdminAzureUsersPage />} />
        <Route path="/admin/workspaces" element={<AdminWorkspacesPage />} />
        <Route path="/admin/invites" element={<AdminInvitesPage />} />
        <Route path="/admin/access" element={<AdminAccessPage />} />
        <Route path="/analytics/:dashboardId" element={<AnalyticsDashboardPage />} />
        <Route path="/admin/audit" element={<AuditLogPage />} />

        {/* CRM */}
        <Route path="/crm/worklog" element={<WorklogPage />} />
        <Route path="/crm/contacts" element={<ContactsListPage />} />
        <Route path="/crm/contacts/:contactId" element={<ContactDetailPage />} />
        <Route path="/crm/companies" element={<CompaniesListPage />} />
        <Route path="/crm/companies/:companyId" element={<CompanyDetailPage />} />
        <Route path="/crm/deals" element={<DealsListPage />} />
        <Route path="/crm/deals/pipeline" element={<DealsPipelinePage />} />
        <Route path="/crm/deals/:dealId" element={<DealDetailPage />} />
        <Route path="/crm/products" element={<ProductsListPage />} />
        <Route path="/crm/products/:productId" element={<ProductDetailPage />} />
        <Route path="/crm/investments" element={<InvestmentsListPage />} />
        <Route path="/crm/investments/:investmentId" element={<InvestmentDetailPage />} />
        <Route path="/crm/service-tasks" element={<ServiceTasksListPage />} />
        <Route path="/crm/service-tasks/:taskId" element={<ServiceTaskDetailPage />} />
        <Route path="/crm/diary-scan" element={<DiaryScanPage />} />
      </Route>

      <Route path="/" element={<Navigate to="/dashboard" replace />} />
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}
