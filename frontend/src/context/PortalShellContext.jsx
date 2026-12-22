import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from './AuthContext';
import { canViewAllEmployeeProfiles, readJsonResponse } from '../utils/employeeProfile';
import { fetchMyPendingRollCalls } from '../utils/rollCallLists';

const POLL_INTERVAL_MS = 180000;
const VISIBILITY_MIN_GAP_MS = 60000;
const CHESS_POLL_INTERVAL_MS = 60000;
const CHESS_VISIBILITY_MIN_GAP_MS = 15000;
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

const EMPTY_CHESS_SUMMARY = {
  games: [],
  counts: {
    incomingInvites: 0,
    outgoingInvites: 0,
    yourTurn: 0,
    waitingForOpponent: 0,
    active: 0,
    finished: 0,
    actionNeeded: 0,
  },
  stats: { wins: 0, losses: 0, draws: 0, totalFinished: 0 },
};

const PortalShellContext = createContext(null);

export function PortalShellProvider({ children }) {
  const { user } = useAuth();
  const [caseActions, setCaseActions] = useState(EMPTY_CASE_ACTIONS);
  const [newSuggestionCount, setNewSuggestionCount] = useState(0);
  const [managedStaffSummary, setManagedStaffSummary] = useState(null);
  const lastPollAtRef = useRef(0);
  const lastChessPollAtRef = useRef(0);
  const [rollCalls, setRollCalls] = useState([]);
  const [rollCallsLoading, setRollCallsLoading] = useState(true);
  const [chessSummary, setChessSummary] = useState(EMPTY_CHESS_SUMMARY);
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

  const refreshChessSummary = useCallback(async () => {
    if (!user?.uid) {
      setChessSummary(EMPTY_CHESS_SUMMARY);
      return;
    }
    lastChessPollAtRef.current = Date.now();
    try {
      const response = await fetch('/api/chess/games', { credentials: 'include' });
      const payload = (await readJsonResponse(response)) || {};
      if (!response.ok) return;
      const counts = payload.counts || {};
      const stats = payload.stats || {};
      setChessSummary({
        games: Array.isArray(payload.games) ? payload.games : [],
        counts: {
          incomingInvites: Number(counts.incomingInvites) || 0,
          outgoingInvites: Number(counts.outgoingInvites) || 0,
          yourTurn: Number(counts.yourTurn) || 0,
          waitingForOpponent: Number(counts.waitingForOpponent) || 0,
          active: Number(counts.active) || 0,
          finished: Number(counts.finished) || 0,
          actionNeeded: Number(counts.actionNeeded) || 0,
        },
        stats: {
          wins: Number(stats.wins) || 0,
          losses: Number(stats.losses) || 0,
          draws: Number(stats.draws) || 0,
          totalFinished: Number(stats.totalFinished) || 0,
        },
      });
    } catch {
      // soft-fail silently and preserve existing state
    }
  }, [user?.uid]);

  useEffect(() => {
    if (!user?.uid) {
      setChessSummary(EMPTY_CHESS_SUMMARY);
      return undefined;
    }

    const refreshPeriodic = () => {
      lastPollAtRef.current = Date.now();
      void refreshCaseActions();
      void refreshSuggestionBadge();
      void refreshRollCalls();
    };

    refreshPeriodic();
    void refreshManagedStaff();
    void refreshEmergencyPhone();
    void refreshChessSummary();

    const interval = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      refreshPeriodic();
    }, POLL_INTERVAL_MS);

    const chessInterval = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      void refreshChessSummary();
    }, CHESS_POLL_INTERVAL_MS);

    const onVisibilityChange = () => {
      if (document.visibilityState !== 'visible') return;
      const now = Date.now();
      if (now - lastPollAtRef.current >= VISIBILITY_MIN_GAP_MS) {
        refreshPeriodic();
      }
      if (now - lastChessPollAtRef.current >= CHESS_VISIBILITY_MIN_GAP_MS) {
        void refreshChessSummary();
      }
    };
    const onCasesChanged = () => { void refreshCaseActions(); };
    const onSuggestionsChanged = () => { void refreshSuggestionBadge(); };
    const onCoverChanged = () => { void refreshManagedStaff(); };
    const onRollCallChanged = () => { void refreshRollCalls(); };
    const onEmergencyChanged = () => { void refreshEmergencyPhone(); };
    const onChessChanged = () => { void refreshChessSummary(); };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('cl-cases-changed', onCasesChanged);
    window.addEventListener('cl-suggestions-changed', onSuggestionsChanged);
    window.addEventListener('cl-manager-cover-changed', onCoverChanged);
    window.addEventListener('cl-rollcall-changed', onRollCallChanged);
    window.addEventListener('cl-emergency-phone-changed', onEmergencyChanged);
    window.addEventListener('cl-chess-changed', onChessChanged);

    return () => {
      window.clearInterval(interval);
      window.clearInterval(chessInterval);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('cl-cases-changed', onCasesChanged);
      window.removeEventListener('cl-suggestions-changed', onSuggestionsChanged);
      window.removeEventListener('cl-manager-cover-changed', onCoverChanged);
      window.removeEventListener('cl-rollcall-changed', onRollCallChanged);
      window.removeEventListener('cl-emergency-phone-changed', onEmergencyChanged);
      window.removeEventListener('cl-chess-changed', onChessChanged);
    };
  }, [
    user?.uid,
    refreshCaseActions,
    refreshSuggestionBadge,
    refreshManagedStaff,
    refreshRollCalls,
    refreshEmergencyPhone,
    refreshChessSummary,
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

  const chessActionGames = useMemo(
    () => (chessSummary.games || []).filter((g) => (
      Boolean(g?.isIncomingInvite)
      || (g?.status === 'active' && Boolean(g?.isMyTurn))
      || (g?.status === 'active' && !g?.isMyTurn && Boolean(g?.drawOfferBy) && g.drawOfferBy !== user?.uid)
    )),
    [chessSummary.games, user?.uid],
  );

  const chessActionCount = chessActionGames.length;

  const value = useMemo(
    () => ({
      caseActions,
      refreshCaseActions,
      newSuggestionCount,
      canSeeSuggestionBadge,
      managedStaffSummary,
      hasManagedStaff,
      rollCalls,
      rollCallsLoading,
      unansweredRollCallCount,
      respondedRollCallCount,
      refreshRollCalls,
      emergencyPhone,
      refreshEmergencyPhone,
      chessSummary,
      chessActionGames,
      chessActionCount,
      refreshChessSummary,
      quickSearchOpen,
      setQuickSearchOpen,
    }),
    [
      caseActions,
      refreshCaseActions,
      newSuggestionCount,
      canSeeSuggestionBadge,
      managedStaffSummary,
      hasManagedStaff,
      rollCalls,
      rollCallsLoading,
      unansweredRollCallCount,
      respondedRollCallCount,
      refreshRollCalls,
      emergencyPhone,
      refreshEmergencyPhone,
      chessSummary,
      chessActionGames,
      chessActionCount,
      refreshChessSummary,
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
