import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useParams } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { LanguageProvider } from './context/LanguageContext';
import { ThemeProvider } from './context/ThemeContext';
import PortalThemeSync from './components/PortalThemeSync';
import AppErrorBoundary from './components/AppErrorBoundary';
import { forceFreshReload } from './utils/chunkRecovery';
import PageSpinner from './components/PageSpinner';
import RouteDocumentTitle from './components/RouteDocumentTitle';
import ProtectedRoute from './components/ProtectedRoute';
import Login from './pages/Login';
import Logout from './pages/Logout';
import Dashboard from './pages/Dashboard';
import NotFound from './pages/NotFound';
import HrPortalLayout from './components/HrPortalLayout';
import { HrPortalLanding } from './components/HrPortalNav';

/** Reload once when a deploy orphans a lazy chunk (HTML served instead of JS). */
function lazyPage(importer) {
  return lazy(async () => {
    const key = 'cl_lazy_chunk_reload';
    try {
      const mod = await importer();
      sessionStorage.removeItem(key);
      return mod;
    } catch (error) {
      if (!sessionStorage.getItem(key)) {
        sessionStorage.setItem(key, '1');
        forceFreshReload();
        return { default: () => null };
      }
      sessionStorage.removeItem(key);
      throw error;
    }
  });
}

const MyHub = lazyPage(() => import('./pages/MyHub'));
const Profile = lazyPage(() => import('./pages/Profile'));
const MyTeamPage = lazyPage(() => import('./pages/MyTeamPage'));
const MyCasesPage = lazyPage(() => import('./pages/MyCasesPage'));
const MyRollCallsPage = lazyPage(() => import('./pages/MyRollCallsPage'));
const CompanyHub = lazyPage(() => import('./pages/CompanyHub'));
const FunHub = lazyPage(() => import('./pages/FunHub'));
const PortalAccessMatrix = lazyPage(() => import('./pages/PortalAccessMatrix'));
const EmployeesDirectory = lazyPage(() => import('./pages/EmployeesDirectory'));
const EmployeeDetail = lazyPage(() => import('./pages/EmployeeDetail'));
const DuplicateEmployees = lazyPage(() => import('./pages/DuplicateEmployees'));
const BirthdaysAnniversaries = lazyPage(() => import('./pages/BirthdaysAnniversaries'));
const ActiveDisciplinaryMeasures = lazyPage(() => import('./pages/ActiveDisciplinaryMeasures'));
const BonusDeductions = lazyPage(() => import('./pages/BonusDeductions'));
const BonusPaymentSchedule = lazyPage(() => import('./pages/BonusPaymentSchedule'));
const CaseNotificationSettings = lazyPage(() => import('./pages/CaseNotificationSettings'));
const DisciplinaryDashboard = lazyPage(() => import('./pages/DisciplinaryDashboard'));
const VehicleAccidentsDashboard = lazyPage(() => import('./pages/VehicleAccidentsDashboard'));
const DisciplinaryCase = lazyPage(() => import('./pages/DisciplinaryCase'));
const BumpCardPage = lazyPage(() => import('./pages/BumpCardPage'));
const BumpPromptPage = lazyPage(() => import('./pages/BumpPromptPage'));
const EmergencyPhone = lazyPage(() => import('./pages/EmergencyPhone'));
const FunAdmin = lazyPage(() => import('./pages/FunAdmin'));
const AnnouncementViews = lazyPage(() => import('./pages/AnnouncementViews'));
const RollCallLists = lazyPage(() => import('./pages/RollCallLists'));
const RollCallListDetail = lazyPage(() => import('./pages/RollCallListDetail'));
const Appraisals = lazyPage(() => import('./pages/Appraisals'));
const ProbationDashboard = lazyPage(() => import('./pages/ProbationDashboard'));
const Reports = lazyPage(() => import('./pages/Reports'));
const CoachManagerReplica = lazyPage(() => import('./components/CoachManagerReplica'));

function LazyPage({ children }) {
  return (
    <Suspense fallback={<PageSpinner label="Loading page…" />}>
      {children}
    </Suspense>
  );
}

function CaseIdRedirect({ prefix = '/dashboard/hr/cases' }) {
  const { caseId } = useParams();
  return <Navigate to={`${prefix}/${caseId}`} replace />;
}

function EmployeeUidRedirect() {
  const { uid } = useParams();
  return <Navigate to={`/dashboard/hr/employees/${uid}`} replace />;
}

function RollCallListRedirect() {
  const { listId } = useParams();
  return <Navigate to={`/dashboard/hr/roll-calls/${listId}`} replace />;
}

/** Force remount when switching new ↔ case id (React reuses the same element type otherwise). */
function DisciplinaryCaseRoute() {
  const { caseId } = useParams();
  return (
    <LazyPage>
      <DisciplinaryCase key={caseId || 'new'} />
    </LazyPage>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <LanguageProvider>
        <AuthProvider>
          <PortalThemeSync />
          <BrowserRouter>
            <AppErrorBoundary>
              <RouteDocumentTitle />
              <Routes>
                <Route path="/login" element={<Login />} />
                <Route path="/logout" element={<Logout />} />
                <Route path="/" element={<Navigate to="/dashboard/home" replace />} />
                <Route
                  path="/dashboard"
                  element={(
                    <ProtectedRoute>
                      <Dashboard />
                    </ProtectedRoute>
                  )}
                >
                  <Route index element={<Navigate to="home" replace />} />
                  <Route path="home" element={<LazyPage><MyHub /></LazyPage>} />
                  <Route path="profile" element={<LazyPage><Profile /></LazyPage>} />
                  <Route path="team" element={<LazyPage><MyTeamPage /></LazyPage>} />
                  <Route path="my-cases" element={<LazyPage><MyCasesPage /></LazyPage>} />
                  <Route path="my-roll-calls" element={<LazyPage><MyRollCallsPage /></LazyPage>} />
                  <Route path="hub/*" element={<LazyPage><CompanyHub /></LazyPage>} />
                  <Route path="fun/*" element={<LazyPage><FunHub /></LazyPage>} />
                  <Route path="managed-staff" element={<Navigate to="/dashboard/team" replace />} />
                  <Route
                    path="reports"
                    element={(
                      <ProtectedRoute requireFinanceReports>
                        <LazyPage><Reports /></LazyPage>
                      </ProtectedRoute>
                    )}
                  />
                  <Route
                    path="coach-manager"
                    element={(
                      <ProtectedRoute requireFinanceReports>
                        <LazyPage>
                          <div className="p-2 sm:p-4">
                            <CoachManagerReplica />
                          </div>
                        </LazyPage>
                      </ProtectedRoute>
                    )}
                  />
                  <Route path="bump-card" element={<LazyPage><BumpCardPage /></LazyPage>} />
                  <Route path="emergency-phone" element={<LazyPage><EmergencyPhone /></LazyPage>} />

                  <Route path="hr" element={<HrPortalLayout />}>
                    <Route index element={<HrPortalLanding />} />
                    <Route
                      path="employees"
                      element={(
                        <ProtectedRoute requireBasicEmployeeDirectory>
                          <LazyPage><EmployeesDirectory /></LazyPage>
                        </ProtectedRoute>
                      )}
                    />
                    <Route
                      path="employees/duplicates"
                      element={(
                        <ProtectedRoute requireAdmin>
                          <LazyPage><DuplicateEmployees /></LazyPage>
                        </ProtectedRoute>
                      )}
                    />
                    <Route
                      path="employees/milestones"
                      element={(
                        <ProtectedRoute requireEmployeeDirectory>
                          <LazyPage><BirthdaysAnniversaries /></LazyPage>
                        </ProtectedRoute>
                      )}
                    />
                    <Route
                      path="employees/:uid"
                      element={(
                        <ProtectedRoute requireEmployeeDirectory>
                          <LazyPage><EmployeeDetail /></LazyPage>
                        </ProtectedRoute>
                      )}
                    />
                    <Route
                      path="roll-calls"
                      element={(
                        <ProtectedRoute requireEmployeeDirectory>
                          <LazyPage><RollCallLists /></LazyPage>
                        </ProtectedRoute>
                      )}
                    />
                    <Route
                      path="roll-calls/new"
                      element={(
                        <ProtectedRoute requireEmployeeDirectory>
                          <Navigate to="/dashboard/hr/employees" replace />
                        </ProtectedRoute>
                      )}
                    />
                    <Route
                      path="roll-calls/:listId"
                      element={(
                        <ProtectedRoute requireEmployeeDirectory>
                          <LazyPage><RollCallListDetail /></LazyPage>
                        </ProtectedRoute>
                      )}
                    />
                    <Route
                      path="appraisals"
                      element={(
                        <ProtectedRoute requireAppraisals>
                          <LazyPage><Appraisals /></LazyPage>
                        </ProtectedRoute>
                      )}
                    />
                    <Route
                      path="probation"
                      element={<LazyPage><ProbationDashboard /></LazyPage>}
                    />
                    <Route
                      path="active-disciplinary-measures"
                      element={(
                        <ProtectedRoute requireCasesManager>
                          <LazyPage><ActiveDisciplinaryMeasures /></LazyPage>
                        </ProtectedRoute>
                      )}
                    />
                    <Route
                      path="bonus-deductions"
                      element={(
                        <ProtectedRoute requireBonusAccess>
                          <LazyPage><BonusDeductions /></LazyPage>
                        </ProtectedRoute>
                      )}
                    />
                    <Route
                      path="bonus-payments"
                      element={(
                        <ProtectedRoute requireBonusAccess>
                          <LazyPage><BonusPaymentSchedule /></LazyPage>
                        </ProtectedRoute>
                      )}
                    />
                    <Route
                      path="case-notifications"
                      element={(
                        <ProtectedRoute requireAdmin>
                          <LazyPage><CaseNotificationSettings /></LazyPage>
                        </ProtectedRoute>
                      )}
                    />
                    <Route
                      path="cases"
                      element={(
                        <ProtectedRoute requireCasesManager>
                          <LazyPage><DisciplinaryDashboard /></LazyPage>
                        </ProtectedRoute>
                      )}
                    />
                    <Route
                      path="vehicle-accidents"
                      element={(
                        <ProtectedRoute requireCasesManager>
                          <LazyPage><VehicleAccidentsDashboard /></LazyPage>
                        </ProtectedRoute>
                      )}
                    />
                    <Route
                      path="cases/new"
                      element={(
                        <ProtectedRoute requireCasesManager>
                          <DisciplinaryCaseRoute />
                        </ProtectedRoute>
                      )}
                    />
                    <Route
                      path="cases/bump-prompt"
                      element={(
                        <ProtectedRoute requireBumpPrompt>
                          <LazyPage><BumpPromptPage /></LazyPage>
                        </ProtectedRoute>
                      )}
                    />
                    <Route
                      path="cases/:caseId"
                      element={(
                        <ProtectedRoute requireCasesManager>
                          <DisciplinaryCaseRoute />
                        </ProtectedRoute>
                      )}
                    />
                  </Route>

                  <Route path="roll-calls" element={<Navigate to="/dashboard/hr/roll-calls" replace />} />
                  <Route path="appraisals" element={<Navigate to="/dashboard/hr/appraisals" replace />} />
                  <Route path="roll-calls/new" element={<Navigate to="/dashboard/hr/employees" replace />} />
                  <Route path="roll-calls/:listId" element={<RollCallListRedirect />} />
                  <Route path="employees" element={<Navigate to="/dashboard/hr/employees" replace />} />
                  <Route path="employees/duplicates" element={<Navigate to="/dashboard/hr/employees/duplicates" replace />} />
                  <Route path="employees/milestones" element={<Navigate to="/dashboard/hr/employees/milestones" replace />} />
                  <Route path="employees/active-disciplinary-measures" element={<Navigate to="/dashboard/hr/active-disciplinary-measures" replace />} />
                  <Route path="employees/bonus-deductions" element={<Navigate to="/dashboard/hr/bonus-deductions" replace />} />
                  <Route path="employees/:uid" element={<EmployeeUidRedirect />} />
                  <Route path="cases" element={<Navigate to="/dashboard/hr/cases" replace />} />
                  <Route path="cases/new" element={<Navigate to="/dashboard/hr/cases/new" replace />} />
                  <Route path="cases/bump-prompt" element={<Navigate to="/dashboard/hr/cases/bump-prompt" replace />} />
                  <Route path="cases/:caseId" element={<CaseIdRedirect />} />
                  <Route path="disciplinary" element={<Navigate to="/dashboard/hr/cases" replace />} />
                  <Route path="disciplinary/new" element={<Navigate to="/dashboard/hr/cases/new" replace />} />
                  <Route path="disciplinary/:caseId" element={<CaseIdRedirect />} />

                  <Route path="portal-access" element={<ProtectedRoute requireAdmin><LazyPage><PortalAccessMatrix /></LazyPage></ProtectedRoute>} />
                  <Route path="nonograms" element={<ProtectedRoute requireAdmin><Navigate to="/dashboard/fun-admin?tab=nonograms" replace /></ProtectedRoute>} />
                  <Route path="fun-admin" element={<ProtectedRoute requireAdmin><LazyPage><FunAdmin /></LazyPage></ProtectedRoute>} />
                  <Route path="announcement-views" element={<ProtectedRoute requireAdmin><LazyPage><AnnouncementViews /></LazyPage></ProtectedRoute>} />
                  <Route path="users" element={<Navigate to="/dashboard/hr/employees" replace />} />
                  <Route path="users/:uid" element={<Navigate to="/dashboard/hr/employees" replace />} />
                </Route>
                <Route path="*" element={<NotFound />} />
              </Routes>
            </AppErrorBoundary>
          </BrowserRouter>
        </AuthProvider>
      </LanguageProvider>
    </ThemeProvider>
  );
}
