import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import ChessBoard, { ChessPieceSvg } from './ChessBoard';
import {
  INITIAL_FEN,
  computeCapturedMaterial,
  formatRelativeTime,
  formatResultReason,
  getAccuracyTier,
  getChessGame,
  getMoveClassMeta,
  inviteChessOpponent,
  listChessGames,
  listChessOpponents,
  rematchChessGame,
  resignChessGame,
  respondChessInvite,
  submitChessDraw,
  submitChessMove,
} from '../lib/chessApi';

const LOBBY_POLL_MS = 15000;
const MATCH_POLL_MS = 6000;

function notifyChessChanged() {
  window.dispatchEvent(new CustomEvent('cl-chess-changed'));
}

function playChessCue(kind) {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    if (!playChessCue.ctx) playChessCue.ctx = new Ctx();
    const ctx = playChessCue.ctx;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    const now = ctx.currentTime;

    const tone = (freq, dur, vol = 0.08, type = 'triangle', delay = 0, endFreq = null) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + delay);
      if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, now + delay + dur);
      gain.gain.setValueAtTime(0.001, now + delay);
      gain.gain.exponentialRampToValueAtTime(vol, now + delay + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, now + delay + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + delay);
      osc.stop(now + delay + dur + 0.02);
    };

    if (kind === 'capture') {
      tone(280, 0.09, 0.09, 'triangle', 0, 110);
      tone(140, 0.11, 0.07, 'sine', 0.02, 70);
    } else if (kind === 'check') {
      tone(660, 0.14, 0.07, 'triangle', 0);
      tone(880, 0.18, 0.06, 'triangle', 0.09);
    } else if (kind === 'gameover') {
      tone(523.25, 0.18, 0.07, 'triangle', 0);
      tone(659.25, 0.18, 0.07, 'triangle', 0.09);
      tone(783.99, 0.28, 0.08, 'triangle', 0.18);
    } else {
      tone(420, 0.055, 0.06, 'triangle', 0, 190);
    }
  } catch {
    // ignore WebAudio restrictions
  }
}

function ColorPip({ color, label = false }) {
  const isWhite = color === 'w';
  return (
    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-cl-muted flex-shrink-0">
      <span
        className={`w-3 h-3 rounded-full border ${
          isWhite
            ? 'bg-[#fffdf7] border-[#4b382c]'
            : 'bg-[#232329] border-amber-200/60'
        }`}
      />
      {label ? <span>{isWhite ? 'White' : 'Black'}</span> : null}
    </span>
  );
}

function PlayerBar({ name, color, isTurn, capturedTypes = [], capturedColor, advantage = 0, isMe = false, accuracy = null }) {
  const hasAcc = accuracy && accuracy.movesRated > 0 && typeof accuracy.score === 'number';
  const tier = hasAcc ? getAccuracyTier(accuracy.score) : null;
  return (
    <div
      className={`flex items-center justify-between gap-3 px-3 py-2 rounded-xl border transition-colors ${
        isTurn
          ? 'border-emerald-500/50 bg-emerald-500/10'
          : 'border-cl-border bg-cl-surface'
      }`}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <span
          className={`w-2.5 h-2.5 rounded-full flex-shrink-0 ${
            isTurn ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.75)]' : 'bg-cl-border'
          }`}
          title={isTurn ? 'To move' : 'Waiting'}
        />
        <ColorPip color={color} />
        <span className="text-sm font-semibold text-cl-fg truncate">
          {name}
          {isMe ? <span className="text-xs font-normal text-cl-muted ml-1">(you)</span> : null}
        </span>
      </div>

      <div className="flex items-center gap-2 flex-shrink-0">
        <div className="flex items-center gap-1">
          <div className="flex items-center -space-x-1">
            {capturedTypes.slice(0, 12).map((type, idx) => (
              <span key={`${type}-${idx}`} className="w-4 h-4 block">
                <ChessPieceSvg color={capturedColor} type={type} />
              </span>
            ))}
          </div>
          {advantage > 0 ? (
            <span className="ml-0.5 text-xs font-mono font-semibold text-cl-muted">+{advantage}</span>
          ) : null}
        </div>
        {hasAcc ? (
          <span
            className={`px-1.5 py-0.5 rounded-md border text-[11px] font-mono font-semibold tabular-nums leading-none ${tier.badgeClass}`}
            title={`${accuracy.score.toFixed(1)}% accuracy vs best moves (${accuracy.movesRated} move${accuracy.movesRated === 1 ? '' : 's'})`}
          >
            {accuracy.score.toFixed(1)}%
          </span>
        ) : null}
      </div>
    </div>
  );
}

function AccuracyScoreCard({ game }) {
  const accuracy = game?.accuracy;
  if (!accuracy) return null;
  const isFinished = game.status === 'finished';

  const rows = [
    { color: 'w', name: game.whiteName || 'White', data: accuracy.w },
    { color: 'b', name: game.blackName || 'Black', data: accuracy.b },
  ];

  const buckets = [
    { key: 'best', symbol: '★', label: 'Best', cls: 'text-emerald-400' },
    { key: 'good', symbol: '✓', label: 'Good', cls: 'text-sky-400' },
    { key: 'inaccuracy', symbol: '?!', label: 'Inacc.', cls: 'text-amber-400' },
    { key: 'mistake', symbol: '?', label: 'Mistake', cls: 'text-orange-400' },
    { key: 'blunder', symbol: '??', label: 'Blunder', cls: 'text-rose-400' },
  ];

  return (
    <div className="cl-card p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-cl-muted">
          Accuracy vs best moves
        </h3>
        <span
          className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold uppercase tracking-wide ${
            isFinished
              ? 'border-cl-border bg-cl-surface text-cl-muted'
              : 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
          }`}
        >
          {isFinished ? 'Final' : 'Live'}
        </span>
      </div>

      <div className="space-y-3">
        {rows.map(({ color, name, data }) => {
          const rated = Number(data?.movesRated) || 0;
          const score = rated > 0 && typeof data?.score === 'number' ? data.score : null;
          const tier = getAccuracyTier(score);
          const pct = score !== null ? Math.max(0, Math.min(100, score)) : 0;

          return (
            <div key={color} className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-1.5 min-w-0">
                  <ColorPip color={color} />
                  <span className="font-medium text-cl-fg truncate">{name}</span>
                </div>
                <span className={`font-mono font-bold tabular-nums flex-shrink-0 ${tier.textClass}`}>
                  {score !== null ? `${score.toFixed(1)}%` : '—'}
                </span>
              </div>

              <div className="h-1.5 w-full rounded-full bg-cl-surface overflow-hidden border border-cl-border/60">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${tier.barClass}`}
                  style={{ width: `${pct}%` }}
                />
              </div>

              {rated === 0 ? (
                <p className="text-[11px] text-cl-muted">Waiting for first move</p>
              ) : (
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] font-mono">
                  {buckets.map((b) => {
                    const count = Number(data?.[b.key]) || 0;
                    if (count <= 0) return null;
                    return (
                      <span
                        key={b.key}
                        className={`${b.cls} inline-flex items-center gap-0.5`}
                        title={`${count} ${b.label.toLowerCase()} move${count === 1 ? '' : 's'}`}
                      >
                        <span>{b.symbol}</span>
                        <span>{count}</span>
                      </span>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ColleagueSearchSelect({ opponents, selected, onSelect, disabled }) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);

  useEffect(() => {
    const onDocClick = (e) => {
      if (!wrapRef.current?.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = !q
      ? opponents
      : opponents.filter((o) => {
        const hay = `${o.fullName} ${o.department || ''} ${o.jobRole || ''}`.toLowerCase();
        return hay.includes(q);
      });
    return list.slice(0, 12);
  }, [opponents, query]);

  if (selected) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-lg border border-cl-accent/50 bg-cl-surface px-3.5 py-2.5">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-cl-fg truncate">{selected.fullName}</p>
          {(selected.jobRole || selected.department) && (
            <p className="text-[11px] text-cl-muted truncate">
              {[selected.jobRole, selected.department].filter(Boolean).join(' · ')}
            </p>
          )}
        </div>
        <button
          type="button"
          disabled={disabled}
          onClick={() => onSelect(null)}
          className="text-xs font-medium text-cl-muted hover:text-cl-fg px-2 py-1 rounded border border-cl-border disabled:opacity-40"
        >
          Change
        </button>
      </div>
    );
  }

  return (
    <div ref={wrapRef} className="relative">
      <input
        type="text"
        value={query}
        disabled={disabled}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        placeholder="Search colleagues by name, role, or department…"
        className="cl-input text-sm py-2.5"
      />
      {open && (
        <ul className="absolute z-30 mt-1 w-full max-h-60 overflow-auto rounded-xl border border-cl-border bg-cl-elevated shadow-2xl divide-y divide-cl-border">
          {matches.length === 0 ? (
            <li className="px-4 py-3 text-xs text-cl-muted">No matching colleagues found.</li>
          ) : (
            matches.map((row) => (
              <li key={row.uid}>
                <button
                  type="button"
                  onClick={() => {
                    onSelect(row);
                    setQuery('');
                    setOpen(false);
                  }}
                  className="w-full text-left px-4 py-2.5 hover:bg-cl-surface-hover transition-colors"
                >
                  <p className="text-sm font-medium text-cl-fg">{row.fullName}</p>
                  {(row.jobRole || row.department) && (
                    <p className="text-[11px] text-cl-muted mt-0.5">
                      {[row.jobRole, row.department].filter(Boolean).join(' · ')}
                    </p>
                  )}
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}

function pairMoves(moves = []) {
  const rows = [];
  for (let i = 0; i < moves.length; i += 2) {
    rows.push({
      moveNumber: Math.floor(i / 2) + 1,
      white: moves[i] || null,
      black: moves[i + 1] || null,
      whiteIdx: i,
      blackIdx: i + 1 < moves.length ? i + 1 : null,
    });
  }
  return rows;
}

function ChessLobbyView({ currentUserUid, onOpenGame }) {
  const [loading, setLoading] = useState(true);
  const [games, setGames] = useState([]);
  const [counts, setCounts] = useState({
    incomingInvites: 0,
    outgoingInvites: 0,
    yourTurn: 0,
    waitingForOpponent: 0,
    active: 0,
    finished: 0,
    actionNeeded: 0,
  });
  const [stats, setStats] = useState({ wins: 0, losses: 0, draws: 0, totalFinished: 0 });
  const [opponents, setOpponents] = useState([]);
  const [opponentsLoaded, setOpponentsLoaded] = useState(false);
  const [showInvite, setShowInvite] = useState(false);
  const [selectedOpponent, setSelectedOpponent] = useState(null);
  const [colorPreference, setColorPreference] = useState('random');
  const [note, setNote] = useState('');
  const [busyId, setBusyId] = useState('');
  const [sendingInvite, setSendingInvite] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const autoExpandedRef = useRef(false);

  const loadGames = useCallback(async ({ silent = false } = {}) => {
    try {
      if (!silent) setLoading(true);
      const data = await listChessGames();
      const nextGames = Array.isArray(data.games) ? data.games : [];
      setGames(nextGames);
      if (data.counts) setCounts(data.counts);
      if (data.stats) setStats(data.stats);
      if (!autoExpandedRef.current) {
        autoExpandedRef.current = true;
        const hasOpen = nextGames.some((g) => g.status === 'invited' || g.status === 'active');
        if (!hasOpen) setShowInvite(true);
      }
    } catch (err) {
      if (!silent) setError(err.message || 'Failed to load chess games.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadGames();
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') loadGames({ silent: true });
    }, LOBBY_POLL_MS);
    return () => window.clearInterval(id);
  }, [loadGames]);

  useEffect(() => {
    if (!showInvite || opponentsLoaded) return;
    let cancelled = false;
    listChessOpponents()
      .then((list) => {
        if (!cancelled) {
          setOpponents(list);
          setOpponentsLoaded(true);
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err.message || 'Failed to load colleague list.');
      });
    return () => {
      cancelled = true;
    };
  }, [showInvite, opponentsLoaded]);

  const handleSendInvite = async (e) => {
    e.preventDefault();
    if (!selectedOpponent || sendingInvite) return;
    setSendingInvite(true);
    setError('');
    setMessage('');
    try {
      const game = await inviteChessOpponent({
        opponentUid: selectedOpponent.uid,
        colorPreference,
        note,
      });
      setMessage(`Challenge sent to ${selectedOpponent.fullName}!`);
      setSelectedOpponent(null);
      setNote('');
      setColorPreference('random');
      setShowInvite(false);
      notifyChessChanged();
      await loadGames({ silent: true });
      if (game?.id) {
        // Keep user on lobby so they see their invite, or click to view
      }
    } catch (err) {
      setError(err.message || 'Could not send invite.');
    } finally {
      setSendingInvite(false);
    }
  };

  const handleRespond = async (gameId, action) => {
    setBusyId(gameId);
    setError('');
    setMessage('');
    try {
      const game = await respondChessInvite(gameId, action);
      notifyChessChanged();
      if (action === 'accept' && game?.id) {
        onOpenGame(game.id);
        return;
      }
      setMessage(action === 'decline' ? 'Invite declined.' : 'Invite cancelled.');
      await loadGames({ silent: true });
    } catch (err) {
      setError(err.message || 'Action failed.');
    } finally {
      setBusyId('');
    }
  };

  const incomingInvites = games.filter((g) => g.isIncomingInvite);
  const myTurnGames = games.filter((g) => g.status === 'active' && g.isMyTurn);
  const waitingGames = games.filter((g) => g.status === 'active' && !g.isMyTurn);
  const outgoingInvites = games.filter((g) => g.isOutgoingInvite);
  const finishedGames = games.filter((g) => g.status === 'finished');

  return (
    <div className="space-y-5">
      {/* Header & stats */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-cl-fg tracking-tight">Turn-Based Chess</h2>
          <p className="text-sm text-cl-muted mt-0.5">
            Challenge a colleague and play at your own pace — moves save automatically across days.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {stats.totalFinished > 0 && (
            <div className="rounded-xl border border-cl-border bg-cl-surface px-3 py-1.5 text-xs font-mono text-cl-fg">
              <span className="text-emerald-400 font-semibold">{stats.wins}W</span>
              <span className="text-cl-muted mx-1.5">·</span>
              <span className="text-cl-muted font-semibold">{stats.draws}D</span>
              <span className="text-cl-muted mx-1.5">·</span>
              <span className="text-rose-400 font-semibold">{stats.losses}L</span>
            </div>
          )}
          <button
            type="button"
            onClick={() => setShowInvite((v) => !v)}
            className="cl-btn-accent-solid text-sm px-4 py-2"
          >
            {showInvite ? 'Close invite' : '+ Challenge colleague'}
          </button>
        </div>
      </div>

      {/* Invite panel */}
      {showInvite && (
        <form
          onSubmit={handleSendInvite}
          className="cl-card p-4 sm:p-5 space-y-4 border-cl-accent/35"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-cl-fg">Invite a colleague to play chess</h3>
            <span className="text-[11px] text-cl-muted">Correspondence · no clock pressure</span>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-cl-muted">Colleague</label>
            <ColleagueSearchSelect
              opponents={opponents}
              selected={selectedOpponent}
              onSelect={setSelectedOpponent}
              disabled={sendingInvite}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-cl-muted">Play as</label>
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { id: 'random', label: 'Random' },
                  { id: 'white', label: 'White' },
                  { id: 'black', label: 'Black' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={sendingInvite}
                    onClick={() => setColorPreference(opt.id)}
                    className={`rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors ${
                      colorPreference === opt.id
                        ? 'border-cl-accent bg-cl-accent/20 text-cl-fg'
                        : 'border-cl-border bg-cl-surface text-cl-muted hover:text-cl-fg'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-cl-muted">Short note (optional)</label>
              <input
                type="text"
                maxLength={140}
                value={note}
                disabled={sendingInvite}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Fancy a game?"
                className="cl-input text-sm py-2"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={sendingInvite}
              onClick={() => setShowInvite(false)}
              className="px-3.5 py-2 rounded-lg text-xs font-medium border border-cl-border text-cl-muted hover:text-cl-fg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!selectedOpponent || sendingInvite}
              className="rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 px-4 py-2 text-sm font-semibold text-white transition-colors"
            >
              {sendingInvite ? 'Sending invite…' : 'Send invite'}
            </button>
          </div>
        </form>
      )}

      {error ? (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
          {error}
        </div>
      ) : null}

      {message ? (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300">
          {message}
        </div>
      ) : null}

      {loading ? (
        <p className="text-sm text-cl-muted py-6 text-center">Loading your chess games…</p>
      ) : (
        <div className="space-y-5">
          {/* Incoming invites */}
          {incomingInvites.length > 0 && (
            <section className="space-y-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-amber-400">
                Incoming invites ({incomingInvites.length})
              </h3>
              <div className="grid gap-2.5">
                {incomingInvites.map((g) => (
                  <div
                    key={g.id}
                    className="rounded-xl border border-amber-400/50 bg-amber-500/10 px-4 py-3.5 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-cl-fg">
                          {g.inviterName} challenged you
                        </span>
                        <ColorPip color={g.myColor} label />
                        <span className="text-[11px] text-cl-muted">
                          · {formatRelativeTime(g.createdAt)}
                        </span>
                      </div>
                      {g.note ? (
                        <p className="text-xs text-cl-muted mt-1 italic">&ldquo;{g.note}&rdquo;</p>
                      ) : null}
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <button
                        type="button"
                        disabled={busyId === g.id}
                        onClick={() => handleRespond(g.id, 'accept')}
                        className="rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 px-3.5 py-2 text-xs font-semibold text-white"
                      >
                        Accept
                      </button>
                      <button
                        type="button"
                        disabled={busyId === g.id}
                        onClick={() => handleRespond(g.id, 'decline')}
                        className="rounded-lg border border-cl-border bg-cl-surface hover:bg-cl-surface-hover disabled:opacity-50 px-3 py-2 text-xs font-medium text-cl-muted"
                      >
                        Decline
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Your turn */}
          {myTurnGames.length > 0 && (
            <section className="space-y-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
                Your turn ({myTurnGames.length})
              </h3>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {myTurnGames.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => onOpenGame(g.id)}
                    className="rounded-xl border border-emerald-500/45 bg-emerald-500/10 hover:bg-emerald-500/15 px-4 py-3.5 text-left transition-colors flex flex-col justify-between gap-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-cl-fg truncate">
                        vs {g.opponentName}
                      </span>
                      <div className="flex items-center gap-1.5 flex-shrink-0">
                        {g.inCheck && (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold uppercase bg-rose-500/20 text-rose-300 border border-rose-500/40">
                            Check!
                          </span>
                        )}
                        <ColorPip color={g.myColor} label />
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-cl-muted truncate">
                        {g.lastMove
                          ? `Last: ${g.lastMove.san} · ${formatRelativeTime(g.lastMove.at)}`
                          : 'Game started — you play first!'}
                      </span>
                      <div className="flex items-center gap-2 flex-shrink-0">
                        {g.accuracy?.[g.myColor]?.movesRated > 0 && typeof g.accuracy[g.myColor].score === 'number' && (
                          <span
                            className={`px-1.5 py-0.5 rounded border text-[10px] font-mono font-semibold tabular-nums ${getAccuracyTier(g.accuracy[g.myColor].score).badgeClass}`}
                            title="Your accuracy vs best moves"
                          >
                            {Math.round(g.accuracy[g.myColor].score)}%
                          </span>
                        )}
                        <span className="font-semibold text-emerald-300">Play →</span>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Waiting on opponent + outgoing invites */}
          {(waitingGames.length > 0 || outgoingInvites.length > 0) && (
            <section className="space-y-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-cl-muted">
                Waiting on opponent ({waitingGames.length + outgoingInvites.length})
              </h3>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {waitingGames.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => onOpenGame(g.id)}
                    className="rounded-xl border border-cl-border bg-cl-surface hover:border-cl-border-hover px-4 py-3.5 text-left transition-colors space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-cl-fg truncate">
                        vs {g.opponentName}
                      </span>
                      <ColorPip color={g.myColor} label />
                    </div>
                    <div className="flex items-center justify-between gap-2 text-xs text-cl-muted">
                      <span className="truncate">
                        {g.lastMove
                          ? `You played ${g.lastMove.san} · ${formatRelativeTime(g.lastMove.at)}`
                          : 'Waiting for White’s first move'}
                      </span>
                      <div className="flex items-center gap-2 flex-shrink-0">
                        {g.accuracy?.[g.myColor]?.movesRated > 0 && typeof g.accuracy[g.myColor].score === 'number' && (
                          <span
                            className={`px-1.5 py-0.5 rounded border text-[10px] font-mono font-semibold tabular-nums ${getAccuracyTier(g.accuracy[g.myColor].score).badgeClass}`}
                            title="Your accuracy vs best moves"
                          >
                            {Math.round(g.accuracy[g.myColor].score)}%
                          </span>
                        )}
                        <span>View</span>
                      </div>
                    </div>
                  </button>
                ))}

                {outgoingInvites.map((g) => (
                  <div
                    key={g.id}
                    className="rounded-xl border border-dashed border-cl-border bg-cl-surface/70 px-4 py-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium text-cl-fg truncate">
                          Invite to {g.inviteeName}
                        </span>
                        <ColorPip color={g.myColor} />
                      </div>
                      <p className="text-xs text-cl-muted mt-0.5">
                        Sent {formatRelativeTime(g.createdAt)} · pending acceptance
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busyId === g.id}
                      onClick={() => handleRespond(g.id, 'cancel')}
                      className="text-xs font-medium text-rose-300 hover:text-rose-200 border border-rose-500/30 rounded-lg px-2.5 py-1.5 disabled:opacity-40 flex-shrink-0"
                    >
                      Cancel
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Empty state when no open games */}
          {incomingInvites.length === 0
            && myTurnGames.length === 0
            && waitingGames.length === 0
            && outgoingInvites.length === 0
            && finishedGames.length === 0 && (
              <div className="cl-card px-6 py-10 text-center space-y-2">
                <p className="text-base font-semibold text-cl-fg">No chess games yet</p>
                <p className="text-sm text-cl-muted">
                  Pick a colleague above to send a turn-based chess challenge.
                </p>
              </div>
            )}

          {/* Completed games */}
          {finishedGames.length > 0 && (
            <section className="space-y-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-cl-muted">
                Completed ({finishedGames.length})
              </h3>
              <div className="rounded-xl border border-cl-border bg-cl-surface divide-y divide-cl-border overflow-hidden">
                {finishedGames.map((g) => {
                  const won = g.winnerUid === currentUserUid;
                  const draw = !g.winnerUid;
                  return (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => onOpenGame(g.id)}
                      className="w-full px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-left hover:bg-cl-surface-hover transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-semibold flex-shrink-0 ${
                            draw
                              ? 'bg-slate-500/20 text-slate-300 border border-slate-500/30'
                              : won
                                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/35'
                                : 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                          }`}
                        >
                          {draw ? 'Draw' : won ? 'Win' : 'Loss'}
                        </span>
                        <span className="text-sm font-medium text-cl-fg truncate">
                          vs {g.opponentName}
                        </span>
                        <ColorPip color={g.myColor} />
                      </div>
                      <div className="flex items-center gap-2 flex-shrink-0">
                        {g.accuracy?.[g.myColor]?.movesRated > 0 && typeof g.accuracy[g.myColor].score === 'number' && (
                          <span
                            className="px-1.5 py-0.5 rounded border border-cl-border bg-cl-elevated text-[10px] font-mono text-cl-fg tabular-nums"
                            title="Game accuracy vs best moves"
                          >
                            You {Math.round(g.accuracy[g.myColor].score)}%
                            {g.accuracy?.[g.myColor === 'w' ? 'b' : 'w']?.movesRated > 0 && typeof g.accuracy[g.myColor === 'w' ? 'b' : 'w'].score === 'number'
                              ? ` · Opp ${Math.round(g.accuracy[g.myColor === 'w' ? 'b' : 'w'].score)}%`
                              : ''}
                          </span>
                        )}
                        <span className="text-xs text-cl-muted">
                          {formatResultReason(g.resultReason)} · {g.moveCount} plies
                          {g.finishedAt ? ` · ${formatRelativeTime(g.finishedAt)}` : ''}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}

function ChessMatchView({ gameId, currentUserUid, onBack, onOpenGame }) {
  const [loading, setLoading] = useState(true);
  const [game, setGame] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const [muted, setMuted] = useState(false);
  const [confirmResign, setConfirmResign] = useState(false);
  const [reviewIdx, setReviewIdx] = useState(null); // null = live
  const lastMoveCountRef = useRef(null);
  const initializedFlipRef = useRef(false);

  const loadGame = useCallback(async ({ silent = false } = {}) => {
    try {
      if (!silent) setLoading(true);
      const next = await getChessGame(gameId);
      setGame(next);
      if (!initializedFlipRef.current && next?.myColor) {
        initializedFlipRef.current = true;
        setFlipped(next.myColor === 'b');
      }
      if (lastMoveCountRef.current !== null && next?.moveCount > lastMoveCountRef.current && !muted) {
        const last = next.moves?.[next.moves.length - 1];
        if (next.status === 'finished') playChessCue('gameover');
        else if (next.inCheck) playChessCue('check');
        else if (last?.captured) playChessCue('capture');
        else playChessCue('move');
      }
      lastMoveCountRef.current = next?.moveCount ?? 0;
      if (!silent) setError('');
    } catch (err) {
      if (!silent) setError(err.message || 'Could not load chess game.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [gameId, muted]);

  useEffect(() => {
    initializedFlipRef.current = false;
    lastMoveCountRef.current = null;
    setReviewIdx(null);
    setConfirmResign(false);
    loadGame();
  }, [gameId, loadGame]);

  useEffect(() => {
    if (!game) return undefined;
    if (game.status !== 'active' && game.status !== 'invited') return undefined;
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        loadGame({ silent: true });
      }
    }, MATCH_POLL_MS);
    return () => window.clearInterval(id);
  }, [game?.status, gameId, loadGame]);

  const moves = Array.isArray(game?.moves) ? game.moves : [];
  const isReviewing = reviewIdx !== null && reviewIdx < moves.length - 1;
  const displayedFen = useMemo(() => {
    if (!game) return INITIAL_FEN;
    if (reviewIdx === -1) return INITIAL_FEN;
    if (reviewIdx !== null && moves[reviewIdx]?.fenAfter) return moves[reviewIdx].fenAfter;
    return game.fen || INITIAL_FEN;
  }, [game, reviewIdx, moves]);

  const displayedLastMove = useMemo(() => {
    if (!game) return null;
    if (reviewIdx === -1) return null;
    if (reviewIdx !== null && moves[reviewIdx]) {
      return { from: moves[reviewIdx].from, to: moves[reviewIdx].to };
    }
    return game.lastMove ? { from: game.lastMove.from, to: game.lastMove.to } : null;
  }, [game, reviewIdx, moves]);

  const captured = useMemo(() => computeCapturedMaterial(displayedFen), [displayedFen]);
  const pairedRows = useMemo(() => pairMoves(moves), [moves]);

  const handleMove = async ({ from, to, promotion }) => {
    if (!game || busy || isReviewing) return;
    setBusy(true);
    setError('');
    try {
      const next = await submitChessMove(game.id, { from, to, promotion });
      setGame(next);
      setReviewIdx(null);
      lastMoveCountRef.current = next?.moveCount ?? lastMoveCountRef.current;
      notifyChessChanged();
      if (!muted) {
        const last = next.moves?.[next.moves.length - 1];
        if (next.status === 'finished') playChessCue('gameover');
        else if (next.inCheck) playChessCue('check');
        else if (last?.captured) playChessCue('capture');
        else playChessCue('move');
      }
    } catch (err) {
      setError(err.message || 'Move failed.');
      await loadGame({ silent: true });
    } finally {
      setBusy(false);
    }
  };

  const handleRespond = async (action) => {
    if (!game || busy) return;
    setBusy(true);
    setError('');
    try {
      const next = await respondChessInvite(game.id, action);
      setGame(next);
      notifyChessChanged();
      if (action !== 'accept') {
        onBack();
      }
    } catch (err) {
      setError(err.message || 'Failed to update invite.');
    } finally {
      setBusy(false);
    }
  };

  const handleDraw = async (action) => {
    if (!game || busy) return;
    setBusy(true);
    setError('');
    try {
      const next = await submitChessDraw(game.id, action);
      setGame(next);
      notifyChessChanged();
      if (action === 'accept' && !muted) playChessCue('gameover');
    } catch (err) {
      setError(err.message || 'Draw action failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleResign = async () => {
    if (!game || busy) return;
    setBusy(true);
    setError('');
    try {
      const next = await resignChessGame(game.id);
      setGame(next);
      setConfirmResign(false);
      notifyChessChanged();
      if (!muted) playChessCue('gameover');
    } catch (err) {
      setError(err.message || 'Could not resign.');
    } finally {
      setBusy(false);
    }
  };

  const handleRematch = async () => {
    if (!game || busy) return;
    setBusy(true);
    setError('');
    try {
      const next = await rematchChessGame(game.id);
      notifyChessChanged();
      if (next?.id) {
        onOpenGame(next.id);
      }
    } catch (err) {
      setError(err.message || 'Could not send rematch invite.');
    } finally {
      setBusy(false);
    }
  };

  if (loading && !game) {
    return <p className="text-sm text-cl-muted py-8 text-center">Loading chess game…</p>;
  }

  if (!game) {
    return (
      <div className="cl-card p-6 text-center space-y-3">
        <p className="text-sm text-rose-300">{error || 'Chess game not found.'}</p>
        <button
          type="button"
          onClick={onBack}
          className="px-4 py-2 rounded-lg border border-cl-border text-sm text-cl-fg hover:bg-cl-surface-hover"
        >
          ← All chess games
        </button>
      </div>
    );
  }

  const orientation = flipped ? 'b' : 'w';
  const topColor = orientation === 'w' ? 'b' : 'w';
  const bottomColor = orientation;
  const playerInfo = (c) => (
    c === 'w'
      ? {
          name: game.whiteName,
          uid: game.whiteUid,
          color: 'w',
          capturedTypes: captured.whiteCaptured,
          capturedColor: 'b',
          adv: captured.whiteAdv,
          isTurn: game.status === 'active' && game.turn === 'w',
          isMe: game.whiteUid === currentUserUid,
          accuracy: game.accuracy?.w || null,
        }
      : {
          name: game.blackName,
          uid: game.blackUid,
          color: 'b',
          capturedTypes: captured.blackCaptured,
          capturedColor: 'w',
          adv: captured.blackAdv,
          isTurn: game.status === 'active' && game.turn === 'b',
          isMe: game.blackUid === currentUserUid,
          accuracy: game.accuracy?.b || null,
        }
  );
  const topPlayer = playerInfo(topColor);
  const bottomPlayer = playerInfo(bottomColor);
  const inCheckColor = !isReviewing && game.inCheck ? game.turn : null;
  const canMoveNow = game.status === 'active' && game.isMyTurn && !isReviewing && !busy;
  const won = game.status === 'finished' && game.winnerUid === currentUserUid;
  const draw = game.status === 'finished' && !game.winnerUid;

  const stepReview = (delta) => {
    if (!moves.length) return;
    if (delta === 'start') {
      setReviewIdx(-1);
      return;
    }
    if (delta === 'live') {
      setReviewIdx(null);
      return;
    }
    const cur = reviewIdx === null ? moves.length - 1 : reviewIdx;
    const next = Math.max(-1, Math.min(moves.length - 1, cur + delta));
    setReviewIdx(next === moves.length - 1 ? null : next);
  };

  return (
    <div className="space-y-4">
      {/* Top toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="text-sm font-medium text-cl-muted hover:text-cl-fg transition-colors"
        >
          ← All chess games
        </button>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setFlipped((v) => !v)}
            className="px-2.5 py-1.5 rounded-lg border border-cl-border bg-cl-surface hover:bg-cl-surface-hover text-xs font-medium text-cl-fg"
          >
            Flip board
          </button>
          <button
            type="button"
            onClick={() => setMuted((v) => !v)}
            className="px-2.5 py-1.5 rounded-lg border border-cl-border bg-cl-surface hover:bg-cl-surface-hover text-xs font-medium text-cl-fg"
          >
            {muted ? 'Muted' : 'Sound'}
          </button>
          <button
            type="button"
            onClick={() => loadGame({ silent: true })}
            className="px-2.5 py-1.5 rounded-lg border border-cl-border bg-cl-surface hover:bg-cl-surface-hover text-xs font-medium text-cl-fg"
          >
            Refresh
          </button>
        </div>
      </div>

      {error ? (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-sm text-rose-300">
          {error}
        </div>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,520px)_minmax(260px,1fr)] gap-5 items-start">
        {/* Left: Board + Player bars */}
        <div className="space-y-2 w-full max-w-[520px] mx-auto lg:mx-0">
          <PlayerBar
            name={topPlayer.name}
            color={topPlayer.color}
            isTurn={topPlayer.isTurn}
            capturedTypes={topPlayer.capturedTypes}
            capturedColor={topPlayer.capturedColor}
            advantage={topPlayer.adv}
            isMe={topPlayer.isMe}
            accuracy={topPlayer.accuracy}
          />

          <ChessBoard
            fen={displayedFen}
            orientation={orientation}
            interactive={canMoveNow}
            disabled={busy || isReviewing}
            lastMove={displayedLastMove}
            inCheckColor={inCheckColor}
            onMove={handleMove}
          />

          <PlayerBar
            name={bottomPlayer.name}
            color={bottomPlayer.color}
            isTurn={bottomPlayer.isTurn}
            capturedTypes={bottomPlayer.capturedTypes}
            capturedColor={bottomPlayer.capturedColor}
            advantage={bottomPlayer.adv}
            isMe={bottomPlayer.isMe}
            accuracy={bottomPlayer.accuracy}
          />
        </div>

        {/* Right: Status, Move History, Controls */}
        <div className="space-y-4">
          {/* Status Card */}
          <div className="cl-card p-4 space-y-3">
            {game.status === 'invited' && game.isIncomingInvite && (
              <>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-amber-400">
                    Challenge received
                  </p>
                  <p className="text-sm font-semibold text-cl-fg mt-1">
                    {game.inviterName} invited you to play ({game.myColor === 'w' ? 'you play White' : 'you play Black'})
                  </p>
                  {game.note ? (
                    <p className="text-xs text-cl-muted mt-1 italic">&ldquo;{game.note}&rdquo;</p>
                  ) : null}
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleRespond('accept')}
                    className="flex-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 px-4 py-2 text-sm font-semibold text-white"
                  >
                    Accept
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleRespond('decline')}
                    className="rounded-lg border border-cl-border bg-cl-surface hover:bg-cl-surface-hover disabled:opacity-50 px-4 py-2 text-sm font-medium text-cl-muted"
                  >
                    Decline
                  </button>
                </div>
              </>
            )}

            {game.status === 'invited' && game.isOutgoingInvite && (
              <>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-amber-300">
                    Invite pending
                  </p>
                  <p className="text-sm text-cl-fg mt-1">
                    Waiting for <strong>{game.inviteeName}</strong> to accept.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleRespond('cancel')}
                  className="rounded-lg border border-rose-500/35 px-3 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/10 disabled:opacity-50"
                >
                  Cancel invite
                </button>
              </>
            )}

            {game.status === 'active' && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p
                    className={`text-sm font-semibold ${
                      game.isMyTurn ? 'text-emerald-400' : 'text-cl-fg'
                    }`}
                  >
                    {game.isMyTurn
                      ? 'Your turn to move'
                      : `Waiting for ${game.opponentName}`}
                  </p>
                  {game.inCheck && (
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-rose-500/20 text-rose-300 border border-rose-500/40">
                      Check!
                    </span>
                  )}
                </div>
                <p className="text-xs text-cl-muted">
                  {game.isMyTurn
                    ? 'Tap or drag one of your pieces to make your move.'
                    : `${game.lastMove ? `You played ${game.lastMove.san} · ` : ''}We’ll update automatically when they move.`}
                </p>

                {game.drawOfferBy && game.drawOfferBy !== currentUserUid && (
                  <div className="rounded-xl border border-amber-400/40 bg-amber-500/10 p-3 space-y-2">
                    <p className="text-xs font-semibold text-amber-200">
                      {game.opponentName} offered a draw.
                    </p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleDraw('accept')}
                        className="rounded-lg bg-amber-500 hover:bg-amber-400 px-3 py-1.5 text-xs font-semibold text-slate-900"
                      >
                        Accept draw
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleDraw('decline')}
                        className="rounded-lg border border-cl-border px-3 py-1.5 text-xs font-medium text-cl-muted hover:text-cl-fg"
                      >
                        Decline
                      </button>
                    </div>
                  </div>
                )}

                {game.drawOfferBy === currentUserUid && (
                  <div className="rounded-xl border border-cl-border bg-cl-surface px-3 py-2 flex items-center justify-between gap-2 text-xs">
                    <span className="text-cl-muted">Draw offer sent.</span>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleDraw('decline')}
                      className="text-cl-fg hover:underline"
                    >
                      Withdraw
                    </button>
                  </div>
                )}
              </div>
            )}

            {game.status === 'finished' && (
              <div className="space-y-3">
                <div>
                  <p
                    className={`text-lg font-bold ${
                      draw ? 'text-cl-fg' : won ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {draw ? 'Draw' : won ? 'You won!' : `${game.opponentName} won`}
                  </p>
                  <p className="text-xs text-cl-muted mt-0.5">
                    {formatResultReason(game.resultReason)} · {game.result || '—'}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleRematch}
                  className="w-full rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 px-4 py-2 text-sm font-semibold text-white"
                >
                  Send rematch (swap colours)
                </button>
              </div>
            )}

            {(game.status === 'declined' || game.status === 'cancelled') && (
              <p className="text-sm text-cl-muted">
                This invite was {game.status}.
              </p>
            )}
          </div>

          {/* Accuracy Score Card */}
          {moves.length > 0 && <AccuracyScoreCard game={game} />}

          {/* Move History Card */}
          <div className="cl-card overflow-hidden">
            <div className="px-4 py-2.5 border-b border-cl-border flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-cl-muted">
                Move history ({moves.length})
              </h3>
              {moves.length > 0 && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => stepReview('start')}
                    className="px-1.5 py-0.5 rounded border border-cl-border text-[11px] text-cl-muted hover:text-cl-fg"
                    title="Start position"
                  >
                    ⏮
                  </button>
                  <button
                    type="button"
                    onClick={() => stepReview(-1)}
                    className="px-1.5 py-0.5 rounded border border-cl-border text-[11px] text-cl-muted hover:text-cl-fg"
                    title="Previous move"
                  >
                    ◀
                  </button>
                  <button
                    type="button"
                    onClick={() => stepReview(1)}
                    className="px-1.5 py-0.5 rounded border border-cl-border text-[11px] text-cl-muted hover:text-cl-fg"
                    title="Next move"
                  >
                    ▶
                  </button>
                  <button
                    type="button"
                    onClick={() => stepReview('live')}
                    className="px-1.5 py-0.5 rounded border border-cl-border text-[11px] text-cl-muted hover:text-cl-fg"
                    title="Latest move"
                  >
                    ⏭
                  </button>
                </div>
              )}
            </div>

            {isReviewing && (
              <div className="px-4 py-2 bg-amber-500/15 border-b border-amber-400/30 flex items-center justify-between gap-2 text-xs">
                <span className="text-amber-200">
                  {reviewIdx === -1 ? 'Viewing starting position' : `Viewing move ${reviewIdx + 1}`}
                </span>
                <button
                  type="button"
                  onClick={() => setReviewIdx(null)}
                  className="font-semibold text-amber-300 hover:underline"
                >
                  Return to live
                </button>
              </div>
            )}

            <div className="max-h-60 overflow-auto divide-y divide-cl-border/60">
              {pairedRows.length === 0 ? (
                <p className="px-4 py-5 text-xs text-cl-muted text-center">No moves yet.</p>
              ) : (
                pairedRows.map((row) => {
                  const wMeta = row.white?.eval ? getMoveClassMeta(row.white.eval.classification) : null;
                  const bMeta = row.black?.eval ? getMoveClassMeta(row.black.eval.classification) : null;
                  const showWMarker = wMeta && row.white.eval.classification !== 'good';
                  const showBMarker = bMeta && row.black.eval.classification !== 'good';
                  return (
                    <div
                      key={row.moveNumber}
                      className="grid grid-cols-[2.25rem_1fr_1fr] items-center text-xs font-mono"
                    >
                      <span className="px-2 py-1.5 text-cl-muted text-right">{row.moveNumber}.</span>
                      <button
                        type="button"
                        onClick={() => setReviewIdx(row.whiteIdx === moves.length - 1 ? null : row.whiteIdx)}
                        title={
                          wMeta && typeof row.white?.eval?.accuracy === 'number'
                            ? `${wMeta.label} · ${row.white.eval.accuracy.toFixed(1)}% accuracy`
                            : undefined
                        }
                        className={`px-2 py-1.5 text-left hover:bg-cl-surface-hover transition-colors flex items-center justify-between gap-1 ${
                          (reviewIdx === row.whiteIdx || (reviewIdx === null && row.whiteIdx === moves.length - 1))
                            ? 'bg-cl-accent/20 text-cl-fg font-semibold'
                            : 'text-cl-fg'
                        }`}
                      >
                        <span className="truncate">{row.white?.san || ''}</span>
                        {showWMarker ? (
                          <span className={`text-[10px] leading-none flex-shrink-0 ${wMeta.textClass}`}>
                            {wMeta.symbol}
                          </span>
                        ) : null}
                      </button>
                      {row.black ? (
                        <button
                          type="button"
                          onClick={() => setReviewIdx(row.blackIdx === moves.length - 1 ? null : row.blackIdx)}
                          title={
                            bMeta && typeof row.black?.eval?.accuracy === 'number'
                              ? `${bMeta.label} · ${row.black.eval.accuracy.toFixed(1)}% accuracy`
                              : undefined
                          }
                          className={`px-2 py-1.5 text-left hover:bg-cl-surface-hover transition-colors flex items-center justify-between gap-1 ${
                            (reviewIdx === row.blackIdx || (reviewIdx === null && row.blackIdx === moves.length - 1))
                              ? 'bg-cl-accent/20 text-cl-fg font-semibold'
                              : 'text-cl-fg'
                          }`}
                        >
                          <span className="truncate">{row.black.san}</span>
                          {showBMarker ? (
                            <span className={`text-[10px] leading-none flex-shrink-0 ${bMeta.textClass}`}>
                              {bMeta.symbol}
                            </span>
                          ) : null}
                        </button>
                      ) : <span />}
                    </div>
                  );
                })
              )}
            </div>

            {(() => {
              const targetIdx = reviewIdx !== null
                ? reviewIdx
                : (game.status === 'finished' && moves.length > 0 ? moves.length - 1 : -1);
              if (targetIdx < 0 || !moves[targetIdx]?.eval) return null;
              const mv = moves[targetIdx];
              const meta = getMoveClassMeta(mv.eval.classification);
              const moveNum = Math.floor(targetIdx / 2) + 1;
              const prefix = mv.color === 'b' ? `${moveNum}...` : `${moveNum}.`;
              const showBest = game.status === 'finished' && mv.eval.bestMoveSan && mv.eval.bestMoveSan !== mv.san;
              return (
                <div className="px-4 py-2 border-t border-cl-border bg-cl-surface/70 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono font-semibold text-cl-fg">{prefix} {mv.san}</span>
                    {meta ? (
                      <span className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold ${meta.badgeClass}`}>
                        {meta.symbol} {meta.label}
                      </span>
                    ) : null}
                    {typeof mv.eval.accuracy === 'number' && (
                      <span className="font-mono text-cl-muted tabular-nums">
                        {Math.round(mv.eval.accuracy)}%
                      </span>
                    )}
                  </div>
                  {showBest && (
                    <span className="text-cl-muted font-mono">
                      Best: <strong className="text-emerald-400 font-semibold">{mv.eval.bestMoveSan}</strong>
                    </span>
                  )}
                </div>
              );
            })()}
          </div>

          {/* Active game controls */}
          {game.status === 'active' && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                disabled={busy || Boolean(game.drawOfferBy)}
                onClick={() => handleDraw('offer')}
                className="px-3 py-1.5 rounded-lg border border-cl-border bg-cl-surface hover:bg-cl-surface-hover disabled:opacity-40 text-xs font-medium text-cl-fg"
              >
                Offer draw
              </button>

              {confirmResign ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleResign}
                    className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white"
                  >
                    Confirm resign
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmResign(false)}
                    className="px-2.5 py-1.5 rounded-lg border border-cl-border text-xs text-cl-muted"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setConfirmResign(true)}
                  className="px-3 py-1.5 rounded-lg border border-rose-500/35 text-xs font-medium text-rose-300 hover:bg-rose-500/10 disabled:opacity-40"
                >
                  Resign
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function ChessPanel({ currentUserUid }) {
  const { gameId } = useParams();
  const navigate = useNavigate();

  if (gameId) {
    return (
      <ChessMatchView
        gameId={gameId}
        currentUserUid={currentUserUid}
        onBack={() => navigate('/dashboard/fun/chess')}
        onOpenGame={(id) => navigate(`/dashboard/fun/chess/${encodeURIComponent(id)}`)}
      />
    );
  }

  return (
    <ChessLobbyView
      currentUserUid={currentUserUid}
      onOpenGame={(id) => navigate(`/dashboard/fun/chess/${encodeURIComponent(id)}`)}
    />
  );
}
