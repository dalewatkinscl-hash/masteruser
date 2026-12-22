'use strict';

/**
 * Turn-based correspondence Chess API (server-authoritative via chess.js).
 *
 * Mounted as a single consolidated Cloud Function (`exports.chessApi`) under `/api/chess/**`.
 * Collection: `chess_games` (single-field `participants array-contains uid` queries; no composite indexes).
 */

const { Chess } = require('chess.js');
const { evaluatePlayedMove, computeGameAccuracy } = require('./chessEngine');

const COLLECTION = 'chess_games';
const INITIAL_FEN = new Chess().fen();
const MAX_OPEN_GAMES_PER_USER = 15;
const MAX_NOTE_LEN = 140;
const DECLINED_RETENTION_MS = 7 * 24 * 60 * 60 * 1000;

function makeHttpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function toIsoString(val) {
  if (!val) return null;
  if (typeof val.toDate === 'function') {
    const d = val.toDate();
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }
  if (val instanceof Date) {
    return Number.isNaN(val.getTime()) ? null : val.toISOString();
  }
  if (typeof val === 'string') return val;
  if (typeof val === 'number' && Number.isFinite(val)) {
    return new Date(val).toISOString();
  }
  return null;
}

function displayName(profile = {}) {
  const name = String(profile.fullName || '').trim();
  if (name) return name;
  return String(profile.email || 'Colleague').trim() || 'Colleague';
}

function sanitizeNote(raw) {
  return String(raw || '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_NOTE_LEN);
}

function buildChessFromMoves(moves = [], fallbackFen = INITIAL_FEN) {
  const list = Array.isArray(moves) ? moves : [];
  if (list.length === 0) {
    try {
      return new Chess(fallbackFen || INITIAL_FEN);
    } catch {
      return new Chess();
    }
  }
  const chess = new Chess();
  for (let i = 0; i < list.length; i += 1) {
    const m = list[i];
    if (!m || !m.from || !m.to) {
      throw makeHttpError(500, `Corrupt move history at ply ${i + 1}.`);
    }
    const spec = {
      from: String(m.from).toLowerCase(),
      to: String(m.to).toLowerCase(),
      ...(m.promotion ? { promotion: String(m.promotion).toLowerCase() } : {}),
    };
    try {
      chess.move(spec);
    } catch {
      throw makeHttpError(500, `Failed to replay move history at ply ${i + 1}.`);
    }
  }
  return chess;
}

function evaluateChessOutcome(chess, { whiteUid, blackUid }) {
  if (chess.isCheckmate()) {
    const loserColor = chess.turn();
    const winnerColor = loserColor === 'w' ? 'b' : 'w';
    return {
      finished: true,
      result: winnerColor === 'w' ? '1-0' : '0-1',
      resultReason: 'checkmate',
      winnerUid: winnerColor === 'w' ? whiteUid : blackUid,
    };
  }
  if (chess.isStalemate()) {
    return {
      finished: true,
      result: '1/2-1/2',
      resultReason: 'stalemate',
      winnerUid: null,
    };
  }
  if (chess.isThreefoldRepetition()) {
    return {
      finished: true,
      result: '1/2-1/2',
      resultReason: 'threefold_repetition',
      winnerUid: null,
    };
  }
  if (chess.isInsufficientMaterial()) {
    return {
      finished: true,
      result: '1/2-1/2',
      resultReason: 'insufficient_material',
      winnerUid: null,
    };
  }
  if (chess.isDraw()) {
    return {
      finished: true,
      result: '1/2-1/2',
      resultReason: 'fifty_move_rule',
      winnerUid: null,
    };
  }
  return { finished: false };
}

function assignColors(inviter, invitee, colorPreference = 'random', randomFn = Math.random) {
  const pref = String(colorPreference || 'random').toLowerCase();
  let inviterIsWhite;
  if (pref === 'white') inviterIsWhite = true;
  else if (pref === 'black') inviterIsWhite = false;
  else inviterIsWhite = randomFn() < 0.5;

  const white = inviterIsWhite ? inviter : invitee;
  const black = inviterIsWhite ? invitee : inviter;
  return {
    whiteUid: white.uid,
    whiteName: displayName(white),
    blackUid: black.uid,
    blackName: displayName(black),
  };
}

function applyChessMove(gameData, uid, { from, to, promotion } = {}, nowIso = new Date().toISOString()) {
  if (!gameData || gameData.status !== 'active') {
    throw makeHttpError(400, 'This game is not currently active.');
  }
  if (uid !== gameData.whiteUid && uid !== gameData.blackUid) {
    throw makeHttpError(403, 'You are not a player in this game.');
  }
  const expectedColor = gameData.turn === 'b' ? 'b' : 'w';
  const expectedUid = expectedColor === 'w' ? gameData.whiteUid : gameData.blackUid;
  if (uid !== expectedUid || gameData.turnUid !== uid) {
    throw makeHttpError(400, 'It is not your turn.');
  }

  const fromSq = String(from || '').trim().toLowerCase();
  const toSq = String(to || '').trim().toLowerCase();
  if (!/^[a-h][1-8]$/.test(fromSq) || !/^[a-h][1-8]$/.test(toSq)) {
    throw makeHttpError(400, 'Invalid square coordinates.');
  }
  const promoRaw = promotion ? String(promotion).trim().toLowerCase() : '';
  if (promoRaw && !['q', 'r', 'b', 'n'].includes(promoRaw)) {
    throw makeHttpError(400, 'Invalid promotion piece.');
  }

  const chess = buildChessFromMoves(gameData.moves, gameData.fen);
  if (chess.turn() !== expectedColor) {
    throw makeHttpError(409, 'Board state is out of sync with turn order.');
  }

  const moveSpec = {
    from: fromSq,
    to: toSq,
    ...(promoRaw ? { promotion: promoRaw } : {}),
  };

  let move;
  try {
    move = chess.move(moveSpec);
  } catch {
    throw makeHttpError(400, 'Illegal move.');
  }
  if (!move) {
    throw makeHttpError(400, 'Illegal move.');
  }

  const prevMoves = Array.isArray(gameData.moves) ? gameData.moves : [];
  const moveRecord = {
    ply: prevMoves.length + 1,
    san: move.san,
    uci: `${move.from}${move.to}${move.promotion || ''}`,
    from: move.from,
    to: move.to,
    color: move.color,
    piece: move.piece,
    captured: move.captured || null,
    promotion: move.promotion || null,
    fenAfter: chess.fen(),
    byUid: uid,
    at: nowIso,
  };
  const nextMoves = [...prevMoves, moveRecord];
  const lastMove = {
    from: move.from,
    to: move.to,
    san: move.san,
    color: move.color,
    at: nowIso,
  };
  const inCheck = chess.inCheck();
  const outcome = evaluateChessOutcome(chess, {
    whiteUid: gameData.whiteUid,
    blackUid: gameData.blackUid,
  });

  if (outcome.finished) {
    return {
      fen: chess.fen(),
      turn: chess.turn(),
      turnUid: null,
      moves: nextMoves,
      lastMove,
      inCheck,
      drawOfferBy: null,
      status: 'finished',
      result: outcome.result,
      resultReason: outcome.resultReason,
      winnerUid: outcome.winnerUid,
      lastMoveAt: nowIso,
      finishedAt: nowIso,
    };
  }

  const nextTurn = chess.turn();
  return {
    fen: chess.fen(),
    turn: nextTurn,
    turnUid: nextTurn === 'w' ? gameData.whiteUid : gameData.blackUid,
    moves: nextMoves,
    lastMove,
    inCheck,
    drawOfferBy: null,
    status: 'active',
    result: null,
    resultReason: null,
    winnerUid: null,
    lastMoveAt: nowIso,
    finishedAt: null,
  };
}

function stripSpoilersFromMove(move, revealBestMove) {
  if (!move || !move.eval || revealBestMove) return move;
  return {
    ...move,
    eval: {
      accuracy: move.eval.accuracy,
      cpLoss: move.eval.cpLoss,
      evalBeforeCp: move.eval.evalBeforeCp,
      evalAfterCp: move.eval.evalAfterCp,
      classification: move.eval.classification,
      depth: move.eval.depth,
    },
  };
}

function serializeChessGame(rawDoc, viewerUid = null, { includeMoves = true } = {}) {
  const data = rawDoc && typeof rawDoc.data === 'function'
    ? { id: rawDoc.id, ...rawDoc.data() }
    : { ...(rawDoc || {}) };

  const moves = Array.isArray(data.moves) ? data.moves : [];
  const status = data.status || 'invited';
  const accuracy = (data.accuracy && data.accuracy.w && data.accuracy.b)
    ? data.accuracy
    : computeGameAccuracy(moves);
  const myColor = viewerUid
    ? (viewerUid === data.whiteUid ? 'w' : (viewerUid === data.blackUid ? 'b' : null))
    : null;
  const opponentUid = myColor === 'w'
    ? data.blackUid
    : (myColor === 'b' ? data.whiteUid : null);
  const opponentName = myColor === 'w'
    ? (data.blackName || 'Colleague')
    : (myColor === 'b' ? (data.whiteName || 'Colleague') : null);

  const out = {
    id: data.id || null,
    status,
    participants: Array.isArray(data.participants) ? data.participants : [],
    inviterUid: data.inviterUid || null,
    inviterName: data.inviterName || 'Colleague',
    inviteeUid: data.inviteeUid || null,
    inviteeName: data.inviteeName || 'Colleague',
    colorPreference: data.colorPreference || 'random',
    note: data.note || '',
    whiteUid: data.whiteUid || null,
    whiteName: data.whiteName || 'White',
    blackUid: data.blackUid || null,
    blackName: data.blackName || 'Black',
    fen: data.fen || INITIAL_FEN,
    turn: data.turn === 'b' ? 'b' : 'w',
    turnUid: data.turnUid || null,
    inCheck: Boolean(data.inCheck),
    lastMove: data.lastMove || null,
    drawOfferBy: data.drawOfferBy || null,
    result: data.result || null,
    resultReason: data.resultReason || null,
    winnerUid: data.winnerUid || null,
    moveCount: moves.length,
    rematchOfGameId: data.rematchOfGameId || null,
    createdAt: toIsoString(data.createdAt),
    acceptedAt: toIsoString(data.acceptedAt),
    lastMoveAt: toIsoString(data.lastMoveAt),
    finishedAt: toIsoString(data.finishedAt),
    updatedAt: toIsoString(data.updatedAt) || toIsoString(data.createdAt),
    myColor,
    opponentUid,
    opponentName,
    isMyTurn: Boolean(viewerUid && status === 'active' && data.turnUid === viewerUid),
    isIncomingInvite: Boolean(viewerUid && status === 'invited' && data.inviteeUid === viewerUid),
    isOutgoingInvite: Boolean(viewerUid && status === 'invited' && data.inviterUid === viewerUid),
    accuracy,
  };

  if (includeMoves) {
    const revealBestMove = status === 'finished';
    out.moves = moves.map((m) => stripSpoilersFromMove(m, revealBestMove));
  }
  return out;
}

function gameSortPriority(game) {
  if (game.isIncomingInvite) return 0;
  if (game.isMyTurn) return 1;
  if (game.status === 'active') return 2;
  if (game.isOutgoingInvite) return 3;
  if (game.status === 'finished') return 4;
  return 5;
}

function createChessApi({ admin, db, onRequest, withCors, getVerifiedSessionUser }) {
  const FieldValue = admin.firestore.FieldValue;

  async function loadUserByUid(uid) {
    if (!uid) return null;
    const snap = await db.collection('users').doc(uid).get();
    if (!snap.exists) return null;
    return { uid: snap.id, ...snap.data() };
  }

  async function createInviteBetween(inviterProfile, inviteeProfile, { colorPreference = 'random', note = '', rematchOfGameId = null } = {}) {
    const inviterUid = inviterProfile.uid;
    const inviteeUid = inviteeProfile.uid;

    const existingSnap = await db.collection(COLLECTION)
      .where('participants', 'array-contains', inviterUid)
      .limit(120)
      .get();

    let openCount = 0;
    for (const doc of existingSnap.docs) {
      const d = doc.data() || {};
      if (d.status === 'invited' || d.status === 'active') {
        openCount += 1;
      }
      if (
        d.status === 'invited'
        && Array.isArray(d.participants)
        && d.participants.includes(inviteeUid)
      ) {
        throw makeHttpError(409, 'There is already a pending invite between you and this colleague.');
      }
    }

    if (openCount >= MAX_OPEN_GAMES_PER_USER) {
      throw makeHttpError(400, `You already have ${MAX_OPEN_GAMES_PER_USER} open chess games or invites.`);
    }

    const colors = assignColors(inviterProfile, inviteeProfile, colorPreference);
    const ref = db.collection(COLLECTION).doc();
    const pref = ['white', 'black', 'random'].includes(String(colorPreference).toLowerCase())
      ? String(colorPreference).toLowerCase()
      : 'random';

    const docPayload = {
      status: 'invited',
      participants: [inviterUid, inviteeUid],
      inviterUid,
      inviterName: displayName(inviterProfile),
      inviteeUid,
      inviteeName: displayName(inviteeProfile),
      colorPreference: pref,
      note: sanitizeNote(note),
      whiteUid: colors.whiteUid,
      whiteName: colors.whiteName,
      blackUid: colors.blackUid,
      blackName: colors.blackName,
      fen: INITIAL_FEN,
      turn: 'w',
      turnUid: null,
      moves: [],
      lastMove: null,
      inCheck: false,
      drawOfferBy: null,
      result: null,
      resultReason: null,
      winnerUid: null,
      rematchOfGameId: rematchOfGameId || null,
      accuracy: computeGameAccuracy([]),
      createdAt: FieldValue.serverTimestamp(),
      acceptedAt: null,
      lastMoveAt: null,
      finishedAt: null,
      updatedAt: FieldValue.serverTimestamp(),
    };

    await ref.set(docPayload);
    const snap = await ref.get();
    return serializeChessGame(snap, inviterUid, { includeMoves: true });
  }

  const chessApi = onRequest(
    { region: 'europe-west2', memory: '512MiB', timeoutSeconds: 30 },
    withCors(async (req, res) => {
      const session = await getVerifiedSessionUser(req);
      if (!session) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }

      const uid = session.profile.uid;
      const method = String(req.method || 'GET').toUpperCase();
      const rawPath = String(req.path || '/');
      const subPath = rawPath
        .replace(/^\/api\/chess/i, '')
        .replace(/^\/chess/i, '')
        .replace(/\/+$/, '') || '/';

      try {
        // GET /opponents → searchable active colleague list for any employee
        if (method === 'GET' && subPath === '/opponents') {
          const snap = await db.collection('users').get();
          const opponents = snap.docs
            .map((doc) => {
              const data = doc.data() || {};
              if (data.isActive === false) return null;
              if (doc.id === uid) return null;
              const fullName = String(data.fullName || '').trim();
              if (!fullName) return null;
              return {
                uid: doc.id,
                fullName,
                department: data.employeeProfile?.department || data.department || '',
                jobRole: data.employeeProfile?.jobRole || data.jobRole || '',
              };
            })
            .filter(Boolean)
            .sort((a, b) => a.fullName.localeCompare(b.fullName, 'en-GB'));

          res.status(200).json({ opponents });
          return;
        }

        // GET /games → viewer's games, counts, and W/D/L record
        if (method === 'GET' && subPath === '/games') {
          const snap = await db.collection(COLLECTION)
            .where('participants', 'array-contains', uid)
            .limit(120)
            .get();

          const nowMs = Date.now();
          let incomingInvites = 0;
          let outgoingInvites = 0;
          let yourTurn = 0;
          let waitingForOpponent = 0;
          let active = 0;
          let finished = 0;
          let wins = 0;
          let losses = 0;
          let draws = 0;

          const games = snap.docs
            .map((doc) => serializeChessGame(doc, uid, { includeMoves: false }))
            .filter((g) => {
              if (g.status === 'declined' || g.status === 'cancelled') {
                const updatedMs = g.updatedAt ? Date.parse(g.updatedAt) : 0;
                return updatedMs > 0 && (nowMs - updatedMs) < DECLINED_RETENTION_MS;
              }
              return true;
            })
            .map((g) => {
              if (g.isIncomingInvite) incomingInvites += 1;
              if (g.isOutgoingInvite) outgoingInvites += 1;
              if (g.status === 'active') {
                active += 1;
                if (g.isMyTurn) yourTurn += 1;
                else waitingForOpponent += 1;
              }
              if (g.status === 'finished') {
                finished += 1;
                if (!g.winnerUid) draws += 1;
                else if (g.winnerUid === uid) wins += 1;
                else losses += 1;
              }
              return g;
            })
            .sort((a, b) => {
              const pDiff = gameSortPriority(a) - gameSortPriority(b);
              if (pDiff !== 0) return pDiff;
              return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
            });

          res.status(200).json({
            games,
            counts: {
              incomingInvites,
              outgoingInvites,
              yourTurn,
              waitingForOpponent,
              active,
              finished,
              actionNeeded: incomingInvites + yourTurn,
            },
            stats: {
              wins,
              losses,
              draws,
              totalFinished: finished,
            },
          });
          return;
        }

        // POST /invite → send a turn-based chess challenge
        if (method === 'POST' && subPath === '/invite') {
          const opponentUid = String(req.body?.opponentUid || '').trim();
          const colorPreference = req.body?.colorPreference || 'random';
          const note = req.body?.note || '';

          if (!opponentUid) {
            throw makeHttpError(400, 'Please choose a colleague to invite.');
          }
          if (opponentUid === uid) {
            throw makeHttpError(400, 'You cannot invite yourself to a game.');
          }
          const opponent = await loadUserByUid(opponentUid);
          if (!opponent || opponent.isActive === false) {
            throw makeHttpError(404, 'Selected colleague could not be found or is inactive.');
          }

          const game = await createInviteBetween(session.profile, opponent, {
            colorPreference,
            note,
          });
          res.status(200).json({ game });
          return;
        }

        // GET /games/:id
        const gameMatch = subPath.match(/^\/games\/([^/]+)$/);
        if (method === 'GET' && gameMatch) {
          const gameId = decodeURIComponent(gameMatch[1]);
          const ref = db.collection(COLLECTION).doc(gameId);
          const snap = await ref.get();
          if (!snap.exists) {
            throw makeHttpError(404, 'Chess game not found.');
          }
          const data = { id: snap.id, ...snap.data() };
          if (!Array.isArray(data.participants) || !data.participants.includes(uid)) {
            throw makeHttpError(403, 'You are not a player in this game.');
          }

          // Lazy backfill for pre-feature games whose moves lack `eval` (capped at 24 plies per call)
          const moves = Array.isArray(data.moves) ? data.moves : [];
          const missing = [];
          for (let i = 0; i < moves.length && missing.length < 24; i += 1) {
            const m = moves[i];
            if (!m || m.eval || !m.uci || !m.fenAfter) continue;
            const fenBefore = i === 0 ? INITIAL_FEN : (moves[i - 1]?.fenAfter || INITIAL_FEN);
            missing.push({ idx: i, ply: m.ply || i + 1, uci: m.uci, fenBefore, fenAfter: m.fenAfter });
          }

          let finalDoc = data;
          if (missing.length > 0) {
            const evalByKey = new Map();
            for (const item of missing) {
              try {
                const ev = evaluatePlayedMove({
                  fenBefore: item.fenBefore,
                  playedUci: item.uci,
                  fenAfter: item.fenAfter,
                  ply: item.ply,
                  timeBudgetMs: 45,
                });
                evalByKey.set(`${item.ply}:${item.uci}`, ev);
              } catch (err) {
                console.warn('chess backfill eval skipped:', gameId, item.ply, err?.message || err);
              }
            }
            if (evalByKey.size > 0) {
              try {
                finalDoc = await db.runTransaction(async (tx) => {
                  const freshSnap = await tx.get(ref);
                  if (!freshSnap.exists) return data;
                  const fresh = { id: freshSnap.id, ...freshSnap.data() };
                  const freshMoves = Array.isArray(fresh.moves) ? fresh.moves : [];
                  let changed = false;
                  const patchedMoves = freshMoves.map((m, i) => {
                    if (!m || m.eval) return m;
                    const key = `${m.ply || i + 1}:${m.uci}`;
                    if (evalByKey.has(key)) {
                      changed = true;
                      return { ...m, eval: evalByKey.get(key) };
                    }
                    return m;
                  });
                  if (!changed) return fresh;
                  const accuracy = computeGameAccuracy(patchedMoves);
                  tx.update(ref, { moves: patchedMoves, accuracy });
                  return { ...fresh, moves: patchedMoves, accuracy };
                });
              } catch (err) {
                console.warn('chess backfill merge failed:', gameId, err?.message || err);
              }
            }
          }

          res.status(200).json({
            game: serializeChessGame(finalDoc, uid, { includeMoves: true }),
          });
          return;
        }

        // POST /games/:id/respond { action: accept | decline | cancel }
        const respondMatch = subPath.match(/^\/games\/([^/]+)\/respond$/);
        if (method === 'POST' && respondMatch) {
          const gameId = decodeURIComponent(respondMatch[1]);
          const action = String(req.body?.action || '').trim().toLowerCase();
          if (!['accept', 'decline', 'cancel'].includes(action)) {
            throw makeHttpError(400, 'Invalid invite action.');
          }
          const ref = db.collection(COLLECTION).doc(gameId);
          const nowIso = new Date().toISOString();

          const updated = await db.runTransaction(async (tx) => {
            const snap = await tx.get(ref);
            if (!snap.exists) throw makeHttpError(404, 'Chess game not found.');
            const d = { id: snap.id, ...snap.data() };
            if (!Array.isArray(d.participants) || !d.participants.includes(uid)) {
              throw makeHttpError(403, 'You are not a player in this game.');
            }
            if (d.status !== 'invited') {
              throw makeHttpError(400, 'This invite is no longer pending.');
            }

            if (action === 'accept') {
              if (d.inviteeUid !== uid) {
                throw makeHttpError(403, 'Only the invited colleague can accept.');
              }
              const patch = {
                status: 'active',
                turn: 'w',
                turnUid: d.whiteUid,
                acceptedAt: nowIso,
                lastMoveAt: nowIso,
                updatedAt: FieldValue.serverTimestamp(),
              };
              tx.update(ref, patch);
              return { ...d, ...patch, updatedAt: nowIso };
            }

            if (action === 'decline') {
              if (d.inviteeUid !== uid) {
                throw makeHttpError(403, 'Only the invited colleague can decline.');
              }
              const patch = {
                status: 'declined',
                updatedAt: FieldValue.serverTimestamp(),
              };
              tx.update(ref, patch);
              return { ...d, ...patch, updatedAt: nowIso };
            }

            if (d.inviterUid !== uid) {
              throw makeHttpError(403, 'Only the challenger can cancel this invite.');
            }
            const patch = {
              status: 'cancelled',
              updatedAt: FieldValue.serverTimestamp(),
            };
            tx.update(ref, patch);
            return { ...d, ...patch, updatedAt: nowIso };
          });

          res.status(200).json({ game: serializeChessGame(updated, uid, { includeMoves: true }) });
          return;
        }

        // POST /games/:id/move { from, to, promotion? }
        const moveMatch = subPath.match(/^\/games\/([^/]+)\/move$/);
        if (method === 'POST' && moveMatch) {
          const gameId = decodeURIComponent(moveMatch[1]);
          const ref = db.collection(COLLECTION).doc(gameId);
          const nowIso = new Date().toISOString();

          const { updatedDoc, fenBefore, moveRecord } = await db.runTransaction(async (tx) => {
            const snap = await tx.get(ref);
            if (!snap.exists) throw makeHttpError(404, 'Chess game not found.');
            const d = { id: snap.id, ...snap.data() };
            const prevFen = d.fen || INITIAL_FEN;
            const patch = applyChessMove(d, uid, {
              from: req.body?.from,
              to: req.body?.to,
              promotion: req.body?.promotion,
            }, nowIso);
            tx.update(ref, {
              ...patch,
              updatedAt: FieldValue.serverTimestamp(),
            });
            const newMove = patch.moves[patch.moves.length - 1];
            return {
              updatedDoc: { ...d, ...patch, updatedAt: nowIso },
              fenBefore: prevFen,
              moveRecord: newMove,
            };
          });

          // Evaluate move accuracy outside the move transaction so gameplay stays fast & atomic
          let finalDoc = updatedDoc;
          if (moveRecord && moveRecord.uci && moveRecord.fenAfter) {
            let moveEval = null;
            try {
              moveEval = evaluatePlayedMove({
                fenBefore,
                playedUci: moveRecord.uci,
                fenAfter: moveRecord.fenAfter,
                ply: moveRecord.ply,
                timeBudgetMs: 180,
              });
            } catch (err) {
              console.warn('chess move eval failed:', gameId, moveRecord.ply, err?.message || err);
            }

            if (moveEval) {
              try {
                finalDoc = await db.runTransaction(async (tx) => {
                  const freshSnap = await tx.get(ref);
                  if (!freshSnap.exists) return updatedDoc;
                  const fresh = { id: freshSnap.id, ...freshSnap.data() };
                  const freshMoves = Array.isArray(fresh.moves) ? fresh.moves : [];
                  let matched = false;
                  const patchedMoves = freshMoves.map((m) => {
                    if (m && m.ply === moveRecord.ply && m.uci === moveRecord.uci) {
                      matched = true;
                      return { ...m, eval: moveEval };
                    }
                    return m;
                  });
                  if (!matched) return fresh;
                  const accuracy = computeGameAccuracy(patchedMoves);
                  tx.update(ref, { moves: patchedMoves, accuracy });
                  return { ...fresh, moves: patchedMoves, accuracy };
                });
              } catch (err) {
                console.warn('chess move eval merge failed:', gameId, moveRecord.ply, err?.message || err);
                const fallbackMoves = updatedDoc.moves.map((m) => (
                  m && m.ply === moveRecord.ply && m.uci === moveRecord.uci
                    ? { ...m, eval: moveEval }
                    : m
                ));
                finalDoc = {
                  ...updatedDoc,
                  moves: fallbackMoves,
                  accuracy: computeGameAccuracy(fallbackMoves),
                };
              }
            }
          }

          res.status(200).json({ game: serializeChessGame(finalDoc, uid, { includeMoves: true }) });
          return;
        }

        // POST /games/:id/draw { action: offer | accept | decline }
        const drawMatch = subPath.match(/^\/games\/([^/]+)\/draw$/);
        if (method === 'POST' && drawMatch) {
          const gameId = decodeURIComponent(drawMatch[1]);
          const action = String(req.body?.action || '').trim().toLowerCase();
          if (!['offer', 'accept', 'decline'].includes(action)) {
            throw makeHttpError(400, 'Invalid draw action.');
          }
          const ref = db.collection(COLLECTION).doc(gameId);
          const nowIso = new Date().toISOString();

          const updated = await db.runTransaction(async (tx) => {
            const snap = await tx.get(ref);
            if (!snap.exists) throw makeHttpError(404, 'Chess game not found.');
            const d = { id: snap.id, ...snap.data() };
            if (!Array.isArray(d.participants) || !d.participants.includes(uid)) {
              throw makeHttpError(403, 'You are not a player in this game.');
            }
            if (d.status !== 'active') {
              throw makeHttpError(400, 'Game is not active.');
            }

            if (action === 'offer') {
              if (d.drawOfferBy === uid) {
                return { ...d, updatedAt: toIsoString(d.updatedAt) || nowIso };
              }
              const patch = {
                drawOfferBy: uid,
                updatedAt: FieldValue.serverTimestamp(),
              };
              tx.update(ref, patch);
              return { ...d, ...patch, updatedAt: nowIso };
            }

            if (action === 'accept') {
              if (!d.drawOfferBy || d.drawOfferBy === uid) {
                throw makeHttpError(400, 'There is no draw offer from your opponent to accept.');
              }
              const patch = {
                status: 'finished',
                result: '1/2-1/2',
                resultReason: 'agreement',
                winnerUid: null,
                turnUid: null,
                drawOfferBy: null,
                finishedAt: nowIso,
                updatedAt: FieldValue.serverTimestamp(),
              };
              tx.update(ref, patch);
              return { ...d, ...patch, updatedAt: nowIso };
            }

            // decline or withdraw
            const patch = {
              drawOfferBy: null,
              updatedAt: FieldValue.serverTimestamp(),
            };
            tx.update(ref, patch);
            return { ...d, ...patch, updatedAt: nowIso };
          });

          res.status(200).json({ game: serializeChessGame(updated, uid, { includeMoves: true }) });
          return;
        }

        // POST /games/:id/resign
        const resignMatch = subPath.match(/^\/games\/([^/]+)\/resign$/);
        if (method === 'POST' && resignMatch) {
          const gameId = decodeURIComponent(resignMatch[1]);
          const ref = db.collection(COLLECTION).doc(gameId);
          const nowIso = new Date().toISOString();

          const updated = await db.runTransaction(async (tx) => {
            const snap = await tx.get(ref);
            if (!snap.exists) throw makeHttpError(404, 'Chess game not found.');
            const d = { id: snap.id, ...snap.data() };
            if (!Array.isArray(d.participants) || !d.participants.includes(uid)) {
              throw makeHttpError(403, 'You are not a player in this game.');
            }
            if (d.status !== 'active') {
              throw makeHttpError(400, 'Game is not active.');
            }
            const loserIsWhite = uid === d.whiteUid;
            const winnerUid = loserIsWhite ? d.blackUid : d.whiteUid;
            const result = loserIsWhite ? '0-1' : '1-0';
            const patch = {
              status: 'finished',
              result,
              resultReason: 'resignation',
              winnerUid,
              turnUid: null,
              drawOfferBy: null,
              finishedAt: nowIso,
              updatedAt: FieldValue.serverTimestamp(),
            };
            tx.update(ref, patch);
            return { ...d, ...patch, updatedAt: nowIso };
          });

          res.status(200).json({ game: serializeChessGame(updated, uid, { includeMoves: true }) });
          return;
        }

        // POST /games/:id/rematch → create invite with swapped colors
        const rematchMatch = subPath.match(/^\/games\/([^/]+)\/rematch$/);
        if (method === 'POST' && rematchMatch) {
          const gameId = decodeURIComponent(rematchMatch[1]);
          const snap = await db.collection(COLLECTION).doc(gameId).get();
          if (!snap.exists) throw makeHttpError(404, 'Chess game not found.');
          const d = snap.data() || {};
          if (!Array.isArray(d.participants) || !d.participants.includes(uid)) {
            throw makeHttpError(403, 'You are not a player in this game.');
          }
          if (d.status !== 'finished') {
            throw makeHttpError(400, 'Rematches can only be sent after a game finishes.');
          }
          const opponentUid = d.participants.find((p) => p !== uid);
          const opponent = await loadUserByUid(opponentUid);
          if (!opponent || opponent.isActive === false) {
            throw makeHttpError(404, 'Your opponent is no longer active.');
          }
          const prevColor = uid === d.whiteUid ? 'white' : 'black';
          const swappedPref = prevColor === 'white' ? 'black' : 'white';
          const game = await createInviteBetween(session.profile, opponent, {
            colorPreference: swappedPref,
            note: 'Rematch',
            rematchOfGameId: gameId,
          });
          res.status(200).json({ game });
          return;
        }

        res.status(404).json({ error: `Unknown chess endpoint: ${method} ${subPath}` });
      } catch (error) {
        console.error('chessApi failed:', method, subPath, error?.message || error);
        res.status(error.status || 500).json({ error: error.message || 'Chess request failed.' });
      }
    }),
  );

  return { chessApi };
}

module.exports = {
  COLLECTION,
  INITIAL_FEN,
  MAX_OPEN_GAMES_PER_USER,
  MAX_NOTE_LEN,
  buildChessFromMoves,
  evaluateChessOutcome,
  assignColors,
  applyChessMove,
  serializeChessGame,
  createChessApi,
};
