import { lazy, Suspense } from 'react';
import { Navigate, NavLink, Route, Routes } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { usePortalShell } from '../context/PortalShellContext';
import FunErrorBoundary from '../components/FunErrorBoundary';
import PageSpinner from '../components/PageSpinner';

const PollsPanel = lazy(() => import('../components/PollsPanel'));
const SuggestionBoxPanel = lazy(() => import('../components/SuggestionBoxPanel'));
const KudosPanel = lazy(() => import('../components/KudosPanel'));

export default function CompanyHub() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const { canSeeSuggestionBadge, newSuggestionCount } = usePortalShell();

  const tabs = [
    { id: 'polls', label: t('tabs.polls') || 'World Cup', to: '/dashboard/hub/polls' },
    {
      id: 'suggestions',
      label: t('tabs.suggestions') || 'Suggestions',
      to: '/dashboard/hub/suggestions',
      badge: canSeeSuggestionBadge && newSuggestionCount > 0 ? newSuggestionCount : 0,
    },
    user?.canIssueKudos && {
      id: 'kudos',
      label: t('tabs.kudos') || 'Kudos',
      to: '/dashboard/hub/kudos',
    },
  ].filter(Boolean);

  return (
    <div className="w-full">
      <div className="px-4 sm:px-8 pt-6 pb-4 border-b border-cl-border bg-cl-elevated/40 space-y-4">
        <div>
          <h1 className="text-2xl font-bold text-cl-fg tracking-tight">Company Hub</h1>
          <p className="text-sm text-cl-muted mt-1">
            Staff polls, workplace suggestions, and colleague recognition.
          </p>
        </div>

        <nav
          role="tablist"
          aria-label="Company Hub sections"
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
                  {tab.badge > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/20 text-rose-300 border border-rose-500/35 leading-none">
                      {tab.badge}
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

      <div className="px-4 sm:px-8 py-6">
        <FunErrorBoundary>
          <Suspense fallback={<PageSpinner label="Loading section…" />}>
            <Routes>
              <Route index element={<Navigate to="polls" replace />} />
              <Route path="polls" element={<PollsPanel />} />
              <Route path="suggestions" element={<SuggestionBoxPanel currentUserUid={user?.uid} />} />
              <Route
                path="kudos"
                element={
                  user?.canIssueKudos ? (
                    <KudosPanel currentUserUid={user?.uid} />
                  ) : (
                    <p className="text-sm text-cl-muted">{t('profile.kudosManagersOnly')}</p>
                  )
                }
              />
              <Route path="*" element={<Navigate to="polls" replace />} />
            </Routes>
          </Suspense>
        </FunErrorBoundary>
      </div>
    </div>
  );
}
