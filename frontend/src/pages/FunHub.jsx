import { lazy, Suspense } from 'react';
import { Link, Navigate, NavLink, Route, Routes } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { usePortalShell } from '../context/PortalShellContext';
import { canManagePortalAccess } from '../utils/portalAccess';
import { SHOW_COACH_CAPITALIST } from '../utils/featureFlags';
import FunErrorBoundary from '../components/FunErrorBoundary';
import PageSpinner from '../components/PageSpinner';

const EmployeeFunPanel = lazy(() => import('../components/EmployeeFunPanel'));
const MultiplayerPanel = lazy(() => import('../components/MultiplayerPanel'));
const CoachCapitalistPanel = lazy(() => import('../components/CoachCapitalistPanel'));
const CountryHolesDailyPanel = lazy(() =>
  import('../components/CountryHolesPanel').then((m) => ({ default: m.CountryHolesDailyPanel })),
);
const ProfileWidgets = lazy(() => import('../components/ProfileWidgets'));
const PollsPanel = lazy(() => import('../components/PollsPanel'));

export default function FunHub() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const { openMultiplayerLobbies } = usePortalShell();
  const isAdmin = canManagePortalAccess(user);

  const tabs = [
    { id: 'daily', label: 'Daily Games', to: '/dashboard/fun/daily' },
    {
      id: 'multiplayer',
      label: t('tabs.multiplayer') || 'Multiplayer',
      to: '/dashboard/fun/multiplayer',
      waitingCount: openMultiplayerLobbies,
    },
    !user?.coachCapitalistBlocked && SHOW_COACH_CAPITALIST && {
      id: 'coach-capitalist',
      label: t('tabs.coachCapitalist') || 'Coach Capitalist',
      to: '/dashboard/fun/coach-capitalist',
    },
    {
      id: 'country-holes',
      label: t('tabs.countryHoles') || 'Country Holes',
      to: '/dashboard/fun/country-holes',
    },
    {
      id: 'leaderboards',
      label: 'Wallet & Leaderboards',
      to: '/dashboard/fun/leaderboards',
    },
  ].filter(Boolean);

  return (
    <div className="w-full">
      <div className="px-4 sm:px-8 pt-6 pb-4 border-b border-cl-border bg-cl-elevated/40 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-cl-fg tracking-tight">Fun &amp; Arcade</h1>
            <p className="text-sm text-cl-muted mt-1">
              Weekday daily puzzles, multiplayer lobbies, Coach Capitalist, and leaderboards.
            </p>
          </div>
          {isAdmin && (
            <Link
              to="/dashboard/fun-admin"
              className="rounded-xl border border-cl-border bg-cl-surface hover:bg-cl-surface-hover px-3.5 py-2 text-xs font-medium text-cl-fg transition-colors"
            >
              Fun admin →
            </Link>
          )}
        </div>

        <nav
          role="tablist"
          aria-label="Fun and Arcade sections"
          className="flex gap-1 overflow-x-auto scrollbar-thin"
        >
          {tabs.map((tab) => (
            <NavLink
              key={tab.id}
              to={tab.to}
              role="tab"
              className={({ isActive }) =>
                `relative flex-shrink-0 px-4 py-2.5 rounded-t-lg text-sm font-medium transition-colors inline-flex items-center gap-2 ${
                  isActive ? 'text-cl-fg' : 'text-cl-muted hover:text-cl-fg'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <span>{tab.label}</span>
                  {tab.waitingCount > 0 && (
                    <span
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/35 leading-none"
                      title={`${tab.waitingCount} multiplayer game awaiting a 2nd player`}
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-amber-400 animate-ping" />
                      {tab.waitingCount}
                    </span>
                  )}
                  <span
                    className={`absolute inset-x-2 bottom-0 h-0.5 rounded-full transition-colors ${
                      isActive ? 'bg-cl-accent' : 'bg-transparent'
                    }`}
                  />
                </>
              )}
            </NavLink>
          ))}
        </nav>
      </div>

      <div className="py-4 sm:py-6">
        <FunErrorBoundary>
          <Suspense fallback={<PageSpinner label="Loading arcade…" />}>
            <Routes>
              <Route index element={<Navigate to="daily" replace />} />
              <Route
                path="daily"
                element={(
                  <div className="space-y-6 w-full max-w-none">
                    <div className="min-w-0 w-full px-1 sm:px-4">
                      <EmployeeFunPanel currentUserUid={user?.uid} isAdmin={isAdmin} />
                    </div>
                    <aside className="w-full max-w-6xl px-4 sm:px-8">
                      <div className="rounded-xl border border-cl-border bg-cl-elevated/60 p-4">
                        <p className="text-[10px] font-mono uppercase tracking-[0.18em] text-cl-accent mb-3">
                          {t('profile.polls')}
                        </p>
                        <PollsPanel compact />
                      </div>
                    </aside>
                  </div>
                )}
              />
              <Route
                path="multiplayer"
                element={(
                  <div className="w-full max-w-none px-1 sm:px-4">
                    <MultiplayerPanel />
                  </div>
                )}
              />
              <Route
                path="coach-capitalist"
                element={
                  user?.coachCapitalistBlocked ? (
                    <div className="max-w-lg mx-auto rounded-2xl border border-rose-500/35 bg-cl-elevated px-6 py-8 text-center shadow-xl">
                      <div className="text-[11px] uppercase tracking-[0.16em] text-rose-300">Coach Capitalist</div>
                      <h2 className="mt-2 text-lg font-semibold text-cl-fg">Access Unavailable</h2>
                      <p className="mt-2 text-sm text-cl-muted">
                        Coach Capitalist is not available on your account.
                      </p>
                    </div>
                  ) : (
                    <div className="w-full max-w-5xl mx-auto px-1 sm:px-4">
                      <CoachCapitalistPanel isAdmin={isAdmin} />
                    </div>
                  )
                }
              />
              <Route
                path="country-holes"
                element={(
                  <div className="w-full max-w-4xl mx-auto px-1 sm:px-4">
                    <CountryHolesDailyPanel />
                  </div>
                )}
              />
              <Route
                path="leaderboards"
                element={(
                  <div className="w-full max-w-3xl mx-auto px-4 sm:px-8">
                    <ProfileWidgets currentUserUid={user?.uid} />
                  </div>
                )}
              />
              <Route path="*" element={<Navigate to="daily" replace />} />
            </Routes>
          </Suspense>
        </FunErrorBoundary>
      </div>
    </div>
  );
}
