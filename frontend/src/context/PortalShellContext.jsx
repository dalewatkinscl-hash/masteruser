import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from './AuthContext';
import { canViewAllEmployeeProfiles, readJsonResponse } from '../utils/employeeProfile';
import { fetchMyPendingRollCalls } from '../utils/rollCallLists';

const POLL_INTERVAL_MS = 60000;
const DEFAULT_PHONE = '07734560791';
const DEFAULT_TEL = 'tel:+447734560791';

const EMPTY_CASE_ACTIONS = {
  loading: true,
  badgeCount: 0,
  bumpPrompts: [],
  pendingMinutes: [],
  pendingWarnings: [],
  pendingReturnToWork: [],
  cases: [],
};

const PortalShellContext = createContext(null);

export function PortalShellProvider({ children }) {
  const { user } = useAuth();
  const [caseActions, setCaseActions] = useState(EMPTY_CASE_ACTIONS);
  const [newSuggestionCount, setNewSuggestionCount] = useState(0);
  const [openMultiplayerLobbies, setOpenMultiplayerLobbies] = useState(0);
  const [managedStaffSummary, setManagedStaffSummary] = useState(null);
  const [rollCalls, setRollCalls] = useState([]);
  const [rollCallsLoading, setRollCallsLoading] = useState(true);
  const [emergencyPhone, setEmergencyPhone] = useState({
    loading: true,
    current: null,
    phoneNumber: DEFAULT_PHONE,
    phoneTel: DEFAULT_TEL,
  });
  const [quickSearchOpen, setQuickSearchOpen] = useState(false);

  const isAdmin = user?.portalsAccess?.master_admin === 'admin';
  const canBrowseEmployees = canViewAllEmployeeProfiles(user);
  const canSeeSuggestionBadge = isAdmin || canBrowseEmployees;

  const refreshCaseActions = useCallback(async () => {
    try {
      const response = await fetch('/api/getEmployeeCaseActions', { credentials: 'include' });
      const payload = (await readJsonResponse(response)) || {};
      if (!response.ok) return;
      setCaseActions({
        loading: false,
        badgeCount: Number(payload.badgeCount) || 0,
        bumpPrompts: Array.isArray(payload.bumpPrompts) ? payload.bumpPrompts : [],
        pendingMinutes: Array.isArray(payload.pendingMinutes) ? payload.pendingMinutes : [],
        pendingWarnings: Array.isArray(payload.pendingWarnings) ? payload.pendingWarnings : [],
        pendingReturnToWork: Array.isArray(payload.pendingReturnToWork) ? payload.pendingReturnToWork : [],
        cases: Array.isArray(payload.cases) ? payload.cases : [],
      });
    } catch {
      setCaseActions((prev) => ({ ...prev, loading: false }));
    }
  }, []);

  const refreshSuggestionBadge = useCallback(async () => {
    if (!canSeeSuggestionBadge) {
      setNewSuggestionCount(0);
      return;
    }
    try {
      const response = await fetch('/api/getSuggestionBadge', { credentials: 'include' });
      const payload = (await readJsonResponse(response)) || {};
      if (!response.ok) return;
      if (!payload.canModerate) {
        setNewSuggestionCount(0);
        return;
      }
      setNewSuggestionCount(Number(payload.newCount) || 0);
    } catch {
      // ignore polling error
    }
  }, [canSeeSuggestionBadge]);

  const refreshMultiplayerBadge = useCallback(async () => {
    try {
      const response = await fetch('/api/listMultiplayerGames', { credentials: 'include' });
      const payload = (await readJsonResponse(response)) || {};
      if (response.ok && payload.openCounts) {
        const totalWaiting = Object.values(payload.openCounts).reduce(
          (sum, count) => sum + (Number(count) || 0),
          0,
        );
        setOpenMultiplayerLobbies(totalWaiting);
      }
    } catch {
      // ignore
    }
  }, []);

  const refreshManagedStaff = useCallback(async () => {
    try {
      const response = await fetch('/api/getMyManagedStaff', { credentials: 'include' });
      const payload = (await readJsonResponse(response)) || {};
      if (response.ok) {
        setManagedStaffSummary(payload);
      }
    } catch {
      // ignore
    }
  }, []);

  const refreshRollCalls = useCallback(async () => {
    try {
      const payload = await fetchMyPendingRollCalls();
      setRollCalls(Array.isArray(payload?.rollCalls) ? payload.rollCalls : []);
    } catch {
      // ignore
    } finally {
      setRollCallsLoading(false);
    }
  }, []);

  const refreshEmergencyPhone = useCallback(async () => {
    try {
      const response = await fetch('/api/getEmergencyPhone', { credentials: 'include' });
      const payload = (await readJsonResponse(response)) || {};
      if (response.ok) {
        setEmergencyPhone({
          loading: false,
          current: payload.current || null,
          phoneNumber: payload.phoneNumber || DEFAULT_PHONE,
          phoneTel: payload.phoneTel || DEFAULT_TEL,
        });
      } else {
        setEmergencyPhone((prev) => ({ ...prev, loading: false }));
      }
    } catch {
      setEmergencyPhone((prev) => ({ ...prev, loading: false }));
    }
  }, []);

  useEffect(() => {
    if (!user?.uid) return undefined;

    const refreshAll = () => {
      void refreshCaseActions();
      void refreshSuggestionBadge();
      void refreshMultiplayerBadge();
      void refreshManagedStaff();
      void refreshRollCalls();
    };

    refreshAll();
    void refreshEmergencyPhone();

    const interval = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      void refreshCaseActions();
      void refreshSuggestionBadge();
      void refreshMultiplayerBadge();
      void refreshManagedStaff();
      void refreshRollCalls();
    }, POLL_INTERVAL_MS);

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        refreshAll();
      }
    };
    const onCasesChanged = () => { void refreshCaseActions(); };
    const onSuggestionsChanged = () => { void refreshSuggestionBadge(); };
    const onMultiplayerChanged = () => { void refreshMultiplayerBadge(); };
    const onCoverChanged = () => { void refreshManagedStaff(); };
    const onRollCallChanged = () => { void refreshRollCalls(); };
    const onEmergencyChanged = () => { void refreshEmergencyPhone(); };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('cl-cases-changed', onCasesChanged);
    window.addEventListener('cl-suggestions-changed', onSuggestionsChanged);
    window.addEventListener('cl-multiplayer-changed', onMultiplayerChanged);
    window.addEventListener('cl-manager-cover-changed', onCoverChanged);
    window.addEventListener('cl-rollcall-changed', onRollCallChanged);
    window.addEventListener('cl-emergency-phone-changed', onEmergencyChanged);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('cl-cases-changed', onCasesChanged);
      window.removeEventListener('cl-suggestions-changed', onSuggestionsChanged);
      window.removeEventListener('cl-multiplayer-changed', onMultiplayerChanged);
      window.removeEventListener('cl-manager-cover-changed', onCoverChanged);
      window.removeEventListener('cl-rollcall-changed', onRollCallChanged);
      window.removeEventListener('cl-emergency-phone-changed', onEmergencyChanged);
    };
  }, [
    user?.uid,
    refreshCaseActions,
    refreshSuggestionBadge,
    refreshMultiplayerBadge,
    refreshManagedStaff,
    refreshRollCalls,
    refreshEmergencyPhone,
  ]);

  useEffect(() => {
    const onKeyDown = (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setQuickSearchOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const unansweredRollCallCount = useMemo(
    () => rollCalls.filter((rc) => {
      const status = rc?.myMember?.status || 'sent';
      return status !== 'confirmed' && status !== 'rejected';
    }).length,
    [rollCalls],
  );

  const respondedRollCallCount = useMemo(
    () => rollCalls.filter((rc) => {
      const status = rc?.myMember?.status || 'sent';
      return status === 'confirmed' || status === 'rejected';
    }).length,
    [rollCalls],
  );

  const hasManagedStaff = Boolean(managedStaffSummary?.hasStaff);

  const value = useMemo(
    () => ({
      caseActions,
      refreshCaseActions,
      newSuggestionCount,
      canSeeSuggestionBadge,
      openMultiplayerLobbies,
      managedStaffSummary,
      hasManagedStaff,
      rollCalls,
      rollCallsLoading,
      unansweredRollCallCount,
      respondedRollCallCount,
      refreshRollCalls,
      emergencyPhone,
      refreshEmergencyPhone,
      quickSearchOpen,
      setQuickSearchOpen,
    }),
    [
      caseActions,
      refreshCaseActions,
      newSuggestionCount,
      canSeeSuggestionBadge,
      openMultiplayerLobbies,
      managedStaffSummary,
      hasManagedStaff,
      rollCalls,
      rollCallsLoading,
      unansweredRollCallCount,
      respondedRollCallCount,
      refreshRollCalls,
      emergencyPhone,
      refreshEmergencyPhone,
      quickSearchOpen,
    ],
  );

  return (
    <PortalShellContext.Provider value={value}>
      {children}
    </PortalShellContext.Provider>
  );
}

export function usePortalShell() {
  const ctx = useContext(PortalShellContext);
  if (!ctx) {
    throw new Error('usePortalShell must be used inside PortalShellProvider');
  }
  return ctx;
}

export function usePortalShellOptional() {
  return useContext(PortalShellContext);
}
