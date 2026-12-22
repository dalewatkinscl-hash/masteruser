import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { usePortalShell } from '../context/PortalShellContext';
import {
  getAccessibleExternalPortals,
  groupExternalPortalsByCategory,
  hasAttendanceAdminPreview,
} from '../config/portals';
import { canManagePeopleCases } from '../utils/peopleCasesAccess';
import { SHOW_COACH_CAPITALIST } from '../utils/featureFlags';
import AttendanceSummaryCard from '../components/AttendanceSummaryCard';
import ChessNotificationsBanner from '../components/ChessNotificationsBanner';
import RollCallBanner from '../components/RollCallBanner';
import SubmitBumpCardCta from '../components/SubmitBumpCardCta';
import {
  ChatBubblesIcon,
  ClipboardCheckIcon,
  ExternalLinkIcon,
  FolderCheckIcon,
  GamepadIcon,
  PhoneIcon,
  PortalCategoryIcon,
  UserCircleIcon,
  UsersIcon,
} from '../components/PortalIcons';

function getLondonTodayLabel() {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/London',
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(new Date());
  } catch {
    return new Date().toDateString();
  }
}

function getInitials(fullName, email) {
  const source = String(fullName || email || 'CL').trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0] || ''}${parts[parts.length - 1][0] || ''}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export default function MyHub() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const {
    caseActions,
    newSuggestionCount,
    canSeeSuggestionBadge,
    managedStaffSummary,
    hasManagedStaff,
    rollCalls,
    unansweredRollCallCount,
    respondedRollCallCount,
    emergencyPhone,
    chessSummary,
    chessActionGames,
    chessActionCount,
  } = usePortalShell();

  const externalPortals = useMemo(() => getAccessibleExternalPortals(user, t), [user, t]);
  const groupedExternalPortals = useMemo(
    () => groupExternalPortalsByCategory(externalPortals),
    [externalPortals],
  );
  const isCasesManager = canManagePeopleCases(user);
  const showAttendancePreview = hasAttendanceAdminPreview(user);
  const firstName = (user?.fullName || user?.email || 'there').trim().split(/\s+/)[0];
  const jobTitle = user?.employeeProfile?.jobRole || user?.employeeProfile?.jobTitle || '';
  const department = user?.employeeProfile?.department || '';
  const subtitle = [jobTitle, department].filter(Boolean).join(' · ') || user?.email || '';
  const todayLabel = getLondonTodayLabel();
  const pendingCaseCount = Number(caseActions?.badgeCount) || 0;
  const incomingCovers = managedStaffSummary?.activeIncomingCovers?.length || 0;
  const chessIncomingInvites = chessSummary?.counts?.incomingInvites || 0;
  const chessYourTurn = chessSummary?.counts?.yourTurn || 0;
  const singleChessTarget = chessActionGames.length === 1
    ? `/dashboard/fun/chess/${chessActionGames[0].id}`
    : '/dashboard/fun/chess';
  const chessInviteTarget = chessIncomingInvites === 1
    ? `/dashboard/fun/chess/${chessActionGames.find((g) => g.isIncomingInvite)?.id || ''}`.replace(/\/$/, '')
    : '/dashboard/fun/chess';
  const chessTurnTarget = chessYourTurn === 1
    ? `/dashboard/fun/chess/${chessActionGames.find((g) => g.status === 'active' && g.isMyTurn)?.id || ''}`.replace(/\/$/, '')
    : singleChessTarget;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-8 py-6 space-y-6">
      {/* Header & live action summary */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs font-mono uppercase tracking-[0.16em] text-cl-muted">{todayLabel}</p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold text-cl-fg tracking-tight">
            {t('nav.hello', { name: firstName })}
          </h1>
          {subtitle ? (
            <p className="mt-1 text-sm text-cl-muted truncate">{subtitle}</p>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {unansweredRollCallCount > 0 ? (
            <Link
              to="/dashboard/my-roll-calls"
              className="inline-flex items-center gap-1.5 rounded-full border border-indigo-500/40 bg-indigo-500/15 px-3 py-1 text-xs font-medium text-indigo-300 hover:bg-indigo-500/25 transition-colors"
            >
              <span className="h-2 w-2 rounded-full bg-indigo-400 animate-pulse" />
              {unansweredRollCallCount} roll call awaiting response
            </Link>
          ) : respondedRollCallCount > 0 ? (
            <Link
              to="/dashboard/my-roll-calls"
              className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20 transition-colors"
            >
              ✓ {respondedRollCallCount} roll call response{respondedRollCallCount === 1 ? '' : 's'} · Change
            </Link>
          ) : null}
          {pendingCaseCount > 0 && (
            <Link
              to="/dashboard/my-cases"
              className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/40 bg-rose-500/15 px-3 py-1 text-xs font-medium text-rose-300 hover:bg-rose-500/25 transition-colors"
            >
              <span className="h-2 w-2 rounded-full bg-rose-400 animate-pulse" />
              {pendingCaseCount} case item{pendingCaseCount === 1 ? '' : 's'} awaiting your action
            </Link>
          )}
          {incomingCovers > 0 && (
            <Link
              to="/dashboard/team"
              className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-500/15 px-3 py-1 text-xs font-medium text-amber-300 hover:bg-amber-500/25 transition-colors"
            >
              <span className="h-2 w-2 rounded-full bg-amber-400 animate-pulse" />
              Covering team manager duty
            </Link>
          )}
          {chessIncomingInvites > 0 && (
            <Link
              to={chessInviteTarget}
              className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-500/15 px-3 py-1 text-xs font-medium text-amber-300 hover:bg-amber-500/25 transition-colors"
            >
              <span className="h-2 w-2 rounded-full bg-amber-400 animate-pulse" />
              {chessIncomingInvites} chess invite{chessIncomingInvites === 1 ? '' : 's'}
            </Link>
          )}
          {chessYourTurn > 0 && (
            <Link
              to={chessTurnTarget}
              className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-3 py-1 text-xs font-medium text-emerald-300 hover:bg-emerald-500/25 transition-colors"
            >
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
              {chessYourTurn} chess turn{chessYourTurn === 1 ? '' : 's'} waiting
            </Link>
          )}
        </div>
      </div>

      {/* Urgent Action Strip */}
      <section className="space-y-4" aria-label="Priority actions">
        <RollCallBanner onlyUnanswered />

        {pendingCaseCount > 0 && (
          <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3 min-w-0">
              <div className="p-2.5 rounded-xl bg-rose-500/20 text-rose-300 shrink-0">
                <FolderCheckIcon className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-mono uppercase tracking-[0.16em] text-rose-300">
                  Signature or review required
                </p>
                <p className="text-sm sm:text-base font-medium text-cl-fg mt-0.5">
                  You have {pendingCaseCount} open HR case item{pendingCaseCount === 1 ? '' : 's'} waiting for your response or signature.
                </p>
              </div>
            </div>
            <Link
              to="/dashboard/my-cases"
              className="cl-keep-white shrink-0 inline-flex items-center justify-center rounded-xl bg-rose-600 hover:bg-rose-500 px-5 py-2.5 text-sm font-semibold text-white transition-colors"
            >
              Open My Cases →
            </Link>
          </div>
        )}

        {!isCasesManager && <SubmitBumpCardCta />}

        <ChessNotificationsBanner />
      </section>

      {/* Main 2-column Hub Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <div className="lg:col-span-2 space-y-6 min-w-0">
          {showAttendancePreview && <AttendanceSummaryCard user={user} />}

          {/* Emergency On-Call Card */}
          <section className="cl-card p-5 sm:p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3.5 min-w-0">
                <div className="p-3 rounded-xl bg-emerald-500/15 text-emerald-300 border border-emerald-500/25 shrink-0">
                  <PhoneIcon className="w-6 h-6" />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-mono uppercase tracking-[0.18em] text-cl-muted">
                    Emergency On-Call Today
                  </p>
                  {emergencyPhone.loading ? (
                    <p className="mt-1 text-sm text-cl-muted">Checking on-call rota…</p>
                  ) : (
                    <>
                      <p className="mt-1 text-xl font-semibold text-cl-fg truncate">
                        {emergencyPhone.current?.fullName || 'Duty Manager'}
                      </p>
                      <p className="text-xs text-cl-muted mt-0.5">
                        {emergencyPhone.current
                          ? `${emergencyPhone.current.startLabel} – ${emergencyPhone.current.endLabel}`
                          : '24/7 operational support line'}
                      </p>
                    </>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <a
                  href={emergencyPhone.phoneTel}
                  className="cl-keep-white inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-white transition-colors shadow-sm"
                >
                  <PhoneIcon className="w-4 h-4" />
                  Call {emergencyPhone.phoneNumber}
                </a>
                <Link
                  to="/dashboard/emergency-phone"
                  className="inline-flex items-center rounded-xl border border-cl-border px-3.5 py-2.5 text-xs font-medium text-cl-fg hover:bg-cl-surface-hover transition-colors"
                >
                  View rota
                </Link>
              </div>
            </div>
          </section>

          {/* Company Hub Quick Card */}
          <section className="cl-card p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <ChatBubblesIcon className="w-5 h-5 text-cl-accent" />
                <h2 className="text-base font-semibold text-cl-fg">Company Hub</h2>
              </div>
              <Link
                to="/dashboard/hub/polls"
                className="text-xs font-medium text-indigo-300 hover:underline"
              >
                Open hub →
              </Link>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Link
                to="/dashboard/hub/polls"
                className="rounded-xl border border-cl-border bg-cl-surface hover:bg-cl-surface-hover p-3.5 transition-colors"
              >
                <p className="text-sm font-semibold text-cl-fg">Polls &amp; World Cup</p>
                <p className="text-xs text-cl-muted mt-1">Vote in active staff matchups and surveys.</p>
              </Link>
              <Link
                to="/dashboard/hub/suggestions"
                className="rounded-xl border border-cl-border bg-cl-surface hover:bg-cl-surface-hover p-3.5 transition-colors relative"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-cl-fg">Suggestions</p>
                  {canSeeSuggestionBadge && newSuggestionCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/20 text-rose-300 border border-rose-500/35">
                      {newSuggestionCount}
                    </span>
                  )}
                </div>
                <p className="text-xs text-cl-muted mt-1">Share ideas to improve depots, routes &amp; work.</p>
              </Link>
              {user?.canIssueKudos ? (
                <Link
                  to="/dashboard/hub/kudos"
                  className="rounded-xl border border-cl-border bg-cl-surface hover:bg-cl-surface-hover p-3.5 transition-colors"
                >
                  <p className="text-sm font-semibold text-cl-fg">Send Kudos</p>
                  <p className="text-xs text-cl-muted mt-1">Recognise great teamwork from your staff.</p>
                </Link>
              ) : (
                <Link
                  to="/dashboard/my-cases"
                  className="rounded-xl border border-cl-border bg-cl-surface hover:bg-cl-surface-hover p-3.5 transition-colors"
                >
                  <p className="text-sm font-semibold text-cl-fg">My Cases</p>
                  <p className="text-xs text-cl-muted mt-1">Review RTWs, file notes &amp; bump cards.</p>
                </Link>
              )}
            </div>
          </section>

          {/* Assigned External Country Lion Portals */}
          {externalPortals.length > 0 && (
            <section className="cl-card p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-cl-fg">Country Lion Portals</h2>
                  <p className="text-xs text-cl-muted mt-0.5">
                    Single sign-on enabled · opens in a new browser tab so you don’t lose your place.
                  </p>
                </div>
                <span className="text-xs font-mono text-cl-muted">{externalPortals.length} apps</span>
              </div>

              <div className="space-y-4">
                {groupedExternalPortals.map((group) => (
                  <div key={group.category} className="space-y-2">
                    {groupedExternalPortals.length > 1 && (
                      <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-cl-muted">
                        {group.category}
                      </p>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5">
                      {group.portals.map((portal) => (
                        <a
                          key={portal.key}
                          href={portal.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="group flex items-center justify-between gap-3 rounded-xl border border-cl-border bg-cl-surface hover:bg-cl-surface-hover hover:border-cl-border-hover px-3.5 py-3 transition-all"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="p-2 rounded-lg bg-cl-elevated border border-cl-border text-cl-accent shrink-0">
                              <PortalCategoryIcon iconKey={portal.iconKey} className="w-4 h-4" />
                            </span>
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-cl-fg truncate">{portal.label}</p>
                              <p className="text-[11px] text-cl-muted truncate">{portal.roleLabel}</p>
                            </div>
                          </div>
                          <ExternalLinkIcon className="w-3.5 h-3.5 text-cl-muted group-hover:text-cl-fg shrink-0" />
                        </a>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>

        {/* Right Summary Rail */}
        <div className="space-y-6 min-w-0">
          {/* My Profile & Team Snapshot */}
          <section className="cl-card p-5 space-y-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="cl-avatar-initials w-12 h-12 rounded-xl text-base font-bold">
                {getInitials(user?.fullName, user?.email)}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-cl-fg truncate">{user?.fullName || user?.email}</p>
                <p className="text-xs text-cl-muted truncate">{user?.email}</p>
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-cl-border">
              <Link
                to="/dashboard/profile"
                className="flex items-center justify-between rounded-xl border border-cl-border bg-cl-surface hover:bg-cl-surface-hover px-3.5 py-2.5 text-sm font-medium text-cl-fg transition-colors"
              >
                <span className="inline-flex items-center gap-2">
                  <UserCircleIcon className="w-4 h-4 text-cl-accent" />
                  Personal profile &amp; password
                </span>
                <span className="text-xs text-cl-muted">→</span>
              </Link>

              {rollCalls.length > 0 && (
                <Link
                  to="/dashboard/my-roll-calls"
                  className="flex items-center justify-between rounded-xl border border-cl-border bg-cl-surface hover:bg-cl-surface-hover px-3.5 py-2.5 text-sm font-medium text-cl-fg transition-colors"
                >
                  <span className="inline-flex items-center gap-2">
                    <ClipboardCheckIcon className="w-4 h-4 text-cl-accent" />
                    My Roll Calls
                  </span>
                  {unansweredRollCallCount > 0 ? (
                    <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-indigo-500/20 text-indigo-300 border border-indigo-500/35">
                      {unansweredRollCallCount} awaiting
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                      {respondedRollCallCount} responded
                    </span>
                  )}
                </Link>
              )}

              {hasManagedStaff && (
                <Link
                  to="/dashboard/team"
                  className="flex items-center justify-between rounded-xl border border-cl-border bg-cl-surface hover:bg-cl-surface-hover px-3.5 py-2.5 text-sm font-medium text-cl-fg transition-colors"
                >
                  <span className="inline-flex items-center gap-2">
                    <UsersIcon className="w-4 h-4 text-cl-accent" />
                    My Managed Team
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                    {managedStaffSummary?.totalCount || 0}
                  </span>
                </Link>
              )}
            </div>
          </section>

          {/* Compact Fun & Arcade Card */}
          <section className="cl-card p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <GamepadIcon className="w-5 h-5 text-cl-accent" />
                <h2 className="text-base font-semibold text-cl-fg">Fun &amp; Arcade</h2>
              </div>
              {chessActionCount > 0 && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/35 leading-none">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-400 animate-pulse" />
                  {chessActionCount} chess
                </span>
              )}
            </div>
            <p className="text-xs text-cl-muted leading-relaxed">
              Play weekday puzzles, turn-based chess with colleagues, or check your wallet and leaderboards.
            </p>
            <div className="grid grid-cols-1 gap-2">
              <Link
                to="/dashboard/fun"
                className="cl-keep-white inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-4 py-2.5 text-sm font-semibold text-white transition-colors"
              >
                Open Fun &amp; Arcade
              </Link>
              <Link
                to="/dashboard/fun/chess"
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-cl-border bg-cl-surface hover:bg-cl-surface-hover px-3 py-2 text-xs font-medium text-cl-fg transition-colors text-center"
              >
                <span>♟ Chess</span>
                {chessActionCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/35 leading-none">
                    {chessActionCount}
                  </span>
                )}
              </Link>
              <div className={`grid ${SHOW_COACH_CAPITALIST && !user?.coachCapitalistBlocked ? 'grid-cols-2' : 'grid-cols-1'} gap-2`}>
                {SHOW_COACH_CAPITALIST && !user?.coachCapitalistBlocked && (
                  <Link
                    to="/dashboard/fun/coach-capitalist"
                    className="inline-flex items-center justify-center rounded-xl border border-cl-border bg-cl-surface hover:bg-cl-surface-hover px-3 py-2 text-xs font-medium text-cl-fg transition-colors text-center"
                  >
                    Coach Capitalist
                  </Link>
                )}
                <Link
                  to="/dashboard/fun/leaderboards"
                  className="inline-flex items-center justify-center rounded-xl border border-cl-border bg-cl-surface hover:bg-cl-surface-hover px-3 py-2 text-xs font-medium text-cl-fg transition-colors text-center"
                >
                  Wallet &amp; Ranks
                </Link>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
