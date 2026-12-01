import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  fetchMyPendingRollCalls,
  markRollCallSeen,
  respondRollCall,
  formatRollCallDateTime,
} from '../utils/rollCallLists';

export default function RollCallBanner({
  onlyUnanswered = false,
  showEmptyState = false,
  groupByStatus = false,
  className = '',
}) {
  const [rollCalls, setRollCalls] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submittingId, setSubmittingId] = useState('');
  const [notes, setNotes] = useState({});
  const [showNoteInput, setShowNoteInput] = useState({});
  const [changeResponseOpen, setChangeResponseOpen] = useState({});
  const [collapsed, setCollapsed] = useState({});
  const [recentConfirmations, setRecentConfirmations] = useState([]);
  const [errorMessage, setErrorMessage] = useState('');

  const loadRollCalls = async () => {
    try {
      setErrorMessage('');
      const payload = await fetchMyPendingRollCalls();
      const items = payload.rollCalls || [];
      setRollCalls(items);

      // Automatically mark unseen roll calls as "seen"
      items.forEach((rc) => {
        if (rc.myMember?.status === 'sent') {
          markRollCallSeen(rc.id).catch((err) => {
            console.warn('Failed to mark roll call as seen:', err);
          });
        }
      });
    } catch (err) {
      console.warn('Failed to load pending roll calls:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRollCalls();
  }, []);

  const handleRespond = async (rcId, status) => {
    const target = rollCalls.find((item) => item.id === rcId);
    const title = target?.title || 'Roll Call';
    const confirmText = target?.confirmLabel || 'I am available';
    const rejectText = target?.rejectLabel || 'I am not available';

    setSubmittingId(rcId);
    setErrorMessage('');
    const note = notes[rcId] || '';

    try {
      await respondRollCall({
        listId: rcId,
        status,
        note,
      });

      // Update state locally
      setRollCalls((current) =>
        current.map((item) => {
          if (item.id === rcId) {
            return {
              ...item,
              myMember: {
                ...item.myMember,
                status,
                respondedAt: new Date().toISOString(),
                responseNote: note || item.myMember?.responseNote,
              },
            };
          }
          return item;
        }),
      );

      if (onlyUnanswered) {
        const chosenLabel = status === 'confirmed' ? confirmText : rejectText;
        setRecentConfirmations((prev) => [
          ...prev.filter((entry) => entry.id !== rcId),
          { id: rcId, title, status, label: chosenLabel },
        ]);
      }

      // Close the change response mode if open
      setChangeResponseOpen((prev) => ({ ...prev, [rcId]: false }));
      window.dispatchEvent(new Event('cl-rollcall-changed'));
    } catch (err) {
      setErrorMessage(err.message || 'Failed to submit response. Please try again.');
    } finally {
      setSubmittingId('');
    }
  };

  const unansweredList = rollCalls.filter((rc) => {
    const status = rc.myMember?.status || 'sent';
    return status !== 'confirmed' && status !== 'rejected';
  });
  const respondedList = rollCalls.filter((rc) => {
    const status = rc.myMember?.status || 'sent';
    return status === 'confirmed' || status === 'rejected';
  });
  const visibleList = onlyUnanswered ? unansweredList : rollCalls;

  if (loading) {
    if (showEmptyState) {
      return <div className="cl-card p-6 text-sm text-cl-muted">Loading your roll calls…</div>;
    }
    return null;
  }

  if (visibleList.length === 0 && recentConfirmations.length === 0) {
    if (showEmptyState) {
      return (
        <div className="cl-card p-8 text-center space-y-2">
          <p className="text-base font-semibold text-cl-fg">
            You aren&apos;t included in any active roll calls right now.
          </p>
          <p className="text-sm text-cl-muted">
            When management sends a roll call that includes you, it will appear here and on your Home page.
          </p>
        </div>
      );
    }
    return null;
  }

  const renderCard = (rc) => {
    const myStatus = rc.myMember?.status || 'sent';
    const hasResponded = myStatus === 'confirmed' || myStatus === 'rejected';
    const isChanging = changeResponseOpen[rc.id];
    const isCollapsed = collapsed[rc.id];
    const busy = submittingId === rc.id;

    const isConfirmed = myStatus === 'confirmed';

    const confirmText = rc.confirmLabel || 'I am available';
    const rejectText = rc.rejectLabel || 'I am not available';

    return (
      <div
        key={rc.id}
        className={`relative overflow-hidden rounded-2xl border bg-cl-elevated text-cl-fg transition-all shadow-lg ${
          !hasResponded
            ? 'border-indigo-500/50 ring-1 ring-indigo-500/30'
            : isConfirmed
            ? 'border-emerald-500/40'
            : 'border-rose-500/40'
        }`}
      >
        {/* Top accent glow line */}
        <div
          className={`h-1.5 w-full ${
            !hasResponded
              ? 'bg-gradient-to-r from-indigo-500 via-sky-400 to-indigo-500 animate-pulse'
              : isConfirmed
              ? 'bg-emerald-500'
              : 'bg-rose-500'
          }`}
        />

        <div className="p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              {!hasResponded ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-indigo-500/15 text-indigo-300 border border-indigo-500/35">
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-indigo-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-indigo-500" />
                  </span>
                  Action Required · Roll Call
                </span>
              ) : isConfirmed ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/35">
                  ✓ Confirmed: {confirmText}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-500/15 text-rose-300 border border-rose-500/35">
                  ✕ Responded: {rejectText}
                </span>
              )}

              {rc.distributedAt && (
                <span className="text-xs text-cl-muted">
                  Issued {formatRollCallDateTime(rc.distributedAt)}
                  {rc.distributedByName ? ` by ${rc.distributedByName}` : ''}
                </span>
              )}
            </div>

            {hasResponded && (
              <button
                type="button"
                onClick={() => setCollapsed((prev) => ({ ...prev, [rc.id]: !isCollapsed }))}
                className="text-xs text-cl-muted hover:text-cl-fg underline"
              >
                {isCollapsed ? 'Show details' : 'Collapse'}
              </button>
            )}
          </div>

          {/* Title & Message */}
          <div className="mt-3">
            <h2 className="text-lg sm:text-xl font-bold text-cl-fg tracking-tight">
              {rc.title}
            </h2>
            {rc.message && !isCollapsed && (
              <div className="mt-2.5 rounded-xl bg-cl-surface border border-cl-border p-3.5 text-sm text-cl-fg whitespace-pre-wrap">
                {rc.message}
              </div>
            )}
          </div>

          {/* Active response area (when not responded or when changing response) */}
          {(!hasResponded || isChanging) && !isCollapsed && (
            <div className="mt-5 pt-4 border-t border-cl-border space-y-4">
              {showNoteInput[rc.id] ? (
                <div>
                  <label className="block text-xs font-medium text-cl-muted mb-1">
                    Optional Note (e.g. times available, vehicle preferences, etc.)
                  </label>
                  <input
                    type="text"
                    value={notes[rc.id] !== undefined ? notes[rc.id] : rc.myMember?.responseNote || ''}
                    onChange={(e) => setNotes({ ...notes, [rc.id]: e.target.value })}
                    placeholder="e.g. Can do Saturday morning, or anytime after 12pm"
                    className="w-full cl-input text-sm rounded-lg px-3.5 py-2"
                    maxLength={200}
                  />
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowNoteInput((prev) => ({ ...prev, [rc.id]: true }))}
                  className="text-xs text-indigo-300 hover:underline flex items-center gap-1 font-medium"
                >
                  + Add a note with your response
                </button>
              )}

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleRespond(rc.id, 'confirmed')}
                  className="cl-keep-white flex-1 min-w-[140px] px-5 py-3 rounded-xl font-semibold text-sm bg-emerald-600 hover:bg-emerald-500 text-white transition-all shadow-lg shadow-emerald-950/25 flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                  </svg>
                  {busy && submittingId === rc.id ? 'Submitting…' : confirmText}
                </button>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleRespond(rc.id, 'rejected')}
                  className="cl-keep-white flex-1 min-w-[140px] px-5 py-3 rounded-xl font-semibold text-sm bg-rose-600 hover:bg-rose-500 text-white transition-all shadow-lg shadow-rose-950/25 flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                  {busy && submittingId === rc.id ? 'Submitting…' : rejectText}
                </button>

                {isChanging && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setChangeResponseOpen((prev) => ({ ...prev, [rc.id]: false }))}
                    className="px-4 py-3 rounded-xl text-xs text-cl-muted hover:text-cl-fg border border-cl-border hover:bg-cl-surface-hover"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Already responded status view */}
          {hasResponded && !isChanging && !isCollapsed && (
            <div className="mt-4 pt-3 border-t border-cl-border flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="text-cl-fg">
                {rc.myMember?.respondedAt && (
                  <span>Responded on {formatRollCallDateTime(rc.myMember.respondedAt)}</span>
                )}
                {rc.myMember?.responseNote && (
                  <span className="block mt-1 text-cl-muted italic">
                    “{rc.myMember.responseNote}”
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  if (rc.myMember?.responseNote) {
                    setShowNoteInput((prev) => ({ ...prev, [rc.id]: true }));
                  }
                  setChangeResponseOpen((prev) => ({ ...prev, [rc.id]: true }));
                }}
                className="text-xs text-indigo-300 hover:underline font-medium"
              >
                Change my response
              </button>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div
      className={`space-y-4 ${onlyUnanswered ? 'mb-2' : ''} ${className}`.trim()}
      aria-label={onlyUnanswered ? 'Action required roll calls' : 'Roll calls'}
    >
      {errorMessage && (
        <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-4 text-sm text-rose-300">
          {errorMessage}
        </div>
      )}

      {onlyUnanswered && recentConfirmations.map((entry) => {
        const isConfirmed = entry.status === 'confirmed';
        return (
          <div
            key={`saved-${entry.id}`}
            className={`rounded-xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm ${
              isConfirmed
                ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                : 'border-rose-500/35 bg-rose-500/10 text-rose-300'
            }`}
          >
            <p className="font-medium">
              {isConfirmed ? '✓ ' : ''}
              Response saved for &ldquo;{entry.title}&rdquo; ({entry.label}).
            </p>
            <div className="flex items-center gap-3 shrink-0">
              <Link
                to="/dashboard/my-roll-calls"
                className="text-xs underline font-medium text-indigo-300 hover:text-indigo-200"
              >
                View or change in My Roll Calls →
              </Link>
              <button
                type="button"
                aria-label="Dismiss confirmation"
                onClick={() =>
                  setRecentConfirmations((prev) => prev.filter((item) => item.id !== entry.id))
                }
                className="text-sm leading-none px-1.5 py-0.5 rounded text-cl-muted hover:text-cl-fg"
              >
                ×
              </button>
            </div>
          </div>
        );
      })}

      {groupByStatus && !onlyUnanswered ? (
        <div className="space-y-6">
          {unansweredList.length > 0 && (
            <section className="space-y-3" aria-label="Awaiting your response">
              <h2 className="text-xs font-mono uppercase tracking-[0.16em] text-cl-muted">
                Awaiting your response ({unansweredList.length})
              </h2>
              <div className="space-y-4">
                {unansweredList.map(renderCard)}
              </div>
            </section>
          )}

          {respondedList.length > 0 && (
            <section className="space-y-3" aria-label="Your responses">
              <h2 className="text-xs font-mono uppercase tracking-[0.16em] text-cl-muted">
                Your responses ({respondedList.length})
              </h2>
              <div className="space-y-4">
                {respondedList.map(renderCard)}
              </div>
            </section>
          )}
        </div>
      ) : (
        visibleList.map(renderCard)
      )}
    </div>
  );
}
