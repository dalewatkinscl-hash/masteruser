import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { usePortalShell } from '../context/PortalShellContext';
import { getAccessibleExternalPortals } from '../config/portals';
import {
  canViewAllEmployeeProfiles,
  canViewBasicEmployeeDirectory,
  isBasicEmployeeDirectoryOnly,
  readJsonResponse,
} from '../utils/employeeProfile';
import { canAccessAppraisals } from '../utils/appraisals';
import { canManagePeopleCases } from '../utils/peopleCasesAccess';
import { canAccessBonusAdmin, canAccessFinanceReports, canPromptBumpCard } from '../utils/featureAccess';
import { canManagePortalAccess } from '../utils/portalAccess';
import { formatCaseTitleDisplay } from '../utils/peopleCasesDirectory';
import { SHOW_COACH_CAPITALIST, SHOW_COUNTRY_HOLES } from '../utils/featureFlags';
import { CloseIcon, ExternalLinkIcon, SearchIcon } from './PortalIcons';

export default function QuickSearchModal() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const { quickSearchOpen, setQuickSearchOpen, hasManagedStaff } = usePortalShell();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [employees, setEmployees] = useState([]);
  const [cases, setCases] = useState([]);
  const [loadingRemote, setLoadingRemote] = useState(false);
  const loadedUidRef = useRef('');
  const inputRef = useRef(null);

  const isAdmin = canManagePortalAccess(user);
  const canDirectory = canViewAllEmployeeProfiles(user);
  const canBasicDirectory = canViewBasicEmployeeDirectory(user);
  const isBasicOnly = isBasicEmployeeDirectoryOnly(user);
  const canCases = canManagePeopleCases(user);
  const canAppraisals = canAccessAppraisals(user);
  const canBonus = canAccessBonusAdmin(user);
  const canReports = canAccessFinanceReports(user);
  const canBumpPrompt = canPromptBumpCard(user);

  useEffect(() => {
    if (!quickSearchOpen) {
      setQuery('');
      setActiveIndex(0);
      return;
    }

    window.setTimeout(() => inputRef.current?.focus(), 20);

    if (!user?.uid || loadedUidRef.current === user.uid) return;
    if (!canBasicDirectory && !canCases) return;

    let cancelled = false;
    setLoadingRemote(true);

    (async () => {
      try {
        const tasks = [];
        if (canBasicDirectory || canCases) {
          tasks.push(
            fetch('/api/getEmployeeProfiles', { credentials: 'include' })
              .then((res) => readJsonResponse(res).then((d) => ({ ok: res.ok, d })))
              .then(({ ok, d }) => {
                if (!cancelled && ok) setEmployees(Array.isArray(d?.employees) ? d.employees : []);
              })
              .catch(() => {}),
          );
        }
        if (canCases) {
          tasks.push(
            fetch('/api/getPeopleCases', { credentials: 'include' })
              .then((res) => readJsonResponse(res).then((d) => ({ ok: res.ok, d })))
              .then(({ ok, d }) => {
                if (!cancelled && ok) setCases(Array.isArray(d?.cases) ? d.cases : []);
              })
              .catch(() => {}),
          );
        }
        await Promise.all(tasks);
        if (!cancelled) loadedUidRef.current = user.uid;
      } finally {
        if (!cancelled) setLoadingRemote(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [quickSearchOpen, user?.uid, canDirectory, canCases]);

  const pageEntries = useMemo(() => {
    const list = [
      { id: 'page-home', group: 'Pages', label: t('nav.home') || 'Home', subtitle: 'Action hub & overview', to: '/dashboard/home' },
      { id: 'page-profile', group: 'Pages', label: t('nav.myProfile') || 'My Profile', subtitle: 'Personal details & password', to: '/dashboard/profile' },
      hasManagedStaff && { id: 'page-team', group: 'Pages', label: t('nav.myTeam') || 'My Team', subtitle: 'Managed staff & cover', to: '/dashboard/team' },
      { id: 'page-my-cases', group: 'Pages', label: t('nav.myCases') || 'My Cases', subtitle: 'Return to work, file notes & outcomes', to: '/dashboard/my-cases' },
      { id: 'page-my-roll-calls', group: 'Pages', label: t('nav.myRollCalls') || 'My Roll Calls', subtitle: 'View & update your roll call responses', to: '/dashboard/my-roll-calls' },
      { id: 'page-bump', group: 'Pages', label: 'Submit Bump Card', subtitle: 'Report a vehicle bump or incident', to: '/dashboard/bump-card' },
      { id: 'page-emergency', group: 'Pages', label: t('tabs.emergencyPhone') || 'Emergency Phone', subtitle: 'On-call manager rota & number', to: '/dashboard/emergency-phone' },
      { id: 'page-polls', group: 'Company Hub', label: t('tabs.polls') || 'Polls & World Cup', subtitle: 'Company Hub · Polls', to: '/dashboard/hub/polls' },
      { id: 'page-suggestions', group: 'Company Hub', label: t('tabs.suggestions') || 'Suggestions', subtitle: 'Company Hub · Suggestion Box', to: '/dashboard/hub/suggestions' },
      user?.canIssueKudos && { id: 'page-kudos', group: 'Company Hub', label: t('tabs.kudos') || 'Kudos', subtitle: 'Company Hub · Send Kudos', to: '/dashboard/hub/kudos' },
      { id: 'page-fun', group: 'Fun & Arcade', label: 'Daily Games', subtitle: 'Fun & Arcade', to: '/dashboard/fun/daily' },
      { id: 'page-chess', group: 'Fun & Arcade', label: 'Chess', subtitle: 'Fun & Arcade · Turn-based 1v1', to: '/dashboard/fun/chess' },
      SHOW_COACH_CAPITALIST && !user?.coachCapitalistBlocked && { id: 'page-ccap', group: 'Fun & Arcade', label: 'Coach Capitalist', subtitle: 'Fun & Arcade', to: '/dashboard/fun/coach-capitalist' },
      SHOW_COUNTRY_HOLES && { id: 'page-holes', group: 'Fun & Arcade', label: 'Country Holes', subtitle: 'Fun & Arcade', to: '/dashboard/fun/country-holes' },
      { id: 'page-boards', group: 'Fun & Arcade', label: 'Wallet & Leaderboards', subtitle: 'Fun & Arcade', to: '/dashboard/fun/leaderboards' },
      canBasicDirectory && {
        id: 'hr-emp',
        group: 'People & HR',
        label: 'Employees Directory',
        subtitle: isBasicOnly ? 'Staff directory — name, role & department' : 'Browse & edit staff profiles',
        to: '/dashboard/hr/employees',
      },
      (canDirectory || canCases || hasManagedStaff) && { id: 'hr-probation', group: 'People & HR', label: 'Employee Probation', subtitle: 'Track 6-month probations, review meetings & outcome letters', to: '/dashboard/hr/probation' },
      canDirectory && { id: 'hr-milestones', group: 'People & HR', label: 'Birthdays & Anniversaries', subtitle: 'Upcoming staff milestones', to: '/dashboard/hr/employees/milestones' },
      isAdmin && { id: 'hr-dup', group: 'People & HR', label: 'Duplicate Employees', subtitle: 'Review & merge duplicate accounts', to: '/dashboard/hr/employees/duplicates' },
      canDirectory && { id: 'hr-roll', group: 'People & HR', label: 'Roll Calls', subtitle: 'Distribute & track roll call responses', to: '/dashboard/hr/roll-calls' },
      canCases && { id: 'hr-cases', group: 'People & HR', label: 'People Cases', subtitle: 'Disciplinary, grievance & RTW cases', to: '/dashboard/hr/cases' },
      canCases && { id: 'hr-cases-new', group: 'People & HR', label: 'New People Case / RTW', subtitle: 'Start a case or Return to Work interview', to: '/dashboard/hr/cases/new' },
      canBumpPrompt && { id: 'fleet-bump-prompt', group: 'Fleet & Safety', label: 'Prompt Bump Card', subtitle: 'Send a bump card task to a driver', to: '/dashboard/hr/cases/bump-prompt' },
      canCases && { id: 'hr-accidents', group: 'People & HR', label: 'Vehicle Accidents', subtitle: 'Penalty points & accident tracking', to: '/dashboard/hr/vehicle-accidents' },
      canCases && { id: 'hr-measures', group: 'People & HR', label: 'Active Disciplinary Measures', subtitle: 'Live warnings & work restrictions', to: '/dashboard/hr/active-disciplinary-measures' },
      canAppraisals && { id: 'hr-appraisals', group: 'People & HR', label: 'Appraisals', subtitle: 'Quarterly performance reviews', to: '/dashboard/hr/appraisals' },
      canBonus && { id: 'hr-bonus', group: 'People & HR', label: 'Bonus Deductions', subtitle: 'Deductions & entitlement breakdown', to: '/dashboard/hr/bonus-deductions' },
      canBonus && { id: 'hr-bonus-pay', group: 'People & HR', label: 'Bonus Payment Schedule', subtitle: 'Bonus payment runs & schedule', to: '/dashboard/hr/bonus-payments' },
      canReports && { id: 'ops-reports', group: 'Insights & Ops', label: 'Country Lion Reports', subtitle: 'Finance & fleet utilisation reports', to: '/dashboard/reports' },
      canReports && { id: 'ops-cm', group: 'Insights & Ops', label: 'Coach Manager Replica', subtitle: 'Daily operations worksheet', to: '/dashboard/coach-manager' },
      isAdmin && { id: 'adm-matrix', group: 'Admin', label: 'Portal Access Matrix', subtitle: 'Bulk portal & feature permissions', to: '/dashboard/portal-access' },
      isAdmin && { id: 'adm-notif', group: 'Admin', label: 'Case Notification Settings', subtitle: 'Configure People Case email recipients', to: '/dashboard/hr/case-notifications' },
      isAdmin && { id: 'adm-fun', group: 'Admin', label: 'Fun Admin', subtitle: 'Rotation, coins & game builders', to: '/dashboard/fun-admin' },
    ];
    return list.filter(Boolean);
  }, [t, hasManagedStaff, user, canDirectory, canBasicDirectory, isBasicOnly, canCases, canAppraisals, canBonus, canReports, canBumpPrompt, isAdmin]);

  const portalEntries = useMemo(
    () => getAccessibleExternalPortals(user, t).map((p) => ({
      id: `ext-${p.key}`,
      group: 'Country Lion Portals',
      label: p.label,
      subtitle: `${p.roleLabel} · Opens in new tab`,
      href: p.href,
    })),
    [user, t],
  );

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matchesText = (text) => String(text || '').toLowerCase().includes(q);

    const matchedPages = (q
      ? pageEntries.filter((p) => matchesText(p.label) || matchesText(p.subtitle) || matchesText(p.group))
      : pageEntries.slice(0, 8)
    ).slice(0, 8);

    const matchedPortals = (q
      ? portalEntries.filter((p) => matchesText(p.label) || matchesText(p.subtitle))
      : []
    ).slice(0, 6);

    const matchedEmployees = q
      ? employees
        .filter((emp) => (
          isBasicOnly
            ? (
              matchesText(emp.fullName)
              || matchesText(emp.employeeProfile?.department)
              || matchesText(emp.employeeProfile?.jobRole)
            )
            : (
              matchesText(emp.fullName)
              || matchesText(emp.email)
              || matchesText(emp.employeeProfile?.department)
              || matchesText(emp.employeeProfile?.jobRole)
            )
        ))
        .slice(0, 6)
        .map((emp) => ({
          id: `emp-${emp.uid}`,
          group: 'Employees',
          label: emp.fullName || (!isBasicOnly && emp.email) || 'Employee',
          subtitle: isBasicOnly
            ? [emp.employeeProfile?.jobRole, emp.employeeProfile?.department].filter(Boolean).join(' · ')
            : [emp.employeeProfile?.jobRole, emp.employeeProfile?.department, emp.email].filter(Boolean).join(' · '),
          to: canDirectory
            ? `/dashboard/hr/employees/${emp.uid}`
            : (canCases ? `/dashboard/hr/cases/new` : '/dashboard/hr/employees'),
        }))
      : [];

    const matchedCases = q && canCases
      ? cases
        .filter((c) => matchesText(c.title) || matchesText(c.employeeNameSnapshot) || matchesText(c.processFamily))
        .slice(0, 6)
        .map((c) => ({
          id: `case-${c.id}`,
          group: 'People Cases',
          label: formatCaseTitleDisplay(c.title) || 'Case',
          subtitle: [c.employeeNameSnapshot, c.status].filter(Boolean).join(' · '),
          to: `/dashboard/hr/cases/${c.id}`,
        }))
      : [];

    return [...matchedPages, ...matchedEmployees, ...matchedCases, ...matchedPortals];
  }, [query, pageEntries, portalEntries, employees, cases, canDirectory, canBasicDirectory, isBasicOnly, canCases]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, quickSearchOpen]);

  const activate = (entry) => {
    if (!entry) return;
    setQuickSearchOpen(false);
    if (entry.href) {
      window.open(entry.href, '_blank', 'noopener,noreferrer');
      return;
    }
    if (entry.to) {
      navigate(entry.to);
    }
  };

  if (!quickSearchOpen) return null;

  const onInputKeyDown = (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      setQuickSearchOpen(false);
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((i) => (results.length ? (i + 1) % results.length : 0));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((i) => (results.length ? (i - 1 + results.length) % results.length : 0));
    } else if (event.key === 'Enter' && results[activeIndex]) {
      event.preventDefault();
      activate(results[activeIndex]);
    }
  };

  return (
    <div className="fixed inset-0 z-[85] flex items-start justify-center p-4 pt-[10vh]">
      <button
        type="button"
        aria-label="Close quick search"
        onClick={() => setQuickSearchOpen(false)}
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Quick search"
        className="relative w-full max-w-xl rounded-2xl border border-cl-border bg-cl-elevated shadow-2xl overflow-hidden text-cl-fg"
      >
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-cl-border">
          <SearchIcon className="w-4 h-4 text-cl-muted shrink-0" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onInputKeyDown}
            placeholder={canDirectory || canCases ? 'Search employees, cases, pages, or portals…' : 'Search pages or portals…'}
            className="w-full bg-transparent text-sm text-cl-fg placeholder:text-cl-muted focus:outline-none border-0 shadow-none"
          />
          {loadingRemote && <span className="text-[11px] text-cl-muted shrink-0">Loading…</span>}
          <button
            type="button"
            onClick={() => setQuickSearchOpen(false)}
            aria-label="Close"
            className="p-1.5 rounded-lg text-cl-muted hover:text-cl-fg hover:bg-cl-surface"
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto scrollbar-thin p-2">
          {results.length === 0 ? (
            <p className="text-sm text-cl-muted text-center py-8">No matching results found.</p>
          ) : (
            <ul className="space-y-1">
              {results.map((item, idx) => {
                const selected = idx === activeIndex;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => activate(item)}
                      className={`w-full flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-left transition-colors ${
                        selected ? 'bg-cl-surface-hover text-cl-fg' : 'text-cl-fg hover:bg-cl-surface'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded bg-cl-surface border border-cl-border text-cl-muted shrink-0">
                            {item.group}
                          </span>
                          <span className="text-sm font-medium truncate">{item.label}</span>
                        </div>
                        {item.subtitle ? (
                          <p className="text-xs text-cl-muted truncate mt-0.5">{item.subtitle}</p>
                        ) : null}
                      </div>
                      {item.href ? (
                        <ExternalLinkIcon className="w-3.5 h-3.5 text-cl-muted shrink-0" />
                      ) : (
                        <span className="text-xs text-cl-muted shrink-0">↵</span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="px-4 py-2 border-t border-cl-border bg-cl-surface flex items-center justify-between text-[11px] text-cl-muted">
          <span>↑↓ Navigate · ↵ Open · Esc Close</span>
          <span className="hidden sm:inline font-mono">Ctrl+K</span>
        </div>
      </div>
    </div>
  );
}
