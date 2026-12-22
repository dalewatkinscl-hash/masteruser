import { useEffect, useMemo, useState } from 'react';
import { Chess } from 'chess.js';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];

/**
 * Crisp Staunton-style SVG chess pieces with high contrast on both board squares.
 */
export function ChessPieceSvg({ color, type, className = 'w-full h-full' }) {
  const isWhite = color === 'w';
  const fill = isWhite ? '#fffdf7' : '#232329';
  const stroke = isWhite ? '#2c221c' : '#e6dcc8';
  const accent = isWhite ? '#2c221c' : '#d6c7aa';
  const sw = 1.75;

  return (
    <svg
      viewBox="0 0 45 45"
      className={className}
      aria-hidden="true"
      draggable={false}
      style={{ filter: 'drop-shadow(0 1.5px 1.5px rgba(0,0,0,0.28))' }}
    >
      {type === 'p' && (
        <path
          d="M22.5 9c-2.21 0-4 1.79-4 4 0 .89.29 1.71.78 2.38C17.33 16.5 16 18.59 16 21c0 2.03.94 3.84 2.41 5.03-3 1.06-7.41 5.55-7.41 13.47h23c0-7.92-4.41-12.41-7.41-13.47 1.47-1.19 2.41-3 2.41-5.03 0-2.41-1.33-4.5-3.28-5.62.49-.67.78-1.49.78-2.38 0-2.21-1.79-4-4-4z"
          fill={fill}
          stroke={stroke}
          strokeWidth={sw}
          strokeLinecap="round"
        />
      )}

      {type === 'r' && (
        <g fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" strokeLinecap="round">
          <path d="M9 39h27v-3H9v3zM12 36v-4h21v4H12zM11 14V9h4v2h5V9h5v2h5V9h4v5" />
          <path d="M34 14l-3 3H14l-3-3" />
          <path d="M31 17v12.5H14V17" />
          <path d="M31 29.5l1.5 2.5h-20l1.5-2.5" />
          <path d="M11 14h23" fill="none" stroke={accent} strokeWidth={1.3} />
        </g>
      )}

      {type === 'n' && (
        <g fill={fill} stroke={stroke} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
          <path d="M22 10c10.5 1 16.5 8 16 29H15c0-9 10-6.5 8-21" />
          <path d="M24 18c.38 2.91-5.55 7.37-8 9-3 2-2.82 4.34-5 4-1.042-.94 1.41-3.04 0-3-1 0 .19 1.23-1 2-1 0-4.003 1-4-4 0-2 6-12 6-12s1.89-1.9 2-3.5c-.73-.994-.5-2-.5-3 1-1 3 2.5 3 2.5h2s.78-1.992 2.5-3c1 0 1 3 1 3" />
          <circle cx="15" cy="15.5" r="0.9" fill={accent} stroke="none" />
          <path d="M9.5 25.5a0.5 0.5 0 1 1-1 0" fill={accent} stroke={accent} strokeWidth={1.1} />
        </g>
      )}

      {type === 'b' && (
        <g fill={fill} stroke={stroke} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 36c3.39-.97 10.11.43 13.5-2 3.39 2.43 10.11 1.03 13.5 2 0 0 1.65.54 3 2-.68.97-1.65.99-3 .5-3.39-.97-10.11.46-13.5-1-3.39 1.46-10.11.03-13.5 1-1.35.49-2.32.47-3-.5 1.35-1.94 3-2 3-2z" />
          <path d="M15 32c2.5 2.5 12.5 2.5 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z" />
          <circle cx="22.5" cy="8" r="2.5" />
          <path d="M17.5 26h10M15 30h15m-7.5-14.5v5M20 18h5" fill="none" stroke={accent} strokeWidth={1.4} />
        </g>
      )}

      {type === 'q' && (
        <g fill={fill} stroke={stroke} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 26c8.5-1.5 21-1.5 27 0l2.5-12.5L31 25l-.3-14.1-5.2 13.6-3-14.5-3 14.5-5.2-13.6L14 25 6.5 13.5 9 26z" />
          <path d="M9 26c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5-1.5 1.5.5 2.5.5 2.5 6.5 1 16.5 1 23 0 0 0 1.5-1 0-2.5 0 0 .5-1.5-1-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5-1.5-18.5-1.5-27 0z" />
          <circle cx="6" cy="12" r="2" />
          <circle cx="14" cy="9" r="2" />
          <circle cx="22.5" cy="8" r="2" />
          <circle cx="31" cy="9" r="2" />
          <circle cx="39" cy="12" r="2" />
          <path d="M11 30c3.5-1 18.5-1 22 0M12 33.5c6-1 15-1 21 0" fill="none" stroke={accent} strokeWidth={1.3} />
        </g>
      )}

      {type === 'k' && (
        <g fill={fill} stroke={stroke} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
          <path d="M22.5 11.63V6M20 8h5" fill="none" stroke={stroke} strokeWidth={2} />
          <path d="M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5" />
          <path d="M11.5 37c5.5 3.5 15.5 3.5 21 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4V27v-3.5c-3.5-7.5-13-10.5-16-4-3 6 5 10 5 10V37z" />
          <path d="M11.5 30c5.5-3 15.5-3 21 0M11.5 33.5c5.5-3 15.5-3 21 0M11.5 37c5.5-3 15.5-3 21 0" fill="none" stroke={accent} strokeWidth={1.35} />
        </g>
      )}
    </svg>
  );
}

const PROMO_PIECES = [
  { code: 'q', label: 'Queen' },
  { code: 'r', label: 'Rook' },
  { code: 'b', label: 'Bishop' },
  { code: 'n', label: 'Knight' },
];

export default function ChessBoard({
  fen,
  orientation = 'w',
  interactive = false,
  disabled = false,
  lastMove = null,
  inCheckColor = null,
  onMove,
}) {
  const [selected, setSelected] = useState(null);
  const [dragFrom, setDragFrom] = useState(null);
  const [pendingPromo, setPendingPromo] = useState(null); // { from, to, color }

  // Reset transient selection whenever position changes
  useEffect(() => {
    setSelected(null);
    setDragFrom(null);
    setPendingPromo(null);
  }, [fen]);

  const chess = useMemo(() => {
    try {
      return new Chess(fen);
    } catch {
      return new Chess();
    }
  }, [fen]);

  const board = chess.board();
  const activeColor = chess.turn();
  const canInteract = interactive && !disabled && typeof onMove === 'function';

  // Build map of square -> piece for fast lookup
  const pieceAt = useMemo(() => {
    const map = {};
    for (let r = 0; r < 8; r += 1) {
      for (let c = 0; c < 8; c += 1) {
        const piece = board[r][c];
        if (piece) map[piece.square] = piece;
      }
    }
    return map;
  }, [board]);

  const checkKingSquare = useMemo(() => {
    if (!inCheckColor) return null;
    for (let r = 0; r < 8; r += 1) {
      for (let c = 0; c < 8; c += 1) {
        const p = board[r][c];
        if (p && p.type === 'k' && p.color === inCheckColor) {
          return p.square;
        }
      }
    }
    return null;
  }, [board, inCheckColor]);

  const activeSource = selected || dragFrom;
  const legalMovesFromSource = useMemo(() => {
    if (!canInteract || !activeSource) return [];
    try {
      return chess.moves({ square: activeSource, verbose: true });
    } catch {
      return [];
    }
  }, [chess, canInteract, activeSource]);

  const legalTargetMap = useMemo(() => {
    const map = {};
    for (const m of legalMovesFromSource) {
      if (!map[m.to]) map[m.to] = [];
      map[m.to].push(m);
    }
    return map;
  }, [legalMovesFromSource]);

  const attemptMove = (from, to) => {
    const options = legalTargetMap[to];
    if (!options || !options.length) return false;
    const isPromo = options.some((m) => Boolean(m.promotion));
    if (isPromo) {
      setPendingPromo({ from, to, color: activeColor });
      return true;
    }
    setSelected(null);
    setDragFrom(null);
    onMove({ from, to });
    return true;
  };

  const handleSquareClick = (sq) => {
    if (!canInteract || pendingPromo) return;
    const piece = pieceAt[sq];

    if (selected) {
      if (selected === sq) {
        setSelected(null);
        return;
      }
      if (legalTargetMap[sq]) {
        attemptMove(selected, sq);
        return;
      }
      if (piece && piece.color === activeColor) {
        setSelected(sq);
        return;
      }
      setSelected(null);
      return;
    }

    if (piece && piece.color === activeColor) {
      setSelected(sq);
    }
  };

  const handleDragStart = (e, sq) => {
    if (!canInteract || pendingPromo) {
      e.preventDefault();
      return;
    }
    const piece = pieceAt[sq];
    if (!piece || piece.color !== activeColor) {
      e.preventDefault();
      return;
    }
    setSelected(sq);
    setDragFrom(sq);
    if (e.dataTransfer) {
      e.dataTransfer.setData('text/plain', sq);
      e.dataTransfer.effectAllowed = 'move';
    }
  };

  const handleDrop = (e, targetSq) => {
    e.preventDefault();
    if (!canInteract || pendingPromo) return;
    const fromSq = dragFrom || e.dataTransfer?.getData('text/plain');
    if (fromSq && fromSq !== targetSq) {
      // Compute legality directly from fromSq so drag without prior click always works
      let moves = [];
      try {
        moves = chess.moves({ square: fromSq, verbose: true });
      } catch {
        moves = [];
      }
      const matching = moves.filter((m) => m.to === targetSq);
      if (matching.length) {
        if (matching.some((m) => Boolean(m.promotion))) {
          setPendingPromo({ from: fromSq, to: targetSq, color: activeColor });
        } else {
          setSelected(null);
          setDragFrom(null);
          onMove({ from: fromSq, to: targetSq });
        }
        return;
      }
    }
    setDragFrom(null);
  };

  const displayRanks = orientation === 'b' ? [...RANKS].reverse() : RANKS;
  const displayFiles = orientation === 'b' ? [...FILES].reverse() : FILES;

  return (
    <div className="relative w-full aspect-square select-none rounded-xl overflow-hidden border-2 border-[#5c3a25] shadow-[0_14px_34px_rgba(0,0,0,0.38)]">
      <div className="grid grid-cols-8 grid-rows-8 w-full h-full">
        {displayRanks.map((rank, rIdx) => displayFiles.map((file, fIdx) => {
          const sq = `${file}${rank}`;
          const fileNum = FILES.indexOf(file);
          const rankNum = Number(rank);
          const isLight = (fileNum + rankNum) % 2 === 1;
          const piece = pieceAt[sq];
          const isSelected = selected === sq;
          const isLastFrom = lastMove?.from === sq;
          const isLastTo = lastMove?.to === sq;
          const isCheckedKing = checkKingSquare === sq;
          const legalOptions = legalTargetMap[sq];
          const isLegalTarget = Boolean(legalOptions && legalOptions.length);
          const isCapture = isLegalTarget && (Boolean(piece) || legalOptions.some((m) => m.flags?.includes('e')));
          const isOwnMovable = canInteract && piece && piece.color === activeColor;

          const baseBg = isLight ? '#ead8bc' : '#8b5e3c';

          return (
            <button
              key={sq}
              type="button"
              data-square={sq}
              aria-label={`${sq}${piece ? ` ${piece.color === 'w' ? 'White' : 'Black'} ${piece.type}` : ''}`}
              onClick={() => handleSquareClick(sq)}
              onDragOver={(e) => {
                if (canInteract) e.preventDefault();
              }}
              onDrop={(e) => handleDrop(e, sq)}
              style={{ backgroundColor: baseBg }}
              className={`relative w-full h-full flex items-center justify-center p-[6%] focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-300 ${
                canInteract ? (isOwnMovable || isLegalTarget ? 'cursor-pointer' : 'cursor-default') : 'cursor-default'
              }`}
            >
              {/* Last move highlight */}
              {(isLastFrom || isLastTo) && (
                <span className="pointer-events-none absolute inset-0 bg-amber-300/35" />
              )}

              {/* Selected square highlight */}
              {isSelected && (
                <span className="pointer-events-none absolute inset-0 bg-amber-400/50 ring-2 ring-inset ring-amber-200/80" />
              )}

              {/* King in check glow */}
              {isCheckedKing && (
                <span
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background: 'radial-gradient(circle, rgba(239,68,68,0.85) 0%, rgba(185,28,28,0.5) 55%, transparent 80%)',
                  }}
                />
              )}

              {/* Edge rank coordinate */}
              {fIdx === 0 && (
                <span
                  className="pointer-events-none absolute top-0.5 left-1 text-[9px] sm:text-[10px] font-bold leading-none opacity-75"
                  style={{ color: isLight ? '#6e472c' : '#f3e3c9' }}
                >
                  {rank}
                </span>
              )}

              {/* Edge file coordinate */}
              {rIdx === 7 && (
                <span
                  className="pointer-events-none absolute bottom-0.5 right-1 text-[9px] sm:text-[10px] font-bold leading-none opacity-75"
                  style={{ color: isLight ? '#6e472c' : '#f3e3c9' }}
                >
                  {file}
                </span>
              )}

              {/* Piece sprite */}
              {piece && (
                <span
                  draggable={isOwnMovable}
                  onDragStart={(e) => handleDragStart(e, sq)}
                  onDragEnd={() => setDragFrom(null)}
                  className={`relative z-10 w-full h-full flex items-center justify-center transition-transform ${
                    isSelected ? 'scale-105' : ''
                  }`}
                >
                  <ChessPieceSvg color={piece.color} type={piece.type} />
                </span>
              )}

              {/* Legal quiet move dot */}
              {isLegalTarget && !isCapture && (
                <span className="pointer-events-none relative z-20 w-[28%] h-[28%] rounded-full bg-slate-900/35 ring-1 ring-white/25" />
              )}

              {/* Legal capture ring */}
              {isLegalTarget && isCapture && (
                <span className="pointer-events-none absolute inset-[5%] z-20 rounded-full border-[3.5px] sm:border-[4.5px] border-slate-900/40" />
              )}
            </button>
          );
        }))}
      </div>

      {/* Pawn promotion picker overlay */}
      {pendingPromo && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/55 backdrop-blur-[2px] p-4">
          <div className="rounded-2xl border border-amber-400/50 bg-[#181410]/95 p-4 shadow-2xl text-center space-y-3 max-w-xs w-full">
            <p className="text-sm font-semibold text-amber-100">Promote pawn to…</p>
            <div className="grid grid-cols-4 gap-2">
              {PROMO_PIECES.map((pp) => (
                <button
                  key={pp.code}
                  type="button"
                  onClick={() => {
                    const movePayload = {
                      from: pendingPromo.from,
                      to: pendingPromo.to,
                      promotion: pp.code,
                    };
                    setPendingPromo(null);
                    setSelected(null);
                    setDragFrom(null);
                    onMove(movePayload);
                  }}
                  className="rounded-xl border border-amber-300/30 bg-[#ead8bc]/15 hover:bg-amber-400/25 p-2 flex flex-col items-center gap-1 transition-colors"
                >
                  <span className="w-10 h-10 block">
                    <ChessPieceSvg color={pendingPromo.color} type={pp.code} />
                  </span>
                  <span className="text-[11px] font-medium text-amber-100">{pp.label}</span>
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setPendingPromo(null)}
              className="text-xs text-slate-400 hover:text-white"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
