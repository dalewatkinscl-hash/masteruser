/**
 * Client wrapper for the consolidated /api/chess/** Cloud Function.
 */

export const INITIAL_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

const STARTING_COUNTS = { p: 8, n: 2, b: 2, r: 2, q: 1 };
const PIECE_VALUES = { p: 1, n: 3, b: 3, r: 5, q: 9 };
const PIECE_ORDER = ['q', 'r', 'b', 'n', 'p'];

async function chessFetch(path, options = {}) {
  const response = await fetch(`/api/chess${path}`, {
    credentials: 'include',
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {}),
    },
  });
  let payload = {};
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    try {
      payload = (await response.json()) || {};
    } catch {
      payload = {};
    }
  }
  if (!response.ok) {
    const err = new Error(payload.error || `Chess request failed (${response.status}).`);
    err.status = response.status;
    throw err;
  }
  return payload;
}

export async function listChessOpponents() {
  const data = await chessFetch('/opponents');
  return Array.isArray(data.opponents) ? data.opponents : [];
}

export async function listChessGames() {
  return chessFetch('/games');
}

export async function getChessGame(gameId) {
  const data = await chessFetch(`/games/${encodeURIComponent(gameId)}`);
  return data.game;
}

export async function inviteChessOpponent({ opponentUid, colorPreference = 'random', note = '' }) {
  const data = await chessFetch('/invite', {
    method: 'POST',
    body: JSON.stringify({ opponentUid, colorPreference, note }),
  });
  return data.game;
}

export async function respondChessInvite(gameId, action) {
  const data = await chessFetch(`/games/${encodeURIComponent(gameId)}/respond`, {
    method: 'POST',
    body: JSON.stringify({ action }),
  });
  return data.game;
}

export async function submitChessMove(gameId, { from, to, promotion = null }) {
  const data = await chessFetch(`/games/${encodeURIComponent(gameId)}/move`, {
    method: 'POST',
    body: JSON.stringify({ from, to, ...(promotion ? { promotion } : {}) }),
  });
  return data.game;
}

export async function submitChessDraw(gameId, action) {
  const data = await chessFetch(`/games/${encodeURIComponent(gameId)}/draw`, {
    method: 'POST',
    body: JSON.stringify({ action }),
  });
  return data.game;
}

export async function resignChessGame(gameId) {
  const data = await chessFetch(`/games/${encodeURIComponent(gameId)}/resign`, {
    method: 'POST',
  });
  return data.game;
}

export async function rematchChessGame(gameId) {
  const data = await chessFetch(`/games/${encodeURIComponent(gameId)}/rematch`, {
    method: 'POST',
  });
  return data.game;
}

export function formatResultReason(reason) {
  switch (reason) {
    case 'checkmate': return 'Checkmate';
    case 'resignation': return 'Resignation';
    case 'stalemate': return 'Stalemate';
    case 'agreement': return 'Draw by agreement';
    case 'threefold_repetition': return 'Threefold repetition';
    case 'insufficient_material': return 'Insufficient material';
    case 'fifty_move_rule': return '50-move rule';
    default: return reason ? String(reason).replace(/_/g, ' ') : 'Game over';
  }
}

export function formatRelativeTime(iso) {
  if (!iso) return '';
  const ms = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(ms) || ms < 0) return 'just now';
  const s = Math.floor(ms / 1000);
  if (s < 45) return 'just now';
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 14) return `${d}d ago`;
  try {
    return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  } catch {
    return '';
  }
}

export function getAccuracyTier(score) {
  if (typeof score !== 'number' || !Number.isFinite(score)) {
    return {
      label: '—',
      badgeClass: 'bg-cl-surface text-cl-muted border-cl-border',
      barClass: 'bg-cl-border',
      textClass: 'text-cl-muted',
    };
  }
  if (score >= 85) {
    return {
      label: 'Strong',
      badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
      barClass: 'bg-emerald-400',
      textClass: 'text-emerald-400',
    };
  }
  if (score >= 70) {
    return {
      label: 'Solid',
      badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-500/35',
      barClass: 'bg-sky-400',
      textClass: 'text-sky-400',
    };
  }
  if (score >= 55) {
    return {
      label: 'Mixed',
      badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
      barClass: 'bg-amber-400',
      textClass: 'text-amber-400',
    };
  }
  return {
    label: 'Shaky',
    badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-500/35',
    barClass: 'bg-rose-400',
    textClass: 'text-rose-400',
  };
}

export function getMoveClassMeta(classification) {
  switch (classification) {
    case 'best':
      return {
        symbol: '★',
        label: 'Best',
        textClass: 'text-emerald-400',
        badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
      };
    case 'good':
      return {
        symbol: '✓',
        label: 'Good',
        textClass: 'text-sky-400',
        badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-500/35',
      };
    case 'inaccuracy':
      return {
        symbol: '?!',
        label: 'Inaccuracy',
        textClass: 'text-amber-400',
        badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
      };
    case 'mistake':
      return {
        symbol: '?',
        label: 'Mistake',
        textClass: 'text-orange-400',
        badgeClass: 'bg-orange-500/15 text-orange-300 border-orange-500/35',
      };
    case 'blunder':
      return {
        symbol: '??',
        label: 'Blunder',
        textClass: 'text-rose-400',
        badgeClass: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
      };
    default:
      return null;
  }
}

export function computeCapturedMaterial(fen = INITIAL_FEN) {
  const placement = String(fen || INITIAL_FEN).split(' ')[0] || '';
  const onBoard = {
    w: { p: 0, n: 0, b: 0, r: 0, q: 0 },
    b: { p: 0, n: 0, b: 0, r: 0, q: 0 },
  };
  let whitePts = 0;
  let blackPts = 0;

  for (let i = 0; i < placement.length; i += 1) {
    const ch = placement[i];
    if (ch === '/' || (ch >= '1' && ch <= '8')) continue;
    const isWhite = ch === ch.toUpperCase();
    const type = ch.toLowerCase();
    if (!PIECE_VALUES[type]) continue;
    if (isWhite) {
      onBoard.w[type] += 1;
      whitePts += PIECE_VALUES[type];
    } else {
      onBoard.b[type] += 1;
      blackPts += PIECE_VALUES[type];
    }
  }

  const whiteCaptured = []; // black pieces captured by white
  const blackCaptured = []; // white pieces captured by black
  for (const type of PIECE_ORDER) {
    const missingBlack = Math.max(0, STARTING_COUNTS[type] - onBoard.b[type]);
    for (let i = 0; i < missingBlack; i += 1) whiteCaptured.push(type);
    const missingWhite = Math.max(0, STARTING_COUNTS[type] - onBoard.w[type]);
    for (let i = 0; i < missingWhite; i += 1) blackCaptured.push(type);
  }

  const diff = whitePts - blackPts;
  return {
    whiteCaptured,
    blackCaptured,
    whiteAdv: diff > 0 ? diff : 0,
    blackAdv: diff < 0 ? -diff : 0,
  };
}
