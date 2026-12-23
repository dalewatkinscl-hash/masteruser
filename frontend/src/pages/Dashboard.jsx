import { useEffect, useMemo, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { signOut } from 'firebase/auth';
import { auth } from '../firebase';
import { useAuth } from '../context/AuthContext';
import { PortalShellProvider, usePortalShell } from '../context/PortalShellContext';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import AmbientBackground from '../components/AmbientBackground';
import AppErrorBoundary from '../components/AppErrorBoundary';
import ThemeToggle from '../components/ThemeToggle';
import LanguageSwitcher from '../components/LanguageSwitcher';
import DigitalClock from '../components/DigitalClock';
import KudosWelcomeModal from '../components/KudosWelcomeModal';
import PortalAnnouncementModal, { isAnnouncementTrackingOwner } from '../components/PortalAnnouncementModal';
import OnboardingOwnerNotice from '../components/OnboardingOwnerNotice';
import CoinAwardToaster from '../components/CoinAwardToaster';
import KawaiiDecor from '../components/KawaiiDecor';
import RolePreviewToolbar from '../components/RolePreviewToolbar';
import PortalAppSwitcher from '../components/PortalAppSwitcher';
import QuickSearchModal from '../components/QuickSearchModal';
import MobileBottomNav from '../components/MobileBottomNav';
import {
  AwardIcon,
  BellIcon,
  BriefcaseIcon,
  ChartIcon,
  ChatBubblesIcon,
  ClipboardCheckIcon,
  CloseIcon,
  ExternalLinkIcon,
  FolderCheckIcon,
  GamepadIcon,
  HomeIcon,
  MenuIcon,
  PhoneIcon,
  PortalCategoryIcon,
  SearchIcon,
  SignOutIcon,
  SlidersIcon,
  UserCircleIcon,
  UsersIcon,
} from '../components/PortalIcons';
import { getAccessibleExternalPortals, groupExternalPortalsByCategory } from '../config/portals';
import { canAccessHrDirectory, canViewBasicEmployeeDirectory } from '../utils/employeeProfile';
import { canAccessAppraisals } from '../utils/appraisals';
import { canAccessHrCases, canAccessHrPortal } from '../utils/peopleCasesAccess';
import { canAccessBonusAdmin, canAccessFinanceReports, canPromptBumpCard } from '../utils/featureAccess';
import { canManagePortalAccess } from '../utils/portalAccess';
import { writeStoredRolePreviewId } from '../utils/rolePreview';

function useIsDesktop() {
  const [isDesktop, setIsDesktop] = useState(() => {
    if (typeof window === 'undefined') return true;
    return window.matchMedia('(min-width: 768px)').matches;
  });

  useEffect(() => {
    const media = window.matchMedia('(min-width: 768px)');
    const onChange = () => setIsDesktop(media.matches);
    onChange();
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);

  return isDesktop;
}

function SidebarSection({ title, showLabels, children }) {
  return (
    <div className="space-y-1">
      {showLabels ? (
        <p className="px-3 pt-2 pb-1 text-[10px] font-mono uppercase tracking-[0.16em] text-cl-muted/80">
          {title}
        </p>
      ) : (
        <div className="mx-3 my-2 border-t border-cl-border" />
      )}
      {children}
    </div>
  );
}

function ExternalPortalLink({ portal, showLabels }) {
  return (
    <a
      href={portal.href}
      target="_blank"
      rel="noopener noreferrer"
      title={portal.label}
      aria-label={portal.label}
      className="cl-nav-item group"
    >
      <PortalCategoryIcon iconKey={portal.iconKey} className="w-5 h-5 flex-shrink-0" />
      {showLabels && (
        <>
          <span className="flex-1 truncate">{portal.label}</span>
          <ExternalLinkIcon className="w-3.5 h-3.5 text-cl-muted opacity-0 group-hover:opacity-60 transition-opacity shrink-0" />
        </>
      )}
    </a>
  );
}

function DashboardShell() {
  const isDesktop = useIsDesktop();
  const [sidebarOpen, setSidebarOpen] = useState(() => {
    if (typeof window === 'undefined') return true;
    return window.matchMedia('(min-width: 768px)').matches;
  });

  const { user, realUser, setUser } = useAuth();
  const { isKawaii } = useTheme();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const {
    caseActions,
    canSeeSuggestionBadge,
    newSuggestionCount,
    managedStaffSummary,
    hasManagedStaff,
    unansweredRollCallCount,
    respondedRollCallCount,
    chessActionCount,
    chessSummary,
    setQuickSearchOpen,
  } = usePortalShell();

  useEffect(() => {
    if (!isDesktop) setSidebarOpen(false);
    else setSidebarOpen(true);
  }, [isDesktop]);

  useEffect(() => {
    if (!isDesktop) setSidebarOpen(false);
  }, [pathname, isDesktop]);

  useEffect(() => {
    if (isDesktop || !sidebarOpen) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setSidebarOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isDesktop, sidebarOpen]);

  const handleSignOut = async () => {
    writeStoredRolePreviewId('');
    await fetch('/api/logoutPortalUser', { method: 'POST', credentials: 'include' }).catch(() => {});
    await signOut(auth).catch(() => {});
    setUser(null);
    navigate('/login', { replace: true });
  };

  const go = (path) => {
    navigate(path);
    if (!isDesktop) setSidebarOpen(false);
  };

  const isAdmin = canManagePortalAccess(user);
  const canSeeAnnouncementViews = isAnnouncementTrackingOwner(realUser || user);
  const canDirectory = canAccessHrDirectory(user);
  const canBasicDirectory = canViewBasicEmployeeDirectory(user);
  const canCases = canAccessHrCases(user);
  const canAppraisals = canAccessAppraisals(user);
  const canBonus = canAccessBonusAdmin(user);
  const canBumpPrompt = canPromptBumpCard(user);
  const showHrSection = canAccessHrPortal(user);
  const showReports = canAccessFinanceReports(user);

  const externalPortals = useMemo(() => getAccessibleExternalPortals(user, t), [user, t]);
  const {
    peopleHrPortals,
    trainingPortals,
    operationsPortals,
    fleetPortals,
    otherCategoryPortals,
  } = useMemo(() => {
    const groups = groupExternalPortalsByCategory(externalPortals);
    const known = new Set(['People & HR', 'Training & Development', 'Operations', 'Fleet & Safety']);
    const find = (name) => groups.find((g) => g.category === name)?.portals || [];
    return {
      peopleHrPortals: find('People & HR'),
      trainingPortals: find('Training & Development'),
      operationsPortals: find('Operations'),
      fleetPortals: find('Fleet & Safety'),
      otherCategoryPortals: groups.filter((g) => !known.has(g.category)),
    };
  }, [externalPortals]);
  const firstName = (user?.fullName || user?.email || 'there').trim().split(/\s+/)[0];
  const showLabels = isDesktop ? sidebarOpen : true;
  const navClass = (active) => `cl-nav-item ${active ? 'cl-nav-item-active' : ''}`;

  const pendingCaseCount = Number(caseActions?.badgeCount) || 0;
  const incomingCovers = managedStaffSummary?.activeIncomingCovers?.length || 0;

  const isHomeActive = pathname.startsWith('/dashboard/home');
  const isProfileActive = pathname.startsWith('/dashboard/profile');
  const isTeamActive = pathname.startsWith('/dashboard/team');
  const isMyCasesActive = pathname.startsWith('/dashboard/my-cases') || pathname.startsWith('/dashboard/bump-card');
  const isMyRollCallsActive = pathname.startsWith('/dashboard/my-roll-calls');
  const isHubActive = pathname.startsWith('/dashboard/hub');
  const isEmergencyActive = pathname.startsWith('/dashboard/emergency-phone');
  const isFunActive = pathname.startsWith('/dashboard/fun') && !pathname.startsWith('/dashboard/fun-admin');

  const isHrEmployeesActive =
    pathname.startsWith('/dashboard/hr/employees')
    || pathname.startsWith('/dashboard/hr/probation');
  const isHrCasesActive =
    (pathname.startsWith('/dashboard/hr/cases') && !pathname.startsWith('/dashboard/hr/cases/bump-prompt'))
    || pathname.startsWith('/dashboard/hr/vehicle-accidents')
    || pathname.startsWith('/dashboard/hr/active-disciplinary-measures');
  const isBumpPromptActive = pathname.startsWith('/dashboard/hr/cases/bump-prompt');
  const isHrPerformanceActive =
    pathname.startsWith('/dashboard/hr/appraisals')
    || pathname.startsWith('/dashboard/hr/bonus-deductions')
    || pathname.startsWith('/dashboard/hr/bonus-payments');
  const isHrRollCallsActive = pathname.startsWith('/dashboard/hr/roll-calls');

  const isReportsActive = pathname.startsWith('/dashboard/reports') || pathname.startsWith('/dashboard/coach-manager');

  const isPortalMatrixActive = pathname.startsWith('/dashboard/portal-access');
  const isCaseNotifsActive = pathname.startsWith('/dashboard/hr/case-notifications');
  const isFunAdminActive = pathname.startsWith('/dashboard/fun-admin');
  const isAnnouncementViewsActive = pathname.startsWith('/dashboard/announcement-views');

  const performanceEntryRoute = canAppraisals ? '/dashboard/hr/appraisals' : '/dashboard/hr/bonus-deductions';

  const sidebar = (
    <aside
      aria-label="Primary sidebar navigation"
      className={`
        border-r border-cl-border flex flex-col bg-cl-elevated/95 backdrop-blur-xl
        transition-transform duration-300 ease-cl-out
        ${isDesktop
          ? `relative z-10 ${sidebarOpen ? 'w-64' : 'w-20'}`
          : `fixed inset-y-0 left-0 z-50 w-[min(18.5rem,88vw)] shadow-2xl ${
              sidebarOpen ? 'translate-x-0' : '-translate-x-full'
            }`}
      `}
    >
      <div className="flex items-center justify-between h-16 px-4 border-b border-cl-border">
        {showLabels && (
          <div className="flex items-center gap-2 min-w-0">
            <img
              src="/icons/lion-logo.png"
              alt="Country Lion"
              className="w-8 h-8 rounded-xl object-cover flex-shrink-0 shadow-sm ring-1 ring-white/10"
            />
            <span className="text-sm font-semibold tracking-tight text-cl-fg truncate">Country Lion</span>
          </div>
        )}
        <button
          type="button"
          onClick={() => setSidebarOpen(!sidebarOpen)}
          className="btn btn-ghost btn-square min-h-11 min-w-11 text-base-content/70"
          aria-label={sidebarOpen ? t('nav.closeMenu') : t('nav.openMenu')}
          title={sidebarOpen ? t('nav.closeMenu') : t('nav.openMenu')}
        >
          {isDesktop ? <MenuIcon className="w-5 h-5" /> : <CloseIcon className="w-5 h-5" />}
        </button>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-3 overflow-y-auto scrollbar-thin">
        {/* MY WORKSPACE */}
        <div className="space-y-1">
          {showLabels && (
            <p className="px-3 pb-1 text-[10px] font-mono uppercase tracking-[0.16em] text-cl-muted/80">
              My Workspace
            </p>
          )}
          <button
            type="button"
            onClick={() => go('/dashboard/home')}
            className={navClass(isHomeActive)}
            title={t('nav.home') || 'Home'}
            aria-label={t('nav.home') || 'Home'}
            aria-current={isHomeActive ? 'page' : undefined}
          >
            <HomeIcon className="w-5 h-5 flex-shrink-0" />
            {showLabels && <span className="flex-1 text-left truncate">{t('nav.home') || 'Home'}</span>}
            {unansweredRollCallCount > 0 && (
              <span className="h-2 w-2 rounded-full bg-indigo-400 shrink-0" title="Roll call awaiting response" />
            )}
          </button>

          <button
            type="button"
            onClick={() => go('/dashboard/profile')}
            className={navClass(isProfileActive)}
            title={t('nav.myProfile')}
            aria-label={t('nav.myProfile')}
            aria-current={isProfileActive ? 'page' : undefined}
          >
            <UserCircleIcon className="w-5 h-5 flex-shrink-0" />
            {showLabels && <span className="flex-1 text-left truncate">{t('nav.myProfile')}</span>}
          </button>

          {hasManagedStaff && (
            <button
              type="button"
              onClick={() => go('/dashboard/team')}
              className={navClass(isTeamActive)}
              title={t('nav.myTeam') || 'My Team'}
              aria-label={t('nav.myTeam') || 'My Team'}
              aria-current={isTeamActive ? 'page' : undefined}
            >
              <UsersIcon className="w-5 h-5 flex-shrink-0" />
              {showLabels && <span className="flex-1 text-left truncate">{t('nav.myTeam') || 'My Team'}</span>}
              {showLabels && (managedStaffSummary?.totalCount || 0) > 0 && (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 leading-none">
                  {managedStaffSummary.totalCount}
                </span>
              )}
              {incomingCovers > 0 && (
                <span className="h-2 w-2 rounded-full bg-amber-400 animate-pulse shrink-0" title="Active cover" />
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => go('/dashboard/my-cases')}
            className={navClass(isMyCasesActive)}
            title={t('nav.myCases') || 'My Cases'}
            aria-label={t('nav.myCases') || 'My Cases'}
            aria-current={isMyCasesActive ? 'page' : undefined}
          >
            <FolderCheckIcon className="w-5 h-5 flex-shrink-0" />
            {showLabels && <span className="flex-1 text-left truncate">{t('nav.myCases') || 'My Cases'}</span>}
            {pendingCaseCount > 0 && (
              showLabels ? (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/20 text-rose-300 border border-rose-500/35 leading-none">
                  {pendingCaseCount}
                </span>
              ) : (
                <span className="h-2 w-2 rounded-full bg-rose-500 shrink-0" />
              )
            )}
          </button>

          <button
            type="button"
            onClick={() => go('/dashboard/my-roll-calls')}
            className={navClass(isMyRollCallsActive)}
            title={t('nav.myRollCalls') || 'My Roll Calls'}
            aria-label={t('nav.myRollCalls') || 'My Roll Calls'}
            aria-current={isMyRollCallsActive ? 'page' : undefined}
          >
            <ClipboardCheckIcon className="w-5 h-5 flex-shrink-0" />
            {showLabels && <span className="flex-1 text-left truncate">{t('nav.myRollCalls') || 'My Roll Calls'}</span>}
            {unansweredRollCallCount > 0 ? (
              showLabels ? (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/35 leading-none">
                  {unansweredRollCallCount}
                </span>
              ) : (
                <span className="h-2 w-2 rounded-full bg-indigo-400 shrink-0" />
              )
            ) : (respondedRollCallCount > 0 && showLabels) ? (
              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 leading-none">
                {respondedRollCallCount}
              </span>
            ) : null}
          </button>

          <button
            type="button"
            onClick={() => go('/dashboard/hub/polls')}
            className={navClass(isHubActive)}
            title={t('nav.companyHub') || 'Company Hub'}
            aria-label={t('nav.companyHub') || 'Company Hub'}
            aria-current={isHubActive ? 'page' : undefined}
          >
            <ChatBubblesIcon className="w-5 h-5 flex-shrink-0" />
            {showLabels && <span className="flex-1 text-left truncate">{t('nav.companyHub') || 'Company Hub'}</span>}
            {canSeeSuggestionBadge && newSuggestionCount > 0 && (
              <span className="h-2 w-2 rounded-full bg-rose-500 shrink-0" title="New suggestions" />
            )}
          </button>

          <button
            type="button"
            onClick={() => go('/dashboard/emergency-phone')}
            className={navClass(isEmergencyActive)}
            title={t('tabs.emergencyPhone') || 'Emergency Phone'}
            aria-label={t('tabs.emergencyPhone') || 'Emergency Phone'}
            aria-current={isEmergencyActive ? 'page' : undefined}
          >
            <PhoneIcon className="w-5 h-5 flex-shrink-0" />
            {showLabels && <span className="flex-1 text-left truncate">{t('tabs.emergencyPhone') || 'Emergency Phone'}</span>}
          </button>

          <button
            type="button"
            onClick={() => go('/dashboard/fun/daily')}
            className={navClass(isFunActive)}
            title={
              chessActionCount > 0
                ? `${t('nav.funArcade') || 'Fun & Arcade'} — ${chessActionCount} chess notification${chessActionCount === 1 ? '' : 's'} (${chessSummary?.counts?.incomingInvites || 0} invite${(chessSummary?.counts?.incomingInvites || 0) === 1 ? '' : 's'}, ${chessSummary?.counts?.yourTurn || 0} turn${(chessSummary?.counts?.yourTurn || 0) === 1 ? '' : 's'})`
                : (t('nav.funArcade') || 'Fun & Arcade')
            }
            aria-label={t('nav.funArcade') || 'Fun & Arcade'}
            aria-current={isFunActive ? 'page' : undefined}
          >
            <GamepadIcon className="w-5 h-5 flex-shrink-0" />
            {showLabels && <span className="flex-1 text-left truncate">{t('nav.funArcade') || 'Fun & Arcade'}</span>}
            {chessActionCount > 0 && (
              showLabels ? (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/35 leading-none">
                  {chessActionCount}
                </span>
              ) : (
                <span className="h-2 w-2 rounded-full bg-amber-400 shrink-0" />
              )
            )}
          </button>
        </div>

        {/* PEOPLE & HR */}
        {(showHrSection || peopleHrPortals.length > 0 || Boolean(user?.portalsAccess?.hr_app)) && (
          <SidebarSection title={t('nav.peopleHr') || 'People & HR'} showLabels={showLabels}>
            {Boolean(user?.portalsAccess?.hr_app) && (
              <a
                href="https://headcount.countrylion.co.uk/"
                target="_blank"
                rel="noopener noreferrer"
                title="HR Dashboard"
                aria-label="HR Dashboard"
                className="cl-nav-item group"
              >
                <ChartIcon className="w-5 h-5 flex-shrink-0" />
                {showLabels && (
                  <>
                    <span className="flex-1 truncate">HR Dashboard</span>
                    <ExternalLinkIcon className="w-3.5 h-3.5 text-cl-muted opacity-0 group-hover:opacity-60 transition-opacity shrink-0" />
                  </>
                )}
              </a>
            )}
            {canBasicDirectory && (
              <button
                type="button"
                onClick={() => go('/dashboard/hr/employees')}
                className={navClass(isHrEmployeesActive)}
                title="Employees"
                aria-label="Employees"
                aria-current={isHrEmployeesActive ? 'page' : undefined}
              >
                <UsersIcon className="w-5 h-5 flex-shrink-0" />
                {showLabels && <span className="flex-1 text-left truncate">Employees</span>}
              </button>
            )}

            {canCases && (
              <button
                type="button"
                onClick={() => go('/dashboard/hr/cases')}
                className={navClass(isHrCasesActive)}
                title="Cases & Safety"
                aria-label="Cases & Safety"
                aria-current={isHrCasesActive ? 'page' : undefined}
              >
                <BriefcaseIcon className="w-5 h-5 flex-shrink-0" />
                {showLabels && <span className="flex-1 text-left truncate">Cases &amp; Safety</span>}
              </button>
            )}

            {(canAppraisals || canBonus) && (
              <button
                type="button"
                onClick={() => go(performanceEntryRoute)}
                className={navClass(isHrPerformanceActive)}
                title="Performance & Pay"
                aria-label="Performance & Pay"
                aria-current={isHrPerformanceActive ? 'page' : undefined}
              >
                <AwardIcon className="w-5 h-5 flex-shrink-0" />
                {showLabels && <span className="flex-1 text-left truncate">Performance &amp; Pay</span>}
              </button>
            )}

            {canDirectory && (
              <button
                type="button"
                onClick={() => go('/dashboard/hr/roll-calls')}
                className={navClass(isHrRollCallsActive)}
                title="Roll Calls"
                aria-label="Roll Calls"
                aria-current={isHrRollCallsActive ? 'page' : undefined}
              >
                <ClipboardCheckIcon className="w-5 h-5 flex-shrink-0" />
                {showLabels && <span className="flex-1 text-left truncate">Roll Calls</span>}
              </button>
            )}

            {peopleHrPortals.map((portal) => (
              <ExternalPortalLink key={portal.key} portal={portal} showLabels={showLabels} />
            ))}
          </SidebarSection>
        )}

        {/* TRAINING & DEVELOPMENT */}
        {trainingPortals.length > 0 && (
          <SidebarSection title="Training & Development" showLabels={showLabels}>
            {trainingPortals.map((portal) => (
              <ExternalPortalLink key={portal.key} portal={portal} showLabels={showLabels} />
            ))}
          </SidebarSection>
        )}

        {/* OPERATIONS */}
        {(showReports || operationsPortals.length > 0) && (
          <SidebarSection title="Operations" showLabels={showLabels}>
            {showReports && (
              <button
                type="button"
                onClick={() => go('/dashboard/reports')}
                className={navClass(isReportsActive)}
                title={t('nav.reports')}
                aria-label={t('nav.reports')}
                aria-current={isReportsActive ? 'page' : undefined}
              >
                <ChartIcon className="w-5 h-5 flex-shrink-0" />
                {showLabels && <span className="flex-1 text-left truncate">{t('nav.reports')}</span>}
              </button>
            )}

            {operationsPortals.map((portal) => (
              <ExternalPortalLink key={portal.key} portal={portal} showLabels={showLabels} />
            ))}
          </SidebarSection>
        )}

        {/* FLEET & SAFETY */}
        {(canBumpPrompt || fleetPortals.length > 0) && (
          <SidebarSection title="Fleet & Safety" showLabels={showLabels}>
            {canBumpPrompt && (
              <button
                type="button"
                onClick={() => go('/dashboard/hr/cases/bump-prompt')}
                className={navClass(isBumpPromptActive)}
                title="Prompt Bump Card"
                aria-label="Prompt Bump Card"
                aria-current={isBumpPromptActive ? 'page' : undefined}
              >
                <BellIcon className="w-5 h-5 flex-shrink-0" />
                {showLabels && <span className="flex-1 text-left truncate">Prompt Bump Card</span>}
              </button>
            )}
            {fleetPortals.map((portal) => (
              <ExternalPortalLink key={portal.key} portal={portal} showLabels={showLabels} />
            ))}
          </SidebarSection>
        )}

        {otherCategoryPortals.map((group) => (
          <SidebarSection key={group.category} title={group.category} showLabels={showLabels}>
            {group.portals.map((portal) => (
              <ExternalPortalLink key={portal.key} portal={portal} showLabels={showLabels} />
            ))}
          </SidebarSection>
        ))}

        {/* ADMIN */}
        {isAdmin && (
          <SidebarSection title={t('nav.admin') || 'Admin'} showLabels={showLabels}>
            <button
              type="button"
              onClick={() => go('/dashboard/portal-access')}
              className={navClass(isPortalMatrixActive)}
              title={t('tabs.portalMatrix') || 'Portal Matrix'}
              aria-label={t('tabs.portalMatrix') || 'Portal Matrix'}
              aria-current={isPortalMatrixActive ? 'page' : undefined}
            >
              <SlidersIcon className="w-5 h-5 flex-shrink-0" />
              {showLabels && <span className="flex-1 text-left truncate">{t('tabs.portalMatrix') || 'Portal Matrix'}</span>}
            </button>

            <button
              type="button"
              onClick={() => go('/dashboard/hr/case-notifications')}
              className={navClass(isCaseNotifsActive)}
              title="Case Notifications"
              aria-label="Case Notifications"
              aria-current={isCaseNotifsActive ? 'page' : undefined}
            >
              <BellIcon className="w-5 h-5 flex-shrink-0" />
              {showLabels && <span className="flex-1 text-left truncate">Case Notifications</span>}
            </button>

            <button
              type="button"
              onClick={() => go('/dashboard/fun-admin')}
              className={navClass(isFunAdminActive)}
              title="Fun Admin"
              aria-label="Fun Admin"
              aria-current={isFunAdminActive ? 'page' : undefined}
            >
              <GamepadIcon className="w-5 h-5 flex-shrink-0" />
              {showLabels && <span className="flex-1 text-left truncate">Fun Admin</span>}
            </button>

            {canSeeAnnouncementViews && (
              <button
                type="button"
                onClick={() => go('/dashboard/announcement-views')}
                className={navClass(isAnnouncementViewsActive)}
                title="Announcement Views"
                aria-label="Announcement Views"
                aria-current={isAnnouncementViewsActive ? 'page' : undefined}
              >
                <ClipboardCheckIcon className="w-5 h-5 flex-shrink-0" />
                {showLabels && <span className="flex-1 text-left truncate">Announcement Views</span>}
              </button>
            )}
          </SidebarSection>
        )}
      </nav>

      <div className="px-3 py-4 border-t border-cl-border space-y-3">
        {showLabels && (
          <div className="px-2 py-2 rounded-lg border border-base-300 bg-base-200/50">
            <p className="text-[10px] font-mono uppercase tracking-widest text-base-content/60">{t('nav.signedInAs')}</p>
            <p className="text-xs font-semibold text-base-content mt-1 truncate">{user?.fullName || user?.email}</p>
          </div>
        )}
        {showLabels && <ThemeToggle showLabel />}
        <button
          type="button"
          onClick={handleSignOut}
          title={t('nav.signOut')}
          aria-label={t('nav.signOut')}
          className={`btn btn-ghost btn-sm w-full text-error hover:bg-error/10 ${showLabels ? 'justify-start' : 'justify-center'}`}
        >
          <SignOutIcon className="w-4 h-4 flex-shrink-0" />
          {showLabels && <span>{t('nav.signOut')}</span>}
        </button>
      </div>
    </aside>
  );

  return (
    <div className="relative flex h-screen bg-base-100 text-base-content flex-col">
      <AmbientBackground />
      {isKawaii && <KawaiiDecor />}
      <RolePreviewToolbar />

      <div className="relative flex flex-1 min-h-0">
        {!isDesktop && sidebarOpen && (
          <button
            type="button"
            className="fixed inset-0 z-40 bg-black/60 backdrop-blur-[1px]"
            aria-label={t('nav.closeMenu')}
            onClick={() => setSidebarOpen(false)}
          />
        )}

        {sidebar}

        <main className="relative z-10 flex-1 min-w-0 overflow-y-auto overflow-x-hidden scrollbar-thin pb-20 md:pb-0">
          <div className="px-4 sm:px-8 py-3 sm:py-4 border-b border-base-300 bg-base-200/60 backdrop-blur-md flex items-center gap-2 sm:gap-3 relative z-20 min-w-0">
            {!isDesktop && (
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                className="btn btn-ghost btn-square min-h-11 min-w-11"
                aria-label={t('nav.openMenu')}
              >
                <MenuIcon className="w-5 h-5" />
              </button>
            )}
            <div className="min-w-0 flex-1 flex items-center gap-2 sm:gap-3 overflow-hidden">
              <p className="text-base-content/70 text-sm min-w-0 truncate">
                {(() => {
                  const greeting = t('nav.hello', { name: firstName });
                  const index = greeting.indexOf(firstName);
                  if (index === -1) return greeting;
                  return (
                    <>
                      {greeting.slice(0, index)}
                      <span className="font-semibold text-base-content">{firstName}</span>
                      {greeting.slice(index + firstName.length)}
                    </>
                  );
                })()}
              </p>
              <div className="hidden lg:block shrink-0">
                <DigitalClock />
              </div>
            </div>

            <button
              type="button"
              onClick={() => setQuickSearchOpen(true)}
              aria-label={t('nav.search') || 'Quick search'}
              title="Quick search (Ctrl+K)"
              className="btn btn-ghost btn-sm gap-2 border border-cl-border bg-cl-elevated/70 hover:bg-cl-surface text-cl-muted hover:text-cl-fg px-2.5 sm:px-3 min-h-10 shrink-0"
            >
              <SearchIcon className="w-4 h-4" />
              <span className="hidden md:inline text-xs font-normal">{t('nav.search') || 'Search'}</span>
              <kbd className="hidden lg:inline-block rounded border border-cl-border px-1.5 py-0.5 text-[10px] font-mono text-cl-muted">
                Ctrl K
              </kbd>
            </button>

            <PortalAppSwitcher />

            <div className="shrink-0">
              <LanguageSwitcher />
            </div>

            <div className="md:hidden shrink-0">
              <ThemeToggle showLabel={false} className="!w-auto min-h-11 px-2" />
            </div>
          </div>

          <AppErrorBoundary
            variant="section"
            resetKey={pathname}
            onHome={() => navigate('/dashboard/home')}
            onRetry={() => navigate(pathname, { replace: true })}
          >
            <Outlet />
          </AppErrorBoundary>
        </main>

        <MobileBottomNav onOpenMenu={() => setSidebarOpen(true)} />
        <QuickSearchModal />
        <KudosWelcomeModal uid={user?.uid} />
        <PortalAnnouncementModal uid={realUser?.uid || user?.uid} />
        <OnboardingOwnerNotice uid={realUser?.uid || user?.uid} />
        <CoinAwardToaster />
      </div>
    </div>
  );
}

export default function Dashboard() {
  return (
    <PortalShellProvider>
      <DashboardShell />
    </PortalShellProvider>
  );
}
