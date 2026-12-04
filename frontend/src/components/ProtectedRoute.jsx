import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { canViewAllEmployeeProfiles, canViewBasicEmployeeDirectory } from '../utils/employeeProfile';
import { canAccessAppraisals } from '../utils/appraisals';
import { canManagePeopleCases } from '../utils/peopleCasesAccess';
import { canAccessBonusAdmin, canAccessFinanceReports, canPromptBumpCard } from '../utils/featureAccess';
import PageSpinner from './PageSpinner';
import { AccessDenied } from './AccessDenied';

export default function ProtectedRoute({
  children,
  requireAdmin = false,
  requireEmployeeDirectory = false,
  requireBasicEmployeeDirectory = false,
  requireAppraisals = false,
  requireCasesManager = false,
  requireBumpPrompt = false,
  requireBonusAccess = false,
  requireFinanceReports = false,
}) {
  const { user, loading } = useAuth();

  // Nested route guards (HR pages) should not replace the whole portal chrome.
  const nestedGuard = requireAdmin
    || requireEmployeeDirectory
    || requireBasicEmployeeDirectory
    || requireAppraisals
    || requireCasesManager
    || requireBumpPrompt
    || requireBonusAccess
    || requireFinanceReports;

  if (loading) {
    return <PageSpinner fullPage={!nestedGuard} label="Verifying session…" />;
  }
  if (!user) return <Navigate to="/login" replace />;
  if (requireAdmin && user?.portalsAccess?.master_admin !== 'admin') {
    return <Navigate to="/dashboard/home" replace />;
  }
  if (requireEmployeeDirectory && !canViewAllEmployeeProfiles(user)) {
    return <Navigate to="/dashboard/home" replace />;
  }
  if (requireBasicEmployeeDirectory && !canViewBasicEmployeeDirectory(user)) {
    return <Navigate to="/dashboard/home" replace />;
  }
  if (requireAppraisals && !canAccessAppraisals(user)) {
    return <Navigate to="/dashboard/home" replace />;
  }
  if (requireCasesManager && !canManagePeopleCases(user)) {
    return <Navigate to="/dashboard/home" replace />;
  }
  if (requireBumpPrompt && !canPromptBumpCard(user)) {
    return <Navigate to="/dashboard/home" replace />;
  }
  if (requireBonusAccess && !canAccessBonusAdmin(user)) {
    return <Navigate to="/dashboard/home" replace />;
  }
  if (requireFinanceReports && !canAccessFinanceReports(user)) {
    return (
      <div className="p-4 sm:p-8">
        <AccessDenied />
      </div>
    );
  }

  return children;
}
