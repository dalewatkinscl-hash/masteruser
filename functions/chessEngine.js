'use strict';

/**
 * Pure-JS 0x88 Alpha-Beta Chess Engine & Move Accuracy Evaluator.
 *
 * Zero external dependencies beyond chess.js (already installed).
 * Uses PeSTO tapered middlegame/endgame evaluation, transposition table,
 * iterative deepening with time budgets, MVV-LVA + killer move ordering,
 * quiescence search, curated opening book, and Lichess Win%-diff accuracy.
 */

const { Chess } = require('chess.js');

const MATE_SCORE = 30000;
const MATE_THRESHOLD = 28000;
const MAX_PLY = 64;
const INF = 32000;

// Piece codes: 0 empty; 1..6 white P,N,B,R,Q,K; 9..14 black p,n,b,r,q,k
const WP = 1; const WN = 2; const WB = 3; const WR = 4; const WQ = 5; const WK = 6;
const BP = 9; const BN = 10; const BB = 11; const BR = 12; const BQ = 13; const BK = 14;

const PIECE_FROM_CHAR = {
  P: WP, N: WN, B: WB, R: WR, Q: WQ, K: WK,
  p: BP, n: BN, b: BB, r: BR, q: BQ, k: BK,
};
const PROMO_CHAR = { 0: '', 2: 'n', 3: 'b', 4: 'r', 5: 'q' };
const PROMO_TYPE = { n: 2, b: 3, r: 4, q: 5 };

const FILES = 'abcdefgh';

// PeSTO Tapered Evaluation values (from Ronald Friederich / Rofchade)
const MG_VALUE = [0, 82, 337, 365, 477, 1025, 0];
const EG_VALUE = [0, 94, 281, 297, 512, 936, 0];
const GAME_PHASE_INC = [0, 0, 1, 1, 2, 4, 0];
const MVV_VAL = [0, 100, 320, 330, 500, 900, 20000];

const MG_PAWN_TABLE = [
   0,   0,   0,   0,   0,   0,  0,   0,
  98, 134,  61,  95,  68, 126, 34, -11,
  -6,   7,  26,  31,  65,  56, 25, -20,
 -14,  13,   6,  21,  23,  12, 17, -23,
 -27,  -2,  -5,  12,  17,   6, 10, -25,
 -26,  -4,  -4, -10,   3,   3, 33, -12,
 -35,  -1, -20, -23, -15,  24, 38, -22,
   0,   0,   0,   0,   0,   0,  0,   0,
];
const EG_PAWN_TABLE = [
   0,   0,   0,   0,   0,   0,   0,   0,
 178, 173, 158, 134, 147, 132, 165, 187,
  94, 100,  85,  67,  56,  53,  82,  84,
  32,  24,  13,   5,  -2,   4,  17,  17,
  13,   9,  -3,  -7,  -7,  -8,   3,  -1,
   4,   7,  -6,   1,   0,  -5,  -1,  -8,
  13,   8,   8,  10,  13,   0,   2,  -7,
   0,   0,   0,   0,   0,   0,   0,   0,
];
const MG_KNIGHT_TABLE = [
 -167, -89, -34, -49,  61, -97, -15, -107,
  -73, -41,  72,  36,  23,  62,   7,  -17,
  -47,  60,  37,  65,  84, 129,  73,   44,
   -9,  17,  19,  53,  37,  69,  18,   22,
  -13,   4,  16,  13,  28,  19,  21,   -8,
  -23,  -9,  12,  10,  19,  17,  25,  -16,
  -29, -53, -12,  -3,  -1,  18, -14,  -19,
 -105, -21, -58, -33, -17, -28, -19,  -23,
];
const EG_KNIGHT_TABLE = [
 -58, -38, -13, -28, -31, -27, -63, -99,
 -25,  -8, -25,  -2,  -9, -25, -24, -52,
 -24, -20,  10,   9,  -1,  -9, -19, -41,
 -17,   3,  22,  22,  22,  11,   8, -18,
 -18,  -6,  16,  25,  16,  17,   4, -18,
 -23,  -3,  -1,  15,  10,  -3, -20, -22,
 -42, -20, -10,  -5,  -2, -20, -23, -44,
 -29, -51, -23, -15, -22, -18, -50, -64,
];
const MG_BISHOP_TABLE = [
 -29,   4, -82, -37, -25, -42,   7,  -8,
 -26,  16, -18, -13,  30,  59,  18, -47,
 -16,  37,  43,  40,  35,  50,  37,  -2,
  -4,   5,  19,  50,  37,  37,   7,  -2,
  -6,  13,  13,  26,  34,  12,  10,   4,
   0,  15,  15,  15,  14,  27,  18,  10,
   4,  15,  16,   0,   7,  21,  33,   1,
 -33,  -3, -14, -21, -13, -12, -39, -21,
];
const EG_BISHOP_TABLE = [
 -14, -21, -11,  -8, -7,  -9, -17, -24,
  -8,  -4,   7, -12, -3, -13,  -4, -14,
   2,  -8,   0,  -1, -2,   6,   0,   4,
  -3,   9,  12,   9, 14,  10,   3,   2,
  -6,   3,  13,  19,  7,  10,  -3,  -9,
 -12,  -3,   8,  10, 13,   3,  -7, -15,
 -14, -18,  -7,  -1,  4,  -9, -15, -27,
 -23,  -9, -23,  -5, -9, -16,  -5, -17,
];
const MG_ROOK_TABLE = [
  32,  42,  32,  51, 63,  9,  31,  43,
  27,  32,  58,  62, 80, 67,  26,  44,
  -5,  19,  26,  36, 17, 45,  61,  16,
 -24, -11,   7,  26, 24, 35,  -8, -20,
 -36, -26, -12,  -1,  9, -7,   6, -23,
 -45, -25, -16, -17,  3,  0,  -5, -33,
 -44, -16, -20,  -9, -1, 11,  -6, -71,
 -19, -13,   1,  17, 16,  7, -37, -26,
];
const EG_ROOK_TABLE = [
 13, 10, 18, 15, 12,  12,   8,   5,
 11, 13, 13, 11, -3,   3,   8,   3,
  7,  7,  7,  5,  4,  -3,  -5,  -3,
  4,  3, 13,  1,  2,   1,  -1,   2,
  3,  5,  8,  4, -5,  -6,  -8, -11,
 -4,  0, -5, -1, -7, -12,  -8, -16,
 -6, -6,  0,  2, -9,  -9, -11,  -3,
 -9,  2,  3, -1, -5, -13,   4, -20,
];
const MG_QUEEN_TABLE = [
 -28,   0,  29,  12,  59,  44,  43,  45,
 -24, -39,  -5,   1, -16,  57,  28,  54,
 -13, -17,   7,   8,  29,  56,  47,  57,
 -27, -27, -16, -16,  -1,  17,  -2,   1,
  -9, -26,  -9, -10,  -2,  -4,   3,  -3,
 -14,   2, -11,  -2,  -5,   2,  14,   5,
 -35,  -8,  11,   2,   8,  15,  -3,   1,
  -1, -18,  -9,  10, -15, -25, -31, -50,
];
const EG_QUEEN_TABLE = [
  -9,  22,  22,  27,  27,  19,  10,  20,
 -17,  20,  32,  41,  58,  25,  30,   0,
 -20,   6,   9,  49,  47,  35,  19,   9,
   3,  22,  24,  45,  57,  40,  57,  36,
 -18,  28,  19,  47,  31,  34,  39,  23,
 -16, -27,  15,   6,   9,  17,  10,   5,
 -22, -23, -30, -16, -16, -23, -36, -32,
 -33, -28, -22, -43,  -5, -32, -20, -41,
];
const MG_KING_TABLE = [
 -65,  23,  16, -15, -56, -34,   2,  13,
  29,  -1, -20,  -7,  -8,  -4, -38, -29,
  -9,  24,   2, -16, -20,   6,  22, -22,
 -17, -20, -12, -27, -30, -25, -14, -36,
 -49,  -1, -27, -39, -46, -44, -33, -51,
 -14, -14, -22, -46, -44, -30, -15, -27,
   1,   7,  -8, -64, -43, -16,   9,   8,
 -15,  36,  12, -54,   8, -28,  24,  14,
];
const EG_KING_TABLE = [
 -74, -35, -18, -18, -11,  15,   4, -17,
 -12,  17,  14,  17,  17,  38,  23,  11,
  10,  17,  23,  15,  20,  45,  44,  13,
  -8,  22,  24,  27,  26,  33,  26,   3,
 -18,  -4,  21,  24,  27,  23,   9, -11,
 -19,  -3,  11,  21,  23,  16,   7,  -9,
 -27, -11,   4,  13,  14,   4,  -5, -17,
 -53, -34, -21, -11, -28, -14, -24, -43,
];

const MG_TABLES = [null, MG_PAWN_TABLE, MG_KNIGHT_TABLE, MG_BISHOP_TABLE, MG_ROOK_TABLE, MG_QUEEN_TABLE, MG_KING_TABLE];
const EG_TABLES = [null, EG_PAWN_TABLE, EG_KNIGHT_TABLE, EG_BISHOP_TABLE, EG_ROOK_TABLE, EG_QUEEN_TABLE, EG_KING_TABLE];

// Precompute 16 x 128 tables indexed by (piece * 128 + sq0x88)
const MG_PST = new Int16Array(16 * 128);
const EG_PST = new Int16Array(16 * 128);
for (let pt = 1; pt <= 6; pt += 1) {
  for (let sq64 = 0; sq64 < 64; sq64 += 1) {
    const r = sq64 >> 3;
    const f = sq64 & 7;
    const sq88 = (r << 4) | f;
    // White uses sq64 directly (rank 8 = r 0)
    MG_PST[pt * 128 + sq88] = MG_VALUE[pt] + MG_TABLES[pt][sq64];
    EG_PST[pt * 128 + sq88] = EG_VALUE[pt] + EG_TABLES[pt][sq64];
    // Black mirrors vertically (sq64 ^ 56)
    const bIdx = (pt | 8) * 128 + sq88;
    MG_PST[bIdx] = MG_VALUE[pt] + MG_TABLES[pt][sq64 ^ 56];
    EG_PST[bIdx] = EG_VALUE[pt] + EG_TABLES[pt][sq64 ^ 56];
  }
}

// Passed pawn bonus by advancement rank (white advances toward rank 0; idx 0..7 = rank 8..1)
const PASSED_PAWN_MG = [0, 120, 75, 42, 22, 10, 5, 0];
const PASSED_PAWN_EG = [0, 180, 120, 72, 42, 22, 10, 0];

// Attack / move direction offsets in 0x88
const KNIGHT_DIRS = [-33, -31, -18, -14, 14, 18, 31, 33];
const BISHOP_DIRS = [-17, -15, 15, 17];
const ROOK_DIRS = [-16, -1, 1, 16];
const KING_DIRS = [-17, -16, -15, -1, 1, 15, 16, 17];

// Castling mask: ANDed with from and to on every move
const CASTLE_MASK = new Int8Array(128);
CASTLE_MASK.fill(15);
CASTLE_MASK[0x00] = ~8; // a8 -> black Q-side
CASTLE_MASK[0x04] = ~12; // e8 -> black both
CASTLE_MASK[0x07] = ~4; // h8 -> black K-side
CASTLE_MASK[0x70] = ~2; // a1 -> white Q-side
CASTLE_MASK[0x74] = ~3; // e1 -> white both
CASTLE_MASK[0x77] = ~1; // h1 -> white K-side

// Deterministic Zobrist keys (32-bit hi/lo pairs)
let rngSeed = 0x9e3779b9;
function nextRand32() {
  let x = rngSeed | 0;
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  rngSeed = x | 0;
  return x >>> 0;
}

const Z_PIECE_HI = new Uint32Array(16 * 128);
const Z_PIECE_LO = new Uint32Array(16 * 128);
for (let i = 0; i < 16 * 128; i += 1) {
  Z_PIECE_HI[i] = nextRand32();
  Z_PIECE_LO[i] = nextRand32();
}
const Z_CASTLE_HI = new Uint32Array(16);
const Z_CASTLE_LO = new Uint32Array(16);
for (let i = 0; i < 16; i += 1) {
  Z_CASTLE_HI[i] = nextRand32();
  Z_CASTLE_LO[i] = nextRand32();
}
const Z_EP_HI = new Uint32Array(8);
const Z_EP_LO = new Uint32Array(8);
for (let i = 0; i < 8; i += 1) {
  Z_EP_HI[i] = nextRand32();
  Z_EP_LO[i] = nextRand32();
}
const Z_SIDE_HI = nextRand32();
const Z_SIDE_LO = nextRand32();

// Fixed-size Transposition Table (65,536 entries)
const TT_SIZE = 1 << 16;
const TT_MASK = TT_SIZE - 1;
const TT_EXACT = 1;
const TT_ALPHA = 2; // upper bound
const TT_BETA = 3;  // lower bound

const ttKeyHi = new Uint32Array(TT_SIZE);
const ttKeyLo = new Uint32Array(TT_SIZE);
const ttScore = new Int16Array(TT_SIZE);
const ttDepth = new Int8Array(TT_SIZE);
const ttFlag = new Uint8Array(TT_SIZE);
const ttMove = new Int32Array(TT_SIZE);

// Curated standard opening book keyed by "<placement> <turn> <castling>" (plies 1..6)
const OPENING_BOOK = {
  // Start position (ply 1)
  'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq': new Set([
    'e2e4', 'd2d4', 'c2c4', 'g1f3', 'g2g3', 'b2b3', 'f2f4', 'b1c3',
  ]),
  // After 1. e4 (ply 2)
  'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq': new Set([
    'e7e5', 'c7c5', 'e7e6', 'c7c6', 'd7d5', 'g8f6', 'd7d6', 'g7g6', 'b8c6', 'b7b6',
  ]),
  // After 1. d4 (ply 2)
  'rnbqkbnr/pppppppp/8/8/3P4/8/PPP1PPPP/RNBQKBNR b KQkq': new Set([
    'd7d5', 'g8f6', 'e7e6', 'f7f5', 'c7c5', 'd7d6', 'g7g6', 'c7c6', 'b7b6',
  ]),
  // After 1. c4 (ply 2)
  'rnbqkbnr/pppppppp/8/8/2P5/8/PP1PPPPP/RNBQKBNR b KQkq': new Set([
    'e7e5', 'c7c5', 'g8f6', 'e7e6', 'c7c6', 'g7g6', 'd7d5', 'f7f5',
  ]),
  // After 1. Nf3 (ply 2)
  'rnbqkbnr/pppppppp/8/8/8/5N2/PPPPPPPP/RNBQKB1R b KQkq': new Set([
    'd7d5', 'g8f6', 'c7c5', 'e7e6', 'g7g6', 'c7c6', 'b7b6', 'd7d6',
  ]),
  // After 1. e4 e5 (ply 3)
  'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq': new Set([
    'g1f3', 'b1c3', 'f1c4', 'f2f4', 'd2d4', 'g2g3', 'f1b5',
  ]),
  // After 1. e4 c5 (ply 3)
  'rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w KQkq': new Set([
    'g1f3', 'b1c3', 'c2c3', 'd2d4', 'f2f4', 'g2g3', 'b2b3',
  ]),
  // After 1. e4 e6 (ply 3)
  'rnbqkbnr/pppp1ppp/4p3/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq': new Set([
    'd2d4', 'g1f3', 'b1c3', 'd2d3', 'c2c4', 'g2g3',
  ]),
  // After 1. e4 c6 (ply 3)
  'rnbqkbnr/pp1ppppp/2p5/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq': new Set([
    'd2d4', 'b1c3', 'g1f3', 'c2c4', 'd2d3',
  ]),
  // After 1. e4 d5 (ply 3)
  'rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq': new Set([
    'e4d5', 'b1c3', 'e4e5', 'g1f3',
  ]),
  // After 1. d4 d5 (ply 3)
  'rnbqkbnr/ppp1pppp/8/3p4/3P4/8/PPP1PPPP/RNBQKBNR w KQkq': new Set([
    'c2c4', 'g1f3', 'c1f4', 'e2e3', 'b1c3', 'g2g3',
  ]),
  // After 1. d4 Nf6 (ply 3)
  'rnbqkb1r/pppppppp/5n2/8/3P4/8/PPP1PPPP/RNBQKBNR w KQkq': new Set([
    'c2c4', 'g1f3', 'c1f4', 'c1g5', 'e2e3', 'g2g3', 'b1c3',
  ]),
  // After 1. e4 e5 2. Nf3 (ply 4)
  'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq': new Set([
    'b8c6', 'g8f6', 'd7d6',
  ]),
  // After 1. e4 c5 2. Nf3 (ply 4)
  'rnbqkbnr/pp1ppppp/8/2p5/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq': new Set([
    'd7d6', 'b8c6', 'e7e6', 'g8f6', 'g7g6', 'a7a6',
  ]),
  // After 1. d4 d5 2. c4 (ply 4)
  'rnbqkbnr/ppp1pppp/8/3p4/2PP4/8/PP2PPPP/RNBQKBNR b KQkq': new Set([
    'e7e6', 'c7c6', 'd5c4', 'g8f6', 'e7e5', 'c7c5', 'b8c6',
  ]),
  // After 1. d4 Nf6 2. c4 (ply 4)
  'rnbqkb1r/pppppppp/5n2/8/2PP4/8/PP2PPPP/RNBQKBNR b KQkq': new Set([
    'e7e6', 'g7g6', 'c7c5', 'e7e5', 'd7d5', 'd7d6', 'b7b6',
  ]),
  // After 1. e4 e5 2. Nf3 Nc6 (ply 5)
  'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq': new Set([
    'f1b5', 'f1c4', 'd2d4', 'b1c3', 'c2c3', 'g2g3',
  ]),
  // After 1. e4 e5 2. Nf3 Nc6 3. Bb5 (ply 6)
  'r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R b KQkq': new Set([
    'a7a6', 'g8f6', 'd7d6', 'f8c5', 'g7g6', 'f7f5', 'b8d4',
  ]),
  // After 1. e4 e5 2. Nf3 Nc6 3. Bc4 (ply 6)
  'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq': new Set([
    'f8c5', 'g8f6', 'f8e7', 'd7d6', 'h7h6',
  ]),
  // After 1. e4 c5 2. Nf3 d6 3. d4 (ply 6)
  'rnbqkbnr/pp2pppp/3p4/2p5/3PP3/5N2/PPP2PPP/RNBQKB1R b KQkq': new Set([
    'c5d4',
  ]),
  // After 1. d4 d5 2. c4 e6 3. Nc3 (ply 6)
  'rnbqkbnr/ppp2ppp/4p3/3p4/2PP4/2N5/PP2PPPP/R1BQKBNR b KQkq': new Set([
    'g8f6', 'f8e7', 'c7c6', 'c7c5', 'f8b4', 'd5c4',
  ]),
};

function bookKey(fen) {
  const parts = String(fen || '').trim().split(/\s+/);
  if (parts.length < 3) return '';
  return `${parts[0]} ${parts[1]} ${parts[2]}`;
}

function isBookMove(fen, uci, ply) {
  if (!fen || !uci || (ply && ply > 6)) return false;
  const set = OPENING_BOOK[bookKey(fen)];
  return Boolean(set && set.has(uci));
}

// Move encoding:
// bits 0..6: from (0x88, 0..127)
// bits 7..13: to (0x88, 0..127)
// bits 14..16: promo piece type (0, 2=N, 3=B, 4=R, 5=Q)
// bit 17: isCapture
// bit 18: isEP
// bit 19: isCastle
// bit 20: isDoublePush
function encodeMove(from, to, promo = 0, flags = 0) {
  return from | (to << 7) | (promo << 14) | flags;
}
const FLAG_CAPTURE = 1 << 17;
const FLAG_EP = 1 << 18;
const FLAG_CASTLE = 1 << 19;
const FLAG_DOUBLE = 1 << 20;

function moveToUci(move) {
  if (!move) return null;
  const from = move & 127;
  const to = (move >> 7) & 127;
  const promo = (move >> 14) & 7;
  return `${FILES[from & 7]}${8 - (from >> 4)}${FILES[to & 7]}${8 - (to >> 4)}${PROMO_CHAR[promo] || ''}`;
}

function parseSquare(sq) {
  if (!sq || sq === '-' || sq.length < 2) return -1;
  const f = sq.charCodeAt(0) - 97;
  const r = 8 - (sq.charCodeAt(1) - 48);
  if (f < 0 || f > 7 || r < 0 || r > 7) return -1;
  return (r << 4) | f;
}

class SearchState {
  constructor(fen) {
    this.board = new Int8Array(128);
    this.side = 0; // 0 = white, 8 = black
    this.castling = 0;
    this.ep = -1;
    this.halfMove = 0;
    this.kingSq = new Int8Array(2);
    this.mgScore = [0, 0];
    this.egScore = [0, 0];
    this.phase = 0;
    this.bishopCount = [0, 0];
    this.hashHi = 0;
    this.hashLo = 0;
    this.undoStack = [];
    this.killers = new Int32Array(MAX_PLY * 2);
    this.loadFen(fen);
  }

  loadFen(fen) {
    this.board.fill(0);
    this.mgScore = [0, 0];
    this.egScore = [0, 0];
    this.phase = 0;
    this.bishopCount = [0, 0];
    this.hashHi = 0;
    this.hashLo = 0;
    this.kingSq[0] = -1;
    this.kingSq[1] = -1;

    const parts = String(fen || '').trim().split(/\s+/);
    const placement = parts[0] || 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR';
    let r = 0;
    let f = 0;
    for (let i = 0; i < placement.length; i += 1) {
      const ch = placement[i];
      if (ch === '/') {
        r += 1;
        f = 0;
      } else if (ch >= '1' && ch <= '8') {
        f += ch.charCodeAt(0) - 48;
      } else {
        const piece = PIECE_FROM_CHAR[ch];
        if (piece) {
          const sq = (r << 4) | f;
          this._placePiece(sq, piece);
        }
        f += 1;
      }
    }

    this.side = parts[1] === 'b' ? 8 : 0;
    if (this.side) {
      this.hashHi = (this.hashHi ^ Z_SIDE_HI) >>> 0;
      this.hashLo = (this.hashLo ^ Z_SIDE_LO) >>> 0;
    }

    const castleStr = parts[2] || '-';
    this.castling = 0;
    if (castleStr.includes('K')) this.castling |= 1;
    if (castleStr.includes('Q')) this.castling |= 2;
    if (castleStr.includes('k')) this.castling |= 4;
    if (castleStr.includes('q')) this.castling |= 8;
    this.hashHi = (this.hashHi ^ Z_CASTLE_HI[this.castling]) >>> 0;
    this.hashLo = (this.hashLo ^ Z_CASTLE_LO[this.castling]) >>> 0;

    this.ep = parseSquare(parts[3] || '-');
    if (this.ep !== -1) {
      this.hashHi = (this.hashHi ^ Z_EP_HI[this.ep & 7]) >>> 0;
      this.hashLo = (this.hashLo ^ Z_EP_LO[this.ep & 7]) >>> 0;
    }

    this.halfMove = Number.parseInt(parts[4] || '0', 10) || 0;
  }

  _placePiece(sq, piece) {
    this.board[sq] = piece;
    const c = piece >> 3; // 0 or 1
    const pt = piece & 7;
    const idx = piece * 128 + sq;
    this.mgScore[c] += MG_PST[idx];
    this.egScore[c] += EG_PST[idx];
    this.phase += GAME_PHASE_INC[pt];
    if (pt === 3) this.bishopCount[c] += 1;
    if (pt === 6) this.kingSq[c] = sq;
    this.hashHi = (this.hashHi ^ Z_PIECE_HI[idx]) >>> 0;
    this.hashLo = (this.hashLo ^ Z_PIECE_LO[idx]) >>> 0;
  }

  _removePiece(sq) {
    const piece = this.board[sq];
    if (!piece) return 0;
    this.board[sq] = 0;
    const c = piece >> 3;
    const pt = piece & 7;
    const idx = piece * 128 + sq;
    this.mgScore[c] -= MG_PST[idx];
    this.egScore[c] -= EG_PST[idx];
    this.phase -= GAME_PHASE_INC[pt];
    if (pt === 3) this.bishopCount[c] -= 1;
    this.hashHi = (this.hashHi ^ Z_PIECE_HI[idx]) >>> 0;
    this.hashLo = (this.hashLo ^ Z_PIECE_LO[idx]) >>> 0;
    return piece;
  }

  isSquareAttacked(sq, bySide) {
    const board = this.board;
    // Pawns
    if (bySide === 0) {
      // White pawns attack from below (higher rank number -> +15, +17)
      const s1 = sq + 15;
      if (!(s1 & 0x88) && board[s1] === WP) return true;
      const s2 = sq + 17;
      if (!(s2 & 0x88) && board[s2] === WP) return true;
    } else {
      // Black pawns attack from above (lower rank number -> -15, -17)
      const s1 = sq - 15;
      if (!(s1 & 0x88) && board[s1] === BP) return true;
      const s2 = sq - 17;
      if (!(s2 & 0x88) && board[s2] === BP) return true;
    }

    // Knights
    const kn = bySide | 2;
    for (let i = 0; i < 8; i += 1) {
      const s = sq + KNIGHT_DIRS[i];
      if (!(s & 0x88) && board[s] === kn) return true;
    }

    // King
    const kg = bySide | 6;
    for (let i = 0; i < 8; i += 1) {
      const s = sq + KING_DIRS[i];
      if (!(s & 0x88) && board[s] === kg) return true;
    }

    // Bishops / Queens
    const bi = bySide | 3;
    const qu = bySide | 5;
    for (let i = 0; i < 4; i += 1) {
      const d = BISHOP_DIRS[i];
      let s = sq + d;
      while (!(s & 0x88)) {
        const p = board[s];
        if (p) {
          if (p === bi || p === qu) return true;
          break;
        }
        s += d;
      }
    }

    // Rooks / Queens
    const rk = bySide | 4;
    for (let i = 0; i < 4; i += 1) {
      const d = ROOK_DIRS[i];
      let s = sq + d;
      while (!(s & 0x88)) {
        const p = board[s];
        if (p) {
          if (p === rk || p === qu) return true;
          break;
        }
        s += d;
      }
    }

    return false;
  }

  inCheck(side = this.side) {
    const kSq = this.kingSq[side >> 3];
    if (kSq < 0) return false;
    return this.isSquareAttacked(kSq, side ^ 8);
  }

  makeMove(move) {
    const from = move & 127;
    const to = (move >> 7) & 127;
    const promo = (move >> 14) & 7;
    const isEP = (move & FLAG_EP) !== 0;
    const isCastle = (move & FLAG_CASTLE) !== 0;
    const isDouble = (move & FLAG_DOUBLE) !== 0;
    const side = this.side;

    const prevCastling = this.castling;
    const prevEp = this.ep;
    const prevHalfMove = this.halfMove;
    const prevHashHi = this.hashHi;
    const prevHashLo = this.hashLo;

    // Clear EP from hash
    if (this.ep !== -1) {
      this.hashHi = (this.hashHi ^ Z_EP_HI[this.ep & 7]) >>> 0;
      this.hashLo = (this.hashLo ^ Z_EP_LO[this.ep & 7]) >>> 0;
      this.ep = -1;
    }

    const movingPiece = this._removePiece(from);
    let capturedPiece = 0;
    let capturedSq = to;

    if (isEP) {
      capturedSq = side === 0 ? to + 16 : to - 16;
      capturedPiece = this._removePiece(capturedSq);
    } else if (this.board[to]) {
      capturedPiece = this._removePiece(to);
    }

    const placedPiece = promo ? (side | promo) : movingPiece;
    this._placePiece(to, placedPiece);

    if (isCastle) {
      if (to === 0x76) { this._placePiece(0x75, this._removePiece(0x77)); }
      else if (to === 0x72) { this._placePiece(0x73, this._removePiece(0x70)); }
      else if (to === 0x06) { this._placePiece(0x05, this._removePiece(0x07)); }
      else if (to === 0x02) { this._placePiece(0x03, this._removePiece(0x00)); }
    }

    if (isDouble) {
      this.ep = side === 0 ? to + 16 : to - 16;
      this.hashHi = (this.hashHi ^ Z_EP_HI[this.ep & 7]) >>> 0;
      this.hashLo = (this.hashLo ^ Z_EP_LO[this.ep & 7]) >>> 0;
    }

    // Update castling rights (handles rook capture on home square too)
    const nextCastling = this.castling & CASTLE_MASK[from] & CASTLE_MASK[to];
    if (nextCastling !== this.castling) {
      this.hashHi = (this.hashHi ^ Z_CASTLE_HI[this.castling] ^ Z_CASTLE_HI[nextCastling]) >>> 0;
      this.hashLo = (this.hashLo ^ Z_CASTLE_LO[this.castling] ^ Z_CASTLE_LO[nextCastling]) >>> 0;
      this.castling = nextCastling;
    }

    this.halfMove = ((movingPiece & 7) === 1 || capturedPiece) ? 0 : this.halfMove + 1;
    this.side = side ^ 8;
    this.hashHi = (this.hashHi ^ Z_SIDE_HI) >>> 0;
    this.hashLo = (this.hashLo ^ Z_SIDE_LO) >>> 0;

    this.undoStack.push({
      move,
      movingPiece,
      capturedPiece,
      capturedSq,
      prevCastling,
      prevEp,
      prevHalfMove,
      prevHashHi,
      prevHashLo,
    });

    // Return legality: mover's king must not be left attacked
    if (this.isSquareAttacked(this.kingSq[side >> 3], this.side)) {
      this.unmakeMove();
      return false;
    }
    return true;
  }

  unmakeMove() {
    const u = this.undoStack.pop();
    const move = u.move;
    const from = move & 127;
    const to = (move >> 7) & 127;
    const isCastle = (move & FLAG_CASTLE) !== 0;

    this.side ^= 8;
    this._removePiece(to);
    this._placePiece(from, u.movingPiece);

    if (u.capturedPiece) {
      this._placePiece(u.capturedSq, u.capturedPiece);
    }

    if (isCastle) {
      if (to === 0x76) { this._placePiece(0x77, this._removePiece(0x75)); }
      else if (to === 0x72) { this._placePiece(0x70, this._removePiece(0x73)); }
      else if (to === 0x06) { this._placePiece(0x07, this._removePiece(0x05)); }
      else if (to === 0x02) { this._placePiece(0x00, this._removePiece(0x03)); }
    }

    this.castling = u.prevCastling;
    this.ep = u.prevEp;
    this.halfMove = u.prevHalfMove;
    this.hashHi = u.prevHashHi;
    this.hashLo = u.prevHashLo;
  }

  generateMoves(capturesOnly = false) {
    const moves = [];
    const board = this.board;
    const side = this.side;
    const opp = side ^ 8;
    const ep = this.ep;

    for (let r = 0; r < 8; r += 1) {
      const rowBase = r << 4;
      for (let f = 0; f < 8; f += 1) {
        const sq = rowBase | f;
        const p = board[sq];
        if (!p || (p & 8) !== side) continue;
        const pt = p & 7;

        if (pt === 1) {
          // Pawn
          const fwd = side === 0 ? -16 : 16;
          const promoRank = side === 0 ? 0 : 7;
          const startRank = side === 0 ? 6 : 1;
          const one = sq + fwd;

          // Pushes
          if (!(one & 0x88) && !board[one]) {
            if ((one >> 4) === promoRank) {
              moves.push(encodeMove(sq, one, 5, 0));
              if (!capturesOnly) {
                moves.push(encodeMove(sq, one, 4, 0));
                moves.push(encodeMove(sq, one, 3, 0));
                moves.push(encodeMove(sq, one, 2, 0));
              }
            } else if (!capturesOnly) {
              moves.push(encodeMove(sq, one, 0, 0));
              if (r === startRank) {
                const two = one + fwd;
                if (!board[two]) {
                  moves.push(encodeMove(sq, two, 0, FLAG_DOUBLE));
                }
              }
            }
          }

          // Captures & EP
          const capOffsets = side === 0 ? [-17, -15] : [15, 17];
          for (let i = 0; i < 2; i += 1) {
            const to = sq + capOffsets[i];
            if (to & 0x88) continue;
            const target = board[to];
            if (target && (target & 8) === opp) {
              if ((to >> 4) === promoRank) {
                moves.push(encodeMove(sq, to, 5, FLAG_CAPTURE));
                moves.push(encodeMove(sq, to, 4, FLAG_CAPTURE));
                moves.push(encodeMove(sq, to, 3, FLAG_CAPTURE));
                moves.push(encodeMove(sq, to, 2, FLAG_CAPTURE));
              } else {
                moves.push(encodeMove(sq, to, 0, FLAG_CAPTURE));
              }
            } else if (to === ep && ep !== -1) {
              moves.push(encodeMove(sq, to, 0, FLAG_CAPTURE | FLAG_EP));
            }
          }
        } else if (pt === 2) {
          for (let i = 0; i < 8; i += 1) {
            const to = sq + KNIGHT_DIRS[i];
            if (to & 0x88) continue;
            const target = board[to];
            if (!target) {
              if (!capturesOnly) moves.push(encodeMove(sq, to, 0, 0));
            } else if ((target & 8) === opp) {
              moves.push(encodeMove(sq, to, 0, FLAG_CAPTURE));
            }
          }
        } else if (pt === 3 || pt === 4 || pt === 5) {
          const dirs = pt === 3 ? BISHOP_DIRS : (pt === 4 ? ROOK_DIRS : KING_DIRS);
          for (let i = 0; i < dirs.length; i += 1) {
            const d = dirs[i];
            let to = sq + d;
            while (!(to & 0x88)) {
              const target = board[to];
              if (!target) {
                if (!capturesOnly) moves.push(encodeMove(sq, to, 0, 0));
              } else {
                if ((target & 8) === opp) {
                  moves.push(encodeMove(sq, to, 0, FLAG_CAPTURE));
                }
                break;
              }
              to += d;
            }
          }
        } else if (pt === 6) {
          for (let i = 0; i < 8; i += 1) {
            const to = sq + KING_DIRS[i];
            if (to & 0x88) continue;
            const target = board[to];
            if (!target) {
              if (!capturesOnly) moves.push(encodeMove(sq, to, 0, 0));
            } else if ((target & 8) === opp) {
              moves.push(encodeMove(sq, to, 0, FLAG_CAPTURE));
            }
          }

          if (!capturesOnly) {
            if (side === 0 && sq === 0x74) {
              if ((this.castling & 1)
                && !board[0x75] && !board[0x76] && board[0x77] === WR
                && !this.isSquareAttacked(0x74, 8)
                && !this.isSquareAttacked(0x75, 8)
                && !this.isSquareAttacked(0x76, 8)) {
                moves.push(encodeMove(0x74, 0x76, 0, FLAG_CASTLE));
              }
              if ((this.castling & 2)
                && !board[0x73] && !board[0x72] && !board[0x71] && board[0x70] === WR
                && !this.isSquareAttacked(0x74, 8)
                && !this.isSquareAttacked(0x73, 8)
                && !this.isSquareAttacked(0x72, 8)) {
                moves.push(encodeMove(0x74, 0x72, 0, FLAG_CASTLE));
              }
            } else if (side === 8 && sq === 0x04) {
              if ((this.castling & 4)
                && !board[0x05] && !board[0x06] && board[0x07] === BR
                && !this.isSquareAttacked(0x04, 0)
                && !this.isSquareAttacked(0x05, 0)
                && !this.isSquareAttacked(0x06, 0)) {
                moves.push(encodeMove(0x04, 0x06, 0, FLAG_CASTLE));
              }
              if ((this.castling & 8)
                && !board[0x03] && !board[0x02] && !board[0x01] && board[0x00] === BR
                && !this.isSquareAttacked(0x04, 0)
                && !this.isSquareAttacked(0x03, 0)
                && !this.isSquareAttacked(0x02, 0)) {
                moves.push(encodeMove(0x04, 0x02, 0, FLAG_CASTLE));
              }
            }
          }
        }
      }
    }

    return moves;
  }

  evaluate() {
    let mg = this.mgScore[0] - this.mgScore[1];
    let eg = this.egScore[0] - this.egScore[1];

    // Bishop pair bonus
    if (this.bishopCount[0] >= 2) { mg += 32; eg += 48; }
    if (this.bishopCount[1] >= 2) { mg -= 32; eg -= 48; }

    // Passed pawn bonuses (fast file scan)
    const board = this.board;
    for (let r = 1; r < 7; r += 1) {
      const rowBase = r << 4;
      for (let f = 0; f < 8; f += 1) {
        const p = board[rowBase | f];
        if (p === WP) {
          let passed = true;
          for (let rr = r - 1; rr >= 0 && passed; rr -= 1) {
            const b = rr << 4;
            if (f > 0 && board[b | (f - 1)] === BP) passed = false;
            else if (board[b | f] === BP) passed = false;
            else if (f < 7 && board[b | (f + 1)] === BP) passed = false;
          }
          if (passed) {
            mg += PASSED_PAWN_MG[r];
            eg += PASSED_PAWN_EG[r];
          }
        } else if (p === BP) {
          let passed = true;
          for (let rr = r + 1; rr <= 7 && passed; rr += 1) {
            const b = rr << 4;
            if (f > 0 && board[b | (f - 1)] === WP) passed = false;
            else if (board[b | f] === WP) passed = false;
            else if (f < 7 && board[b | (f + 1)] === WP) passed = false;
          }
          if (passed) {
            mg -= PASSED_PAWN_MG[7 - r];
            eg -= PASSED_PAWN_EG[7 - r];
          }
        }
      }
    }

    const mgPhase = this.phase > 24 ? 24 : (this.phase < 0 ? 0 : this.phase);
    const egPhase = 24 - mgPhase;
    const scoreWhite = ((mg * mgPhase + eg * egPhase) / 24) | 0;

    // Return score from side-to-move perspective + small tempo bonus
    return (this.side === 0 ? scoreWhite : -scoreWhite) + 10;
  }
}

function scoreMove(state, move, ttBestMove, ply) {
  if (move === ttBestMove) return 1000000;
  const promo = (move >> 14) & 7;
  if (move & FLAG_CAPTURE) {
    const from = move & 127;
    const to = (move >> 7) & 127;
    const attacker = state.board[from] & 7;
    const victim = (move & FLAG_EP) ? 1 : (state.board[to] & 7);
    return 100000 + MVV_VAL[victim] * 10 - attacker + (promo ? promo * 50 : 0);
  }
  if (promo) return 90000 + promo * 100;
  if (ply < MAX_PLY) {
    if (move === state.killers[ply * 2]) return 80000;
    if (move === state.killers[ply * 2 + 1]) return 79000;
  }
  return 0;
}

function sortMoves(state, moves, ttBestMove, ply) {
  const len = moves.length;
  if (len <= 1) return moves;
  const scores = new Int32Array(len);
  for (let i = 0; i < len; i += 1) {
    scores[i] = scoreMove(state, moves[i], ttBestMove, ply);
  }
  for (let i = 1; i < len; i += 1) {
    const sm = scores[i];
    const mv = moves[i];
    let j = i - 1;
    while (j >= 0 && scores[j] < sm) {
      scores[j + 1] = scores[j];
      moves[j + 1] = moves[j];
      j -= 1;
    }
    scores[j + 1] = sm;
    moves[j + 1] = mv;
  }
  return moves;
}

function searchPosition(fen, { timeMs = 180, maxDepth = 6 } = {}) {
  const state = new SearchState(fen);
  const startTime = Date.now();
  const deadline = startTime + Math.max(25, timeMs);
  let nodes = 0;
  let aborted = false;
  let completedDepth = 0;
  let bestMove = 0;
  let bestScore = 0;

  function checkTime() {
    if (completedDepth >= 1 && (nodes & 2047) === 0 && Date.now() >= deadline) {
      aborted = true;
    }
  }

  function quiesce(alpha, beta, ply) {
    nodes += 1;
    checkTime();
    if (aborted) return 0;

    if (ply >= MAX_PLY) return state.evaluate();

    const inChk = state.inCheck();
    if (!inChk) {
      const standPat = state.evaluate();
      if (standPat >= beta) return beta;
      if (standPat > alpha) alpha = standPat;
    }

    const moves = state.generateMoves(!inChk);
    sortMoves(state, moves, 0, ply);

    let legalCount = 0;
    for (let i = 0; i < moves.length; i += 1) {
      const move = moves[i];
      if (!state.makeMove(move)) continue;
      legalCount += 1;
      const score = -quiesce(-beta, -alpha, ply + 1);
      state.unmakeMove();
      if (aborted) return 0;
      if (score >= beta) return beta;
      if (score > alpha) alpha = score;
    }

    if (inChk && legalCount === 0) {
      return -(MATE_SCORE - ply);
    }
    return alpha;
  }

  function negamax(depth, alpha, beta, ply) {
    nodes += 1;
    checkTime();
    if (aborted) return 0;

    if (ply > 0 && state.halfMove >= 100) return 0;

    const alphaOrig = alpha;
    const ttIdx = state.hashLo & TT_MASK;
    let ttBestMove = 0;

    if (ttKeyHi[ttIdx] === state.hashHi && ttKeyLo[ttIdx] === state.hashLo) {
      ttBestMove = ttMove[ttIdx];
      if (ply > 0 && ttDepth[ttIdx] >= depth) {
        let s = ttScore[ttIdx];
        if (s > MATE_THRESHOLD) s -= ply;
        else if (s < -MATE_THRESHOLD) s += ply;
        const flag = ttFlag[ttIdx];
        if (flag === TT_EXACT) return s;
        if (flag === TT_BETA && s >= beta) return s;
        if (flag === TT_ALPHA && s <= alpha) return s;
      }
    }

    const inChk = state.inCheck();
    const extDepth = inChk && depth < 12 && ply < MAX_PLY - 4 ? depth + 1 : depth;

    if (extDepth <= 0 || ply >= MAX_PLY - 1) {
      return quiesce(alpha, beta, ply);
    }

    const moves = state.generateMoves(false);
    sortMoves(state, moves, ttBestMove, ply);

    let legalCount = 0;
    let localBestMove = 0;
    let localBestScore = -INF;

    for (let i = 0; i < moves.length; i += 1) {
      const move = moves[i];
      if (!state.makeMove(move)) continue;
      legalCount += 1;
      const score = -negamax(extDepth - 1, -beta, -alpha, ply + 1);
      state.unmakeMove();
      if (aborted) return 0;

      if (score > localBestScore) {
        localBestScore = score;
        localBestMove = move;
      }
      if (score > alpha) {
        alpha = score;
        if (alpha >= beta) {
          if (!(move & FLAG_CAPTURE) && ply < MAX_PLY) {
            state.killers[ply * 2 + 1] = state.killers[ply * 2];
            state.killers[ply * 2] = move;
          }
          break;
        }
      }
    }

    if (legalCount === 0) {
      return inChk ? -(MATE_SCORE - ply) : 0;
    }

    let storeScore = localBestScore;
    if (storeScore > MATE_THRESHOLD) storeScore += ply;
    else if (storeScore < -MATE_THRESHOLD) storeScore -= ply;

    if (ttDepth[ttIdx] <= extDepth || ttKeyHi[ttIdx] !== state.hashHi || ttKeyLo[ttIdx] !== state.hashLo) {
      ttKeyHi[ttIdx] = state.hashHi;
      ttKeyLo[ttIdx] = state.hashLo;
      ttScore[ttIdx] = storeScore;
      ttDepth[ttIdx] = extDepth;
      ttMove[ttIdx] = localBestMove;
      if (localBestScore <= alphaOrig) ttFlag[ttIdx] = TT_ALPHA;
      else if (localBestScore >= beta) ttFlag[ttIdx] = TT_BETA;
      else ttFlag[ttIdx] = TT_EXACT;
    }

    return localBestScore;
  }

  // Root legal moves
  const rootPseudo = state.generateMoves(false);
  const rootLegal = [];
  for (let i = 0; i < rootPseudo.length; i += 1) {
    if (state.makeMove(rootPseudo[i])) {
      rootLegal.push(rootPseudo[i]);
      state.unmakeMove();
    }
  }

  if (rootLegal.length === 0) {
    const score = state.inCheck() ? -MATE_SCORE : 0;
    return { bestMoveUci: null, bestEvalCp: score, depth: 0, nodes: 0, mateIn: state.inCheck() ? 0 : null };
  }

  bestMove = rootLegal[0];
  bestScore = 0;

  for (let depth = 1; depth <= maxDepth; depth += 1) {
    aborted = false;
    sortMoves(state, rootLegal, bestMove, 0);

    let iterBestMove = rootLegal[0];
    let iterBestScore = -INF;
    let alpha = -INF;
    const beta = INF;

    for (let i = 0; i < rootLegal.length; i += 1) {
      const move = rootLegal[i];
      if (!state.makeMove(move)) continue;
      const score = -negamax(depth - 1, -beta, -alpha, 1);
      state.unmakeMove();
      if (aborted) break;

      if (score > iterBestScore) {
        iterBestScore = score;
        iterBestMove = move;
      }
      if (score > alpha) alpha = score;
    }

    if (!aborted) {
      bestMove = iterBestMove;
      bestScore = iterBestScore;
      completedDepth = depth;
      // Stop early on forced mate found
      if (Math.abs(bestScore) > MATE_THRESHOLD) break;
      // If we've already used >65% of our budget, don't start a deeper iteration
      if (Date.now() - startTime >= timeMs * 0.65) break;
    } else {
      break;
    }
  }

  let mateIn = null;
  if (bestScore > MATE_THRESHOLD) {
    mateIn = Math.ceil((MATE_SCORE - bestScore) / 2);
  } else if (bestScore < -MATE_THRESHOLD) {
    mateIn = -Math.ceil((MATE_SCORE + bestScore) / 2);
  }

  return {
    bestMoveUci: moveToUci(bestMove),
    bestEvalCp: bestScore,
    depth: completedDepth,
    nodes,
    mateIn,
  };
}

/**
 * Official Lichess Win% curve from centipawns.
 */
function cpToWinPercent(cp) {
  if (cp >= MATE_THRESHOLD) return 100;
  if (cp <= -MATE_THRESHOLD) return 0;
  const clamped = Math.max(-1000, Math.min(1000, Number(cp) || 0));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * clamped)) - 1);
}

/**
 * Official Lichess move accuracy formula from Win% loss.
 */
function moveAccuracyFromWinDiff(winDiff) {
  if (winDiff <= 0) return 100;
  const raw = 103.1668 * Math.exp(-0.04354 * winDiff) - 3.1669;
  return Math.max(0, Math.min(100, raw));
}

function classifyMove({ isBest, isBook, winDiff, cpLoss, missedMate, allowedMate }) {
  if (allowedMate) return 'blunder';
  if (isBest || isBook || (winDiff <= 1.5 && cpLoss <= 15)) return 'best';
  if (missedMate) return winDiff > 20 ? 'blunder' : 'mistake';
  if (winDiff <= 6) return 'good';
  if (winDiff <= 12) return 'inaccuracy';
  if (winDiff <= 22) return 'mistake';
  return 'blunder';
}

function uciToSan(fen, uci) {
  if (!fen || !uci || uci.length < 4) return null;
  try {
    const c = new Chess(fen);
    const spec = {
      from: uci.slice(0, 2),
      to: uci.slice(2, 4),
      ...(uci.length >= 5 ? { promotion: uci[4] } : {}),
    };
    const m = c.move(spec);
    return m ? m.san : null;
  } catch {
    return null;
  }
}

function evaluatePlayedMove({ fenBefore, playedUci, fenAfter, ply = 1, timeBudgetMs = 180 }) {
  const beforeChess = new Chess(fenBefore);
  const moverColor = beforeChess.turn(); // 'w' or 'b'
  const legalMoves = beforeChess.moves({ verbose: true });
  const normalizedPlayed = String(playedUci || '').trim().toLowerCase();
  const toWhitePov = (moverCp) => {
    const v = Math.round(moverColor === 'w' ? moverCp : -moverCp);
    return Math.max(-MATE_SCORE, Math.min(MATE_SCORE, v));
  };

  // Check game-over state after move
  let afterChess = null;
  try {
    afterChess = new Chess(fenAfter);
  } catch {
    afterChess = null;
  }
  const afterIsCheckmate = Boolean(afterChess && afterChess.isCheckmate());
  const afterIsDraw = Boolean(afterChess && (
    afterChess.isStalemate()
    || afterChess.isInsufficientMaterial()
    || afterChess.isDraw()
  ));

  // Forced single legal move
  if (legalMoves.length === 1) {
    let afterEvalMoverCp = 0;
    if (afterIsCheckmate) {
      afterEvalMoverCp = MATE_SCORE - 1;
    } else if (!afterIsDraw) {
      const opp = searchPosition(fenAfter, { timeMs: Math.min(50, timeBudgetMs), maxDepth: 4 });
      afterEvalMoverCp = -opp.bestEvalCp;
    }
    const onlySan = legalMoves[0].san;
    return {
      accuracy: 100,
      cpLoss: 0,
      evalBeforeCp: toWhitePov(afterEvalMoverCp),
      evalAfterCp: toWhitePov(afterEvalMoverCp),
      classification: 'best',
      bestMoveUci: normalizedPlayed,
      bestMoveSan: onlySan,
      depth: 1,
    };
  }

  // Opening book fast path (only for standard mainline plies 1..6)
  if (isBookMove(fenBefore, normalizedPlayed, ply)) {
    let evalMoverCp = 25;
    if (!afterIsCheckmate && !afterIsDraw) {
      const quick = searchPosition(fenAfter, { timeMs: Math.min(55, Math.round(timeBudgetMs * 0.35)), maxDepth: 3 });
      evalMoverCp = -quick.bestEvalCp;
    }
    return {
      accuracy: 100,
      cpLoss: 0,
      evalBeforeCp: toWhitePov(evalMoverCp),
      evalAfterCp: toWhitePov(evalMoverCp),
      classification: 'best',
      bestMoveUci: normalizedPlayed,
      bestMoveSan: uciToSan(fenBefore, normalizedPlayed),
      depth: 0,
    };
  }

  // Pre-move search for best move & baseline eval
  const best = searchPosition(fenBefore, { timeMs: timeBudgetMs, maxDepth: 6 });
  const bestMoveUci = best.bestMoveUci || normalizedPlayed;
  const bestMoveSan = uciToSan(fenBefore, bestMoveUci);
  const bestEvalMoverCp = best.bestEvalCp;

  // Immediate checkmate by mover is always 100% best
  if (afterIsCheckmate) {
    return {
      accuracy: 100,
      cpLoss: 0,
      evalBeforeCp: toWhitePov(bestEvalMoverCp),
      evalAfterCp: toWhitePov(MATE_SCORE - 1),
      classification: 'best',
      bestMoveUci: normalizedPlayed,
      bestMoveSan: uciToSan(fenBefore, normalizedPlayed),
      depth: best.depth,
    };
  }

  // Played the engine's exact best move
  if (normalizedPlayed === bestMoveUci) {
    return {
      accuracy: 100,
      cpLoss: 0,
      evalBeforeCp: toWhitePov(bestEvalMoverCp),
      evalAfterCp: toWhitePov(bestEvalMoverCp),
      classification: 'best',
      bestMoveUci,
      bestMoveSan,
      depth: best.depth,
    };
  }

  // Evaluate position after the played move
  let afterEvalMoverCp;
  if (afterIsDraw) {
    afterEvalMoverCp = 0;
  } else {
    const oppBudget = Math.max(40, Math.round(timeBudgetMs * 0.65));
    const oppMaxDepth = Math.max(2, best.depth - 1);
    const opp = searchPosition(fenAfter, { timeMs: oppBudget, maxDepth: oppMaxDepth });
    afterEvalMoverCp = -opp.bestEvalCp;
  }

  const cpLossRaw = bestEvalMoverCp - afterEvalMoverCp;
  const cpLoss = Math.max(0, Math.min(2000, Math.round(cpLossRaw)));
  const winBefore = cpToWinPercent(bestEvalMoverCp);
  const winAfter = cpToWinPercent(afterEvalMoverCp);
  const winDiff = Math.max(0, winBefore - winAfter);
  const accuracy = Math.round(moveAccuracyFromWinDiff(winDiff) * 10) / 10;

  const missedMate = bestEvalMoverCp > MATE_THRESHOLD && afterEvalMoverCp < MATE_THRESHOLD;
  const allowedMate = bestEvalMoverCp > -MATE_THRESHOLD && afterEvalMoverCp < -MATE_THRESHOLD;

  const classification = classifyMove({
    isBest: false,
    isBook: false,
    winDiff,
    cpLoss,
    missedMate,
    allowedMate,
  });

  return {
    accuracy,
    cpLoss,
    evalBeforeCp: toWhitePov(bestEvalMoverCp),
    evalAfterCp: toWhitePov(afterEvalMoverCp),
    classification,
    bestMoveUci,
    bestMoveSan,
    depth: best.depth,
  };
}

function emptySideAccuracy() {
  return {
    score: null,
    movesRated: 0,
    best: 0,
    good: 0,
    inaccuracy: 0,
    mistake: 0,
    blunder: 0,
    avgCpLoss: null,
  };
}

function computeGameAccuracy(moves = []) {
  const acc = {
    w: { ...emptySideAccuracy(), _sumAcc: 0, _sumCp: 0 },
    b: { ...emptySideAccuracy(), _sumAcc: 0, _sumCp: 0 },
  };
  const list = Array.isArray(moves) ? moves : [];
  for (let i = 0; i < list.length; i += 1) {
    const m = list[i];
    if (!m || !m.eval || typeof m.eval.accuracy !== 'number') continue;
    const c = m.color === 'b' ? 'b' : 'w';
    const bucket = acc[c];
    bucket.movesRated += 1;
    bucket._sumAcc += m.eval.accuracy;
    bucket._sumCp += Math.max(0, Number(m.eval.cpLoss) || 0);
    const cls = m.eval.classification;
    if (cls === 'best' || cls === 'good' || cls === 'inaccuracy' || cls === 'mistake' || cls === 'blunder') {
      bucket[cls] += 1;
    } else {
      bucket.good += 1;
    }
  }

  const finalize = (b) => ({
    score: b.movesRated > 0 ? Math.round((b._sumAcc / b.movesRated) * 10) / 10 : null,
    movesRated: b.movesRated,
    best: b.best,
    good: b.good,
    inaccuracy: b.inaccuracy,
    mistake: b.mistake,
    blunder: b.blunder,
    avgCpLoss: b.movesRated > 0 ? Math.round(b._sumCp / b.movesRated) : null,
  });

  return {
    w: finalize(acc.w),
    b: finalize(acc.b),
  };
}

module.exports = {
  searchPosition,
  cpToWinPercent,
  moveAccuracyFromWinDiff,
  classifyMove,
  isBookMove,
  evaluatePlayedMove,
  computeGameAccuracy,
};
