import { useEffect, useRef } from 'react';
import {
  BUILDINGS,
  COACH_TIERS,
  GATE_TILE,
  GRID_SIZE,
  SPRITE_FILES,
  expansionTileCost,
  formatMoney,
  formatTimer,
  getHqSpriteForEra,
  isAdjacentToOwned,
  isValidTile,
  parseTileKey,
  spriteUrl,
  tileKey,
} from '../lib/cozyDepotData';

export const TILE_W = 128;
export const TILE_H = 64;
const HW = TILE_W / 2;
const HH = TILE_H / 2;
const ISO_ANGLE = Math.atan2(1, 2);

function isoToWorld(gx, gy) {
  return {
    wx: (gx - gy) * HW,
    wy: (gx + gy) * HH,
  };
}

function drawIsoQuad(ctx, x0, y0, x1, y1) {
  const p0 = isoToWorld(x0, y0);
  const p1 = isoToWorld(x1, y0);
  const p2 = isoToWorld(x1, y1);
  const p3 = isoToWorld(x0, y1);
  ctx.beginPath();
  ctx.moveTo(p0.wx, p0.wy);
  ctx.lineTo(p1.wx, p1.wy);
  ctx.lineTo(p2.wx, p2.wy);
  ctx.lineTo(p3.wx, p3.wy);
  ctx.closePath();
}

function worldToIso(wx, wy) {
  return {
    gx: (wx / HW + wy / HH) / 2,
    gy: (wy / HH - wx / HW) / 2,
  };
}

function drawDiamond(ctx, cx, cy, hw = HW, hh = HH) {
  ctx.beginPath();
  ctx.moveTo(cx, cy - hh);
  ctx.lineTo(cx + hw, cy);
  ctx.lineTo(cx, cy + hh);
  ctx.lineTo(cx - hw, cy);
  ctx.closePath();
}

function hash2d(x, y) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

/** Smoothly interpolate between an array of {gx, gy} waypoints at constant arc-length speed. */
function samplePolyline(pts, t) {
  if (!pts.length) return { gx: 0, gy: 0, dx: 1, dy: 0 };
  if (pts.length === 1) return { ...pts[0], dx: 1, dy: 0 };
  const clamped = Math.max(0, Math.min(1, t));
  const segLens = [];
  let totalLen = 0;
  for (let i = 0; i < pts.length - 1; i += 1) {
    const len = Math.hypot(pts[i + 1].gx - pts[i].gx, pts[i + 1].gy - pts[i].gy);
    segLens.push(len);
    totalLen += len;
  }
  if (totalLen <= 0.0001) return { ...pts[0], dx: 1, dy: 0 };
  const targetDist = clamped * totalLen;
  let accum = 0;
  for (let i = 0; i < segLens.length; i += 1) {
    const len = segLens[i];
    if (accum + len >= targetDist || i === segLens.length - 1) {
      const local = len > 0.0001 ? (targetDist - accum) / len : 0;
      const a = pts[i];
      const b = pts[i + 1];
      return {
        gx: a.gx + (b.gx - a.gx) * local,
        gy: a.gy + (b.gy - a.gy) * local,
        dx: b.gx - a.gx,
        dy: b.gy - a.gy,
      };
    }
    accum += len;
  }
  const last = pts[pts.length - 1];
  const prev = pts[pts.length - 2];
  return { gx: last.gx, gy: last.gy, dx: last.gx - prev.gx, dy: last.gy - prev.gy };
}

function getEffectiveTimeOfDay(pref) {
  if (pref && pref !== 'auto') return pref;
  const h = new Date().getHours();
  if (h >= 19 || h < 6) return 'dusk';
  if (h >= 16 || h < 9) return 'golden';
  return 'morning';
}

const TIME_PALETTES = {
  morning: {
    skyTop: '#a7d8f0',
    skyMid: '#d9efc8',
    skyBot: '#91c772',
    meadowA: '#8ac067',
    meadowB: '#80b65e',
    ambient: null,
    duskGlow: 0,
  },
  golden: {
    skyTop: '#f3d7a8',
    skyMid: '#f7e5be',
    skyBot: '#a7c66e',
    meadowA: '#93be5d',
    meadowB: '#88b353',
    ambient: 'rgba(255, 196, 112, 0.09)',
    duskGlow: 0.35,
  },
  dusk: {
    skyTop: '#2c3d63',
    skyMid: '#5a5b7c',
    skyBot: '#465d4f',
    meadowA: '#557249',
    meadowB: '#4d6842',
    ambient: 'rgba(28, 36, 78, 0.32)',
    duskGlow: 1.0,
  },
};

const YARD_THEMES = {
  gravel: { a: '#e6d8be', b: '#ded0b4', stroke: 'rgba(130, 108, 72, 0.25)' },
  stone: { a: '#ded7c8', b: '#d5cdbd', stroke: 'rgba(105, 96, 80, 0.28)' },
  tarmac: { a: '#8c949e', b: '#828a94', stroke: 'rgba(42, 48, 56, 0.28)' },
  heritage: { a: '#dcd0ba', b: '#d2c4ab', stroke: 'rgba(122, 92, 54, 0.3)' },
};

const SPRITE_DRAW_SIZES = {
  hq_age1: { w: 146, offsetY: 28 },
  hq_age2: { w: 162, offsetY: 28 },
  hq_age3: { w: 176, offsetY: 30 },
  workshop: { w: 152, offsetY: 28 },
  fuel: { w: 148, offsetY: 28 },
  canteen: { w: 132, offsetY: 26 },
  decor_gate: { w: 136, offsetY: 24 },
  tree_oak: { h: 128, offsetY: 18 },
  tree_autumn: { h: 126, offsetY: 18 },
  coach_red: { w: 80, offsetX: -3, offsetY: 13 },
  coach_green: { w: 82, offsetX: -3, offsetY: 13 },
  coach_ev: { w: 86, offsetX: -3, offsetY: 14 },
};

/**
 * Hand-inked 2:1 isometric rear-3/4 coach renderer facing NW (nose top-left, rear panel bottom-right).
 * Mirror with ctx.scale(-1, 1) to produce NE. Matches our 3 coach liveries, ink outlines & dusk tail lights.
 */
function drawCoachRearNW(ctx, tierId, dw, offsetX, offsetY, duskGlow = 0) {
  const isEv = tierId === 'ev';
  const isGreen = tierId === 'heritage';

  const palette = isGreen
    ? {
      body: '#22763a',
      rear: '#195a2c',
      roof: '#318e4b',
      stripe: '#f0e2be',
      stripeAccent: '#c9a646',
    }
    : isEv
      ? {
        body: '#b32b24',
        rear: '#8f201a',
        roof: '#f1dfb5',
        upperBody: '#f1dfb5',
        upperRear: '#e3cc98',
        stripe: '#5b8a4e',
        stripeAccent: '#f1dfb5',
      }
      : {
        body: '#c1342a',
        rear: '#9c2119',
        roof: '#da4b3d',
        stripe: '#f4e3bd',
        stripeAccent: '#d4a644',
      };

  // Isometric box axes in local coords (origin = bay floor center, offset applied)
  const ox = offsetX;
  const oy = offsetY - 4;
  // Length vector along NW (-gx, -gy)
  const Lx = -dw * 0.62;
  const Ly = -dw * 0.31;
  // Width vector across rear panel (NE/SW axis)
  const Wx = dw * 0.29;
  const Wy = -dw * 0.145;
  const H = isEv ? dw * 0.44 : dw * 0.31;

  // Rear face bottom corners (facing bottom-right camera), centered cleanly inside bay diamond
  const rbL = { x: ox + dw * 0.17, y: oy + dw * 0.01 };
  const rbR = { x: rbL.x + Wx, y: rbL.y + Wy };
  // Front-left bottom corner (pointing NW away)
  const fbL = { x: rbL.x + Lx, y: rbL.y + Ly };

  // Helper to get any height point
  const up = (p, h) => ({ x: p.x, y: p.y - h });
  const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

  const rtL = up(rbL, H);
  const rtR = up(rbR, H);
  const ftL = up(fbL, H);
  const ftR = { x: ftL.x + Wx, y: ftL.y + Wy };

  const poly = (pts, fill, stroke = '#3b221a', lw = 1.6) => {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lw;
      ctx.lineJoin = 'round';
      ctx.stroke();
    }
  };

  // Side flank (left face, pointing bottom-left toward camera)
  poly([fbL, rbL, rtL, ftL], palette.body);

  // Double-decker champagne upper half on side
  if (isEv) {
    poly([up(fbL, H * 0.48), up(rbL, H * 0.48), rtL, ftL], palette.upperBody, null);
    // Emerald leaf accent stripe
    poly([up(fbL, H * 0.45), up(rbL, H * 0.45), up(rbL, H * 0.54), up(fbL, H * 0.54)], palette.stripe, null);
  } else {
    // Flowing cream & gold swoosh along lower side
    const s1 = up(lerp(fbL, rbL, 0.04), H * 0.46);
    const s2 = up(lerp(fbL, rbL, 0.45), H * 0.34);
    const s3 = up(lerp(fbL, rbL, 0.96), H * 0.28);
    ctx.strokeStyle = palette.stripe;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(s1.x, s1.y);
    ctx.quadraticCurveTo(s2.x, s2.y, s3.x, s3.y);
    ctx.stroke();
    ctx.strokeStyle = palette.stripeAccent;
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }

  // Panoramic side windows (lower/single deck)
  const wBot = isEv ? H * 0.17 : H * 0.50;
  const wTop = isEv ? H * 0.41 : H * 0.84;
  poly([up(lerp(fbL, rbL, 0.06), wBot), up(lerp(fbL, rbL, 0.93), wBot), up(lerp(fbL, rbL, 0.93), wTop), up(lerp(fbL, rbL, 0.06), wTop)], '#323c46', '#261a14', 1.2);
  // Subtle sky reflection stripes
  ctx.strokeStyle = 'rgba(210, 232, 245, 0.32)';
  ctx.lineWidth = 2;
  for (const t of [0.22, 0.52, 0.78]) {
    const a = up(lerp(fbL, rbL, t), wBot + 1.5);
    const b = up(lerp(fbL, rbL, t + 0.09), wTop - 1.5);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  // Upper deck panoramic side windows for EV double-decker
  if (isEv) {
    poly([up(lerp(fbL, rbL, 0.06), H * 0.58), up(lerp(fbL, rbL, 0.93), H * 0.58), up(lerp(fbL, rbL, 0.93), H * 0.87), up(lerp(fbL, rbL, 0.06), H * 0.87)], '#2c3a47', '#261a14', 1.2);
  }

  // Side outline refresh
  poly([fbL, rbL, rtL, ftL], null, '#3b221a', 1.5);

  // Side alloy wheels
  for (const t of [0.25, 0.76]) {
    const wc = lerp(fbL, rbL, t);
    ctx.save();
    ctx.translate(wc.x, wc.y + 0.5);
    ctx.fillStyle = '#1f1e1d';
    ctx.strokeStyle = '#141210';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(0, 0, dw * 0.062, dw * 0.072, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.ellipse(0, 0, dw * 0.032, dw * 0.038, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Sculpted rear back panel (facing bottom-right)
  poly([rbL, rbR, rtR, rtL], palette.rear, '#3b221a', 1.6);
  if (isEv) {
    poly([up(rbL, H * 0.48), up(rbR, H * 0.48), rtR, rtL], palette.upperRear, '#3b221a', 1.2);
    // Upper rear sightseeing glass
    poly([up(lerp(rbL, rbR, 0.14), H * 0.58), up(lerp(rbL, rbR, 0.86), H * 0.58), up(lerp(rbL, rbR, 0.86), H * 0.84), up(lerp(rbL, rbR, 0.14), H * 0.84)], '#2a3542', '#261a14', 1.1);
  } else {
    // Tinted rear window
    poly([up(lerp(rbL, rbR, 0.14), H * 0.54), up(lerp(rbL, rbR, 0.86), H * 0.54), up(lerp(rbL, rbR, 0.86), H * 0.80), up(lerp(rbL, rbR, 0.14), H * 0.80)], '#2a3542', '#261a14', 1.1);
    // Tiny cream stripe across mid rear
    ctx.strokeStyle = palette.stripe;
    ctx.lineWidth = 2;
    const rsL = up(lerp(rbL, rbR, 0.06), H * 0.40);
    const rsR = up(lerp(rbL, rbR, 0.94), H * 0.40);
    ctx.beginPath();
    ctx.moveTo(rsL.x, rsL.y);
    ctx.lineTo(rsR.x, rsR.y);
    ctx.stroke();
  }

  // Sunlit roof top
  poly([ftL, rtL, rtR, ftR], palette.roof, '#3b221a', 1.5);
  if (isEv) {
    // Panoramic tinted glass roof skylight panels
    poly([lerp(ftL, ftR, 0.16), lerp(rtL, rtR, 0.16), lerp(rtL, rtR, 0.84), lerp(ftL, ftR, 0.84)], '#334155', '#2a1d17', 1);
  } else {
    // Two tidy roof hatches
    for (const t of [0.28, 0.66]) {
      const p1 = lerp(lerp(ftL, rtL, t), lerp(ftR, rtR, t), 0.25);
      const p2 = lerp(lerp(ftL, rtL, t), lerp(ftR, rtR, t), 0.75);
      const p3 = lerp(lerp(ftL, rtL, t + 0.15), lerp(ftR, rtR, t + 0.15), 0.75);
      const p4 = lerp(lerp(ftL, rtL, t + 0.15), lerp(ftR, rtR, t + 0.15), 0.25);
      poly([p1, p2, p3, p4], 'rgba(255,255,255,0.16)', '#3b221a', 0.9);
    }
  }

  // Rear dark chrome bumper
  poly([up(rbL, 0), up(rbR, 0), up(rbR, H * 0.12), up(rbL, H * 0.12)], '#2f343a', '#1f1916', 1.1);

  // Rear yellow UK number plate
  const plL = up(lerp(rbL, rbR, 0.34), H * 0.18);
  const plR = up(lerp(rbL, rbR, 0.66), H * 0.18);
  const plTR = up(lerp(rbL, rbR, 0.66), H * 0.27);
  const plTL = up(lerp(rbL, rbR, 0.34), H * 0.27);
  poly([plL, plR, plTR, plTL], '#facc15', '#3b221a', 0.9);

  // Glowing red horizontal LED tail-light clusters
  const tlPairs = [
    [0.06, 0.26],
    [0.74, 0.94],
  ];
  for (const [t0, t1] of tlPairs) {
    const a = up(lerp(rbL, rbR, t0), H * 0.24);
    const b = up(lerp(rbL, rbR, t1), H * 0.24);
    const c = up(lerp(rbL, rbR, t1), H * 0.31);
    const d = up(lerp(rbL, rbR, t0), H * 0.31);
    if (duskGlow > 0.1) {
      ctx.save();
      ctx.shadowColor = 'rgba(239, 68, 68, 0.95)';
      ctx.shadowBlur = 10 * duskGlow;
      poly([a, b, c, d], '#ef4444', '#7f1d1d', 0.8);
      ctx.restore();
    } else {
      poly([a, b, c, d], '#ef4444', '#7f1d1d', 0.8);
    }
  }
}

/** Hand-inked cozy British courtyard flowerbed, oak bench & Victorian lamp matching our sprite palette. */
function drawCozyGarden(ctx, duskGlow = 0, alpha = 1) {
  ctx.save();
  ctx.globalAlpha *= alpha;

  // Soft ground contact shadow
  ctx.fillStyle = 'rgba(28, 22, 16, 0.24)';
  ctx.beginPath();
  ctx.ellipse(0, 4, 42, 18, 0, 0, Math.PI * 2);
  ctx.fill();

  // Stone-edged isometric flowerbed diamond
  drawDiamond(ctx, -6, 0, 34, 16);
  ctx.fillStyle = '#c8beaa';
  ctx.strokeStyle = '#3b2b1e';
  ctx.lineWidth = 2;
  ctx.fill();
  ctx.stroke();

  // Rich soil inside bed
  drawDiamond(ctx, -6, -1, 28, 12.5);
  ctx.fillStyle = '#5c4028';
  ctx.fill();

  // Lush foliage tufts
  const tufts = [
    [-20, -2, 8, '#4d7c3f'],
    [-8, -7, 9, '#5b8c49'],
    [6, -3, 8, '#47723b'],
    [-12, 3, 7, '#60944b'],
    [-1, 5, 7, '#4f7d41'],
  ];
  for (const [tx, ty, r, col] of tufts) {
    ctx.fillStyle = col;
    ctx.strokeStyle = '#332519';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(tx, ty, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // English blooms (lavender, marigolds, crimson roses)
  const blooms = [
    [-22, -5, '#c084fc'], [-17, -2, '#facc15'], [-12, -9, '#e11d48'],
    [-6, -6, '#fb923c'], [-1, -8, '#a855f7'], [5, -5, '#e11d48'],
    [-14, 1, '#fef08a'], [-4, 1, '#f43f5e'], [2, 2, '#c084fc'],
    [-9, 6, '#fbbf24'], [9, -1, '#fde047'],
  ];
  for (const [fx, fy, col] of blooms) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(fx, fy, 3.1, 0, Math.PI * 2);
    ctx.fill();
  }

  // Warm honey-oak slatted park bench
  ctx.strokeStyle = '#3b2819';
  ctx.lineWidth = 1.8;
  // Legs
  ctx.fillStyle = '#2d2926';
  ctx.fillRect(-16, -2, 3, 9);
  ctx.fillRect(0, 4, 3, 9);
  // Seat & backrest
  ctx.fillStyle = '#b47439';
  ctx.beginPath();
  ctx.moveTo(-19, -5);
  ctx.lineTo(3, 5);
  ctx.lineTo(9, 1);
  ctx.lineTo(-13, -9);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#c88948';
  ctx.beginPath();
  ctx.moveTo(-14, -17);
  ctx.lineTo(8, -7);
  ctx.lineTo(8, -1);
  ctx.lineTo(-14, -11);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Vintage cast-iron Victorian streetlamp on the right side
  ctx.fillStyle = '#2c2926';
  ctx.strokeStyle = '#1f1914';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.ellipse(24, -1, 5.5, 3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillRect(22, -48, 4, 48);
  // Lamp crossbar
  ctx.fillRect(19, -42, 10, 2.5);
  // Glowing glass lantern head
  ctx.fillStyle = duskGlow > 0.2 ? '#fef08a' : '#fde68a';
  ctx.strokeStyle = '#2c2926';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(18, -48);
  ctx.lineTo(30, -48);
  ctx.lineTo(28, -59);
  ctx.lineTo(20, -59);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Lantern cap
  ctx.fillStyle = '#2c2926';
  ctx.beginPath();
  ctx.moveTo(16, -59);
  ctx.lineTo(32, -59);
  ctx.lineTo(24, -66);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

/** Build a smooth waypoint path from a bay to the country highway via the gate (BFS over roadSet). */
function buildDriveOutPath(bay, roadSet = new Set()) {
  const bx = bay?.x ?? 3;
  const by = bay?.y ?? 5;
  const startKey = tileKey(bx, by);
  const goalKey = tileKey(GATE_TILE.x, GATE_TILE.y);

  // BFS from bay -> adjacent road tiles -> GATE_TILE
  let path = null;
  if (startKey === goalKey) {
    path = [{ gx: bx, gy: by }];
  } else {
    const queue = [[{ gx: bx, gy: by }]];
    const visited = new Set([startKey]);
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    while (queue.length) {
      const cur = queue.shift();
      const head = cur[cur.length - 1];
      for (const [dx, dy] of dirs) {
        const nx = head.gx + dx;
        const ny = head.gy + dy;
        const nk = tileKey(nx, ny);
        if (visited.has(nk)) continue;
        if (nk === goalKey) {
          path = [...cur, { gx: nx, gy: ny }];
          queue.length = 0;
          break;
        }
        if (roadSet.has(nk)) {
          visited.add(nk);
          queue.push([...cur, { gx: nx, gy: ny }]);
        }
      }
    }
  }

  // Fallback L-path if the bay isn't connected to the gate by road tiles yet
  if (!path) {
    path = [{ gx: bx, gy: by }];
    if (by < GATE_TILE.y) {
      path.push({ gx: bx, gy: Math.min(GATE_TILE.y - 1, by) });
      path.push({ gx: GATE_TILE.x, gy: Math.max(by, GATE_TILE.y - 1) });
    } else if (by > GATE_TILE.y) {
      path.push({ gx: bx, gy: GATE_TILE.y });
    }
    path.push({ gx: GATE_TILE.x, gy: GATE_TILE.y });
  }

  path.push({ gx: GATE_TILE.x, gy: GATE_TILE.y + 1 });
  path.push({ gx: GATE_TILE.x, gy: GRID_SIZE + 0.8 });
  return path;
}

function getPlacementDrawSpec(key, era) {
  if (key === 'hq') return SPRITE_DRAW_SIZES[getHqSpriteForEra(era)] || SPRITE_DRAW_SIZES.hq_age1;
  return SPRITE_DRAW_SIZES[key] || { w: 120, offsetY: 14 };
}

function getSpriteForPlacement(key, era) {
  if (key === 'hq') return getHqSpriteForEra(era);
  return BUILDINGS[key]?.sprite || key;
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

export default function CozyDepotCanvas({
  state,
  activeTool = null, // { mode: 'build', key } | { mode: 'move', id, key } | { mode: 'expand' } | null
  selectedId = null, // placement id or coach id
  timeOfDay = 'auto',
  simSpeed = 1,
  recenterNonce = 0,
  zoomNonce = null, // { delta, seq }
  fxQueueRef = null, // ref to array of { type, x, y, text, color }
  onTileClick,
  onCollectCoach,
  onSelectPlacement,
  onSelectCoach,
  onHoverChange,
  onCoachAnimDone,
  className = '',
}) {
  const canvasRef = useRef(null);
  const stateRef = useRef(state);
  const propsRef = useRef({});
  stateRef.current = state;
  propsRef.current = {
    activeTool,
    selectedId,
    timeOfDay,
    simSpeed,
    onTileClick,
    onCollectCoach,
    onSelectPlacement,
    onSelectCoach,
    onHoverChange,
    onCoachAnimDone,
  };

  // Camera centered around the starter 4x4 yard (gx=4.5, gy=4.8)
  const centerWorld = isoToWorld(4.5, 4.9);
  const camRef = useRef({
    x: centerWorld.wx,
    y: centerWorld.wy,
    targetX: centerWorld.wx,
    targetY: centerWorld.wy,
    zoom: 1.02,
    targetZoom: 1.02,
  });

  const spritesRef = useRef({});
  const hoverTileRef = useRef(null);
  const dragRef = useRef({ active: false, moved: false, startX: 0, startY: 0, camX: 0, camY: 0 });
  const particlesRef = useRef([]);
  const floatsRef = useRef([]);
  const smokeRef = useRef([]);
  const bubblesRef = useRef([]);
  const cloudsRef = useRef(
    Array.from({ length: 6 }, (_, i) => ({
      x: i * 320 - 300,
      y: 45 + (i % 3) * 58,
      rx: 80 + (i % 3) * 32,
      ry: 24 + (i % 2) * 10,
      speed: 8 + (i % 4) * 3.5,
      alpha: 0.24 + (i % 3) * 0.06,
    })),
  );
  const birdsRef = useRef(
    Array.from({ length: 4 }, (_, i) => ({
      x: i * 280,
      y: 70 + (i % 3) * 36,
      speed: 22 + (i % 3) * 8,
      phase: i * 1.9,
    })),
  );
  const staffRef = useRef([]);
  const collectBubblesRef = useRef([]); // screen-space clickable collect pills
  const coachAnimRef = useRef({}); // coachId -> { kind: 'out'|'in', startedAt, durationMs }
  const placedPopRef = useRef({}); // placementId -> timestamp

  // Preload all sprites once
  useEffect(() => {
    let cancelled = false;
    Object.keys(SPRITE_FILES).forEach((key) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        if (!cancelled) spritesRef.current[key] = img;
      };
      img.src = spriteUrl(key);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Recenter camera on request
  useEffect(() => {
    if (!recenterNonce) return;
    const c = isoToWorld(4.5, 4.9);
    camRef.current.targetX = c.wx;
    camRef.current.targetY = c.wy;
    camRef.current.targetZoom = 1.02;
  }, [recenterNonce]);

  // Toolbar zoom +/- buttons
  useEffect(() => {
    if (!zoomNonce) return;
    camRef.current.targetZoom = Math.max(0.65, Math.min(1.65, camRef.current.targetZoom + zoomNonce.delta));
  }, [zoomNonce]);

  // Seed cozy strolling yard staff
  useEffect(() => {
    const colors = ['#b91c1c', '#f59e0b', '#0f766e', '#1d4ed8', '#be123c'];
    const targetCount = Math.min(5, Math.max(2, (state?.era || 1) + 1));
    while (staffRef.current.length < targetCount) {
      const i = staffRef.current.length;
      staffRef.current.push({
        id: i,
        gx: 4.5 + (i % 2) * 0.6,
        gy: 4.8 + Math.floor(i / 2) * 0.4,
        tx: 5,
        ty: 5,
        wait: 0.5 + i * 0.7,
        jacket: colors[i % colors.length],
        phase: i * 1.4,
      });
    }
  }, [state?.era]);

  // Track newly placed buildings for bounce pop-in + coach drive animations
  useEffect(() => {
    const now = performance.now();
    for (const p of state?.placements || []) {
      if (p.placedAt && Date.now() - p.placedAt < 1200 && !placedPopRef.current[p.id]) {
        placedPopRef.current[p.id] = now;
        const { wx, wy } = isoToWorld(p.x, p.y);
        for (let i = 0; i < 10; i += 1) {
          const ang = (Math.PI * 2 * i) / 10 + Math.random() * 0.3;
          particlesRef.current.push({
            wx: wx + Math.cos(ang) * 18,
            wy: wy + Math.sin(ang) * 9,
            vx: Math.cos(ang) * (25 + Math.random() * 30),
            vy: Math.sin(ang) * 12 - 14 - Math.random() * 14,
            life: 0.65,
            max: 0.65,
            size: 4 + Math.random() * 4,
            color: 'rgba(243, 232, 206, 0.85)',
            kind: 'dust',
          });
        }
      }
    }
    for (const c of state?.coaches || []) {
      if (c.status === 'driving_out' && !coachAnimRef.current[c.id]) {
        coachAnimRef.current[c.id] = { kind: 'out', startedAt: now, durationMs: 2800 };
      } else if (c.status === 'driving_in' && (!coachAnimRef.current[c.id] || coachAnimRef.current[c.id].kind !== 'in')) {
        coachAnimRef.current[c.id] = { kind: 'in', startedAt: now, durationMs: 2600 };
      } else if (c.status === 'idle' || c.status === 'ready' || c.status === 'on_route') {
        delete coachAnimRef.current[c.id];
      }
    }
  }, [state?.placements, state?.coaches]);

  // Helper to convert pointer event into canvas CSS coords & world/tile coords
  function pointerToTile(e) {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const cam = camRef.current;
    const wx = (sx - rect.width / 2) / cam.zoom + cam.x;
    const wy = (sy - rect.height / 2) / cam.zoom + cam.y;
    const { gx, gy } = worldToIso(wx, wy);
    const tx = Math.round(gx);
    const ty = Math.round(gy);
    return { sx, sy, wx, wy, gx, gy, tx, ty, inside: isValidTile(tx, ty) };
  }

  function handlePointerDown(e) {
    if (e.button === 2) return;
    canvasRef.current?.setPointerCapture?.(e.pointerId);
    dragRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      camX: camRef.current.targetX,
      camY: camRef.current.targetY,
    };
  }

  function handlePointerMove(e) {
    const info = pointerToTile(e);
    if (info) {
      const prev = hoverTileRef.current;
      hoverTileRef.current = info.inside ? { x: info.tx, y: info.ty } : null;
      if (propsRef.current.onHoverChange && (prev?.x !== hoverTileRef.current?.x || prev?.y !== hoverTileRef.current?.y)) {
        propsRef.current.onHoverChange(hoverTileRef.current);
      }
    }
    if (dragRef.current.active) {
      const dx = e.clientX - dragRef.current.startX;
      const dy = e.clientY - dragRef.current.startY;
      if (Math.hypot(dx, dy) > 6) dragRef.current.moved = true;
      if (dragRef.current.moved) {
        const z = camRef.current.zoom;
        camRef.current.targetX = Math.max(-720, Math.min(720, dragRef.current.camX - dx / z));
        camRef.current.targetY = Math.max(0, Math.min(720, dragRef.current.camY - dy / z));
      }
    }
  }

  function handlePointerUp(e) {
    const wasDrag = dragRef.current.moved;
    dragRef.current.active = false;
    dragRef.current.moved = false;
    if (wasDrag || e.button === 2) return;

    const info = pointerToTile(e);
    if (!info) return;
    const { activeTool: tool, onCollectCoach: collect, onTileClick: tileClick, onSelectPlacement: selectP, onSelectCoach: selectC } = propsRef.current;

    // 1. Check floating golden Collect bubbles first (always easy to tap!)
    for (const b of collectBubblesRef.current) {
      if (Math.hypot(info.sx - b.sx, info.sy - b.sy) <= b.r + 6) {
        collect?.(b.coachId);
        return;
      }
    }

    if (!info.inside) return;

    // 2. If a placement / move / expand tool is active, delegate straight to tileClick
    if (tool) {
      tileClick?.(info.tx, info.ty);
      return;
    }

    const st = stateRef.current;
    const ownedSet = new Set(st?.ownedTiles || []);
    const tk = tileKey(info.tx, info.ty);

    // 3. Clicking an adjacent unowned meadow tile opens/triggers expansion directly
    if (!ownedSet.has(tk)) {
      if (isAdjacentToOwned(ownedSet, info.tx, info.ty)) {
        tileClick?.(info.tx, info.ty);
      }
      return;
    }

    // 4. Check if there is a coach parked/ready in a bay on this tile
    const bayOnTile = (st?.placements || []).find((p) => p.type === 'bay' && p.x === info.tx && p.y === info.ty);
    if (bayOnTile) {
      const coachHere = (st?.coaches || []).find((c) => c.bayId === bayOnTile.id);
      if (coachHere) {
        if (coachHere.status === 'ready') {
          collect?.(coachHere.id);
          return;
        }
        selectC?.(coachHere.id);
        return;
      }
      selectP?.(bayOnTile.id);
      return;
    }

    // 5. Check building / tree / garden on tile
    const hitPlacement = (st?.placements || []).find((p) => p.x === info.tx && p.y === info.ty);
    if (hitPlacement) {
      selectP?.(hitPlacement.id);
      return;
    }

    tileClick?.(info.tx, info.ty);
  }

  function handlePointerLeave() {
    dragRef.current.active = false;
    hoverTileRef.current = null;
    propsRef.current.onHoverChange?.(null);
  }

  function handleWheel(e) {
    e.preventDefault();
    const factor = e.deltaY > 0 ? -0.09 : 0.09;
    camRef.current.targetZoom = Math.max(0.65, Math.min(1.65, camRef.current.targetZoom + factor));
  }

  // Main 60fps Canvas loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    let rafId = 0;
    let lastTs = performance.now();

    const frame = (ts) => {
      const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;
      const st = stateRef.current;
      const { activeTool: tool, selectedId: selId, timeOfDay: todPref, onCoachAnimDone: animDone } = propsRef.current;
      const nowMs = Date.now();

      // Resize canvas cleanly to HiDPI
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const cw = canvas.clientWidth || 960;
      const ch = canvas.clientHeight || 600;
      if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) {
        canvas.width = Math.round(cw * dpr);
        canvas.height = Math.round(ch * dpr);
      }

      // Smooth camera interpolation
      const cam = camRef.current;
      const lerp = 1 - Math.pow(0.001, dt);
      cam.x += (cam.targetX - cam.x) * lerp;
      cam.y += (cam.targetY - cam.y) * lerp;
      cam.zoom += (cam.targetZoom - cam.zoom) * lerp;

      // Consume any queued visual effects (floating texts / sparkles)
      if (fxQueueRef?.current?.length) {
        while (fxQueueRef.current.length) {
          const ev = fxQueueRef.current.shift();
          const { wx, wy } = isoToWorld(ev.x ?? 4.5, ev.y ?? 4.5);
          if (ev.text) {
            floatsRef.current.push({
              wx,
              wy: wy - 56,
              text: ev.text,
              color: ev.color || '#fef08a',
              life: 1.55,
              max: 1.55,
            });
          }
          if (ev.type === 'collect' || ev.type === 'era') {
            const count = ev.type === 'era' ? 28 : 14;
            for (let i = 0; i < count; i += 1) {
              const ang = (Math.PI * 2 * i) / count + Math.random() * 0.25;
              const spd = (ev.type === 'era' ? 95 : 55) + Math.random() * 55;
              particlesRef.current.push({
                wx,
                wy: wy - 32,
                vx: Math.cos(ang) * spd,
                vy: Math.sin(ang) * spd * 0.5 - 65 - Math.random() * 45,
                life: 0.9 + Math.random() * 0.4,
                max: 1.3,
                size: ev.type === 'era' ? 5 : 4,
                color: i % 2 === 0 ? '#fbbf24' : '#fef08a',
                kind: 'sparkle',
              });
            }
          }
        }
      }

      // Tick coach driving out / driving in animations
      for (const [cid, anim] of Object.entries(coachAnimRef.current)) {
        if (ts - anim.startedAt >= anim.durationMs) {
          delete coachAnimRef.current[cid];
          animDone?.(cid, anim.kind);
        }
      }

      const tod = getEffectiveTimeOfDay(todPref);
      const pal = TIME_PALETTES[tod] || TIME_PALETTES.morning;

      ctx.save();
      ctx.scale(dpr, dpr);

      // 1. Soft sunlit British countryside sky / meadow backdrop
      const bgGrad = ctx.createLinearGradient(0, 0, 0, ch);
      bgGrad.addColorStop(0, pal.skyTop);
      bgGrad.addColorStop(0.24, pal.skyMid);
      bgGrad.addColorStop(0.55, pal.skyBot);
      bgGrad.addColorStop(1, pal.meadowB);
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, cw, ch);

      // Soft distant clouds drifting across the top horizon
      for (const cl of cloudsRef.current) {
        cl.x += cl.speed * dt;
        if (cl.x - cl.rx > cw + 140) cl.x = -cl.rx - 140;
        ctx.fillStyle = tod === 'dusk' ? `rgba(214, 200, 230, ${cl.alpha * 0.45})` : `rgba(255, 252, 240, ${cl.alpha})`;
        ctx.beginPath();
        ctx.ellipse(cl.x, cl.y, cl.rx, cl.ry, 0, 0, Math.PI * 2);
        ctx.ellipse(cl.x - cl.rx * 0.45, cl.y + 6, cl.rx * 0.55, cl.ry * 0.72, 0, 0, Math.PI * 2);
        ctx.ellipse(cl.x + cl.rx * 0.42, cl.y + 5, cl.rx * 0.52, cl.ry * 0.76, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Gentle soaring birds
      ctx.strokeStyle = tod === 'dusk' ? 'rgba(22, 26, 48, 0.5)' : 'rgba(65, 78, 52, 0.45)';
      ctx.lineWidth = 1.6;
      for (const bd of birdsRef.current) {
        bd.x += bd.speed * dt;
        if (bd.x > cw + 80) bd.x = -80;
        const flap = Math.sin(ts * 0.006 + bd.phase) * 4;
        ctx.beginPath();
        ctx.moveTo(bd.x - 7, bd.y - flap);
        ctx.quadraticCurveTo(bd.x - 3, bd.y - 3, bd.x, bd.y);
        ctx.quadraticCurveTo(bd.x + 3, bd.y - 3, bd.x + 7, bd.y - flap);
        ctx.stroke();
      }

      // Subtle sun glow upper-left
      if (tod !== 'dusk') {
        const sunGrad = ctx.createRadialGradient(cw * 0.14, ch * 0.08, 12, cw * 0.14, ch * 0.08, cw * 0.42);
        sunGrad.addColorStop(0, tod === 'golden' ? 'rgba(255, 224, 150, 0.42)' : 'rgba(255, 250, 220, 0.34)');
        sunGrad.addColorStop(1, 'rgba(255, 250, 220, 0)');
        ctx.fillStyle = sunGrad;
        ctx.fillRect(0, 0, cw, ch);
      }

      // 2. Transform into isometric world space
      ctx.save();
      ctx.translate(cw / 2, ch / 2);
      ctx.scale(cam.zoom, cam.zoom);
      ctx.translate(-cam.x, -cam.y);

      const ownedSet = new Set(st?.ownedTiles || []);
      const placements = st?.placements || [];
      const roadSet = new Set();
      const bayMap = new Map();
      const placementByTile = new Map();
      for (const p of placements) {
        const tk = tileKey(p.x, p.y);
        if (p.type === 'road') roadSet.add(tk);
        if (p.type === 'bay') bayMap.set(tk, p);
        if (!placementByTile.has(tk)) placementByTile.set(tk, p);
      }
      // Also connect gate exit tile smoothly to road auto-tiling
      const yardTheme = YARD_THEMES[st?.era === 4 ? 'heritage' : (st?.era === 3 ? 'tarmac' : (st?.era === 2 ? 'stone' : 'gravel'))];

      // Outer lush meadow island bevel under the 10x10 grid (gives diorama "floating tabletop" warmth!)
      const topC = isoToWorld(-0.5, -0.5);
      const rightC = isoToWorld(GRID_SIZE - 0.5, -0.5);
      const botC = isoToWorld(GRID_SIZE - 0.5, GRID_SIZE - 0.5);
      const leftC = isoToWorld(-0.5, GRID_SIZE - 0.5);
      const islandDepth = 22;

      // Soft ground drop shadow beneath the diorama island
      ctx.fillStyle = 'rgba(22, 34, 18, 0.24)';
      ctx.beginPath();
      ctx.moveTo(topC.wx, topC.wy + islandDepth + 14);
      ctx.lineTo(rightC.wx + 12, rightC.wy + islandDepth + 14);
      ctx.lineTo(botC.wx, botC.wy + islandDepth + 24);
      ctx.lineTo(leftC.wx - 12, leftC.wy + islandDepth + 14);
      ctx.closePath();
      ctx.fill();

      // Earth skirt (left-front & right-front sides)
      ctx.fillStyle = '#73573b';
      ctx.beginPath();
      ctx.moveTo(leftC.wx, leftC.wy);
      ctx.lineTo(botC.wx, botC.wy);
      ctx.lineTo(botC.wx, botC.wy + islandDepth);
      ctx.lineTo(leftC.wx, leftC.wy + islandDepth);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#5c432c';
      ctx.beginPath();
      ctx.moveTo(botC.wx, botC.wy);
      ctx.lineTo(rightC.wx, rightC.wy);
      ctx.lineTo(rightC.wx, rightC.wy + islandDepth);
      ctx.lineTo(botC.wx, botC.wy + islandDepth);
      ctx.closePath();
      ctx.fill();

      // 3. Render 10x10 isometric ground tiles
      const hover = hoverTileRef.current;
      const expandHighlightAll = tool?.mode === 'expand';

      for (let gx = 0; gx < GRID_SIZE; gx += 1) {
        for (let gy = 0; gy < GRID_SIZE; gy += 1) {
          const { wx, wy } = isoToWorld(gx, gy);
          const tk = tileKey(gx, gy);
          const owned = ownedSet.has(tk);
          const isGateLane = gx === GATE_TILE.x && gy > GATE_TILE.y;
          const checker = (gx + gy) % 2 === 0;
          const adjacent = !owned && isAdjacentToOwned(ownedSet, gx, gy);

          drawDiamond(ctx, wx, wy);
          if (owned) {
            ctx.fillStyle = checker ? yardTheme.a : yardTheme.b;
            ctx.fill();
            ctx.strokeStyle = yardTheme.stroke;
            ctx.lineWidth = 1;
            ctx.stroke();

            // Subtle yard gravel / heritage cobblestone flecks
            const h = hash2d(gx, gy);
            if (h > 0.35 && !roadSet.has(tk) && !bayMap.has(tk)) {
              ctx.fillStyle = st?.era === 3 ? 'rgba(255,255,255,0.06)' : 'rgba(120, 96, 62, 0.14)';
              for (let d = 0; d < 3; d += 1) {
                const ox = (hash2d(gx + d * 3, gy) - 0.5) * 48;
                const oy = (hash2d(gx, gy + d * 5) - 0.5) * 20;
                ctx.fillRect(wx + ox, wy + oy, 3, 2);
              }
            }
          } else {
            ctx.fillStyle = checker ? pal.meadowA : pal.meadowB;
            ctx.fill();
            ctx.strokeStyle = 'rgba(58, 96, 44, 0.16)';
            ctx.lineWidth = 0.9;
            ctx.stroke();

            // Tiny cozy meadow wildflowers & grass tufts on unowned tiles
            if (!isGateLane) {
              const h = hash2d(gx * 1.3, gy * 1.7);
              if (h > 0.55) {
                ctx.fillStyle = h > 0.8 ? '#fef08a' : (h > 0.68 ? '#fff7ed' : '#e9d5ff');
                ctx.beginPath();
                ctx.arc(wx + (h - 0.7) * 52, wy + (hash2d(gy, gx) - 0.5) * 20, 2.2, 0, Math.PI * 2);
                ctx.arc(wx + (h - 0.7) * 52 + 6, wy + (hash2d(gy, gx) - 0.5) * 20 + 3, 1.8, 0, Math.PI * 2);
                ctx.fill();
              }
              if (h < 0.45) {
                ctx.strokeStyle = 'rgba(62, 108, 42, 0.42)';
                ctx.lineWidth = 1.4;
                const tx = wx + (h - 0.2) * 60;
                const ty = wy + (hash2d(gy + 1, gx) - 0.5) * 18;
                ctx.beginPath();
                ctx.moveTo(tx, ty);
                ctx.lineTo(tx - 3, ty - 6);
                ctx.moveTo(tx, ty);
                ctx.lineTo(tx + 3, ty - 5);
                ctx.stroke();
              }
            }
          }

          // Expandable meadow highlight (in expand mode, or when hovered)
          const isHovered = hover && hover.x === gx && hover.y === gy;
          if (adjacent && (expandHighlightAll || (isHovered && !tool))) {
            drawDiamond(ctx, wx, wy, HW - 2, HH - 1);
            ctx.fillStyle = isHovered ? 'rgba(251, 191, 36, 0.34)' : 'rgba(254, 243, 199, 0.16)';
            ctx.fill();
            ctx.strokeStyle = isHovered ? 'rgba(245, 158, 11, 0.95)' : 'rgba(245, 158, 11, 0.55)';
            ctx.lineWidth = isHovered ? 2.4 : 1.4;
            ctx.setLineDash([6, 4]);
            ctx.stroke();
            ctx.setLineDash([]);
          }
        }
      }

      // 4 & 5. Seamless polygon-projected isometric roads (yard roads + country highway approach)
      const KERB = 0.39;
      const ROAD = 0.33;
      const EPS = 0.008;
      const allRoadSet = new Set(roadSet);
      for (let gy = GATE_TILE.y + 1; gy < GRID_SIZE; gy += 1) {
        allRoadSet.add(tileKey(GATE_TILE.x, gy));
      }
      const connectsRoad = (nx, ny) => {
        const k = tileKey(nx, ny);
        return allRoadSet.has(k) || bayMap.has(k);
      };
      const isRoadTile = (nx, ny) => allRoadSet.has(tileKey(nx, ny));
      const allRoadCoords = [...allRoadSet].map(parseTileKey);

      const drawRoadLayer = (halfW, fill, stroke = null) => {
        ctx.fillStyle = fill;
        if (stroke) {
          ctx.strokeStyle = stroke;
          ctx.lineWidth = 1.4;
        }
        for (const { x: gx, y: gy } of allRoadCoords) {
          // Center hub quad
          drawIsoQuad(ctx, gx - halfW, gy - halfW, gx + halfW, gy + halfW);
          ctx.fill();
          if (stroke) ctx.stroke();

          // Seamless arms flush to tile boundaries (+eps prevents AA hairlines)
          if (connectsRoad(gx + 1, gy)) {
            drawIsoQuad(ctx, gx + halfW - EPS, gy - halfW, gx + 0.5 + EPS, gy + halfW);
            ctx.fill();
          }
          if (connectsRoad(gx - 1, gy)) {
            drawIsoQuad(ctx, gx - 0.5 - EPS, gy - halfW, gx - halfW + EPS, gy + halfW);
            ctx.fill();
          }
          if (connectsRoad(gx, gy + 1) || (gx === GATE_TILE.x && gy === GRID_SIZE - 1)) {
            drawIsoQuad(ctx, gx - halfW, gy + halfW - EPS, gx + halfW, gy + 0.5 + EPS);
            ctx.fill();
          }
          if (connectsRoad(gx, gy - 1)) {
            drawIsoQuad(ctx, gx - halfW, gy - 0.5 - EPS, gx + halfW, gy - halfW + EPS);
            ctx.fill();
          }
        }
        // Smooth tarmac entry apron connecting each parking bay into adjacent roads
        for (const p of bayMap.values()) {
          const { x: gx, y: gy } = p;
          if (isRoadTile(gx + 1, gy)) {
            drawIsoQuad(ctx, gx + 0.25, gy - halfW, gx + 0.5 + EPS, gy + halfW);
            ctx.fill();
          }
          if (isRoadTile(gx - 1, gy)) {
            drawIsoQuad(ctx, gx - 0.5 - EPS, gy - halfW, gx - 0.25, gy + halfW);
            ctx.fill();
          }
          if (isRoadTile(gx, gy + 1)) {
            drawIsoQuad(ctx, gx - halfW, gy + 0.25, gx + halfW, gy + 0.5 + EPS);
            ctx.fill();
          }
          if (isRoadTile(gx, gy - 1)) {
            drawIsoQuad(ctx, gx - halfW, gy - 0.5 - EPS, gx + halfW, gy - 0.25);
            ctx.fill();
          }
        }
      };

      // Pass 1: Warm sandstone kerb border
      drawRoadLayer(KERB, '#dfd6c3', 'rgba(138, 124, 98, 0.35)');
      // Pass 2: Rich smooth slate tarmac
      drawRoadLayer(ROAD, '#58606a');

      // Pass 3: Crisp cream dashed centerlines (road-to-road arms + highway exit)
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 248, 224, 0.8)';
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.setLineDash([7, 7]);
      for (const { x: gx, y: gy } of allRoadCoords) {
        const c = isoToWorld(gx, gy);
        const drawCenterMark = (dx, dy) => {
          const e = isoToWorld(gx + dx * 0.5, gy + dy * 0.5);
          ctx.beginPath();
          ctx.moveTo(c.wx, c.wy);
          ctx.lineTo(e.wx, e.wy);
          ctx.stroke();
        };
        if (isRoadTile(gx + 1, gy)) drawCenterMark(1, 0);
        if (isRoadTile(gx - 1, gy)) drawCenterMark(-1, 0);
        if (isRoadTile(gx, gy + 1) || (gx === GATE_TILE.x && gy === GRID_SIZE - 1)) drawCenterMark(0, 1);
        if (isRoadTile(gx, gy - 1)) drawCenterMark(0, -1);
      }
      ctx.setLineDash([]);
      ctx.restore();

      // 6. Painted Parking Bays (flat ground layer, numbered cleanly)
      let bayIdx = 0;
      for (const p of placements) {
        if (p.type !== 'bay') continue;
        bayIdx += 1;
        const { wx, wy } = isoToWorld(p.x, p.y);
        const isSel = selId === p.id;
        ctx.save();
        // Outer bay border (inset slightly so yellow lines stay clear of perimeter fence posts)
        drawDiamond(ctx, wx, wy, HW - 8, HH - 4);
        ctx.fillStyle = '#4e555e';
        ctx.fill();
        ctx.strokeStyle = isSel ? '#fbbf24' : '#f8f2df';
        ctx.lineWidth = isSel ? 3 : 2;
        ctx.stroke();

        // Inner amber safety outline
        drawDiamond(ctx, wx, wy, HW - 15, HH - 7.5);
        ctx.strokeStyle = 'rgba(250, 204, 21, 0.65)';
        ctx.lineWidth = 1.4;
        ctx.setLineDash([6, 5]);
        ctx.stroke();
        ctx.setLineDash([]);

        // Tiny neat bay number
        ctx.fillStyle = 'rgba(255, 249, 230, 0.78)';
        ctx.font = '800 11px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(bayIdx).padStart(2, '0'), wx, wy + 12);
        ctx.restore();
      }

      // 8. Build depth-sorted render queue (fences, buildings, decor, coaches, gate, strolling staff)
      const renderables = [];
      const lanternPoints = [];

      // 7. Depth-sorted cozy timber perimeter fence (NW/NE behind objects, SE/SW cleanly in front!)
      for (const tk of ownedSet) {
        const { x: gx, y: gy } = parseTileKey(tk);
        const edges = [];
        if (!ownedSet.has(tileKey(gx - 1, gy))) edges.push({ side: 'NW', depth: gx + gy - 0.48 });
        if (!ownedSet.has(tileKey(gx, gy - 1))) edges.push({ side: 'NE', depth: gx + gy - 0.48 });
        if (!ownedSet.has(tileKey(gx + 1, gy))) edges.push({ side: 'SE', depth: gx + gy + 0.48 });
        if (!ownedSet.has(tileKey(gx, gy + 1)) && !(gx === GATE_TILE.x && gy === GATE_TILE.y)) {
          edges.push({ side: 'SW', depth: gx + gy + 0.48 });
        }
        for (const fe of edges) {
          renderables.push({
            depth: fe.depth,
            draw: () => {
              const { wx, wy } = isoToWorld(gx, gy);
              let x1; let y1; let x2; let y2;
              if (fe.side === 'NW') { x1 = wx - HW; y1 = wy; x2 = wx; y2 = wy - HH; }
              else if (fe.side === 'NE') { x1 = wx; y1 = wy - HH; x2 = wx + HW; y2 = wy; }
              else if (fe.side === 'SE') { x1 = wx + HW; y1 = wy; x2 = wx; y2 = wy + HH; }
              else { x1 = wx; y1 = wy + HH; x2 = wx - HW; y2 = wy; }
              ctx.save();
              ctx.lineCap = 'round';
              ctx.strokeStyle = '#6f4b2d';
              ctx.lineWidth = 3.2;
              ctx.beginPath();
              ctx.moveTo(x1, y1 - 8);
              ctx.lineTo(x2, y2 - 8);
              ctx.moveTo(x1, y1 - 3);
              ctx.lineTo(x2, y2 - 3);
              ctx.stroke();
              ctx.strokeStyle = '#53351d';
              ctx.lineWidth = 3.5;
              for (const t of [0, 0.5, 1]) {
                const px = x1 + (x2 - x1) * t;
                const py = y1 + (y2 - y1) * t;
                ctx.beginPath();
                ctx.moveTo(px, py + 1);
                ctx.lineTo(px, py - 11);
                ctx.stroke();
              }
              ctx.restore();
            },
          });
        }
      }

      // Iconic Country Lion Entrance Gate right at SW edge of GATE_TILE
      renderables.push({
        depth: GATE_TILE.x + GATE_TILE.y + 0.58,
        draw: () => {
          const spr = spritesRef.current.decor_gate;
          const { wx, wy } = isoToWorld(GATE_TILE.x, GATE_TILE.y + 0.5);
          if (spr && spr.width) {
            const spec = SPRITE_DRAW_SIZES.decor_gate;
            const dw = spec.w;
            const dh = (spr.height / spr.width) * dw;
            ctx.fillStyle = 'rgba(25, 20, 14, 0.22)';
            ctx.beginPath();
            ctx.ellipse(wx, wy + 2, dw * 0.36, 12, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.drawImage(spr, wx - dw / 2, wy - dh + spec.offsetY, dw, dh);
            lanternPoints.push({ wx: wx - dw * 0.28, wy: wy - dh * 0.56, r: 46 });
            lanternPoints.push({ wx: wx + dw * 0.28, wy: wy - dh * 0.56, r: 46 });
          }
        },
      });

      // Buildings & decor
      for (const p of placements) {
        if (p.type === 'road' || p.type === 'bay') continue;
        // Hide the moving original slightly when actively repositioning
        const isMovingOrig = tool?.mode === 'move' && tool.id === p.id;
        renderables.push({
          depth: p.x + p.y + 0.1,
          draw: () => {
            const sprKey = getSpriteForPlacement(p.type, st?.era || 1);
            const spr = spritesRef.current[sprKey];
            const spec = getPlacementDrawSpec(p.type, st?.era || 1);
            const { wx, wy } = isoToWorld(p.x, p.y);
            const isSel = selId === p.id;

            // Spring-bounce pop-in scale for freshly placed buildings
            let popScale = 1;
            const popStart = placedPopRef.current[p.id];
            if (popStart) {
              const elapsed = (ts - popStart) / 380;
              if (elapsed < 1) {
                popScale = 1 + Math.sin(elapsed * Math.PI) * 0.16 * (1 - elapsed);
              } else {
                delete placedPopRef.current[p.id];
              }
            }

            if (isSel) {
              drawDiamond(ctx, wx, wy, HW - 4, HH - 2);
              ctx.strokeStyle = '#fbbf24';
              ctx.lineWidth = 3;
              ctx.stroke();
            }

            ctx.save();
            ctx.translate(wx, wy);
            if (isMovingOrig) ctx.globalAlpha = 0.35;
            if (popScale !== 1) ctx.scale(popScale, popScale);

            if (p.type === 'decor_garden') {
              drawCozyGarden(ctx, pal.duskGlow, 1);
              lanternPoints.push({ wx: wx + 24, wy: wy - 54, r: 64 });
            } else if (spr && spr.width && spr.height) {
              const dw = spec.w ? spec.w : (spec.h * (spr.width / spr.height));
              const dh = spec.h ? spec.h : (spec.w * (spr.height / spr.width));

              // Warm soft contact shadow
              ctx.fillStyle = 'rgba(28, 22, 16, 0.24)';
              ctx.beginPath();
              ctx.ellipse(0, 4, Math.min(HW * 0.85, dw * 0.42), Math.min(HH * 0.65, 16), 0, 0, Math.PI * 2);
              ctx.fill();

              // Gentle sway on oak trees
              if (p.type === 'tree_oak' || p.type === 'tree_autumn') {
                const sway = Math.sin(ts * 0.0014 + p.x * 1.7 + p.y) * 0.018;
                ctx.rotate(sway);
              }

              ctx.drawImage(spr, -dw / 2, -dh + spec.offsetY, dw, dh);

              // Register warm lantern glow points for dusk ambience
              if (p.type === 'hq' || p.type === 'canteen') {
                lanternPoints.push({ wx, wy: wy - dh * 0.35, r: 54 });
              }

              // Spawn cozy ambient chimney smoke
              if ((p.type === 'canteen' || p.type === 'workshop') && Math.random() < dt * 1.8) {
                smokeRef.current.push({
                  wx: wx + (p.type === 'canteen' ? -12 : 16),
                  wy: wy - dh * 0.78,
                  vx: 8 + Math.random() * 6,
                  vy: -14 - Math.random() * 8,
                  life: 2.2,
                  max: 2.2,
                  r: 4 + Math.random() * 3,
                });
              }
            } else {
              // Subtle placeholder while sprite finishes loading
              ctx.fillStyle = '#d6c3a5';
              ctx.beginPath();
              ctx.ellipse(0, -14, 24, 16, 0, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.restore();
          },
        });
      }

      // Cozy strolling yard staff
      const ownedArr = [...ownedSet];
      for (const s of staffRef.current) {
        s.wait -= dt;
        const dist = Math.hypot(s.tx - s.gx, s.ty - s.gy);
        if (dist < 0.06) {
          if (s.wait <= 0 && ownedArr.length > 1) {
            const pick = parseTileKey(ownedArr[Math.floor(Math.random() * ownedArr.length)]);
            s.tx = pick.x + (Math.random() - 0.5) * 0.35;
            s.ty = pick.y + (Math.random() - 0.5) * 0.35;
            s.wait = 1.6 + Math.random() * 2.5;
          }
        } else {
          const step = Math.min(dist, dt * 0.62);
          s.gx += ((s.tx - s.gx) / dist) * step;
          s.gy += ((s.ty - s.gy) / dist) * step;
        }
        renderables.push({
          depth: s.gx + s.gy + 0.05,
          draw: () => {
            const { wx, wy } = isoToWorld(s.gx, s.gy);
            const hop = dist >= 0.06 ? Math.abs(Math.sin(ts * 0.011 + s.phase)) * 3 : 0;
            ctx.fillStyle = 'rgba(20, 16, 12, 0.25)';
            ctx.beginPath();
            ctx.ellipse(wx, wy + 2, 5, 2.5, 0, 0, Math.PI * 2);
            ctx.fill();
            // Body
            ctx.fillStyle = s.jacket;
            ctx.beginPath();
            ctx.roundRect(wx - 3.5, wy - 13 - hop, 7, 10, 2);
            ctx.fill();
            // Head
            ctx.fillStyle = '#f5d0a9';
            ctx.beginPath();
            ctx.arc(wx, wy - 16 - hop, 3.2, 0, Math.PI * 2);
            ctx.fill();
          },
        });
      }

      // Coaches (parked, driving out, on route pill, driving in, ready collect bubble!)
      const nextCollectBubbles = [];
      const bayById = new Map();
      for (const p of placements) {
        if (p.type === 'bay') bayById.set(p.id, p);
      }

      for (const c of st?.coaches || []) {
        const bay = bayById.get(c.bayId);
        if (!bay) continue;
        const tier = COACH_TIERS[c.tierId] || COACH_TIERS.classic;
        const spr = spritesRef.current[tier.sprite];
        const spec = SPRITE_DRAW_SIZES[tier.sprite] || SPRITE_DRAW_SIZES.coach_red;
        const anim = coachAnimRef.current[c.id];

        if (c.status === 'on_route') {
          // Empty bay with crisp floating progress pill
          const remSec = Math.max(0, ((c.routeEndsAt || nowMs) - nowMs) / 1000);
          const pct = c.routeDurationMs > 0
            ? Math.max(0, Math.min(1, 1 - (((c.routeEndsAt || nowMs) - nowMs) / c.routeDurationMs)))
            : 0;
          renderables.push({
            depth: bay.x + bay.y + 0.08,
            draw: () => {
              const { wx, wy } = isoToWorld(bay.x, bay.y);
              const pw = 74;
              const ph = 20;
              ctx.save();
              ctx.translate(wx, wy - 14);
              ctx.fillStyle = 'rgba(28, 22, 18, 0.86)';
              drawRoundedRect(ctx, -pw / 2, -ph / 2, pw, ph, 10);
              ctx.fill();
              ctx.strokeStyle = 'rgba(251, 191, 36, 0.65)';
              ctx.lineWidth = 1.2;
              ctx.stroke();
              // Progress bar fill
              ctx.fillStyle = 'rgba(245, 158, 11, 0.85)';
              drawRoundedRect(ctx, -pw / 2 + 4, ph / 2 - 5, (pw - 8) * pct, 3, 1.5);
              ctx.fill();
              ctx.fillStyle = '#fef3c7';
              ctx.font = '800 10px system-ui, sans-serif';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(`En route · ${formatTimer(remSec)}`, 0, -2);
              ctx.restore();
            },
          });
          continue;
        }

        let drawGx = bay.x;
        let drawGy = bay.y;
        let facing = c.facing || 'SE';
        let driveAlpha = 1;

        if (anim && (c.status === 'driving_out' || c.status === 'driving_in')) {
          const pts = buildDriveOutPath(bay, roadSet);
          const rawT = Math.min(1, (ts - anim.startedAt) / anim.durationMs);
          const t = anim.kind === 'in' ? 1 - rawT : rawT;
          const sampled = samplePolyline(pts, t);
          drawGx = sampled.gx;
          drawGy = sampled.gy;
          const vx = anim.kind === 'in' ? -sampled.dx : sampled.dx;
          const vy = anim.kind === 'in' ? -sampled.dy : sampled.dy;
          if (Math.abs(vx) >= Math.abs(vy)) {
            facing = vx >= 0 ? 'SE' : 'NW';
          } else {
            facing = vy >= 0 ? 'SW' : 'NE';
          }
          if (rawT > 0.82 && anim.kind === 'out') driveAlpha = Math.max(0, (1 - rawT) / 0.18);
          if (rawT < 0.18 && anim.kind === 'in') driveAlpha = Math.max(0, rawT / 0.18);
        }

        const isRear = facing === 'NW' || facing === 'NE';
        const flipX = facing === 'SW' || facing === 'NE';

        renderables.push({
          depth: drawGx + drawGy + 0.25,
          draw: () => {
            const { wx, wy } = isoToWorld(drawGx, drawGy);
            const isSel = selId === c.id;
            ctx.save();
            ctx.translate(wx, wy);
            ctx.globalAlpha = driveAlpha;

            if (isSel) {
              drawDiamond(ctx, 0, 0, HW - 8, HH - 4);
              ctx.strokeStyle = '#fbbf24';
              ctx.lineWidth = 3;
              ctx.stroke();
            }

            if (spr && spr.width && spr.height) {
              const dw = spec.w;
              const dh = (spr.height / spr.width) * dw;
              const ox = spec.offsetX || 0;
              // Isometric tyre-hugging dual contact shadow inside flip transform
              if (flipX) ctx.scale(-1, 1);
              const shX = -dw * 0.05 + ox;
              const shY = -dh * 0.19 + spec.offsetY;
              ctx.fillStyle = 'rgba(18, 16, 14, 0.34)';
              ctx.beginPath();
              ctx.ellipse(shX, shY + 1, dw * 0.40, 8, ISO_ANGLE, 0, Math.PI * 2);
              ctx.fill();
              ctx.fillStyle = 'rgba(12, 11, 10, 0.30)';
              ctx.beginPath();
              ctx.ellipse(shX, shY, dw * 0.33, 5.5, ISO_ANGLE, 0, Math.PI * 2);
              ctx.fill();

              if (isRear) {
                drawCoachRearNW(ctx, c.tierId, dw, ox, spec.offsetY, pal.duskGlow);
              } else {
                ctx.drawImage(spr, -dw / 2 + ox, -dh + spec.offsetY, dw, dh);
              }
              if (c.polished) {
                // Sparkle glint on polished coaches
                const gl = 0.5 + 0.5 * Math.sin(ts * 0.005 + drawGx);
                ctx.fillStyle = `rgba(255, 252, 220, ${gl})`;
                ctx.beginPath();
                ctx.arc(-dw * 0.18 + ox, -dh * 0.62, 3.2, 0, Math.PI * 2);
                ctx.fill();
              }
            }
            ctx.restore();

            // Bobbing golden Collect Coin Bubble above ready coaches
            if (c.status === 'ready') {
              const bob = Math.sin(ts * 0.005 + bay.x) * 4;
              const bx = wx;
              const by = wy - 76 + bob;
              const pulse = 1 + 0.06 * Math.sin(ts * 0.007);
              ctx.save();
              ctx.translate(bx, by);
              ctx.scale(pulse, pulse);
              ctx.shadowColor = 'rgba(245, 158, 11, 0.65)';
              ctx.shadowBlur = 14;
              ctx.fillStyle = '#fef08a';
              ctx.strokeStyle = '#b45309';
              ctx.lineWidth = 2.5;
              ctx.beginPath();
              ctx.arc(0, 0, 19, 0, Math.PI * 2);
              ctx.fill();
              ctx.stroke();
              ctx.shadowBlur = 0;
              ctx.fillStyle = '#78350f';
              ctx.font = '900 10px system-ui, sans-serif';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(formatMoney(c.pendingFare), 0, 0.5);
              ctx.restore();

              // Record screen-space hitbox for easy direct canvas clicking
              nextCollectBubbles.push({
                coachId: c.id,
                sx: (bx - cam.x) * cam.zoom + cw / 2,
                sy: (by - cam.y) * cam.zoom + ch / 2,
                r: 22 * cam.zoom,
              });
            }
          },
        });
      }
      collectBubblesRef.current = nextCollectBubbles;

      // Sort by isometric depth and paint!
      renderables.sort((a, b) => a.depth - b.depth);
      for (const r of renderables) r.draw();

      // 9. Ghost preview for Build / Move tool
      if (hover && (tool?.mode === 'build' || tool?.mode === 'move')) {
        const { wx, wy } = isoToWorld(hover.x, hover.y);
        const tk = tileKey(hover.x, hover.y);
        const owned = ownedSet.has(tk);
        const existing = placementByTile.get(tk);
        const movingSelf = tool.mode === 'move' && existing?.id === tool.id;
        const canPlace = owned && (!existing || movingSelf || (tool.key === 'bay' && !existing));
        const valid = tool.mode === 'build'
          ? (owned && (!existing || (existing.id === tool.id)))
          : canPlace;

        drawDiamond(ctx, wx, wy, HW - 3, HH - 1.5);
        ctx.fillStyle = valid ? 'rgba(16, 185, 129, 0.34)' : 'rgba(225, 29, 72, 0.34)';
        ctx.fill();
        ctx.strokeStyle = valid ? '#10b981' : '#e11d48';
        ctx.lineWidth = 2.6;
        ctx.stroke();

        if (tool.key === 'decor_garden') {
          ctx.save();
          ctx.translate(wx, wy);
          drawCozyGarden(ctx, pal.duskGlow, valid ? 0.78 : 0.45);
          ctx.restore();
        } else if (tool.key && tool.key !== 'road' && tool.key !== 'bay') {
          const sprKey = getSpriteForPlacement(tool.key, st?.era || 1);
          const spr = spritesRef.current[sprKey];
          const spec = getPlacementDrawSpec(tool.key, st?.era || 1);
          if (spr && spr.width) {
            const dw = spec.w ? spec.w : (spec.h * (spr.width / spr.height));
            const dh = spec.h ? spec.h : (spec.w * (spr.height / spr.width));
            ctx.save();
            ctx.globalAlpha = valid ? 0.72 : 0.42;
            ctx.drawImage(spr, wx - dw / 2, wy - dh + spec.offsetY, dw, dh);
            ctx.restore();
          }
        }
      }

      // Cost pill on hovered expandable meadow tile
      if (hover && !ownedSet.has(tileKey(hover.x, hover.y)) && isAdjacentToOwned(ownedSet, hover.x, hover.y) && (tool?.mode === 'expand' || !tool)) {
        const { wx, wy } = isoToWorld(hover.x, hover.y);
        const cost = expansionTileCost(st?.stats?.tilesExpanded || 0);
        const canAfford = (st?.money || 0) >= cost;
        ctx.save();
        ctx.translate(wx, wy);
        ctx.fillStyle = canAfford ? 'rgba(254, 249, 231, 0.96)' : 'rgba(254, 226, 226, 0.94)';
        ctx.strokeStyle = canAfford ? '#d97706' : '#dc2626';
        ctx.lineWidth = 2;
        drawRoundedRect(ctx, -38, -14, 76, 28, 14);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = canAfford ? '#78350f' : '#991b1b';
        ctx.font = '800 11px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`+${formatMoney(cost)}`, 0, 0.5);
        ctx.restore();
      }

      // 10. Chimney smoke wisps & wash bubbles
      for (let i = smokeRef.current.length - 1; i >= 0; i -= 1) {
        const sm = smokeRef.current[i];
        sm.life -= dt;
        sm.wx += sm.vx * dt;
        sm.wy += sm.vy * dt;
        sm.r += dt * 5;
        if (sm.life <= 0) {
          smokeRef.current.splice(i, 1);
          continue;
        }
        ctx.fillStyle = `rgba(255, 248, 238, ${(sm.life / sm.max) * 0.45})`;
        ctx.beginPath();
        ctx.arc(sm.wx, sm.wy, sm.r, 0, Math.PI * 2);
        ctx.fill();
      }
      for (let i = bubblesRef.current.length - 1; i >= 0; i -= 1) {
        const bb = bubblesRef.current[i];
        bb.life -= dt;
        bb.wx += bb.vx * dt;
        bb.wy += bb.vy * dt;
        if (bb.life <= 0) {
          bubblesRef.current.splice(i, 1);
          continue;
        }
        ctx.fillStyle = `rgba(186, 230, 253, ${(bb.life / bb.max) * 0.72})`;
        ctx.strokeStyle = `rgba(255, 255, 255, ${(bb.life / bb.max) * 0.85})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(bb.wx, bb.wy, bb.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // 11. Sparkle & dust particles
      for (let i = particlesRef.current.length - 1; i >= 0; i -= 1) {
        const pt = particlesRef.current[i];
        pt.life -= dt;
        pt.wx += pt.vx * dt;
        pt.wy += pt.vy * dt;
        if (pt.kind === 'sparkle') pt.vy += 120 * dt;
        if (pt.life <= 0) {
          particlesRef.current.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = Math.max(0, pt.life / pt.max);
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.wx, pt.wy, pt.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // 12. Warm glowing lantern halos (golden hour / dusk!)
      if (pal.duskGlow > 0.05) {
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        for (const lp of lanternPoints) {
          const g = ctx.createRadialGradient(lp.wx, lp.wy, 2, lp.wx, lp.wy, lp.r);
          g.addColorStop(0, `rgba(255, 208, 120, ${0.42 * pal.duskGlow})`);
          g.addColorStop(1, 'rgba(255, 180, 70, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(lp.wx, lp.wy, lp.r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 13. Floating reward popups
      for (let i = floatsRef.current.length - 1; i >= 0; i -= 1) {
        const fl = floatsRef.current[i];
        fl.life -= dt;
        fl.wy -= 28 * dt;
        if (fl.life <= 0) {
          floatsRef.current.splice(i, 1);
          continue;
        }
        const alpha = Math.min(1, fl.life / 0.45);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.font = '900 15px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.strokeStyle = 'rgba(28, 18, 10, 0.85)';
        ctx.lineWidth = 4;
        ctx.strokeText(fl.text, fl.wx, fl.wy);
        ctx.fillStyle = fl.color;
        ctx.fillText(fl.text, fl.wx, fl.wy);
        ctx.restore();
      }

      ctx.restore(); // exit world space

      // Subtle global time-of-day wash
      if (pal.ambient) {
        ctx.fillStyle = pal.ambient;
        ctx.fillRect(0, 0, cw, ch);
      }

      ctx.restore();
      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  return (
    <canvas
      ref={canvasRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={handlePointerLeave}
      onWheel={handleWheel}
      onContextMenu={(e) => e.preventDefault()}
      className={`block w-full h-full touch-none select-none ${
        activeTool ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'
      } ${className}`}
    />
  );
}
