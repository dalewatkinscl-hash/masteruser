import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { usePortalShell } from '../context/PortalShellContext';
import { formatRelativeTime, respondChessInvite } from '../lib/chessApi';

const MAX_VISIBLE_ITEMS = 4;

export default function ChessNotificationsBanner() {
  const { user } = useAuth();
  const { chessActionGames, chessSummary, refreshChessSummary } = usePortalShell();
  const navigate = useNavigate();
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');

  if (!chessActionGames || chessActionGames.length === 0) {
    return null;
  }

  const incomingInvites = chessSummary?.counts?.incomingInvites || 0;
  const yourTurnCount = chessSummary?.counts?.yourTurn || 0;
  const drawOfferCount = chessActionGames.filter(
    (g) => g.status === 'active' && !g.isMyTurn && g.drawOfferBy && g.drawOfferBy !== user?.uid,
  ).length;

  const summaryParts = [];
  if (incomingInvites > 0) {
    summaryParts.push(`${incomingInvites} game invite${incomingInvites === 1 ? '' : 's'}`);
  }
  if (yourTurnCount > 0) {
    summaryParts.push(`${yourTurnCount} turn${yourTurnCount === 1 ? '' : 's'} waiting`);
  }
  if (drawOfferCount > 0) {
    summaryParts.push(`${drawOfferCount} draw offer${drawOfferCount === 1 ? '' : 's'}`);
  }

  const visibleGames = chessActionGames.slice(0, MAX_VISIBLE_ITEMS);
  const remainingCount = chessActionGames.length - visibleGames.length;

  const handleRespond = async (gameId, action) => {
    setBusyId(gameId);
    setError('');
    try {
      await respondChessInvite(gameId, action);
      window.dispatchEvent(new Event('cl-chess-changed'));
      void refreshChessSummary();
      if (action === 'accept') {
        navigate(`/dashboard/fun/chess/${gameId}`);
      }
    } catch (err) {
      setError(err?.message || 'Could not respond to chess invite.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div
      role="region"
      aria-label="Chess notifications"
      className="rounded-2xl border border-amber-500/35 bg-amber-500/[0.08] px-4 sm:px-5 py-4 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="h-10 w-10 rounded-xl bg-amber-500/20 text-amber-300 flex items-center justify-center text-xl leading-none shrink-0" aria-hidden="true">
            ♟
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-mono uppercase tracking-[0.16em] text-amber-300">
              Chess · Action Waiting
            </p>
            <p className="text-sm sm:text-base font-medium text-cl-fg truncate">
              {summaryParts.join(' · ') || `${chessActionGames.length} update${chessActionGames.length === 1 ? '' : 's'}`}
            </p>
          </div>
        </div>
        <Link
          to="/dashboard/fun/chess"
          className="text-xs font-semibold text-amber-300 hover:underline shrink-0"
        >
          Open Chess →
        </Link>
      </div>

      {error && (
        <p className="text-xs font-medium text-rose-400" role="alert">
          {error}
        </p>
      )}

      <div className="space-y-2">
        {visibleGames.map((game) => {
          const isInvite = Boolean(game.isIncomingInvite);
          const isYourTurn = game.status === 'active' && Boolean(game.isMyTurn);
          const hasIncomingDraw = game.status === 'active' && Boolean(game.drawOfferBy) && game.drawOfferBy !== user?.uid;
          const isBusy = busyId === game.id;

          if (isInvite) {
            const colorLabel = game.myColor === 'w' ? 'White' : 'Black';
            const whenLabel = formatRelativeTime(game.createdAt);
            return (
              <div
                key={game.id}
                className="rounded-xl border border-cl-border bg-cl-surface/90 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-amber-500/20 text-amber-300 border border-amber-500/35">
                      Invite
                    </span>
                    <p className="text-sm text-cl-fg">
                      <strong className="font-semibold">{game.inviterName || 'Colleague'}</strong> challenged you to Chess
                    </p>
                  </div>
                  <p className="text-xs text-cl-muted truncate">
                    You play {colorLabel}
                    {game.note ? ` · "${game.note}"` : ''}
                    {whenLabel ? ` · ${whenLabel}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleRespond(game.id, 'accept')}
                    className="cl-keep-white rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 px-3 py-1.5 text-xs font-semibold text-white transition-colors"
                  >
                    {isBusy ? 'Working…' : 'Accept'}
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleRespond(game.id, 'decline')}
                    className="rounded-lg border border-cl-border bg-cl-surface hover:bg-cl-surface-hover disabled:opacity-60 px-3 py-1.5 text-xs font-medium text-cl-fg transition-colors"
                  >
                    Decline
                  </button>
                </div>
              </div>
            );
          }

          if (isYourTurn) {
            const moveTime = formatRelativeTime(game.lastMove?.at || game.updatedAt || game.createdAt);
            const moveSubtext = game.lastMove?.san
              ? `${game.opponentName || 'Opponent'} played ${game.lastMove.san}${moveTime ? ` · ${moveTime}` : ''}`
              : `Game started — your opening move${moveTime ? ` · ${moveTime}` : ''}`;
            return (
              <div
                key={game.id}
                className="rounded-xl border border-cl-border bg-cl-surface/90 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-500/15 text-emerald-300 border border-emerald-500/35">
                      Your turn
                    </span>
                    {game.inCheck && (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-rose-500/20 text-rose-300 border border-rose-500/35">
                        Check!
                      </span>
                    )}
                    {hasIncomingDraw && (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-sky-500/20 text-sky-300 border border-sky-500/35">
                        Draw offered
                      </span>
                    )}
                    <p className="text-sm text-cl-fg">
                      Your turn vs <strong className="font-semibold">{game.opponentName || 'Colleague'}</strong>
                    </p>
                  </div>
                  <p className="text-xs text-cl-muted truncate">{moveSubtext}</p>
                </div>
                <Link
                  to={`/dashboard/fun/chess/${game.id}`}
                  className="cl-keep-white shrink-0 inline-flex items-center justify-center rounded-lg bg-amber-600 hover:bg-amber-500 px-3 py-1.5 text-xs font-semibold text-white transition-colors"
                >
                  Play move →
                </Link>
              </div>
            );
          }

          return (
            <div
              key={game.id}
              className="rounded-xl border border-cl-border bg-cl-surface/90 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
            >
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-sky-500/20 text-sky-300 border border-sky-500/35">
                    Draw offer
                  </span>
                  <p className="text-sm text-cl-fg">
                    <strong className="font-semibold">{game.opponentName || 'Colleague'}</strong> offered a draw
                  </p>
                </div>
                <p className="text-xs text-cl-muted truncate">
                  Updated {formatRelativeTime(game.updatedAt) || 'recently'}
                </p>
              </div>
              <Link
                to={`/dashboard/fun/chess/${game.id}`}
                className="shrink-0 inline-flex items-center justify-center rounded-lg border border-cl-border bg-cl-surface hover:bg-cl-surface-hover px-3 py-1.5 text-xs font-semibold text-cl-fg transition-colors"
              >
                Review →
              </Link>
            </div>
          );
        })}
      </div>

      {remainingCount > 0 && (
        <div className="pt-1">
          <Link
            to="/dashboard/fun/chess"
            className="text-xs font-medium text-amber-300 hover:underline"
          >
            + {remainingCount} more waiting in Chess →
          </Link>
        </div>
      )}
    </div>
  );
}
