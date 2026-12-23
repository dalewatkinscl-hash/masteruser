import { useCallback, useEffect, useRef, useState } from 'react';
import FunDayPicker, { getLondonDayKey } from './FunDayPicker';
import FunLeaderboardRow from './FunLeaderboardRow';
import { TOOLBOX_KICK_LIVE_FROM } from '../lib/funRotation';
import {
  TOOLBOX_V2_FEATURE_LIST,
  FLIGHT_COIN_AMOUNT,
  daySeed,
  buildFlightCoinPlan,
  buildRecordMarkers,
  sampleWind,
  windProfileForAttempt,
} from '../utils/toolboxKickV2';
import {
  getDailyYardForecast,
  getDailyBounties,
  HIGHLIGHT_BADGE_META,
} from '../utils/toolboxKickDaily';
import {
  getBiomeAtKm,
  drawBiomeWorldBackground,
  drawBiomeHudPill,
} from '../utils/toolboxKickBiomes';
import {
  drawSocket10mm,
  drawJetWash,
  drawMotRamp,
  drawSpeedCam,
  socket10mmGrade,
  jetWashGrade,
  motRampGrade,
  speedCamGrade,
} from '../utils/toolboxKickProps';
import {
  TOOLBOX_SKINS,
  TOOLBOX_TRAILS,
  drawCustomToolbox,
  emitCosmeticTrail,
  drawCosmeticTrail,
} from '../utils/toolboxKickCosmetics';
import {
  PEGGLE_TARGET_SPECS,
  PEGGLE_APPROACH_TRIGGER_DIST,
  findIncomingPeggleTarget,
  createPeggleApproachFx,
  createPegglePostHitFx,
  promotePeggleFxToHit,
  stepPeggleFx,
  drawPeggleOverlay,
  playPeggleSfx,
  preloadPeggleSfx,
} from '../utils/toolboxKickPeggle';
import { createToolboxKickGfx, TOOLBOX_KICK_GFX_ENABLED } from '../utils/toolboxKickGfx';
import {
  playHalloweenSfx,
  drawHalloweenWorldBackground,
  drawHalloweenStormWeather,
  drawHalloweenToolbox,
  drawHalloweenCoach,
  drawHalloweenSack,
  drawHalloweenCone,
  drawHalloweenDrum,
  drawHalloweenOilSpill,
  drawHalloweenBird,
  drawHalloweenBalloon,
  drawHalloweenMacan,
  drawHalloweenFlightCoin,
  drawHalloweenMechanicOverlay,
  drawHalloweenSmokerOverlay,
  drawHalloweenChelleOverlay,
  drawHalloweenDickOverlay,
} from '../utils/toolboxKickHalloween';
import {
  playChristmasSfx,
  drawChristmasWorldBackground,
  drawChristmasStormWeather,
  drawChristmasToolbox,
  drawChristmasCoach,
  drawChristmasSack,
  drawChristmasCone,
  drawChristmasDrum,
  drawChristmasOilSpill,
  drawChristmasBird,
  drawChristmasBalloon,
  drawChristmasMacan,
  drawChristmasFlightCoin,
  drawChristmasMechanicOverlay,
  drawChristmasSmokerOverlay,
  drawChristmasChelleOverlay,
  drawChristmasDickOverlay,
} from '../utils/toolboxKickChristmas';
import { GameUiButton, GameUiPanel } from './gameUi';
import {
  ToolboxWindowFrame,
  ToolboxTopBar,
  ToolboxBriefDrawer,
  ToolboxShopDrawer,
  ToolboxModeStage,
  ToolboxScorecardStage,
  ToolboxActionDock,
  SpeedingTicketCard,
} from './ToolboxKickChrome';
import {
  TOOLBOX_HALLOWEEN_LIVE_FROM,
  TOOLBOX_CHRISTMAS_LIVE_FROM,
  getToolboxDailyTheme,
} from '../lib/funRotation';

/**
 * Seasonal theme activation dates on normal daily Fun (London day keys).
 */
export { TOOLBOX_HALLOWEEN_LIVE_FROM, TOOLBOX_CHRISTMAS_LIVE_FROM };

const GUI_FONT = '"Kenney Future Narrow", "Kenney Future", Kenney Future Narrow, Kenney Future, system-ui, Segoe UI, sans-serif';
const GUI_FONT_DISPLAY = '"Kenney Future", "Kenney Future Narrow", Kenney Future Narrow, Kenney Future, system-ui, Segoe UI, sans-serif';

/**
 * Toolbox Kick — Kitten Cannon–style.
 * Space ×2: lock power, then lock angle (~45° ideal). Kick the toolbox past coaches.
 * Competitive Fun: one round per day (all-or-nothing or 3 goes); distance leaderboard.
 */

async function readJsonResponse(res) {
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) return null;
  try {
    return await res.json();
  } catch {
    return null;
  }
}

const W = 960;
const H = 420;
const GROUND_Y = 340;
const MECH_START_X = 18;
const MECH_KICK_X = 102;
const BOX_REST_X = 118;
const RUNUP_FRAMES = 52;
const KICK_FRAME = 54;
const LAUNCH_FRAME = 58;
const PX_PER_METRE = 2.2;
/** Gameplay is authored at 60 Hz — lock sim to this so 120/144 Hz screens don’t run faster. */
const TOOLBOX_SIM_HZ = 60;
const TOOLBOX_SIM_DT = 1 / TOOLBOX_SIM_HZ;
const TOOLBOX_MAX_SIM_STEPS = 5;

function captureToolboxRenderPose(st) {
  const box = st?.box || {};
  return {
    boxX: Number(box.x) || 0,
    boxY: Number(box.y) || GROUND_Y - 12,
    boxRot: Number(box.rot) || 0,
    camX: Number(st?.camX) || 0,
    sceneryX: Number(st?.sceneryX) || 0,
    zoom: Number(st?.zoom) || 1,
    mechX: Number(st?.mechX) || MECH_START_X,
  };
}

function lerpToolboxRenderPose(prev, curr, alpha) {
  if (!prev) return curr;
  if (!curr) return prev;
  const t = clamp(alpha, 0, 1);
  return {
    boxX: prev.boxX + (curr.boxX - prev.boxX) * t,
    boxY: prev.boxY + (curr.boxY - prev.boxY) * t,
    boxRot: prev.boxRot + (curr.boxRot - prev.boxRot) * t,
    camX: prev.camX + (curr.camX - prev.camX) * t,
    sceneryX: prev.sceneryX + (curr.sceneryX - prev.sceneryX) * t,
    zoom: prev.zoom + (curr.zoom - prev.zoom) * t,
    mechX: prev.mechX + (curr.mechX - prev.mechX) * t,
  };
}

const CHUNK_SIZE = 4000;
const AHEAD_BUFFER = 2800;
const INTRO_STORAGE_KEY = 'toolbox-kick-intro-seen-v4';
const MAX_ATTEMPTS = 3;
/** Fun Admin sandbox + Toolbox 2.0: extra 4th go dedicated to Little Dick QTE practice. */
const MAX_ATTEMPTS_DEV_V2 = 4;
const DEV_QTE_PRACTICE_ATTEMPT = 4;
const TOOLBOX_PENDING_SCORE_KEY = 'toolbox-kick-pending-score';
const TOOLBOX_BEST_KEY = 'toolbox-kick-best';

/** Safe localStorage read — private mode / blocked storage must not crash Fun. */
function readToolboxBest() {
  try {
    return Math.max(0, Math.floor(Number(localStorage.getItem(TOOLBOX_BEST_KEY) || 0)));
  } catch {
    return 0;
  }
}

function writeToolboxBest(dist) {
  try {
    localStorage.setItem(TOOLBOX_BEST_KEY, String(Math.max(0, Math.floor(Number(dist) || 0))));
  } catch {
    // ignore
  }
}

/** Older WebViews lack Path2D.roundRect / ctx.roundRect. */
function ensureRoundRectPolyfill() {
  if (typeof CanvasRenderingContext2D === 'undefined') return;
  if (typeof CanvasRenderingContext2D.prototype.roundRect === 'function') return;
  CanvasRenderingContext2D.prototype.roundRect = function roundRect(x, y, w, h, radii) {
    const r = typeof radii === 'number'
      ? radii
      : (Array.isArray(radii) ? Number(radii[0]) || 0 : 0);
    const radius = Math.max(0, Math.min(r, w / 2, h / 2));
    this.moveTo(x + radius, y);
    this.arcTo(x + w, y, x + w, y + h, radius);
    this.arcTo(x + w, y + h, x, y + h, radius);
    this.arcTo(x, y + h, x, y, radius);
    this.arcTo(x, y, x + w, y, radius);
    this.closePath();
  };
}
ensureRoundRectPolyfill();

function readPendingToolboxScore() {
  try {
    const raw = sessionStorage.getItem(TOOLBOX_PENDING_SCORE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    if (!parsed.dayKey || !Number.isFinite(Number(parsed.distanceM))) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writePendingToolboxScore(payload) {
  try {
    sessionStorage.setItem(TOOLBOX_PENDING_SCORE_KEY, JSON.stringify({
      ...payload,
      savedAt: Date.now(),
    }));
  } catch {
    /* ignore quota / private mode */
  }
}

function clearPendingToolboxScore(dayKey = null) {
  try {
    if (!dayKey) {
      sessionStorage.removeItem(TOOLBOX_PENDING_SCORE_KEY);
      return;
    }
    const pending = readPendingToolboxScore();
    if (!pending || pending.dayKey === dayKey) {
      sessionStorage.removeItem(TOOLBOX_PENDING_SCORE_KEY);
    }
  } catch {
    /* ignore */
  }
}
/** World X where rare smoker drivers can appear (4 km of flight). */
const SMOKER_FROM_X = BOX_REST_X + 4 * 1000 * PX_PER_METRE;
/** Even rarer Macan — starts a bit further out than the smoker. */
const MACAN_FROM_X = BOX_REST_X + 18 * 1000 * PX_PER_METRE;
/** Ultra-rare Little Dick cameo — further still. */
const LITTLE_DICK_FROM_X = BOX_REST_X + 25 * 1000 * PX_PER_METRE;
/** Ultra-rare Chelle (bold lady with a book) — between Macan and Little Dick range. */
const CHELLE_FROM_X = BOX_REST_X + 22 * 1000 * PX_PER_METRE;
/** Sea-level-ish: mph ÷ this ≈ Mach. */
const MPH_PER_MACH = 767.269;
const MACH_DISPLAY_FROM_MPH = 250;
/** Legacy constant kept for prop altitude bounds. */
const MIN_ZOOM = 0.42;
/** Oil spill coating, birds, Julies Car and the Little Dick cameo — live everywhere. */
export const TOOLBOX_NEW_PROPS_LIVE = true;
/**
 * Chelle natural world spawns — bold lady with a book (softkey C still works in Fun Admin).
 */
export const CHELLE_NATURAL_SPAWN = true;
/**
 * Dick's Toolbox 2.0 — live for Fun Admin sandbox and daily Fun.
 */
export const TOOLBOX_V2_DEV = true;
export const TOOLBOX_V2_LIVE = true;
/** Caught mid-round reload → keep only 10% of toolbox speed. */
const CAUGHT_CHEAT_SPEED_FACTOR = 0.1;
/** Punishment: wait this long after landing (Nelson GIF) before Little Dick walks in. */
const PUNISH_HAHA_WAIT_FRAMES = 180; // ~3s at 60fps
/** Mach 2 in game px/frame (matches speedMphFromBox: mph ≈ px * 2.1). */
const MACH2_SPEED_PX = (2 * MPH_PER_MACH) / 2.1;

/**
 * Real-ish road distances south from Northampton (game km = real km),
 * then polar / orbital / solar-system fantasy after the South Pole.
 * Corridor: A508 / M1 south → Europe → Africa → Antarctica → space.
 */
const DISTANCE_MILESTONES = [
  { km: 5, label: 'Wootton!', sub: '5 km south of Northampton' },
  { km: 13, label: 'Roade!', sub: '13 km south of Northampton' },
  { km: 32, label: 'Milton Keynes!', sub: '32 km south of Northampton' },
  { km: 50, label: 'Dunstable!', sub: '50 km south of Northampton' },
  { km: 60, label: 'Luton!', sub: '60 km south of Northampton' },
  { km: 88, label: 'St Albans!', sub: '88 km south of Northampton' },
  { km: 110, label: 'London!', sub: '110 km south of Northampton' },
  { km: 130, label: 'Croydon!', sub: '130 km south of Northampton' },
  { km: 190, label: 'Brighton!', sub: '190 km south — the coast!' },
  { km: 210, label: 'Newhaven!', sub: '210 km south — Channel ferry' },
  { km: 350, label: 'Calais!', sub: '350 km south — made it to France' },
  { km: 480, label: 'Paris!', sub: '480 km south of Northampton' },
  { km: 700, label: 'Lyon!', sub: '700 km south — deep into France' },
  { km: 1000, label: 'Marseille!', sub: '1,000 km — Mediterranean shore' },
  { km: 1600, label: 'Algiers!', sub: '1,600 km — crossed into Africa' },
  { km: 2500, label: 'Sahara!', sub: '2,500 km — endless sand' },
  { km: 4000, label: 'Sahel!', sub: '4,000 km south of Northampton' },
  { km: 5800, label: 'Equator!', sub: '5,800 km — halfway round the planet' },
  { km: 7500, label: 'Congo!', sub: '7,500 km — rainforest belt' },
  { km: 9200, label: 'Namibia!', sub: '9,200 km — southern Africa' },
  { km: 10500, label: 'Cape Town!', sub: '10,500 km — tip of Africa' },
  { km: 12500, label: 'Southern Ocean!', sub: '12,500 km — nothing but swell' },
  { km: 14500, label: 'Antarctica!', sub: '14,500 km — ice shelf ahead' },
  { km: 15800, label: 'South Pole!', sub: '15,800 km — end of the Earth… almost' },
  // Space
  { km: 20000, label: 'Leaving Earth!', sub: '20,000 km — atmosphere thinning fast' },
  { km: 42000, label: 'Orbit!', sub: '42,000 km — geostationary height' },
  { km: 384400, label: 'The Moon!', sub: '384,400 km — one small kick for Dick-kind' },
  { km: 58_000_000, label: 'Mercury!', sub: '~58 million km — scorched inner planet' },
  { km: 108_000_000, label: 'Venus!', sub: '~108 million km — cloudy and furious' },
  { km: 150_000_000, label: '1 AU!', sub: '~150 million km — Earth–Sun distance' },
  { km: 228_000_000, label: 'Mars!', sub: '~228 million km — the red planet' },
  { km: 400_000_000, label: 'Asteroid Belt!', sub: '~400 million km — watch the rocks' },
  { km: 778_000_000, label: 'Jupiter!', sub: '~778 million km — king of the giants' },
  { km: 1_430_000_000, label: 'Saturn!', sub: '~1.43 billion km — rings and all' },
  { km: 2_870_000_000, label: 'Uranus!', sub: '~2.87 billion km — ice giant' },
  { km: 4_500_000_000, label: 'Neptune!', sub: '~4.5 billion km — deep blue' },
  { km: 5_900_000_000, label: 'Pluto!', sub: '~5.9 billion km — still counts' },
  { km: 18_000_000_000, label: 'Heliosphere!', sub: '~18 billion km — edge of the solar wind' },
  { km: 23_000_000_000, label: 'Voyager!', sub: '~23 billion km — interstellar space' },
];

/**
 * Hardcoded gameplay values (tuned in Dev, then locked in).
 */
export const DEFAULT_TUNING = {
  launchSpeed100: 75,
  launchSpeedMin: 5,
  sackBounce: 14,
  sackBoost: 1.28,
  groundDrag: 0.935,
  friction: 0.985,
  /** After oil coating — slides further, but still settles. */
  oilGroundDrag: 0.972,
  oilFriction: 0.992,
  /** Dry grass rebound. */
  bounceDamp: 0.55,
  /** Need this much downward speed (px/tick) to leave the grass again. */
  grassBounceMinVy: 2.2,
  /** Storm / wet grass — dead thump, kills hop and forward speed. */
  wetGrassBounceDamp: 0.1,
  wetGrassFriction: 0.62,
  wetGrassGroundDrag: 0.82,
  wetGrassBounceMinVy: 4.2,
  gravity: 0.2,
  airDrag: 0.9994,
  stopSpeed: 0.18,
  /** Tailwind / wind push while scraping the ground (keeps floor slides finite). */
  groundWindScale: 0.06,
  coachSlow: 0.84,
  coachDrag: 0.985,
  birdSlow: 0.93,
  /** Hot-air balloon envelope — chunky speed tax. */
  balloonSlow: 0.68,
  balloonVyDamp: 0.55,
};

/**
 * Bar oscillation speeds in units/second.
 * Tuned to match the old per-frame rates at 60fps, so 120Hz screens feel the same.
 */
const BAR_SPEED = {
  careful: { power: 0.0225 * 60, angle: 0.02 * 60 },
  allOrNothing: { power: 0.011 * 60, angle: 0.01 * 60 },
};

const PHASE = {
  READY: 'ready',
  POWER: 'power',
  ANGLE: 'angle',
  RUNUP: 'runup',
  FLIGHT: 'flight',
  LANDED: 'landed',
};

function hasSeenIntro() {
  try {
    return localStorage.getItem(INTRO_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function markIntroSeen() {
  try {
    localStorage.setItem(INTRO_STORAGE_KEY, '1');
  } catch {
    // ignore
  }
}

/**
 * Metres under 1000; kilometres from 1000+.
 * Extra ! per full km after the first (capped at 5). From 10 km the UI pulses.
 * Negative distances (Little Dick boot-back) keep the minus sign.
 * Epic scales: millions / billions of km, then AU.
 */
function formatDistanceParts(metres) {
  const raw = Math.floor(Number(metres) || 0);
  const neg = raw < 0;
  const m = Math.abs(raw);
  const sign = neg ? '−' : '';
  if (m < 1000) {
    return {
      label: `${sign}${m.toLocaleString('en-GB')} m`,
      bangs: '',
      pulse: false,
      kmWhole: 0,
      negative: neg,
    };
  }
  const km = m / 1000;
  const kmWhole = Math.floor(km);
  let label;
  if (km >= 149_597_870) {
    const au = km / 149_597_870;
    label = `${sign}${au >= 10 ? au.toFixed(1) : au.toFixed(2)} AU`;
  } else if (km >= 1_000_000_000) {
    label = `${sign}${(km / 1_000_000_000).toFixed(2)} billion km`;
  } else if (km >= 1_000_000) {
    label = `${sign}${(km / 1_000_000).toFixed(1)} million km`;
  } else if (km >= 10_000) {
    label = `${sign}${Math.round(km).toLocaleString('en-GB')} km`;
  } else {
    label = `${sign}${km.toFixed(1)} km`;
  }
  const bangs = neg || kmWhole >= 1000 ? '' : '!'.repeat(Math.min(5, Math.max(0, kmWhole - 1)));
  return {
    label,
    bangs,
    pulse: !neg && m >= 10000,
    kmWhole,
    negative: neg,
  };
}

function formatDistance(metres) {
  const { label, bangs } = formatDistanceParts(metres);
  return `${label}${bangs}`;
}

const HIT_TALLY_ORDER = [
  'coach',
  'sack',
  'cone',
  'drum',
  'bird',
  'balloon',
  'smoker',
  'macan',
  'chelle',
  'littleDick',
  'oilSpill',
  'socket10mm',
  'ramp',
  'wash',
  'speedCam',
  'flightCoin',
];

const HIT_TALLY_LABELS = {
  coach: 'Coach',
  sack: 'Sack',
  cone: 'Cone',
  drum: 'Drum',
  bird: 'Bird',
  balloon: 'Balloon',
  smoker: 'Smoker',
  macan: 'Julies Car',
  chelle: 'Chelle',
  littleDick: 'Little Dick',
  oilSpill: 'Oil',
  socket10mm: '10mm',
  ramp: 'MOT Ramp',
  wash: 'Jet Wash',
  speedCam: 'Speed Cam',
  flightCoin: 'Coin',
};

const HIT_TALLY_LABELS_HALLOWEEN = {
  coach: 'Ghost Coach',
  sack: 'Pumpkin',
  cone: 'Witch Hat',
  drum: 'Cauldron',
  bird: 'Vampire Bat',
  balloon: 'Dirigible',
  smoker: 'Grave Break',
  macan: 'Bat-Macan',
  chelle: 'Witch Chelle',
  littleDick: 'Count Dickula',
  oilSpill: 'Slime',
  socket10mm: '10mm',
  ramp: 'MOT Ramp',
  wash: 'Jet Wash',
  speedCam: 'Speed Cam',
  flightCoin: 'Candy',
};

const HIT_TALLY_LABELS_CHRISTMAS = {
  coach: 'Holiday Coach',
  sack: 'Toy Sack',
  cone: 'Xmas Tree',
  drum: 'Nog Barrel',
  bird: 'Reindeer',
  balloon: 'Bauble',
  smoker: 'Festive Break',
  macan: 'Sleigh-Macan',
  chelle: 'Elf Chelle',
  littleDick: 'Santa Dick',
  oilSpill: 'Black Ice',
  socket10mm: '10mm',
  ramp: 'MOT Ramp',
  wash: 'Jet Wash',
  speedCam: 'Speed Cam',
  flightCoin: 'Gold Star',
};

function bumpHitTally(st, type) {
  if (!st.hitTally) st.hitTally = {};
  st.hitTally[type] = (st.hitTally[type] || 0) + 1;
}

/**
 * Arcade mph from toolbox velocity.
 * Tuned so a full-power launch (~45 px/frame) reads ~95 mph.
 */
function speedMphFromBox(box) {
  if (!box) return 0;
  const pxPerFrame = Math.hypot(Number(box.vx) || 0, Number(box.vy) || 0);
  return Math.max(0, Math.round(pxPerFrame * 2.1));
}

/** Above 250 mph → Mach readout. */
function formatSpeedReadout(mph) {
  const n = Math.max(0, Number(mph) || 0);
  if (n > MACH_DISPLAY_FROM_MPH) {
    const mach = n / MPH_PER_MACH;
    return {
      primary: mach.toFixed(2),
      unit: 'Mach',
      label: `Mach ${mach.toFixed(2)}`,
      mach: true,
    };
  }
  return {
    primary: String(Math.round(n)),
    unit: 'mph',
    label: `${Math.round(n)} mph`,
    mach: false,
  };
}

/** Height above ground (game metres). */
function altitudeMetresFromBox(box) {
  if (!box) return 0;
  const groundY = GROUND_Y - 10;
  return Math.max(0, (groundY - box.y) / PX_PER_METRE);
}

/** Altitude readout — m below 1000, km from 1000+. */
function formatAltitudeReadout(metres) {
  const m = Math.max(0, Math.floor(Number(metres) || 0));
  if (m < 1000) {
    return {
      primary: m.toLocaleString('en-GB'),
      unit: 'm',
      label: `${m.toLocaleString('en-GB')} m`,
    };
  }
  const km = (m / 1000).toFixed(1);
  return {
    primary: km,
    unit: 'km',
    label: `${km} km`,
  };
}

/** Distance value + unit for the centre stat (no bangs). */
function formatDistanceStat(metres) {
  const raw = Math.floor(Number(metres) || 0);
  const neg = raw < 0;
  const m = Math.abs(raw);
  const sign = neg ? '−' : '';
  if (m < 1000) {
    return {
      primary: `${sign}${m.toLocaleString('en-GB')}`,
      unit: 'm',
      negative: neg,
    };
  }
  return {
    primary: `${sign}${(m / 1000).toFixed(1)}`,
    unit: 'km',
    negative: neg,
  };
}

const STAT_PANEL_H = 68;
const STAT_BAR_H = STAT_PANEL_H + 12;
const STAT_GAP = 10;

/** Floating RPG damage-number stat — no panel, just glowing text. */
function drawRpgStatPanel(ctx, x, y, w, h, opts) {
  const {
    title,
    value,
    unit,
    color,
    glow,
    gold = false,
    frame = 0,
    pulse = false,
  } = opts;

  ctx.save();
  const cx = x + w / 2;
  const valY = y + 34;
  const scale = pulse ? 1 + 0.05 * Math.sin(frame * 0.2) : 1;
  ctx.translate(cx, valY);
  ctx.scale(scale, scale);
  ctx.translate(-cx, -valY);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.fillStyle = gold ? 'rgba(253,230,138,0.85)' : 'rgba(226,232,240,0.7)';
  ctx.font = '800 11px Kenney Future Narrow, Kenney Future, system-ui, Segoe UI, sans-serif';
  ctx.shadowColor = 'rgba(11,18,32,0.85)';
  ctx.shadowBlur = 4;
  ctx.fillText(title.toUpperCase(), cx, y + 12);

  ctx.font = '900 40px Kenney Future Narrow, Kenney Future, system-ui, Segoe UI, sans-serif';
  ctx.lineWidth = 5;
  ctx.strokeStyle = 'rgba(11,18,32,0.8)';
  ctx.shadowBlur = 0;
  ctx.strokeText(value, cx, valY);
  ctx.shadowColor = glow;
  ctx.shadowBlur = gold ? 20 : 12;
  ctx.fillStyle = color;
  ctx.fillText(value, cx, valY);
  ctx.shadowBlur = 0;

  const valueW = ctx.measureText(value).width;
  ctx.font = '900 15px Kenney Future Narrow, Kenney Future, system-ui, Segoe UI, sans-serif';
  ctx.textAlign = 'left';
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(11,18,32,0.8)';
  ctx.strokeText(unit.toUpperCase(), cx + valueW / 2 + 5, valY + 9);
  ctx.fillStyle = gold ? '#fde68a' : '#e2e8f0';
  ctx.shadowColor = glow;
  ctx.shadowBlur = gold ? 12 : 6;
  ctx.fillText(unit.toUpperCase(), cx + valueW / 2 + 5, valY + 9);
  ctx.restore();
}

function drawTopStatsBar(ctx, st) {
  const box = st.box || {};
  const mph = speedMphFromBox(box);
  const speed = formatSpeedReadout(mph);
  const distStat = formatDistanceStat(st.distance || 0);
  const alt = formatAltitudeReadout(altitudeMetresFromBox(box));
  const panelW = (W - STAT_GAP * 4) / 3;
  const y = 6;
  const distM = Math.floor(st.distance || 0);

  const speedGold = speed.mach || mph >= 200;
  const speedColor = speed.mach ? '#f472b6' : mph >= 200 ? '#fbbf24' : '#ffffff';
  const speedGlow = speed.mach ? '#ec4899' : mph >= 200 ? '#f59e0b' : '#64748b';

  const distGold = !distStat.negative && distM >= 10000;
  const distColor = distStat.negative ? '#f87171' : distGold ? '#fbbf24' : '#ffffff';
  const distGlow = distStat.negative ? '#ef4444' : distGold ? '#f59e0b' : '#94a3b8';

  const altM = Math.floor(altitudeMetresFromBox(box));
  const altGold = altM >= 500;
  const altColor = altGold ? '#fde68a' : '#bae6fd';
  const altGlow = altGold ? '#eab308' : '#0ea5e9';

  drawRpgStatPanel(ctx, STAT_GAP, y, panelW, STAT_PANEL_H, {
    title: 'Speed',
    value: speed.primary,
    unit: speed.unit,
    color: speedColor,
    glow: speedGlow,
    gold: speedGold,
    frame: st.frame,
    pulse: speedGold,
  });
  drawRpgStatPanel(ctx, STAT_GAP * 2 + panelW, y, panelW, STAT_PANEL_H, {
    title: 'Distance',
    value: distStat.primary,
    unit: distStat.unit,
    color: distColor,
    glow: distGlow,
    gold: distGold,
    frame: st.frame,
    pulse: distGold || distStat.negative,
  });
  drawRpgStatPanel(ctx, STAT_GAP * 3 + panelW * 2, y, panelW, STAT_PANEL_H, {
    title: 'Altitude',
    value: alt.primary,
    unit: alt.unit,
    color: altColor,
    glow: altGlow,
    gold: altGold,
    frame: st.frame,
    pulse: altGold,
  });
}

/** Screen-space chevron when the toolbox is above the visible playfield. */
function drawToolboxOffscreenArrow(ctx, screenX, frame = 0) {
  const x = clamp(screenX, 28, W - 28);
  const pulse = 1 + 0.08 * Math.sin(frame * 0.22);
  const tipY = STAT_BAR_H + 4;
  ctx.save();
  ctx.translate(x, tipY);
  ctx.scale(pulse, pulse);
  ctx.fillStyle = 'rgba(251, 191, 36, 0.95)';
  ctx.strokeStyle = 'rgba(11, 18, 32, 0.9)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(16, 20);
  ctx.lineTo(6, 20);
  ctx.lineTo(6, 36);
  ctx.lineTo(-6, 36);
  ctx.lineTo(-6, 20);
  ctx.lineTo(-16, 20);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
  ctx.beginPath();
  ctx.roundRect(-22, 40, 44, 16, 4);
  ctx.fill();
  ctx.fillStyle = '#fde68a';
  ctx.font = 'bold 10px Kenney Future Narrow, Kenney Future, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('▲ UP', 0, 48);
  ctx.restore();
}

function drawHitTally(ctx, st, halloween = false, christmas = false) {
  const tally = st.hitTally || {};
  const labels = christmas
    ? HIT_TALLY_LABELS_CHRISTMAS
    : halloween
      ? HIT_TALLY_LABELS_HALLOWEEN
      : HIT_TALLY_LABELS;
  const rows = HIT_TALLY_ORDER
    .filter((k) => (tally[k] || 0) > 0)
    .map((k) => `${labels[k]} ×${tally[k]}`);
  const lineH = 18;
  const x = W - 14;
  const startY = H - 14 - Math.max(1, rows.length) * lineH;

  ctx.save();
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';

  ctx.font = '800 11px Kenney Future Narrow, Kenney Future, system-ui, Segoe UI, sans-serif';
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(11,18,32,0.8)';
  ctx.strokeText('HIT', x, startY - 16);
  ctx.fillStyle = 'rgba(253,230,138,0.85)';
  ctx.fillText('HIT', x, startY - 16);

  if (rows.length) {
    ctx.font = '900 17px Kenney Future Narrow, Kenney Future, system-ui, Segoe UI, sans-serif';
    rows.forEach((line, i) => {
      const ly = startY + i * lineH;
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(11,18,32,0.8)';
      ctx.shadowBlur = 0;
      ctx.strokeText(line, x, ly);
      ctx.fillStyle = '#fbbf24';
      ctx.shadowColor = '#f59e0b';
      ctx.shadowBlur = 10;
      ctx.fillText(line, x, ly);
      ctx.shadowBlur = 0;
    });
  } else {
    ctx.font = '800 14px Kenney Future Narrow, Kenney Future, system-ui, Segoe UI, sans-serif';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(11,18,32,0.8)';
    ctx.strokeText('none yet', x, startY);
    ctx.fillStyle = 'rgba(148,163,184,0.9)';
    ctx.fillText('none yet', x, startY);
  }
  ctx.restore();
}

/** Windsock HUD — speed + direction for Toolbox 2.0. */
function drawWindSock(ctx, wind, frame = 0) {
  if (!wind) return;
  const x = W - 78;
  const y = STAT_BAR_H + 36;
  const speed = Number(wind.speed) || 0;
  const angleDeg = Number(wind.angleDeg) || 0;
  const flap = Math.sin(frame * 0.18) * Math.min(0.35, 0.08 + speed * 0.12);

  ctx.save();
  ctx.translate(x, y);

  // Pole
  ctx.strokeStyle = 'rgba(226,232,240,0.85)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, -28);
  ctx.lineTo(0, 22);
  ctx.stroke();
  ctx.fillStyle = '#94a3b8';
  ctx.beginPath();
  ctx.arc(0, -28, 3.5, 0, Math.PI * 2);
  ctx.fill();

  // Sock cone pointed with the wind (0° = +x / downrange)
  const rad = ((angleDeg + flap * 25) * Math.PI) / 180;
  ctx.save();
  ctx.rotate(rad);
  const sockLen = 22 + Math.min(18, speed * 14);
  const grad = ctx.createLinearGradient(0, 0, sockLen, 0);
  if (wind.mode === 'storm') {
    grad.addColorStop(0, '#f87171');
    grad.addColorStop(1, '#fbbf24');
  } else if (wind.mode === 'steady') {
    grad.addColorStop(0, '#38bdf8');
    grad.addColorStop(1, '#a5f3fc');
  } else {
    grad.addColorStop(0, '#94a3b8');
    grad.addColorStop(1, '#cbd5e1');
  }
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(2, -7);
  ctx.lineTo(sockLen, -3 + flap * 4);
  ctx.lineTo(sockLen, 3 + flap * 4);
  ctx.lineTo(2, 7);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.font = '800 10px Kenney Future Narrow, Kenney Future, system-ui, Segoe UI, sans-serif';
  ctx.fillStyle = 'rgba(226,232,240,0.9)';
  ctx.fillText((wind.label || 'Wind').toUpperCase(), 0, 26);
  ctx.font = '900 12px Kenney Future Narrow, Kenney Future, system-ui, Segoe UI, sans-serif';
  ctx.fillStyle = wind.mode === 'storm' ? '#fbbf24' : '#e2e8f0';
  const mphApprox = Math.round(speed * 28);
  ctx.fillText(wind.mode === 'calm' ? '0 mph' : `${mphApprox} mph`, 0, 38);
  ctx.restore();
}

function drawRecordFlag(ctx, sx, marker) {
  const poleH = 58;
  ctx.save();
  ctx.strokeStyle = 'rgba(226,232,240,0.85)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(sx, GROUND_Y);
  ctx.lineTo(sx, GROUND_Y - poleH);
  ctx.stroke();
  ctx.fillStyle = marker.color || '#fbbf24';
  ctx.beginPath();
  ctx.moveTo(sx, GROUND_Y - poleH);
  ctx.lineTo(sx + 34, GROUND_Y - poleH + 10);
  ctx.lineTo(sx, GROUND_Y - poleH + 20);
  ctx.closePath();
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.font = '800 11px Kenney Future Narrow, Kenney Future, system-ui, Segoe UI, sans-serif';
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(11,18,32,0.85)';
  ctx.strokeText(marker.title || 'Record', sx + 8, GROUND_Y - poleH - 6);
  ctx.fillStyle = '#f8fafc';
  ctx.fillText(marker.title || 'Record', sx + 8, GROUND_Y - poleH - 6);
  if (marker.sub) {
    ctx.font = '700 10px Kenney Future Narrow, Kenney Future, system-ui, Segoe UI, sans-serif';
    ctx.fillStyle = 'rgba(226,232,240,0.85)';
    ctx.fillText(marker.sub, sx + 8, GROUND_Y - poleH - 18);
  }
  ctx.font = '800 10px Kenney Future Narrow, Kenney Future, system-ui, Segoe UI, sans-serif';
  ctx.fillStyle = marker.color || '#fbbf24';
  ctx.fillText(formatDistance(marker.distanceM), sx + 8, GROUND_Y - 4);
  ctx.restore();
}

function drawFlightCoin(ctx, sx, frame = 0, customY = null, sprite = null) {
  const bob = Math.sin(frame * 0.12) * 4;
  const y = (customY != null ? customY : (GROUND_Y - 52)) + bob;
  ctx.save();
  ctx.translate(sx, y);
  ctx.rotate(Math.sin(frame * 0.08) * 0.25);
  if (sprite && sprite.width && sprite.height) {
    ctx.shadowColor = '#f59e0b';
    ctx.shadowBlur = 10;
    ctx.drawImage(sprite, -16, -16, 32, 32);
    ctx.shadowBlur = 0;
    ctx.restore();
    return;
  }
  ctx.shadowColor = '#f59e0b';
  ctx.shadowBlur = 12;
  ctx.fillStyle = '#fbbf24';
  ctx.beginPath();
  ctx.arc(0, 0, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#b45309';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.fillStyle = '#78350f';
  ctx.font = '900 14px Kenney Future Narrow, Kenney Future, system-ui, Segoe UI, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('£', 0, 1);
  ctx.restore();
}

function drawChaseTickers(ctx, targets, distanceM, frame = 0) {
  if (!Array.isArray(targets) || targets.length === 0) return;

  const compact = targets.length >= 3;
  const arrowW = compact ? 14 : 16;
  const arrowH = compact ? 20 : 24;
  const padX = compact ? 10 : 12;
  const cardH = compact ? 36 : 42;
  const gapY = 7;
  const labelFont = compact
    ? '800 9px Kenney Future Narrow, Kenney Future, system-ui, Segoe UI, sans-serif'
    : '800 10px Kenney Future Narrow, Kenney Future, system-ui, Segoe UI, sans-serif';
  const distFont = compact
    ? '900 15px Kenney Future Narrow, Kenney Future, system-ui, Segoe UI, sans-serif'
    : '900 18px Kenney Future Narrow, Kenney Future, system-ui, Segoe UI, sans-serif';

  const totalH = targets.length * cardH + (targets.length - 1) * gapY;
  const startY = clamp(232 - totalH / 2, STAT_BAR_H + 86, GROUND_Y - 12 - totalH);

  ctx.save();
  targets.forEach((t, idx) => {
    const gap = Math.max(0, Math.floor(Number(t.distanceM) - distanceM));
    const label = String(t.label || 'CHASING').toUpperCase();
    const distText = formatDistance(gap);
    const closing = gap < 300;
    const accent = closing ? '#fbbf24' : (t.accent || '#38bdf8');
    const glow = closing ? '#f59e0b' : (t.glow || '#0ea5e9');
    const border = closing ? 'rgba(251,191,36,0.8)' : (t.border || 'rgba(56,189,248,0.62)');
    const bob = Math.sin(frame * 0.18 + idx * 0.7) * 3;

    ctx.font = labelFont;
    const labelW = ctx.measureText(label).width;
    ctx.font = distFont;
    const distW = ctx.measureText(distText).width;

    const innerW = Math.max(labelW, distW) + padX * 2;
    const cardTop = startY + idx * (cardH + gapY);
    const cy = cardTop + cardH / 2;
    const tipX = W - 12 + bob;
    const cardRight = tipX - arrowW - 4;
    const cardLeft = cardRight - innerW;

    // Badge card
    ctx.fillStyle = 'rgba(11,18,32,0.82)';
    ctx.strokeStyle = border;
    ctx.lineWidth = 1.75;
    ctx.shadowColor = glow;
    ctx.shadowBlur = closing ? 12 : 6;
    ctx.beginPath();
    ctx.roundRect(cardLeft, cardTop, innerW, cardH, compact ? 8 : 10);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Top label (right-aligned)
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.font = labelFont;
    ctx.fillStyle = 'rgba(226,232,240,0.9)';
    ctx.fillText(label, cardRight - padX, cardTop + (compact ? 5 : 6));

    // Distance countdown (right-aligned, glowing accent)
    ctx.textBaseline = 'bottom';
    ctx.font = distFont;
    ctx.fillStyle = accent;
    ctx.shadowColor = glow;
    ctx.shadowBlur = closing ? 12 : 8;
    ctx.fillText(distText, cardRight - padX, cardTop + cardH - (compact ? 3 : 4));
    ctx.shadowBlur = 0;

    // Right-pointing arrow head
    ctx.fillStyle = accent;
    ctx.strokeStyle = 'rgba(11,18,32,0.9)';
    ctx.lineWidth = 2;
    ctx.shadowColor = glow;
    ctx.shadowBlur = closing ? 12 : 6;
    ctx.beginPath();
    ctx.moveTo(tipX, cy);
    ctx.lineTo(tipX - arrowW, cy - arrowH / 2);
    ctx.lineTo(tipX - arrowW + 4, cy);
    ctx.lineTo(tipX - arrowW, cy + arrowH / 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
  });
  ctx.restore();
}

function drawComboHud(ctx, combo, frame = 0) {
  if (!(combo >= 2)) return;
  const pulse = combo >= 3 ? 1 + 0.06 * Math.sin(frame * 0.25) : 1;
  ctx.save();
  ctx.translate(W * 0.5, STAT_BAR_H + 28);
  ctx.scale(pulse, pulse);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 22px Kenney Future Narrow, Kenney Future, system-ui, Segoe UI, sans-serif';
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(11,18,32,0.85)';
  const label = combo >= 3 ? `COMBO ×${combo}` : `HIT ×${combo}`;
  ctx.strokeText(label, 0, 0);
  ctx.fillStyle = combo >= 3 ? '#fbbf24' : '#e2e8f0';
  ctx.shadowColor = combo >= 3 ? '#f59e0b' : '#64748b';
  ctx.shadowBlur = combo >= 3 ? 14 : 6;
  ctx.fillText(label, 0, 0);
  ctx.restore();
}

/** Little Dick kickback QTE — sim frames @ 60 Hz (~1.1s tap window). */
const DICK_QTE_READY_UNTIL = 12;
const DICK_QTE_OPEN = 12;
const DICK_QTE_CLOSE = 78;
const DICK_QTE_TURN = 82;
const DICK_QTE_FLASH = 88;
const DICK_QTE_BOOT = 94;

function dickQteEnabled(st) {
  return Boolean(st && (st.v2 || st.qtePractice));
}

function dickQteWindowOpen(catchSt) {
  if (!catchSt || catchSt.qteResolved) return false;
  const f = catchSt.frame || 0;
  return f >= DICK_QTE_OPEN && f <= DICK_QTE_CLOSE;
}

function drawDickQtePrompt(ctx, catchSt, frame = 0) {
  if (!catchSt || catchSt.qteResolved) return;
  const f = catchSt.frame || 0;
  const open = dickQteWindowOpen(catchSt);
  const remaining = open
    ? clamp(1 - (f - DICK_QTE_OPEN) / Math.max(1, DICK_QTE_CLOSE - DICK_QTE_OPEN), 0, 1)
    : (f < DICK_QTE_OPEN ? 1 : 0);
  const pulse = 1 + 0.08 * Math.sin(frame * 0.35);
  const ringColor = remaining > 0.55 ? '#22c55e' : remaining > 0.28 ? '#f59e0b' : '#ef4444';
  ctx.save();
  ctx.translate(W * 0.5, H * 0.42);
  if (open) {
    // Visual shrinking countdown ring
    ctx.strokeStyle = 'rgba(15,23,42,0.75)';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(0, 0, 74, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = ringColor;
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, 74, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * remaining);
    ctx.stroke();
  }
  ctx.scale(pulse, pulse);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 28px Kenney Future Narrow, Kenney Future, system-ui, Segoe UI, sans-serif';
  ctx.lineWidth = 5;
  ctx.strokeStyle = 'rgba(11,18,32,0.9)';
  const text = open ? 'TAP NOW!' : (f < DICK_QTE_READY_UNTIL ? 'Get ready…' : 'Too late!');
  ctx.strokeText(text, 0, 0);
  ctx.fillStyle = open ? '#fbbf24' : '#94a3b8';
  ctx.shadowColor = open ? '#f59e0b' : 'transparent';
  ctx.shadowBlur = open ? 18 : 0;
  ctx.fillText(text, 0, 0);
  ctx.shadowBlur = 0;
  ctx.font = '800 13px Kenney Future Narrow, Kenney Future, system-ui, Segoe UI, sans-serif';
  ctx.fillStyle = 'rgba(226,232,240,0.9)';
  ctx.fillText('Stop the kickback — boost forward!', 0, 28);
  ctx.restore();
}

function registerAirCombo(st, box, popupFn) {
  if (!st?.v2 || !box || box.onGround) return;
  st.airCombo = (st.airCombo || 0) + 1;
  st.maxAirCombo = Math.max(st.maxAirCombo || 0, st.airCombo);
  if (st.airCombo >= 3) {
    const boost = 1 + Math.min(0.12, 0.03 + (st.airCombo - 3) * 0.015);
    box.vx *= boost;
    if (box.vy > -2) box.vy -= 1.2;
    if (st.airCombo === 3 || st.airCombo === 5 || st.airCombo === 8 || st.airCombo % 10 === 0) {
      popupFn?.({
        label: `COMBO ×${st.airCombo}!`,
        sub: 'Airborne chain',
        gold: true,
        color: '#fbbf24',
        glow: '#f59e0b',
      }, 1100);
    }
  }
}

function applyDickQteBoost(box, speedFactor = 1) {
  const f = Number.isFinite(speedFactor) ? speedFactor : 1;
  box.vy = -36 * (0.95 + Math.random() * 0.12) * f;
  box.vx = Math.max(Math.abs(box.vx) * 2.4, 38) * f;
  box.spin = (Math.random() > 0.5 ? 1 : -1) * 1.05;
  box.onGround = false;
}

function dickQteSuccessGrade(halloween = false, christmas = false) {
  return {
    label: christmas ? 'CHIMNEY DODGE!' : halloween ? 'GARLIC DODGE!' : 'DODGED!',
    sub: christmas
      ? 'Santa Dick misfires — festive forward boost!'
      : halloween
        ? 'Count Dickula misfires — forward boost!'
        : 'Little Dick misfires — forward boost!',
    gold: true,
    color: '#fbbf24',
    glow: '#f59e0b',
  };
}

function flightCoinGrade(amount, halloween = false, christmas = false) {
  return {
    label: christmas ? `+${amount} GOLD STARS` : halloween ? `+${amount} CANDY` : `+${amount} COINS`,
    sub: christmas
      ? 'Festive stocking pickup → wallet'
      : halloween
        ? 'Trick-or-Treat pickup → wallet'
        : 'Flight pickup → wallet',
    gold: true,
    color: '#fde68a',
    glow: '#f59e0b',
  };
}

function clamp(n, lo, hi) {
  return Math.max(lo, Math.min(hi, n));
}

function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

/** World-X → kilometres past kick-off (for density scaling). */
function kmAtWorldX(x) {
  return Math.max(0, (Number(x) - BOX_REST_X) / PX_PER_METRE / 1000);
}

/**
 * Every full km past kick-off, slowdown hazards get denser (capped).
 * Hot-air balloons only from 1,000 km onward.
 */
function slowdownDensityAtKm(km) {
  const rawKm = Math.max(0, Math.floor(Number(km) || 0));
  const tier = Math.min(200, rawKm);
  const balloonTier = rawKm >= 1000 ? Math.min(120, rawKm - 999) : 0;
  return {
    tier,
    // Fewer empty gaps as distance grows
    skipChance: Math.max(0.04, 0.2 - Math.min(80, tier) * 0.0025),
    // Balloons from 1,000 km; denser every km after that — pack the sky when zoomed out
    balloonChance: balloonTier < 1
      ? 0
      : Math.min(0.62, 0.1 + (balloonTier - 1) * 0.014),
    /** Extra balloons per spawn so high sky stays filled under camera pull-out. */
    balloonColumn: balloonTier < 1
      ? 0
      : Math.min(6, 2 + Math.floor((balloonTier - 1) / 12)),
    // More birds / coaches in the regular roll mix
    birdBias: Math.min(0.22, 0.1 + Math.min(80, tier) * 0.002),
    coachBias: Math.min(0.42, 0.28 + Math.min(80, tier) * 0.0025),
  };
}

/** Full smoker rate 4–10 km, then fades out toward ~30 km. */
function smokerSpawnChance(km) {
  const k = Math.max(0, Number(km) || 0);
  if (k < 4) return 0;
  const base = 0.036;
  if (k <= 10) return base;
  const fade = Math.max(0, 1 - (k - 10) / 20);
  return base * fade * fade;
}

const BALLOON_COLORS = [
  ['#ef4444', '#b91c1c'],
  ['#3b82f6', '#1d4ed8'],
  ['#f59e0b', '#b45309'],
  ['#22c55e', '#15803d'],
  ['#a855f7', '#7e22ce'],
  ['#ec4899', '#be185d'],
  ['#06b6d4', '#0e7490'],
];

/** Append randomised props from `fromX` up to `toX`. Returns new cursor x. */
function appendProps(items, fromX, toX, next, features = {}) {
  const newProps = Boolean(features.newProps);
  const skipRare = Boolean(features.skipRare);
  const forecast = features.forecast || null;
  const smokerMult = Number(forecast?.smokerRateMult) || 1;
  const sackMult = Number(forecast?.sackRateMult) || 1;
  const rampMult = Number(forecast?.rampRateMult) || 1;
  const washMult = Number(forecast?.washRateMult) || 1;
  let x = Math.max(fromX, 0);
  while (x < toX) {
    const dens = slowdownDensityAtKm(kmAtWorldX(x));
    const kmHere = kmAtWorldX(x);
    if (next() < dens.skipChance) {
      x += 140 + next() * 480;
      continue;
    }
    // Ultra-rare Little Dick — rarer than Macan, from 25 km
    if (!skipRare && newProps && x >= LITTLE_DICK_FROM_X && next() < 0.0015) {
      items.push({
        type: 'littleDick',
        x,
        id: `littledick-${items.length}-${x | 0}`,
      });
      x += 600 + next() * 1000;
      continue;
    }
    // Ultra-rare Chelle — bold lady with a book (4× original / 2× prior)
    if (
      !skipRare
      && newProps
      && CHELLE_NATURAL_SPAWN
      && x >= CHELLE_FROM_X
      && next() < 0.0048
    ) {
      items.push({
        type: 'chelle',
        x,
        id: `chelle-${items.length}-${x | 0}`,
      });
      x += 560 + next() * 960;
      continue;
    }
    // Rare black Macan (Julies Car) — 2× prior spawn rate, from 18 km
    if (!skipRare && newProps && x >= MACAN_FROM_X && next() < 0.008) {
      items.push({
        type: 'macan',
        x,
        id: `macan-${items.length}-${x | 0}`,
      });
      x += 520 + next() * 900;
      continue;
    }
    // Smoking driver — peak 4–10 km, then dwindles
    if (!skipRare && x >= SMOKER_FROM_X && next() < smokerSpawnChance(kmHere) * smokerMult) {
      items.push({
        type: 'smoker',
        x,
        id: `smoker-${items.length}-${x | 0}`,
      });
      x += 400 + next() * 700;
      continue;
    }
    // Ultra-rare Lost 10mm Socket — from 2 km, floating across altitudes
    if (!skipRare && newProps && kmHere >= 2 && next() < 0.012) {
      items.push({
        type: 'socket10mm',
        x,
        y: GROUND_Y - (45 + next() * 165),
        slot: 100 + (Math.floor(kmHere) % 28),
        id: `socket10mm-${items.length}-${x | 0}`,
      });
      x += 340 + next() * 460;
      continue;
    }
    // Rare Speed Camera Van — from 1.5 km
    if (!skipRare && newProps && kmHere >= 1.5 && next() < 0.014) {
      items.push({
        type: 'speedCam',
        x,
        slot: 150 + (Math.floor(kmHere) % 28),
        flashed: false,
        id: `speedCam-${items.length}-${x | 0}`,
      });
      x += 420 + next() * 520;
      continue;
    }
    // MOT Workshop Ramp — comeback launcher for low ground slides
    if (newProps && next() < 0.022 * rampMult) {
      items.push({
        type: 'ramp',
        x,
        id: `ramp-${items.length}-${x | 0}`,
      });
      x += 220 + next() * 260;
      continue;
    }
    // Coach Jet Wash — cleans oil & blasts forward
    if (newProps && next() < 0.018 * washMult) {
      items.push({
        type: 'wash',
        x,
        id: `wash-${items.length}-${x | 0}`,
      });
      x += 240 + next() * 300;
      continue;
    }
    // Hot-air balloons — airborne slowdown from 1,000 km; denser thereafter.
    // Spawn a vertical column so the sky stays packed even when the camera pulls out.
    if (newProps && dens.balloonChance > 0 && next() < dens.balloonChance) {
      const column = Math.max(1, dens.balloonColumn || 2);
      for (let b = 0; b < column; b += 1) {
        const palette = BALLOON_COLORS[Math.floor(next() * BALLOON_COLORS.length)] || BALLOON_COLORS[0];
        // Bias higher altitudes (quadratic) so zoom-out still fills the top of the screen.
        // World Y ~ GROUND_Y-70 … GROUND_Y-900 covers visible sky at MIN_ZOOM.
        const heightFrac = next();
        const alt = 70 + heightFrac * heightFrac * 830;
        items.push({
          type: 'balloon',
          x: x + (next() - 0.5) * 100,
          y: GROUND_Y - alt,
          bobPhase: next() * Math.PI * 2,
          color: palette[0],
          colorDark: palette[1],
          scale: 0.75 + next() * 0.55,
          id: `balloon-${items.length}-${x | 0}-${b}`,
        });
      }
      // Pack tighter at higher tiers
      const gapScale = Math.max(0.35, 1 - dens.tier * 0.008);
      x += (120 + next() * 220) * gapScale;
      continue;
    }
    const roll = next();
    if (newProps && roll < dens.birdBias) {
      // Airborne birds — small speed tax if hit
      items.push({
        type: 'bird',
        x,
        y: GROUND_Y - (55 + next() * 110),
        dir: next() > 0.5 ? 1 : -1,
        id: `bird-${items.length}-${x | 0}`,
      });
      x += 90 + next() * 180;
    } else if (roll < dens.coachBias) {
      items.push({
        type: 'coach',
        x,
        w: 100 + next() * 70,
        h: 48 + next() * 16,
        id: `coach-${items.length}-${x | 0}`,
      });
      x += 140 + next() * 200;
    } else if (roll < dens.coachBias + 0.24 * sackMult) {
      items.push({
        type: 'sack',
        x,
        r: 14 + next() * 10,
        id: `sack-${items.length}-${x | 0}`,
      });
      x += 70 + next() * 160;
    } else if (roll < dens.coachBias + 0.24 * sackMult + 0.2) {
      items.push({ type: 'cone', x, id: `cone-${items.length}-${x | 0}` });
      x += 50 + next() * 110;
    } else if (roll < dens.coachBias + 0.24 * sackMult + 0.36) {
      items.push({
        type: 'drum',
        x,
        spilled: false,
        id: `drum-${items.length}-${x | 0}`,
      });
      x += 60 + next() * 130;
    } else {
      items.push({
        type: 'sack',
        x,
        r: 15 + next() * 8,
        id: `sack-${items.length}-${x | 0}`,
      });
      items.push({
        type: 'sack',
        x: x + 36 + next() * 24,
        r: 14 + next() * 8,
        id: `sack-${items.length}-${(x + 40) | 0}`,
      });
      x += 100 + next() * 140;
    }
  }
  return x;
}

function ensurePropsAhead(st, lookAheadX) {
  while (st.propCursor < lookAheadX) {
    const target = st.propCursor + CHUNK_SIZE;
    st.propCursor = appendProps(st.items, st.propCursor, target, st.rng, {
      newProps: st.newProps,
      forecast: st.yardForecast,
    });
  }
}

/** Fill regular obstacles on the leg back toward the kick-off (after Little Dick boot). */
function ensureReturnPathProps(st, boxX) {
  const fromX = Math.max(BOX_REST_X + 280, boxX - AHEAD_BUFFER);
  const toX = boxX + 240;
  let cursor = fromX;
  while (cursor < toX) {
    const hasProp = st.items.some((it) => it.x >= cursor && it.x < cursor + 160);
    if (!hasProp) {
      appendProps(st.items, cursor, cursor + 900, st.rng, {
        newProps: st.newProps,
        skipRare: true,
      });
    }
    cursor += 480;
  }
  st.items.sort((a, b) => a.x - b.x);
}

/**
 * After a failed Little Dick QTE boot-back, plant rescue Dicks (and a smoker)
 * on the path toward kick-off so you can get caught and sent forward again.
 */
function seedReturnRescueProps(st, fromX) {
  const minX = BOX_REST_X + 420;
  const maxX = Math.max(minX + 120, fromX - 180);
  const span = maxX - minX;
  if (span < 200) return;
  const fracs = span > 5000 ? [0.22, 0.48, 0.74] : span > 1800 ? [0.35, 0.7] : [0.55];
  for (const t of fracs) {
    const x = minX + span * t;
    if (st.items.some((it) => it.type === 'littleDick' && Math.abs(it.x - x) < 100)) continue;
    st.items.push({
      type: 'littleDick',
      x,
      id: `return-dick-${x | 0}`,
      returnRescue: true,
    });
  }
  // One smoker for a non-Dick forward save, if there's room
  if (span > 900) {
    const sx = minX + span * 0.5;
    if (!st.items.some((it) => it.type === 'smoker' && Math.abs(it.x - sx) < 120)) {
      st.items.push({
        type: 'smoker',
        x: sx,
        id: `return-smoker-${sx | 0}`,
        returnRescue: true,
      });
    }
  }
  st.items.sort((a, b) => a.x - b.x);
}

function dickReturnRescueGrade() {
  return {
    label: 'CAUGHT AGAIN!',
    sub: 'Little Dick boots you FORWARD this time!',
    gold: true,
    epic: true,
    color: '#fbbf24',
    glow: '#f59e0b',
  };
}

function cullDistantProps(st, box) {
  const vx = box?.vx || 0;
  const x = box?.x || 0;
  const keepMin = vx < -0.5
    ? Math.max(BOX_REST_X - 160, x - AHEAD_BUFFER)
    : st.camX - 800;
  const keepMax = x + AHEAD_BUFFER + 600;
  if (st.items.length > 100) {
    st.items = st.items.filter((it) => {
      if (it.type === 'recordFlag') return true;
      if (it.type === 'flightCoin') {
        return it.x >= keepMin - 200 && it.x <= keepMax + 2400;
      }
      return it.x >= keepMin && it.x <= keepMax;
    });
  }
}

const FLIGHT_COIN_ALTITUDES = [GROUND_Y - 58, GROUND_Y - 195, GROUND_Y - 345];

function ensureFlightCoinsNear(st, boxX) {
  if (!st?.v2 || !Array.isArray(st.flightCoinPlan)) return;
  if (!st.collectedCoinSlots) st.collectedCoinSlots = new Set();
  for (const coin of st.flightCoinPlan) {
    if (st.collectedCoinSlots.has(coin.slot)) continue;
    const x = BOX_REST_X + coin.km * 1000 * PX_PER_METRE;
    if (x < boxX - 500 || x > boxX + AHEAD_BUFFER + 800) continue;
    FLIGHT_COIN_ALTITUDES.forEach((y, altIdx) => {
      const id = `flight-coin-${coin.slot}-${altIdx}`;
      if (st.items.some((it) => it.id === id)) return;
      st.items.push({
        type: 'flightCoin',
        x,
        y,
        altIdx,
        amount: coin.amount || FLIGHT_COIN_AMOUNT,
        slot: coin.slot,
        id,
      });
    });
  }
}

function ensurePropsAround(st, box) {
  ensurePropsAhead(st, box.x + AHEAD_BUFFER);
  if (st.v2) ensureFlightCoinsNear(st, box.x);
  if ((box.vx || 0) < -0.5) {
    ensureReturnPathProps(st, box.x);
  }
  cullDistantProps(st, box);
}

/** Dev sandbox — drop a prop just downrange of the toolbox. */
function spawnDevPropAhead(st, type) {
  const baseX = st.phase === PHASE.FLIGHT && st.box ? st.box.x : BOX_REST_X;
  const spawnX = baseX + 480;
  st.items = st.items.filter((it) => !(it.type === type && Math.abs(it.x - spawnX) < 320));
  const extra = type === 'socket10mm'
    ? { y: GROUND_Y - 120, slot: 120 + (Date.now() % 8) }
    : type === 'speedCam'
      ? { slot: 170 + (Date.now() % 8), flashed: false }
      : {};
  st.items.push({
    type,
    x: spawnX,
    ...extra,
    id: `dev-${type}-${spawnX | 0}-${Date.now()}`,
  });
  if (type === 'macan') st.message = 'CHEAT · Julies Car spawned ahead';
  else if (type === 'chelle') st.message = 'CHEAT · Chelle spawned ahead';
  else if (type === 'littleDick') st.message = 'CHEAT · Little Dick spawned ahead';
  else if (type === 'socket10mm') st.message = 'CHEAT · Lost 10mm socket spawned ahead';
  else if (type === 'ramp') st.message = 'CHEAT · MOT Ramp spawned ahead';
  else if (type === 'wash') st.message = 'CHEAT · Coach Jet Wash spawned ahead';
  else if (type === 'speedCam') st.message = 'CHEAT · Speed Camera van spawned ahead';
  else st.message = `CHEAT · ${type} spawned ahead`;
}

/** Sandbox run 4 — place Little Dicks close so you can practice the kickback QTE. */
function spawnQtePracticeDicks(st) {
  if (!st) return;
  st.items = (st.items || []).filter((it) => !String(it.id || '').startsWith('qte-practice-dick'));
  // Several short-range spots so soft or strong kicks still land on him
  const offsets = [360, 560, 820, 1120];
  for (let i = 0; i < offsets.length; i += 1) {
    st.items.push({
      type: 'littleDick',
      x: BOX_REST_X + offsets[i],
      id: `qte-practice-dick-${i}`,
    });
  }
  st.items.sort((a, b) => a.x - b.x);
}

/** Punishment: flood the flight path with coaches so the toolbox keeps getting slowed. */
function spawnPunishmentCoachSwarm(st) {
  if (!st) return;
  // Clear any previous punishment swarm so re-kicks don't stack forever.
  st.items = (st.items || []).filter((it) => !String(it.id || '').startsWith('punish-coach-'));
  const startX = BOX_REST_X + 70;
  // Tight pack right after the boot, then a long corridor of more buses.
  const nearCount = 22;
  const farCount = 36;
  for (let i = 0; i < nearCount; i += 1) {
    const x = startX + i * 52 + (i % 2) * 10;
    st.items.push({
      type: 'coach',
      x,
      w: 92 + (i % 4) * 14,
      h: 46 + (i % 3) * 8,
      id: `punish-coach-near-${i}-${x | 0}`,
    });
  }
  const farStart = startX + nearCount * 52 + 40;
  for (let i = 0; i < farCount; i += 1) {
    const x = farStart + i * 78 + (i % 3) * 12;
    st.items.push({
      type: 'coach',
      x,
      w: 100 + (i % 5) * 12,
      h: 48 + (i % 3) * 6,
      id: `punish-coach-far-${i}-${x | 0}`,
    });
  }
}

function meterValue(t) {
  const cycle = t % 2;
  return cycle < 1 ? cycle : 2 - cycle;
}

function gradePower(pct) {
  if (pct >= 100) {
    return { label: 'Perfect!', sub: `${pct}% POWER`, gold: true, color: '#fbbf24', glow: '#f59e0b' };
  }
  if (pct >= 90) {
    return { label: 'Excellent!', sub: `${pct}% POWER`, gold: false, color: '#e9d5ff', glow: '#a855f7' };
  }
  if (pct >= 75) {
    return { label: 'Great!', sub: `${pct}% POWER`, gold: false, color: '#bae6fd', glow: '#0ea5e9' };
  }
  if (pct >= 50) {
    return { label: 'Good', sub: `${pct}% POWER`, gold: false, color: '#bbf7d0', glow: '#22c55e' };
  }
  return { label: 'Weak', sub: `${pct}% POWER`, gold: false, color: '#cbd5e1', glow: '#64748b' };
}

function gradeAngle(deg) {
  const off = Math.abs(45 - deg);
  const pct = Math.round(clamp(100 - off * 4, 0, 100));
  if (off <= 1) {
    return { label: 'Perfect!', sub: `${deg.toFixed(0)}° ANGLE`, gold: true, color: '#fbbf24', glow: '#f59e0b' };
  }
  if (off <= 3) {
    return { label: 'Excellent!', sub: `${deg.toFixed(0)}° ANGLE`, gold: false, color: '#e9d5ff', glow: '#a855f7' };
  }
  if (off <= 7) {
    return { label: 'Great!', sub: `${deg.toFixed(0)}° ANGLE`, gold: false, color: '#bae6fd', glow: '#0ea5e9' };
  }
  if (off <= 14) {
    return { label: 'Good', sub: `${deg.toFixed(0)}° ANGLE`, gold: false, color: '#bbf7d0', glow: '#22c55e' };
  }
  return { label: 'Off', sub: `${deg.toFixed(0)}° · want 45°`, gold: false, color: '#cbd5e1', glow: '#64748b', pct };
}

function isPerfectPower(power01) {
  return Math.round(clamp(power01, 0, 1) * 100) >= 100;
}

function isPerfectAngle(deg) {
  return Math.abs(45 - Number(deg)) <= 1;
}

/** Combined perfect power + angle → launch flash + speed multiplier. */
const PERFECT_LAUNCH_BOOST = 1.25;
/** Weekly power-up: +80% launch speed for one kick. */
const SUPER_RAGE_BOOST = 1.8;
/** Paid boost: spend portal coins for ×2 launch speed on one kick. */
const DOUBLE_SPEED_BOOST = 2;
const DOUBLE_SPEED_COST = 250;
/** Dice of Fortune — snake eyes (1+1) jackpot. */
const FORTUNE_SNAKE_MULT = 3;
/** Dice of Fortune — any other roll. */
const FORTUNE_MISS_MULT = 0.75;

function perfectLaunchGrade() {
  return {
    label: 'Perfect launch!!!',
    sub: '+25% launch speed',
    gold: true,
    epic: true,
    color: '#fde68a',
    glow: '#f59e0b',
  };
}

function superRageGrade() {
  return {
    label: 'ENERGY DRINK!!!',
    sub: 'Dick chugged it · +80% launch speed',
    gold: true,
    epic: true,
    color: '#fecaca',
    glow: '#ef4444',
  };
}

function doubleSpeedGrade() {
  return {
    label: 'DOUBLE SPEED!!!',
    sub: `${DOUBLE_SPEED_COST} coins · ×2 launch speed`,
    gold: true,
    epic: true,
    color: '#a5f3fc',
    glow: '#06b6d4',
  };
}

function fortuneSnakeEyesGrade(d1, d2) {
  return {
    label: 'SNAKE EYES!!!',
    sub: `${d1} + ${d2} · ×3 launch power`,
    gold: true,
    epic: true,
    color: '#fde68a',
    glow: '#f59e0b',
  };
}

function fortuneMissGrade(d1, d2) {
  return {
    label: 'Fortune frowned',
    sub: `${d1} + ${d2} · −25% launch power`,
    gold: false,
    color: '#fda4af',
    glow: '#e11d48',
  };
}

function rollFortuneDice() {
  const d1 = 1 + Math.floor(Math.random() * 6);
  const d2 = 1 + Math.floor(Math.random() * 6);
  const snakeEyes = d1 === 1 && d2 === 1;
  return {
    d1,
    d2,
    snakeEyes,
    mult: snakeEyes ? FORTUNE_SNAKE_MULT : FORTUNE_MISS_MULT,
  };
}

/** Pip positions for a standard die face (1–6), normalised 0–1 in a square. */
const DIE_PIPS = {
  1: [[0.5, 0.5]],
  2: [[0.28, 0.28], [0.72, 0.72]],
  3: [[0.28, 0.28], [0.5, 0.5], [0.72, 0.72]],
  4: [[0.28, 0.28], [0.72, 0.28], [0.28, 0.72], [0.72, 0.72]],
  5: [[0.28, 0.28], [0.72, 0.28], [0.5, 0.5], [0.28, 0.72], [0.72, 0.72]],
  6: [[0.28, 0.28], [0.72, 0.28], [0.28, 0.5], [0.72, 0.5], [0.28, 0.72], [0.72, 0.72]],
};

function FortuneDieFace({ value }) {
  const n = clamp(Math.floor(Number(value) || 1), 1, 6);
  const pips = DIE_PIPS[n] || DIE_PIPS[1];
  return (
    <div
      className="relative w-16 h-16 sm:w-20 sm:h-20 rounded-xl bg-slate-100 border-2 border-slate-300 shadow-lg"
      aria-hidden
    >
      {pips.map(([px, py], i) => (
        <span
          key={`${n}-${i}`}
          className="absolute w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full bg-slate-900 -translate-x-1/2 -translate-y-1/2"
          style={{ left: `${px * 100}%`, top: `${py * 100}%` }}
        />
      ))}
    </div>
  );
}

function launchSpeedForPower(power01, tuning) {
  const p = clamp(power01, 0, 1);
  return tuning.launchSpeedMin + p * (tuning.launchSpeed100 - tuning.launchSpeedMin);
}

function drawSky(ctx, camX, weather = 'calm') {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  if (weather === 'storm') {
    g.addColorStop(0, '#1e293b');
    g.addColorStop(0.45, '#334155');
    g.addColorStop(0.75, '#475569');
    g.addColorStop(1, '#64748b');
  } else if (weather === 'steady') {
    g.addColorStop(0, '#5b8fb8');
    g.addColorStop(0.55, '#a8c5d6');
    g.addColorStop(1, '#d4c9b4');
  } else {
    g.addColorStop(0, '#7eb6d9');
    g.addColorStop(0.55, '#c5dce8');
    g.addColorStop(1, '#e8dcc8');
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  if (weather === 'storm') {
    // Heavy overcast banks
    ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
    for (let i = 0; i < 7; i += 1) {
      const cx = ((i * 170 - camX * 0.22) % (W + 260)) - 60;
      const cy = 28 + (i % 4) * 14;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 58, 22, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 36, cy + 6, 48, 18, 0, 0, Math.PI * 2);
      ctx.ellipse(cx - 30, cy + 4, 40, 16, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    ctx.fillStyle = weather === 'steady' ? 'rgba(255,255,255,0.4)' : 'rgba(255,255,255,0.55)';
    for (let i = 0; i < 5; i += 1) {
      const cx = ((i * 220 - camX * 0.15) % (W + 200)) - 40;
      ctx.beginPath();
      ctx.ellipse(cx, 48 + (i % 3) * 12, 42, 16, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 28, 52, 34, 14, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/** Screen-space rain + lightning for storm attempt (drawn after world, before HUD). */
function drawStormWeather(ctx, frame = 0, wind = null) {
  const gust = Number(wind?.angleDeg) || 0;
  const shear = Math.sin((gust * Math.PI) / 180) * 10 + Math.cos(frame * 0.07) * 4;

  // Dim veil
  ctx.fillStyle = 'rgba(15, 23, 42, 0.18)';
  ctx.fillRect(0, 0, W, GROUND_Y);

  // Rain streaks
  ctx.save();
  ctx.strokeStyle = 'rgba(186, 230, 253, 0.55)';
  ctx.lineWidth = 1.25;
  ctx.lineCap = 'round';
  const cols = 56;
  for (let i = 0; i < cols; i += 1) {
    const seed = i * 97.13;
    const xBase = ((i / cols) * W + frame * (3.2 + (i % 5) * 0.35) + seed) % (W + 40) - 20;
    const yOff = (frame * (14 + (i % 7)) + seed * 3) % (GROUND_Y + 60);
    const len = 10 + (i % 5) * 3;
    ctx.globalAlpha = 0.35 + (i % 4) * 0.12;
    ctx.beginPath();
    ctx.moveTo(xBase, yOff - len);
    ctx.lineTo(xBase + shear, yOff);
    ctx.stroke();
  }
  ctx.restore();

  // Occasional lightning flash + bolt
  const flashCycle = frame % 180;
  const boltOn = flashCycle === 12 || flashCycle === 14 || flashCycle === 92 || flashCycle === 94;
  const afterglow = flashCycle === 13 || flashCycle === 15 || flashCycle === 93 || flashCycle === 95;
  if (boltOn || afterglow) {
    ctx.fillStyle = boltOn ? 'rgba(255,255,255,0.42)' : 'rgba(186,230,253,0.18)';
    ctx.fillRect(0, 0, W, H);

    if (boltOn) {
      const bx = 120 + ((Math.floor(frame / 180) * 137) % (W - 240));
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.95)';
      ctx.lineWidth = 2.5;
      ctx.shadowColor = '#93c5fd';
      ctx.shadowBlur = 18;
      ctx.beginPath();
      ctx.moveTo(bx, 0);
      ctx.lineTo(bx + 18, 55);
      ctx.lineTo(bx - 8, 95);
      ctx.lineTo(bx + 22, 150);
      ctx.lineTo(bx + 4, 210);
      ctx.stroke();
      // fork
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(bx - 8, 95);
      ctx.lineTo(bx - 36, 140);
      ctx.stroke();
      ctx.restore();
    }
  }

  // Distant thunder rumble bar (subtle vignette pulse)
  if (flashCycle > 12 && flashCycle < 40) {
    const fade = 1 - (flashCycle - 12) / 28;
    ctx.fillStyle = `rgba(30, 41, 59, ${0.12 * fade})`;
    ctx.fillRect(0, 0, W, H);
  }
}

function drawGround(ctx, camX, weather = 'calm') {
  const wet = weather === 'storm';
  ctx.fillStyle = wet ? '#243528' : '#3d5c3a';
  ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);
  ctx.fillStyle = wet ? '#2f4a36' : '#4a6b45';
  ctx.fillRect(0, GROUND_Y, W, 8);

  if (wet) {
    // Slick patches — wet grass sheen
    ctx.fillStyle = 'rgba(148, 163, 184, 0.14)';
    for (let x = -((camX * 0.45) % 56); x < W; x += 56) {
      ctx.beginPath();
      ctx.ellipse(x + 18, GROUND_Y + 14, 22, 5, -0.15, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
    ctx.fillRect(0, GROUND_Y, W, 3);
  }

  ctx.strokeStyle = wet ? 'rgba(0,0,0,0.22)' : 'rgba(0,0,0,0.12)';
  ctx.lineWidth = 1;
  for (let x = -((camX * 0.5) % 40); x < W; x += 40) {
    ctx.beginPath();
    ctx.moveTo(x, GROUND_Y + 10);
    ctx.lineTo(x + 20, H);
    ctx.stroke();
  }

  ctx.fillStyle = wet ? '#3f3f46' : '#5a5a5a';
  ctx.fillRect(0, GROUND_Y - 2, W, 4);
}

function drawMechanic(ctx, x, y, frame, { kicking = false, running = false } = {}) {
  ctx.save();
  ctx.translate(x, y);

  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath();
  ctx.ellipse(0, 4, 22, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  const stride = running ? Math.sin(frame * 0.55) : 0;
  const lean = kicking ? -0.42 : running ? 0.22 : Math.sin(frame * 0.2) * 0.05;
  ctx.rotate(lean);

  ctx.strokeStyle = '#c45a12';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  const backLeg = kicking ? -20 : running ? -10 - stride * 12 : -6;
  const frontLeg = kicking ? 16 : running ? 8 + stride * 12 : 6;
  ctx.beginPath();
  ctx.moveTo(-4, -8);
  ctx.lineTo(backLeg, 0);
  ctx.moveTo(4, -8);
  ctx.lineTo(frontLeg, 0);
  ctx.stroke();

  ctx.fillStyle = '#1a1a1a';
  ctx.fillRect(backLeg - 6, -3, 12, 6);
  ctx.fillRect(frontLeg - 4, -3, 12, 6);

  ctx.fillStyle = '#e86a12';
  ctx.beginPath();
  ctx.roundRect(-14, -48, 28, 42, 6);
  ctx.fill();
  ctx.fillStyle = '#c4550e';
  ctx.fillRect(-4, -48, 8, 42);

  ctx.strokeStyle = '#e86a12';
  ctx.lineWidth = 6;
  const armSwing = running ? stride * 10 : 0;
  ctx.beginPath();
  ctx.moveTo(-12, -38);
  ctx.lineTo(kicking ? -24 : -18 - armSwing, kicking ? -24 : -20);
  ctx.moveTo(12, -38);
  ctx.lineTo(kicking ? 6 : 16 + armSwing, kicking ? -30 : -18);
  ctx.stroke();

  ctx.fillStyle = '#e8b090';
  ctx.beginPath();
  ctx.arc(0, -58, 11, 0, Math.PI * 2);
  ctx.fill();

  // black hair
  ctx.fillStyle = '#0a0a0a';
  ctx.beginPath();
  ctx.ellipse(0, -64, 11, 7, 0, Math.PI, 0);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-11, -62);
  ctx.quadraticCurveTo(-14, -54, -10, -50);
  ctx.lineTo(-8, -56);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(11, -62);
  ctx.quadraticCurveTo(14, -54, 10, -50);
  ctx.lineTo(8, -56);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(-5, -66, 4, 3, -0.3, 0, Math.PI * 2);
  ctx.ellipse(5, -66, 4, 3, 0.3, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#1a1a1a';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-7, -62);
  ctx.lineTo(-2, -60);
  ctx.moveTo(7, -62);
  ctx.lineTo(2, -60);
  ctx.stroke();

  ctx.fillStyle = '#1a1a1a';
  ctx.beginPath();
  ctx.arc(-4, -58, 1.6, 0, Math.PI * 2);
  ctx.arc(4, -58, 1.6, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#1a1a1a';
  ctx.beginPath();
  ctx.moveTo(-8, -52);
  ctx.quadraticCurveTo(0, -38, 8, -52);
  ctx.quadraticCurveTo(0, -46, -8, -52);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(0, -48, 7, 8, 0, 0, Math.PI);
  ctx.fill();

  ctx.strokeStyle = '#5a2a1a';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-3, -54);
  ctx.lineTo(3, -54);
  ctx.stroke();

  ctx.restore();
}

function drawToolbox(ctx, x, y, rot, flying, oiled = false) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  ctx.beginPath();
  ctx.ellipse(0, 10, 16, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = oiled ? '#3f3a1a' : '#c4a035';
  ctx.strokeStyle = oiled ? '#1a1a0a' : '#6b5420';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-16, -10, 32, 18, 3);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = oiled ? '#2a2810' : '#8a7028';
  ctx.fillRect(-16, -2, 32, 3);
  ctx.fillStyle = '#2a2a2a';
  ctx.fillRect(-4, -14, 8, 5);
  ctx.strokeStyle = '#2a2a2a';
  ctx.beginPath();
  ctx.arc(0, -14, 5, Math.PI, 0);
  ctx.stroke();

  if (oiled) {
    ctx.fillStyle = 'rgba(40, 35, 10, 0.55)';
    ctx.beginPath();
    ctx.ellipse(-4, -2, 7, 4, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(6, 2, 5, 3, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(180, 160, 40, 0.35)';
    ctx.beginPath();
    ctx.ellipse(2, -6, 3, 1.5, 0.2, 0, Math.PI * 2);
    ctx.fill();
  }

  if (flying) {
    ctx.strokeStyle = oiled ? 'rgba(80,70,20,0.45)' : 'rgba(255,200,80,0.5)';
    ctx.beginPath();
    ctx.moveTo(-20, 0);
    ctx.lineTo(-32, 4);
    ctx.stroke();
  }
  ctx.restore();
}

function drawCoach(ctx, x, y, w, h, sprite = null) {
  // High-impact side-view coach (Country Lion maroon + cream stripe)
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  ctx.beginPath();
  ctx.ellipse(w * 0.5, 4, w * 0.48, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  if (sprite && sprite.width && sprite.height) {
    const aspect = sprite.width / sprite.height;
    const drawH = Math.max(h, Math.min(h * 1.18, w / aspect));
    const drawW = drawH * aspect;
    ctx.drawImage(sprite, (w - drawW) * 0.5, -drawH + 3, drawW, drawH);
    ctx.restore();
    return;
  }
  const grad = ctx.createLinearGradient(0, -h, 0, 0);
  grad.addColorStop(0, '#9f1239');
  grad.addColorStop(0.45, '#7f1d1d');
  grad.addColorStop(1, '#450a0a');
  ctx.fillStyle = grad;
  ctx.strokeStyle = '#1a0508';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(0, -h, w, h, 10);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(6, -h + 4, w - 12, 6);
  ctx.fillStyle = '#fef3c7';
  ctx.fillRect(0, -h + h * 0.38, w, 7);
  ctx.fillStyle = '#fde68a';
  ctx.fillRect(0, -h + h * 0.38 + 7, w, 2);
  const winCount = Math.max(3, Math.floor(w / 30));
  const winW = Math.min(16, (w - 24) / winCount - 4);
  for (let i = 0; i < winCount; i += 1) {
    const wx = 12 + i * ((w - 24) / winCount);
    ctx.fillStyle = '#93c5fd';
    ctx.beginPath();
    ctx.roundRect(wx, -h + 16, winW, 16, 3);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.fillRect(wx + 2, -h + 17, winW * 0.35, 5);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.roundRect(w - 28, -h + 14, 16, h - 28, 3);
  ctx.fill();
  const wheels = [22, w - 22];
  if (w > 90) wheels.splice(1, 0, w * 0.42);
  for (const cx of wheels) {
    ctx.fillStyle = '#111';
    ctx.beginPath();
    ctx.arc(cx, 0, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#64748b';
    ctx.beginPath();
    ctx.arc(cx, 0, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawSack(ctx, x, y, r, sprite = null) {
  ctx.save();
  ctx.translate(x, y);
  if (sprite && sprite.width && sprite.height) {
    const drawH = Math.max(30, r * 2.5);
    const drawW = drawH * (sprite.width / sprite.height);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath();
    ctx.ellipse(0, 2, drawW * 0.45, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.drawImage(sprite, -drawW / 2, -drawH + 2, drawW, drawH);
    ctx.restore();
    return;
  }
  ctx.fillStyle = '#5b4a32';
  ctx.beginPath();
  ctx.ellipse(0, -r * 0.2, r * 1.1, r, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3f3424';
  ctx.beginPath();
  ctx.moveTo(-r * 0.4, -r);
  ctx.lineTo(0, -r * 1.35);
  ctx.lineTo(r * 0.4, -r);
  ctx.fill();
  ctx.fillStyle = '#7a9a5a';
  ctx.strokeStyle = '#c5d4a8';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, -r * 0.15, 5, -0.2, Math.PI * 1.4);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(3, -r * 0.15 - 5);
  ctx.lineTo(6, -r * 0.15 - 1);
  ctx.lineTo(1, -r * 0.15 - 1);
  ctx.fill();
  ctx.restore();
}

function drawCone(ctx, x, y, sprite = null) {
  ctx.save();
  ctx.translate(x, y);
  if (sprite && sprite.width && sprite.height) {
    const drawH = 34;
    const drawW = drawH * (sprite.width / sprite.height);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath();
    ctx.ellipse(0, 2, drawW * 0.44, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.drawImage(sprite, -drawW / 2, -drawH + 2, drawW, drawH);
    ctx.restore();
    return;
  }
  ctx.fillStyle = '#ea580c';
  ctx.beginPath();
  ctx.moveTo(0, -28);
  ctx.lineTo(10, 0);
  ctx.lineTo(-10, 0);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.fillRect(-7, -14, 14, 4);
  ctx.restore();
}

function drawDrum(ctx, x, y, spilled = false, sprite = null, puddleSprite = null) {
  ctx.save();
  ctx.translate(x, y);

  if (sprite && sprite.width && sprite.height) {
    const drawH = 38;
    const drawW = drawH * (sprite.width / sprite.height);
    if (spilled) {
      if (puddleSprite && puddleSprite.width && puddleSprite.height) {
        ctx.drawImage(puddleSprite, 8 - 39, -11, 78, 22);
      } else {
        ctx.fillStyle = 'rgba(20, 18, 8, 0.72)';
        ctx.beginPath();
        ctx.ellipse(8, 1, 38, 10, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(60, 50, 15, 0.35)';
        ctx.beginPath();
        ctx.ellipse(14, 0, 18, 5, 0.1, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.rotate(1.15);
      ctx.drawImage(sprite, -drawW / 2, -drawH + 2, drawW, drawH);
    } else {
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath();
      ctx.ellipse(0, 2, drawW * 0.45, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.drawImage(sprite, -drawW / 2, -drawH + 2, drawW, drawH);
    }
    ctx.restore();
    return;
  }

  if (spilled) {
    // Oil puddle on the road
    ctx.fillStyle = 'rgba(20, 18, 8, 0.72)';
    ctx.beginPath();
    ctx.ellipse(8, 1, 38, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(60, 50, 15, 0.35)';
    ctx.beginPath();
    ctx.ellipse(14, 0, 18, 5, 0.1, 0, Math.PI * 2);
    ctx.fill();
    // Tipped barrel
    ctx.rotate(1.15);
    ctx.fillStyle = '#92400e';
    ctx.fillRect(-12, -28, 24, 28);
    ctx.fillStyle = '#78350f';
    ctx.fillRect(-12, -20, 24, 4);
    ctx.fillStyle = '#1e3a8a';
    ctx.font = 'bold 8px sans-serif';
    ctx.fillText('OIL', -8, -8);
  } else {
    ctx.fillStyle = '#b45309';
    ctx.fillRect(-12, -28, 24, 28);
    ctx.fillStyle = '#92400e';
    ctx.fillRect(-12, -20, 24, 4);
    ctx.fillStyle = '#1d4ed8';
    ctx.font = 'bold 9px sans-serif';
    ctx.fillText('OIL', -9, -8);
  }
  ctx.restore();
}

/** Rare boost prop: driver on a smoke break — big silhouette + thick smoke. */
function drawSmoker(ctx, x, y, frame = 0) {
  ctx.save();
  ctx.translate(x, y);

  // soft glow so they read at speed
  ctx.fillStyle = 'rgba(250, 204, 21, 0.18)';
  ctx.beginPath();
  ctx.arc(0, -36, 42, 0, Math.PI * 2);
  ctx.fill();

  // shadow
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(0, 2, 22, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  // legs
  ctx.strokeStyle = '#1e3a5f';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-5, -10);
  ctx.lineTo(-10, 0);
  ctx.moveTo(5, -10);
  ctx.lineTo(9, 0);
  ctx.stroke();

  // body / hi-vis jacket (larger)
  ctx.fillStyle = '#facc15';
  ctx.beginPath();
  ctx.roundRect(-14, -48, 28, 40, 5);
  ctx.fill();
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(-14, -32, 28, 5);
  // reflective strips
  ctx.fillStyle = '#fef08a';
  ctx.fillRect(-14, -40, 28, 3);
  ctx.fillRect(-14, -24, 28, 3);

  // head
  ctx.fillStyle = '#e8b090';
  ctx.beginPath();
  ctx.arc(0, -56, 10, 0, Math.PI * 2);
  ctx.fill();

  // cap
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.ellipse(0, -61, 10, 5, 0, Math.PI, 0);
  ctx.fill();
  ctx.fillRect(-11, -64, 18, 4);

  // arm holding cigarette
  ctx.strokeStyle = '#e8b090';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(12, -36);
  ctx.lineTo(26, -42);
  ctx.stroke();

  // cigarette
  ctx.strokeStyle = '#f5f5f4';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(26, -42);
  ctx.lineTo(38, -45);
  ctx.stroke();
  ctx.fillStyle = '#f97316';
  ctx.beginPath();
  ctx.arc(38, -45, 2.4, 0, Math.PI * 2);
  ctx.fill();
  // ember glow
  ctx.fillStyle = 'rgba(249, 115, 22, 0.45)';
  ctx.beginPath();
  ctx.arc(38, -45, 6, 0, Math.PI * 2);
  ctx.fill();

  // thick rising smoke
  const t = frame * 0.14;
  for (let i = 0; i < 5; i += 1) {
    const sy = -48 - i * 11 - ((t * 4 + i * 3) % 14);
    const sx = 40 + i * 4 + Math.sin(t + i * 1.2) * 4;
    const r = 4 + i * 1.4;
    ctx.fillStyle = `rgba(210,210,210,${0.55 - i * 0.07})`;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // floating label
  ctx.fillStyle = 'rgba(15, 23, 42, 0.75)';
  ctx.beginPath();
  ctx.roundRect(-36, -92, 72, 16, 4);
  ctx.fill();
  ctx.fillStyle = '#facc15';
  ctx.font = 'bold 10px Kenney Future Narrow, Kenney Future, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SMOKE BREAK', 0, -81);

  ctx.restore();
}

function drawOilSpill(ctx, x, y, frame = 0, sprite = null) {
  ctx.save();
  ctx.translate(x, y);
  if (sprite && sprite.width && sprite.height) {
    ctx.drawImage(sprite, -46, -13, 92, 26);
    ctx.restore();
    return;
  }
  const shimmer = 0.08 + 0.04 * Math.sin(frame * 0.15);
  ctx.fillStyle = `rgba(15, 12, 4, ${0.7 + shimmer})`;
  ctx.beginPath();
  ctx.ellipse(0, 0, 44, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = `rgba(80, 70, 20, ${0.25 + shimmer})`;
  ctx.beginPath();
  ctx.ellipse(8, -1, 16, 5, 0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = `rgba(120, 100, 30, ${0.2 + shimmer})`;
  ctx.beginPath();
  ctx.ellipse(-10, 1, 10, 3, -0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawBird(ctx, x, y, frame = 0, dir = 1, sprite = null) {
  ctx.save();
  ctx.translate(x, y);
  if (sprite && sprite.width && sprite.height) {
    const bob = Math.sin(frame * 0.35) * 3;
    const pitch = Math.sin(frame * 0.35) * 0.08;
    const drawW = 42;
    const drawH = drawW * (sprite.height / sprite.width);
    ctx.translate(0, bob);
    ctx.scale(dir < 0 ? -1 : 1, 1);
    ctx.rotate(pitch);
    ctx.drawImage(sprite, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();
    return;
  }
  ctx.scale(dir, 1);
  const flap = Math.sin(frame * 0.45) * 0.55;
  // body
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.ellipse(0, 0, 8, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();
  // head
  ctx.beginPath();
  ctx.arc(7, -2, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f59e0b';
  ctx.beginPath();
  ctx.moveTo(10, -2);
  ctx.lineTo(15, -1);
  ctx.lineTo(10, 0);
  ctx.fill();
  // wings
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-2, -1);
  ctx.quadraticCurveTo(-6, -14 - flap * 10, -14, -4 + flap * 6);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(2, 8 + flap * 8, -8, 6 - flap * 4);
  ctx.stroke();
  ctx.restore();
}

function drawHotAirBalloon(ctx, x, y, frame = 0, opts = {}, sprite = null) {
  const scale = Number(opts.scale) || 1;
  const color = opts.color || '#ef4444';
  const colorDark = opts.colorDark || '#b91c1c';
  const bob = Math.sin(frame * 0.08 + (opts.bobPhase || 0)) * 3;
  const deflated = Boolean(opts.hit);

  ctx.save();
  ctx.translate(x, y + bob);
  ctx.scale(scale, scale);

  if (sprite && sprite.width && sprite.height) {
    const drawH = 78;
    const drawW = drawH * (sprite.width / sprite.height);
    if (!deflated) {
      ctx.drawImage(sprite, -drawW / 2, -drawH + 16, drawW, drawH);
    } else {
      ctx.globalAlpha = 0.55;
      ctx.rotate(0.25);
      ctx.scale(1.05, 0.55);
      ctx.drawImage(sprite, -drawW / 2, -drawH + 16, drawW, drawH);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
    return;
  }

  if (!deflated) {
    // Envelope
    const grad = ctx.createRadialGradient(-6, -38, 4, 0, -28, 28);
    grad.addColorStop(0, color);
    grad.addColorStop(1, colorDark);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(0, -32, 22, 26, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(15,23,42,0.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Panels
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, -56);
    ctx.lineTo(0, -8);
    ctx.moveTo(-16, -44);
    ctx.lineTo(0, -8);
    ctx.moveTo(16, -44);
    ctx.lineTo(0, -8);
    ctx.stroke();

    // Rigging
    ctx.strokeStyle = '#78716c';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-10, -10);
    ctx.lineTo(-6, 6);
    ctx.moveTo(10, -10);
    ctx.lineTo(6, 6);
    ctx.moveTo(0, -8);
    ctx.lineTo(0, 6);
    ctx.stroke();

    // Basket
    ctx.fillStyle = '#a16207';
    ctx.strokeStyle = '#713f12';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(-7, 4, 14, 10, 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#854d0e';
    ctx.fillRect(-7, 7, 14, 2);
  } else {
    // Popped — limp envelope
    ctx.fillStyle = colorDark;
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.ellipse(0, -8, 16, 8, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#a16207';
    ctx.fillRect(-5, 4, 10, 7);
  }

  ctx.restore();
}

/** Ultra-rare black Porsche Macan — custom sprite or canvas silhouette. */
function drawMacan(ctx, x, y, frame = 0, sprite = null) {
  ctx.save();
  ctx.translate(x, y);
  const w = 92;
  const h = 38;

  // rare shimmer
  ctx.fillStyle = `rgba(148, 163, 184, ${0.12 + 0.06 * Math.sin(frame * 0.2)})`;
  ctx.beginPath();
  ctx.ellipse(w * 0.45, -h * 0.4, 58, 28, 0, 0, Math.PI * 2);
  ctx.fill();

  // shadow
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(w * 0.45, 2, 46, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  if (sprite && sprite.width && sprite.height) {
    const drawW = 108;
    const drawH = drawW * (sprite.height / sprite.width);
    ctx.drawImage(sprite, -8, -drawH + 2, drawW, drawH);
    ctx.restore();
    return;
  }

  // body
  ctx.fillStyle = '#0a0a0a';
  ctx.strokeStyle = '#27272a';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(4, -8);
  ctx.lineTo(10, -22);
  ctx.lineTo(28, -34);
  ctx.lineTo(58, -36);
  ctx.lineTo(78, -28);
  ctx.lineTo(88, -14);
  ctx.lineTo(90, -6);
  ctx.lineTo(4, -6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // windows
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.moveTo(30, -32);
  ctx.lineTo(44, -33);
  ctx.lineTo(44, -20);
  ctx.lineTo(28, -20);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(46, -33);
  ctx.lineTo(62, -33);
  ctx.lineTo(70, -22);
  ctx.lineTo(46, -20);
  ctx.closePath();
  ctx.fill();

  // headlights
  ctx.fillStyle = '#fef3c7';
  ctx.fillRect(82, -16, 6, 4);
  ctx.fillStyle = '#f87171';
  ctx.fillRect(6, -16, 5, 4);

  // wheels
  ctx.fillStyle = '#18181b';
  ctx.beginPath();
  ctx.arc(22, -2, 9, 0, Math.PI * 2);
  ctx.arc(70, -2, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#52525b';
  ctx.beginPath();
  ctx.arc(22, -2, 4, 0, Math.PI * 2);
  ctx.arc(70, -2, 4, 0, Math.PI * 2);
  ctx.fill();

  // badge hint
  ctx.fillStyle = 'rgba(250, 250, 250, 0.7)';
  ctx.font = 'bold 8px Kenney Future Narrow, Kenney Future, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('MACAN', w * 0.45, -12);

  ctx.restore();
}

function drawDickSprite(ctx, sprite, x, y, frame = 0, {
  flip = false,
  kicking = false,
  catching = false,
  running = false,
  hasPoseSprite = false,
} = {}) {
  if (!sprite || !sprite.width || !sprite.height) return false;
  const h = 86;
  const w = (sprite.width / sprite.height) * h;
  let offsetY = Math.sin(frame * 0.1) * 1.2;
  let tilt = 0;
  let scaleX = 1;
  let scaleY = 1;
  if (running) {
    offsetY = -Math.abs(Math.sin(frame * 0.3)) * 4;
    if (!hasPoseSprite) tilt = 0.07;
  }
  if (catching && !kicking) {
    scaleX = 1.04;
    scaleY = 0.94;
  }
  if (kicking) {
    offsetY = -6;
    if (!hasPoseSprite) tilt = -0.16;
  }
  ctx.save();
  ctx.translate(x, y);
  // Subtle ground shadow
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath();
  ctx.ellipse(0, 2, 18, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.translate(0, offsetY);
  if (flip) ctx.scale(-1, 1);
  if (tilt) ctx.rotate(tilt);
  ctx.scale(scaleX, scaleY);
  ctx.drawImage(sprite, -w / 2, -h, w, h);
  ctx.restore();
  return true;
}

/**
 * Chelle — bold lady in a business suit.
 * pose: 'reading' (default sit) | 'startled' | 'launch'
 */
function drawChelle(ctx, x, y, frame = 0, pose = 'reading') {
  ctx.save();
  ctx.translate(x, y);

  // soft rare shimmer
  ctx.fillStyle = `rgba(196, 181, 253, ${0.1 + 0.05 * Math.sin(frame * 0.18)})`;
  ctx.beginPath();
  ctx.ellipse(0, -40, 36, 48, 0, 0, Math.PI * 2);
  ctx.fill();

  // shadow
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(0, 2, pose === 'reading' ? 26 : 18, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  const skin = '#e8b4a0';
  const suit = '#1e293b';
  const blouse = '#f8fafc';
  const hair = '#f5d76e';

  if (pose === 'reading') {
    // bench
    ctx.fillStyle = '#78716c';
    ctx.fillRect(-22, -14, 44, 6);
    ctx.fillRect(-20, -8, 5, 10);
    ctx.fillRect(15, -8, 5, 10);

    // seated legs (skirt)
    ctx.fillStyle = suit;
    ctx.beginPath();
    ctx.moveTo(-12, -16);
    ctx.lineTo(14, -16);
    ctx.lineTo(18, -4);
    ctx.lineTo(-14, -4);
    ctx.closePath();
    ctx.fill();
    // shoes
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-16, -4, 10, 4);
    ctx.fillRect(8, -4, 10, 4);

    // torso / blazer
    ctx.fillStyle = suit;
    ctx.beginPath();
    ctx.roundRect(-12, -48, 24, 34, 4);
    ctx.fill();
    ctx.fillStyle = blouse;
    ctx.fillRect(-3, -46, 6, 28);
    // lapels
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-4, -46);
    ctx.lineTo(-10, -28);
    ctx.moveTo(4, -46);
    ctx.lineTo(10, -28);
    ctx.stroke();

    // arms holding book
    ctx.strokeStyle = skin;
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-10, -36);
    ctx.lineTo(-4, -26);
    ctx.moveTo(10, -36);
    ctx.lineTo(4, -26);
    ctx.stroke();

    // book
    ctx.fillStyle = '#7c3aed';
    ctx.fillRect(-10, -30, 20, 14);
    ctx.fillStyle = '#ede9fe';
    ctx.fillRect(-1, -30, 2, 14);
    ctx.fillStyle = '#c4b5fd';
    ctx.font = 'bold 6px Kenney Future Narrow, Kenney Future, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('HR', 0, -21);

    // head looking down at book
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.arc(0, -56, 9, 0, Math.PI * 2);
    ctx.fill();
    // bold bob
    ctx.fillStyle = hair;
    ctx.beginPath();
    ctx.ellipse(0, -60, 11, 8, 0, Math.PI, 0);
    ctx.fill();
    ctx.fillRect(-11, -60, 22, 8);
    ctx.beginPath();
    ctx.ellipse(-10, -52, 4, 7, 0.2, 0, Math.PI * 2);
    ctx.ellipse(10, -52, 4, 7, -0.2, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // standing startled / launch
    const armsUp = pose === 'startled';
    const launching = pose === 'launch';

    // legs
    ctx.strokeStyle = suit;
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-5, -18);
    ctx.lineTo(-8, 0);
    ctx.moveTo(5, -18);
    ctx.lineTo(launching ? 14 : 9, launching ? -4 : 0);
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-12, -2, 9, 4);
    ctx.fillRect(launching ? 10 : 5, launching ? -6 : -2, 9, 4);

    // skirt / hips
    ctx.fillStyle = suit;
    ctx.beginPath();
    ctx.moveTo(-11, -22);
    ctx.lineTo(11, -22);
    ctx.lineTo(13, -12);
    ctx.lineTo(-13, -12);
    ctx.closePath();
    ctx.fill();

    // torso
    ctx.fillStyle = suit;
    ctx.beginPath();
    ctx.roundRect(-11, -52, 22, 32, 4);
    ctx.fill();
    ctx.fillStyle = blouse;
    ctx.fillRect(-3, -50, 6, 26);

    // arms
    ctx.strokeStyle = skin;
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    if (armsUp) {
      ctx.moveTo(-9, -40);
      ctx.lineTo(-22, -62);
      ctx.moveTo(9, -40);
      ctx.lineTo(20, -64);
    } else {
      // wind-up / shove
      ctx.moveTo(-9, -40);
      ctx.lineTo(-18, -28);
      ctx.moveTo(9, -40);
      ctx.lineTo(28, -46);
    }
    ctx.stroke();

    // flying book when startled
    if (armsUp || launching) {
      const bx = armsUp ? 26 + Math.sin(frame * 0.4) * 2 : 34;
      const by = armsUp ? -70 : -58;
      const rot = armsUp ? 0.55 : 1.1;
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(rot);
      ctx.fillStyle = '#7c3aed';
      ctx.fillRect(-8, -5, 16, 11);
      ctx.fillStyle = '#ede9fe';
      ctx.fillRect(-1, -5, 2, 11);
      ctx.restore();
    }

    // head
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.arc(0, -60, 9, 0, Math.PI * 2);
    ctx.fill();
    // wide eyes / mouth for startled
    if (armsUp) {
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(-3.5, -60, 1.6, 0, Math.PI * 2);
      ctx.arc(3.5, -60, 1.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, -56, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    // hair
    ctx.fillStyle = hair;
    ctx.beginPath();
    ctx.ellipse(0, -64, 11, 8, 0, Math.PI, 0);
    ctx.fill();
    ctx.fillRect(-11, -64, 22, 9);
    ctx.beginPath();
    ctx.ellipse(-10, -56, 4, 7, 0.2, 0, Math.PI * 2);
    ctx.ellipse(10, -56, 4, 7, -0.2, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function applySmokerBoost(box, speedFactor = 1) {
  const f = Number.isFinite(speedFactor) ? speedFactor : 1;
  box.vy = -48 * (0.95 + Math.random() * 0.15) * f;
  box.vx = Math.max(Math.abs(box.vx) * 3.1, 42) * f;
  box.spin = (Math.random() > 0.5 ? 1 : -1) * 1.15;
  box.onGround = false;
}

/** Roughly 2× smoker launch — ultra rare Macan hit. */
function applyMacanBoost(box, speedFactor = 1) {
  const f = Number.isFinite(speedFactor) ? speedFactor : 1;
  box.vy = -96 * (0.95 + Math.random() * 0.15) * f;
  box.vx = Math.max(Math.abs(box.vx) * 6.2, 84) * f;
  box.spin = (Math.random() > 0.5 ? 1 : -1) * 1.45;
  box.onGround = false;
}

/** 3× Julies Car — Chelle yeets the toolbox after the startled stand-up. */
function applyChelleBoost(box, speedFactor = 1) {
  const f = Number.isFinite(speedFactor) ? speedFactor : 1;
  box.vy = -288 * (0.95 + Math.random() * 0.15) * f;
  box.vx = Math.max(Math.abs(box.vx) * 18.6, 252) * f;
  box.spin = (Math.random() > 0.5 ? 1 : -1) * 1.85;
  box.onGround = false;
}

function smokerBoostGrade(cheat = false, halloween = false, christmas = false) {
  if (christmas) {
    return {
      label: cheat ? 'CHEAT · FESTIVE BREAK!' : 'FESTIVE BREAK!',
      sub: cheat ? 'Y · simulated snowman boost' : 'Warm mulled cider break — sent flying!',
      gold: true,
      color: '#fef08a',
      glow: '#22c55e',
    };
  }
  if (halloween) {
    return {
      label: cheat ? 'CHEAT · GRAVE BREAK!' : 'GRAVE BREAK!',
      sub: cheat ? 'Y · simulated tombstone boost' : 'Undead smoke break — sent flying!',
      gold: true,
      color: '#4ade80',
      glow: '#22c55e',
    };
  }
  return {
    label: cheat ? 'CHEAT · SMOKE BREAK!' : 'SMOKE BREAK!',
    sub: cheat ? 'Y · simulated ciggy hit' : 'Sent flying!',
    gold: true,
    color: '#fbbf24',
    glow: '#f97316',
  };
}

function macanBoostGrade(halloween = false, christmas = false) {
  if (christmas) {
    return {
      label: 'SLEIGH-MACAN!',
      sub: '2× festive break — Turbo Santa Sleigh rocket!',
      gold: true,
      epic: true,
      color: '#fef08a',
      glow: '#ef4444',
    };
  }
  if (halloween) {
    return {
      label: 'BAT-MACAN!',
      sub: '2× grave break — Gothic hearse rocket!',
      gold: true,
      epic: true,
      color: '#e9d5ff',
      glow: '#a855f7',
    };
  }
  return {
    label: 'JULIES CAR!',
    sub: '2× smoke break — absolute rocket',
    gold: true,
    epic: true,
    color: '#e2e8f0',
    glow: '#94a3b8',
  };
}

function chelleStartledGrade(halloween = false, christmas = false) {
  if (christmas) {
    return {
      label: "I'm wrapping gifts!",
      sub: 'Elf Chelle drops her ribbon…',
      gold: true,
      epic: true,
      color: '#bbf7d0',
      glow: '#16a34a',
    };
  }
  if (halloween) {
    return {
      label: "I'm casting a hex!",
      sub: 'Witch Chelle stirs her cauldron…',
      gold: true,
      epic: true,
      color: '#f0abfc',
      glow: '#c026d3',
    };
  }
  return {
    label: "I'm trying to read!",
    sub: 'Chelle stands up startled…',
    gold: true,
    epic: true,
    color: '#ddd6fe',
    glow: '#8b5cf6',
  };
}

function chelleBoostGrade(halloween = false, christmas = false) {
  if (christmas) {
    return {
      label: 'ELF CHELLE!',
      sub: '3× Sleigh-Macan — North Pole Express Launch!',
      gold: true,
      epic: true,
      color: '#bbf7d0',
      glow: '#22c55e',
    };
  }
  if (halloween) {
    return {
      label: 'WITCH CHELLE!',
      sub: '3× Bat-Macan — Broomstick Hex Launch!',
      gold: true,
      epic: true,
      color: '#f0abfc',
      glow: '#a855f7',
    };
  }
  return {
    label: 'CHELLE!',
    sub: '3× Julies Car — startled launch!',
    gold: true,
    epic: true,
    color: '#ddd6fe',
    glow: '#8b5cf6',
  };
}

function littleDickRebootGrade(halloween = false, christmas = false) {
  if (christmas) {
    return {
      label: 'SANTA DICK!',
      sub: 'Caught the present — Ho-Ho-Ho boot-back!',
      gold: true,
      epic: true,
      color: '#fef08a',
      glow: '#dc2626',
    };
  }
  if (halloween) {
    return {
      label: 'COUNT DICKULA!',
      sub: 'Caught the pumpkin — vampire boot-back!',
      gold: true,
      epic: true,
      color: '#fca5a5',
      glow: '#dc2626',
    };
  }
  return {
    label: 'LITTLE DICK!',
    sub: 'Caught it — boots it BACK!',
    gold: true,
    epic: true,
    color: '#fdba74',
    glow: '#ea580c',
  };
}

function littleDickMach2Grade() {
  return {
    label: 'HAVE THAT!',
    sub: 'you dirty cheat',
    gold: true,
    epic: true,
    color: '#fecaca',
    glow: '#ef4444',
  };
}

function oilSpillGrade(halloween = false, christmas = false) {
  if (christmas) {
    return {
      label: 'BLACK ICE!',
      sub: 'Frozen depot glaze — ultra-slick ice slide',
      gold: false,
      color: '#bae6fd',
      glow: '#0284c7',
    };
  }
  if (halloween) {
    return {
      label: 'ECTOPLASM SLIME!',
      sub: 'Cursed cauldron spill — low-friction slide',
      gold: false,
      color: '#86efac',
      glow: '#22c55e',
    };
  }
  return {
    label: 'OIL SPILL!',
    sub: 'Toolbox coated — low friction slide',
    gold: false,
    color: '#fde68a',
    glow: '#a16207',
  };
}

function birdHitGrade(halloween = false, christmas = false) {
  if (christmas) {
    return {
      label: 'Flying Reindeer!',
      sub: 'Antlers & sleigh bells — slight slowdown',
      gold: false,
      color: '#fde047',
      glow: '#dc2626',
    };
  }
  if (halloween) {
    return {
      label: 'Vampire Bat!',
      sub: 'Leathery wings everywhere — slight slowdown',
      gold: false,
      color: '#fca5a5',
      glow: '#991b1b',
    };
  }
  return {
    label: 'Bird strike!',
    sub: 'Feathers everywhere — slight slowdown',
    gold: false,
    color: '#cbd5e1',
    glow: '#64748b',
  };
}

function balloonHitGrade(halloween = false, christmas = false) {
  if (christmas) {
    return {
      label: 'Giant Bauble!',
      sub: 'Festive ornament shattered — big slowdown',
      gold: false,
      color: '#fca5a5',
      glow: '#dc2626',
    };
  }
  if (halloween) {
    return {
      label: 'Pumpkin Dirigible!',
      sub: 'Haunted balloon burst — big slowdown',
      gold: false,
      color: '#fdba74',
      glow: '#ea580c',
    };
  }
  return {
    label: 'Balloon!',
    sub: 'Envelope burst — big slowdown',
    gold: false,
    color: '#f87171',
    glow: '#ef4444',
  };
}

function milestoneGrade(m) {
  const space = m.km >= 20000;
  const big = m.km >= 110;
  return {
    label: m.label,
    sub: m.sub,
    gold: big,
    epic: space || m.km >= 110,
    color: space ? '#c4b5fd' : big ? '#fbbf24' : '#fde68a',
    glow: space ? '#8b5cf6' : big ? '#f59e0b' : '#eab308',
  };
}

function RpgPopup({ popup }) {
  if (!popup) return null;
  const epic = Boolean(popup.epic);
  return (
    <div
      className={`pointer-events-none absolute inset-x-0 flex justify-center z-10 ${epic ? 'top-6' : 'top-10'}`}
      aria-live="polite"
    >
      <div
        className={`gui-panel gui-panel--dark cl-dark-surface text-center ${
          epic
            ? 'px-6 py-4 animate-[tkPopEpic_1.7s_ease-out_forwards]'
            : 'px-5 py-3 animate-[tkPop_1.15s_ease-out_forwards]'
        }`}
        style={{
          borderColor: popup.gold ? 'rgba(251,191,36,0.85)' : undefined,
          boxShadow: epic
            ? `0 0 42px ${popup.glow}aa, 0 0 18px ${popup.glow}66`
            : popup.gold
              ? `0 0 28px ${popup.glow}88`
              : undefined,
        }}
      >
        <p
          className={`gui-font font-black tracking-wide uppercase ${
            epic ? 'text-3xl sm:text-5xl' : 'text-2xl sm:text-3xl'
          }`}
          style={{
            color: popup.color,
            textShadow: popup.gold ? `0 0 16px ${popup.glow}` : '0 1px 0 rgba(0,0,0,0.5)',
          }}
        >
          {popup.label}
        </p>
        <p
          className={`gui-font-narrow font-semibold mt-0.5 ${epic ? 'text-base sm:text-lg' : 'text-sm'}`}
          style={{ color: popup.gold ? '#fde68a' : '#e2e8f0' }}
        >
          {popup.sub}
        </p>
      </div>
      <style>{`
        @keyframes tkPop {
          0% { opacity: 0; transform: translateY(18px) scale(0.7); }
          18% { opacity: 1; transform: translateY(0) scale(1.08); }
          55% { opacity: 1; transform: translateY(-6px) scale(1); }
          100% { opacity: 0; transform: translateY(-28px) scale(0.96); }
        }
        @keyframes tkPopEpic {
          0% { opacity: 0; transform: translateY(24px) scale(0.55); }
          14% { opacity: 1; transform: translateY(0) scale(1.18); }
          35% { opacity: 1; transform: translateY(-4px) scale(1.05); }
          70% { opacity: 1; transform: translateY(-10px) scale(1); }
          100% { opacity: 0; transform: translateY(-36px) scale(0.98); }
        }
      `}</style>
    </div>
  );
}

function ToolboxKickGame({
  mode = 'careful',
  onChangeMode,
  competitive = false,
  onRoundComplete = null,
  devCheats = false,
  superRageAvailable = false,
  onActivateSuperRage = null,
  walletBalance = null,
  onBuyDoubleSpeed = null,
  onWalletBalance = null,
  caughtCheating = false,
  punished = false,
  /** Toolbox 2.0 — sandbox / preview only when TOOLBOX_V2_DEV && (devCheats or forceV2). */
  forceV2 = false,
  dayKey = null,
  recordMarkers = null,
  onFlightCoin = null,
  /** Halloween theme ("Nightmare on Lion Way") — sandbox / seasonal mode. */
  halloween = false,
  /** Christmas theme ("Miracle on Lion Way") — sandbox / seasonal mode. */
  christmas = false,
  /** World Biomes 3.0 extras */
  yardForecast = null,
  bounties = null,
  claimedBounties = null,
  onClaimBounty = null,
  leaderboard = null,
  personalBestM = 0,
  worldRecord = null,
  currentUserUid = null,
  cosmetics = null,
  activeDrawer = null,
  onToggleDrawer = null,
  drawerOverlay = null,
  practice = false,
  practiceTheme = 'biomes',
  onPracticeTheme = null,
  seasonalLabel = null,
  runNotice = '',
}) {
  const canvasRef = useRef(null);
  const stageRef = useRef(null);
  const stateRef = useRef(null);
  const gfxRef = useRef(null);
  if (!gfxRef.current && TOOLBOX_KICK_GFX_ENABLED) {
    try {
      gfxRef.current = createToolboxKickGfx();
    } catch (err) {
      console.warn('Toolbox gfx init failed', err);
      gfxRef.current = null;
    }
  }
  const tuningRef = useRef(DEFAULT_TUNING);
  const modeRef = useRef(mode);
  const competitiveRef = useRef(competitive);
  const devCheatsRef = useRef(devCheats);
  const v2Ref = useRef(Boolean(TOOLBOX_V2_LIVE || (TOOLBOX_V2_DEV && (devCheats || forceV2))));
  const halloweenRef = useRef(Boolean(halloween));
  const christmasRef = useRef(Boolean(christmas));
  const dayKeyRef = useRef(dayKey || getLondonDayKey());
  const markersRef = useRef(Array.isArray(recordMarkers) ? recordMarkers : []);
  const onFlightCoinRef = useRef(onFlightCoin);
  const yardForecastRef = useRef(yardForecast || getDailyYardForecast(dayKey || getLondonDayKey()));
  const bountiesRef = useRef(Array.isArray(bounties) ? bounties : getDailyBounties(dayKey || getLondonDayKey()));
  const claimedBountiesRef = useRef(new Set(Array.isArray(claimedBounties) ? claimedBounties : []));
  const onClaimBountyRef = useRef(onClaimBounty);
  const leaderboardRef = useRef(Array.isArray(leaderboard) ? leaderboard : []);
  const personalBestMRef = useRef(Math.max(0, Math.floor(Number(personalBestM) || 0)));
  const worldRecordRef = useRef(worldRecord || null);
  const currentUserUidRef = useRef(currentUserUid || null);
  const cosmeticsRef = useRef(cosmetics || { equippedSkin: 'classic', equippedTrail: 'classic' });
  const trailParticlesRef = useRef([]);
  const caughtCheatingRef = useRef(caughtCheating);
  const punishedRef = useRef(punished);
  const onRoundCompleteRef = useRef(onRoundComplete);
  const rageUiRef = useRef({ onConsumed: null });
  const doubleSpeedUiRef = useRef({ onConsumed: null });
  const popupIdRef = useRef(0);
  const [hud, setHud] = useState({
    phase: PHASE.READY,
    distance: 0,
    speedMph: 0,
    altitudeM: 0,
    best: readToolboxBest(),
    attempt: 1,
    roundBest: 0,
    airCombo: 0,
    windLabel: 'Calm',
    fortuneMult: 1,
    message: mode === 'allOrNothing'
      ? 'All or nothing — Kick, or roll the Dice of Fortune'
      : `Attempt 1/${MAX_ATTEMPTS} — Kick, or roll the Dice of Fortune`,
  });
  const [popup, setPopup] = useState(null);
  const [haHaFlash, setHaHaFlash] = useState(false);
  /** Little Dick QTE HUD: null | 'ready' | 'go' */
  const [qteFlash, setQteFlash] = useState(null);
  const [qteProgress, setQteProgress] = useState(1);
  const [attemptStrip, setAttemptStrip] = useState([]);
  const [cheatPunished, setCheatPunished] = useState(false);
  const [roundDone, setRoundDone] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [rageAvailable, setRageAvailable] = useState(Boolean(superRageAvailable));
  const [rageArmed, setRageArmed] = useState(false);
  const [rageBusy, setRageBusy] = useState(false);
  const [rageError, setRageError] = useState('');
  const [doubleSpeedArmed, setDoubleSpeedArmed] = useState(false);
  const [doubleSpeedBusy, setDoubleSpeedBusy] = useState(false);
  const [doubleSpeedError, setDoubleSpeedError] = useState('');
  const [coinsBalance, setCoinsBalance] = useState(
    Number.isFinite(Number(walletBalance)) ? Math.max(0, Math.floor(Number(walletBalance))) : null,
  );
  const [sfxMuted, setSfxMuted] = useState(() => {
    try {
      return localStorage.getItem('toolbox-kick-sfx-muted') === '1';
    } catch {
      return false;
    }
  });
  const sfxMutedRef = useRef(sfxMuted);
  const [gfxReady, setGfxReady] = useState(false);
  /** Pre-kick: choice | rolling | result | null (hidden once power starts). */
  const [fortuneUi, setFortuneUi] = useState({ mode: 'choice', d1: 1, d2: 1, rolling: false });
  const [speedTicketUi, setSpeedTicketUi] = useState(null);
  const fortuneTimerRef = useRef(null);
  const fortuneSpinRef = useRef(null);
  /** Ignore Space/tap briefly after dice dismiss so that click doesn't lock power. */
  const powerInputIgnoreUntilRef = useRef(0);

  useEffect(() => {
    halloweenRef.current = Boolean(halloween);
  }, [halloween]);

  useEffect(() => {
    christmasRef.current = Boolean(christmas);
  }, [christmas]);

  useEffect(() => {
    const gfx = gfxRef.current;
    if (!gfx) return undefined;
    let cancelled = false;
    gfx.setMuted(sfxMuted);
    preloadPeggleSfx();
    gfx.preload().then((ok) => {
      if (!cancelled) setGfxReady(Boolean(ok));
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    sfxMutedRef.current = Boolean(sfxMuted);
    gfxRef.current?.setMuted(sfxMuted);
    if (sfxMuted) playPeggleSfx('stop');
    try {
      localStorage.setItem('toolbox-kick-sfx-muted', sfxMuted ? '1' : '0');
    } catch {
      /* ignore */
    }
  }, [sfxMuted]);

  useEffect(() => () => {
    if (fortuneTimerRef.current) {
      window.clearTimeout(fortuneTimerRef.current);
      fortuneTimerRef.current = null;
    }
    if (fortuneSpinRef.current) {
      window.clearInterval(fortuneSpinRef.current);
      fortuneSpinRef.current = null;
    }
  }, []);

  const beginPowerMeter = useCallback((opts = {}) => {
    const st = stateRef.current;
    if (!st || st.phase !== PHASE.READY) return;
    const gfx = gfxRef.current;
    st.fortuneChosen = true;
    st.phase = PHASE.POWER;
    st.powerT = Math.random();
    const fortuneNote = st.fortuneMult === FORTUNE_SNAKE_MULT
      ? ' · Fortune ×3!'
      : st.fortuneMult === FORTUNE_MISS_MULT
        ? ' · Fortune −25%'
        : '';
    st.message = `Tap to set power…${fortuneNote}`;
    gfx?.play('select');
    // Swallow the dismiss / Kick click so it can't immediately lock power.
    const graceMs = Number(opts.inputGraceMs);
    powerInputIgnoreUntilRef.current = Date.now() + (Number.isFinite(graceMs) ? graceMs : 450);
    setFortuneUi((u) => ({ ...u, mode: null }));
    setHud((h) => ({
      ...h,
      phase: st.phase,
      message: st.message,
      fortuneMult: Number(st.fortuneMult) || 1,
    }));
  }, []);

  const chooseKick = useCallback(() => {
    const st = stateRef.current;
    if (!st || st.phase !== PHASE.READY) return;
    st.fortuneMult = 1;
    st.fortuneDice = null;
    gfxRef.current?.play('select');
    beginPowerMeter({ inputGraceMs: 500 });
  }, [beginPowerMeter]);

  const chooseFortune = useCallback(() => {
    const st = stateRef.current;
    if (!st || st.phase !== PHASE.READY) return;
    if (fortuneTimerRef.current) {
      window.clearTimeout(fortuneTimerRef.current);
      fortuneTimerRef.current = null;
    }
    if (fortuneSpinRef.current) {
      window.clearInterval(fortuneSpinRef.current);
      fortuneSpinRef.current = null;
    }
    const gfx = gfxRef.current;
    gfx?.unlock();
    gfx?.play('dice', { vol: 0.9 });
    st.message = 'Rolling the Dice of Fortune…';
    setHud((h) => ({ ...h, message: st.message }));
    setFortuneUi({ mode: 'rolling', d1: 1, d2: 1, rolling: true });

    let ticks = 0;
    fortuneSpinRef.current = window.setInterval(() => {
      ticks += 1;
      setFortuneUi({
        mode: 'rolling',
        d1: 1 + Math.floor(Math.random() * 6),
        d2: 1 + Math.floor(Math.random() * 6),
        rolling: true,
      });
      if (ticks >= 12) {
        window.clearInterval(fortuneSpinRef.current);
        fortuneSpinRef.current = null;
        const roll = rollFortuneDice();
        st.fortuneMult = roll.mult;
        st.fortuneDice = [roll.d1, roll.d2];
        st.fortuneChosen = true;
        setFortuneUi({ mode: 'result', d1: roll.d1, d2: roll.d2, rolling: false, snakeEyes: roll.snakeEyes });
        if (roll.snakeEyes) {
          gfx?.play('jingleWin', { vol: 0.85 });
          gfx?.play('perfect');
          popupFnRef.current?.(fortuneSnakeEyesGrade(roll.d1, roll.d2), 2200);
          st.message = 'SNAKE EYES — ×3 launch power! Set POWER…';
        } else {
          gfx?.play('bump');
          popupFnRef.current?.(fortuneMissGrade(roll.d1, roll.d2), 1800);
          st.message = 'Fortune −25% power — set POWER…';
        }
        setHud((h) => ({ ...h, message: st.message, fortuneMult: roll.mult }));
        fortuneTimerRef.current = window.setTimeout(() => {
          fortuneTimerRef.current = null;
          beginPowerMeter({ inputGraceMs: 550 });
        }, 1600);
      }
    }, 70);
  }, [beginPowerMeter]);

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    competitiveRef.current = competitive;
  }, [competitive]);

  useEffect(() => {
    devCheatsRef.current = devCheats;
    v2Ref.current = Boolean(TOOLBOX_V2_LIVE || (TOOLBOX_V2_DEV && (devCheats || forceV2)));
  }, [devCheats, forceV2]);

  useEffect(() => {
    dayKeyRef.current = dayKey || getLondonDayKey();
  }, [dayKey]);

  useEffect(() => {
    markersRef.current = Array.isArray(recordMarkers) ? recordMarkers : [];
  }, [recordMarkers]);

  useEffect(() => {
    onFlightCoinRef.current = onFlightCoin;
  }, [onFlightCoin]);

  useEffect(() => {
    yardForecastRef.current = yardForecast || getDailyYardForecast(dayKey || getLondonDayKey());
  }, [yardForecast, dayKey]);

  useEffect(() => {
    bountiesRef.current = Array.isArray(bounties) ? bounties : getDailyBounties(dayKey || getLondonDayKey());
  }, [bounties, dayKey]);

  useEffect(() => {
    claimedBountiesRef.current = new Set(Array.isArray(claimedBounties) ? claimedBounties : []);
  }, [claimedBounties]);

  useEffect(() => {
    onClaimBountyRef.current = onClaimBounty;
  }, [onClaimBounty]);

  useEffect(() => {
    leaderboardRef.current = Array.isArray(leaderboard) ? leaderboard : [];
  }, [leaderboard]);

  useEffect(() => {
    personalBestMRef.current = Math.max(0, Math.floor(Number(personalBestM) || 0));
  }, [personalBestM]);

  useEffect(() => {
    worldRecordRef.current = worldRecord || null;
  }, [worldRecord]);

  useEffect(() => {
    currentUserUidRef.current = currentUserUid || null;
  }, [currentUserUid]);

  useEffect(() => {
    cosmeticsRef.current = cosmetics || { equippedSkin: 'classic', equippedTrail: 'classic' };
  }, [cosmetics]);

  useEffect(() => {
    caughtCheatingRef.current = Boolean(caughtCheating);
    const st = stateRef.current;
    if (st) st.caughtCheating = Boolean(caughtCheating);
  }, [caughtCheating]);

  useEffect(() => {
    const on = Boolean(punished || cheatPunished);
    punishedRef.current = on;
    const st = stateRef.current;
    if (st) st.punished = on;
  }, [punished, cheatPunished]);

  useEffect(() => {
    onRoundCompleteRef.current = onRoundComplete;
  }, [onRoundComplete]);

  useEffect(() => {
    setRageAvailable(Boolean(superRageAvailable));
  }, [superRageAvailable]);

  useEffect(() => {
    if (Number.isFinite(Number(walletBalance))) {
      setCoinsBalance(Math.max(0, Math.floor(Number(walletBalance))));
    }
  }, [walletBalance]);

  useEffect(() => {
    rageUiRef.current.onConsumed = () => {
      setRageArmed(false);
      // Sandbox / practice: free Super Rage every kick.
      if (typeof onActivateSuperRage !== 'function') {
        setRageAvailable(true);
      }
    };
  }, [onActivateSuperRage]);

  useEffect(() => {
    doubleSpeedUiRef.current.onConsumed = () => {
      setDoubleSpeedArmed(false);
    };
  }, []);

  const showRpgPopup = useCallback((grade, durationMs = 1150) => {
    const id = (popupIdRef.current += 1);
    setPopup({ id, ...grade });
    window.setTimeout(() => {
      setPopup((prev) => (prev?.id === id ? null : prev));
    }, durationMs);
  }, []);
  const popupFnRef = useRef(showRpgPopup);
  useEffect(() => {
    popupFnRef.current = showRpgPopup;
  }, [showRpgPopup]);

  const armSuperRage = useCallback(async () => {
    if (rageBusy || rageArmed || roundDone) return;
    const st = stateRef.current;
    if (st && (st.phase === PHASE.FLIGHT || st.phase === PHASE.RUNUP || st.phase === PHASE.LANDED)) {
      setRageError('Drink the energy drink before you kick.');
      return;
    }
    setRageError('');
    setRageBusy(true);
    try {
      if (typeof onActivateSuperRage === 'function') {
        await onActivateSuperRage();
      }
      setRageAvailable(false);
      setRageArmed(true);
      if (stateRef.current) stateRef.current.superRageArmed = true;
      showRpgPopup(superRageGrade(), 1400);
    } catch (err) {
      setRageError(err?.message || 'Could not drink energy drink.');
    } finally {
      setRageBusy(false);
    }
  }, [rageBusy, rageArmed, roundDone, onActivateSuperRage, showRpgPopup]);

  const armDoubleSpeed = useCallback(async () => {
    if (doubleSpeedBusy || doubleSpeedArmed || roundDone) return;
    const st = stateRef.current;
    if (st && (st.phase === PHASE.FLIGHT || st.phase === PHASE.RUNUP || st.phase === PHASE.LANDED)) {
      setDoubleSpeedError('Buy double speed before you kick.');
      return;
    }
    if (
      typeof onBuyDoubleSpeed === 'function'
      && Number.isFinite(coinsBalance)
      && coinsBalance < DOUBLE_SPEED_COST
    ) {
      setDoubleSpeedError(`Need ${DOUBLE_SPEED_COST} coins (you have ${coinsBalance}).`);
      return;
    }
    setDoubleSpeedError('');
    setDoubleSpeedBusy(true);
    try {
      if (typeof onBuyDoubleSpeed === 'function') {
        const result = await onBuyDoubleSpeed();
        if (Number.isFinite(Number(result?.walletBalance))) {
          const next = Math.max(0, Math.floor(Number(result.walletBalance)));
          setCoinsBalance(next);
          if (typeof onWalletBalance === 'function') onWalletBalance(next);
        }
      }
      setDoubleSpeedArmed(true);
      if (stateRef.current) stateRef.current.doubleSpeedArmed = true;
      showRpgPopup(doubleSpeedGrade(), 1400);
    } catch (err) {
      setDoubleSpeedError(err?.message || 'Could not buy double speed.');
    } finally {
      setDoubleSpeedBusy(false);
    }
  }, [
    doubleSpeedBusy,
    doubleSpeedArmed,
    roundDone,
    onBuyDoubleSpeed,
    onWalletBalance,
    coinsBalance,
    showRpgPopup,
  ]);

  const initShot = useCallback((opts = {}) => {
    playPeggleSfx('stop');
    setSpeedTicketUi(null);
    const keepBest = typeof opts === 'boolean' ? opts : opts.keepBest !== false;
    const attempt = typeof opts === 'object' && opts.attempt ? opts.attempt : 1;
    const roundBest = typeof opts === 'object' && opts.freshRound
      ? 0
      : (typeof opts === 'object' && opts.roundBest) || 0;
    const attemptDistances = typeof opts === 'object' && opts.freshRound
      ? []
      : (typeof opts === 'object' && Array.isArray(opts.attemptDistances)
        ? opts.attemptDistances
        : []);
    const best = keepBest ? readToolboxBest() : 0;
    const windDayKey = dayKeyRef.current || getLondonDayKey();
    const activeForecast = yardForecastRef.current || getDailyYardForecast(windDayKey);
    // Shared daily course per attempt (same fair steady wind & forecast on all 3 goes,
    // without freezing identical trajectories on back-to-back 100%/45° kicks).
    const rng = competitiveRef.current
      ? makeRng(daySeed(windDayKey, `daily-course-a${attempt}`))
      : makeRng(Date.now() ^ (Math.random() * 1e9));
    const items = [];
    const startX = 380 + rng() * 220;
    const newProps = TOOLBOX_NEW_PROPS_LIVE;
    const propCursor = appendProps(items, startX, startX + CHUNK_SIZE, rng, {
      newProps,
      forecast: activeForecast,
    });
    const sandboxV2 = Boolean(v2Ref.current && devCheatsRef.current);
    const bonusGoGranted = opts.freshRound
      ? false
      : Boolean(opts.bonusGoGranted ?? stateRef.current?.bonusGoGranted);
    const roundMaxFlashMph = opts.freshRound
      ? 0
      : Math.max(0, Math.round(Number(opts.roundMaxFlashMph ?? stateRef.current?.roundMaxFlashMph) || 0));
    const roundFlashLocation = opts.freshRound
      ? ''
      : String(opts.roundFlashLocation ?? stateRef.current?.roundFlashLocation ?? '');
    const baseAttempts = modeRef.current === 'allOrNothing'
      ? 1
      : (sandboxV2 ? MAX_ATTEMPTS_DEV_V2 : MAX_ATTEMPTS);
    const attempts = baseAttempts + (bonusGoGranted ? 1 : 0);
    const v2 = Boolean(v2Ref.current);
    const qtePractice = sandboxV2 && attempt === DEV_QTE_PRACTICE_ATTEMPT;
    const windProfile = v2
      ? windProfileForAttempt({
        dayKey: windDayKey,
        attempt,
        maxAttempts: attempts,
        forceTailwind: Boolean(activeForecast?.forceTailwind),
      })
      : { mode: 'calm', label: 'Calm', angleDeg: 0, speed: 0 };
    if (v2) {
      // Coins spawn lazily near the toolbox (see ensureFlightCoinsNear).
      const markers = markersRef.current || [];
      for (const marker of markers) {
        items.push({
          type: 'recordFlag',
          x: BOX_REST_X + marker.distanceM * PX_PER_METRE,
          marker,
          id: `flag-${marker.kind}-${marker.distanceM}`,
        });
      }
      items.sort((a, b) => a.x - b.x);
    }
    const windHint = qtePractice
      ? ' · QTE PRACTICE — land on Little Dick & TAP!'
      : (v2 && windProfile.mode !== 'calm'
        ? ` · ${windProfile.label}`
        : (v2 ? ' · calm skies' : ''));
    const message = attempts === 1
      ? `All or nothing — Kick, or roll the Dice of Fortune${windHint}`
      : `Attempt ${attempt}/${attempts} — Kick, or roll the Dice of Fortune${windHint}`;
    const rivals = (leaderboardRef.current || [])
      .filter((r) => r && r.uid && r.uid !== currentUserUidRef.current && !r.forfeited && Number(r.distanceM) > 0)
      .sort((a, b) => Number(a.distanceM) - Number(b.distanceM));
    const prTargetM = Math.max(0, personalBestMRef.current || 0, best || 0, roundBest || 0);
    const wrObj = worldRecordRef.current;
    const wrTargetM = Math.max(0, Math.floor(Number(wrObj?.distanceM) || 0));
    const wrIsSelf = Boolean(wrObj?.uid && currentUserUidRef.current && wrObj.uid === currentUserUidRef.current);
    const wrFirstName = !wrIsSelf && wrObj?.fullName ? String(wrObj.fullName).split(' ')[0] : '';
    const recordChases = [];
    if (prTargetM > 0 && wrTargetM > 0 && Math.abs(prTargetM - wrTargetM) <= 1) {
      recordChases.push({
        id: 'pr_wr',
        kind: 'pr_wr',
        distanceM: Math.max(prTargetM, wrTargetM),
        label: 'PR & WR',
      });
    } else {
      if (prTargetM > 0) {
        recordChases.push({
          id: 'pr',
          kind: 'pr',
          distanceM: prTargetM,
          label: 'YOUR PR',
        });
      }
      if (wrTargetM > 0) {
        recordChases.push({
          id: 'wr',
          kind: 'wr',
          distanceM: wrTargetM,
          label: wrFirstName ? `WR · ${wrFirstName}` : 'WORLD RECORD',
          firstName: wrFirstName,
        });
      }
    }
    trailParticlesRef.current = [];
    setAttemptStrip(attemptDistances);
    stateRef.current = {
      phase: PHASE.READY,
      frame: 0,
      powerT: 0,
      angleT: 0,
      power: 0,
      angleDeg: 45,
      camX: 0,
      sceneryX: 0,
      _prevCamX: 0,
      mechX: MECH_START_X,
      runup: 0,
      box: {
        x: BOX_REST_X,
        y: GROUND_Y - 12,
        vx: 0,
        vy: 0,
        rot: 0,
        spin: 0,
        onGround: true,
        oiled: false,
      },
      items,
      propCursor,
      rng,
      newProps,
      hitIds: new Set(),
      hitTally: {},
      distance: 0,
      best,
      attempt,
      maxAttempts: attempts,
      roundBest,
      attemptDistances,
      roundReported: false,
      lastSubmittedAttempt: 0,
      perfectLaunch: false,
      message,
      kickFlash: 0,
      camFlash: 0,
      peggleFx: null,
      dramatizedIds: new Set(),
      peggleCooldown: 0,
      zoom: 1,
      hitMilestones: new Set(),
      launchSpeed: 0,
      launchAngleDeg: 45,
      dickCatch: null,
      returningFromBoot: false,
      chelleReact: null,
      punishRevenge: null,
      caughtCheating: Boolean(caughtCheatingRef.current),
      punished: Boolean(punishedRef.current),
      superRageArmed: opts.freshRound
        ? false
        : Boolean(opts.keepRageArmed || (stateRef.current && stateRef.current.superRageArmed)),
      superRageUsed: false,
      doubleSpeedArmed: opts.freshRound
        ? false
        : Boolean(opts.keepDoubleSpeedArmed || (stateRef.current && stateRef.current.doubleSpeedArmed)),
      doubleSpeedUsed: false,
      roundBestUsedEnergyDrink: opts.freshRound
        ? false
        : Boolean(opts.roundBestUsedEnergyDrink
          ?? (stateRef.current && stateRef.current.roundBestUsedEnergyDrink)),
      landThump: 0,
      _wetThumpNoted: false,
      v2,
      yardForecast: activeForecast,
      windProfile,
      windNow: sampleWind(windProfile, 0),
      airCombo: 0,
      maxAirCombo: 0,
      coinsGrabbed: 0,
      flightCoinPlan: v2 ? buildFlightCoinPlan(windDayKey) : null,
      collectedCoinSlots: new Set(),
      qtePractice: Boolean(qtePractice),
      fortuneMult: 1,
      fortuneDice: null,
      fortuneChosen: false,
      rivals,
      passedRivalUids: new Set(),
      recordChases,
      passedRecordIds: new Set(),
      peakSpeedMph: 0,
      peakAltitudeM: 0,
      furthestLandmark: '',
      kickMaxFlashMph: 0,
      kickFlashLocation: '',
      roundMaxFlashMph,
      roundFlashLocation,
      bonusGoGranted,
      kickBadges: new Set(),
      roundBestHighlights: opts.freshRound
        ? null
        : (stateRef.current?.roundBestHighlights || null),
      bountyStats: {
        sacksHit: 0,
        hitRamp: false,
        hitWash: false,
        oilSlideStartX: null,
        oilSlideM: 0,
        lockedPerfectComponent: false,
      },
      biomeNow: getBiomeAtKm(0),
    };
    setHud({
      phase: PHASE.READY,
      distance: 0,
      speedMph: 0,
      altitudeM: 0,
      best,
      attempt,
      roundBest,
      airCombo: 0,
      windLabel: windProfile.label || 'Calm',
      fortuneMult: 1,
      message,
    });
    setQteFlash(null);
    setFortuneUi({ mode: 'choice', d1: 1, d2: 1, rolling: false });
  }, []);

  const doSpace = useCallback(() => {
    const st = stateRef.current;
    if (!st) return;
    const gfx = gfxRef.current;
    gfx?.unlock();
    const attempts = st.maxAttempts || (modeRef.current === 'allOrNothing' ? 1 : MAX_ATTEMPTS);

    // Toolbox 2.0 — Little Dick kickback QTE (Space / tap / overlay button)
    if (dickQteEnabled(st) && st.phase === PHASE.FLIGHT && st.dickCatch && !st.dickCatch.qteResolved) {
      const f = st.dickCatch.frame || 0;
      if (f >= DICK_QTE_OPEN && f <= DICK_QTE_CLOSE) {
        st.dickCatch.qteResolved = true;
        st.dickCatch.qteSuccess = true;
        st.message = christmasRef.current
          ? 'Chimney dodge! You broke free from Santa Dick — festive boost incoming…'
          : halloweenRef.current
            ? 'Garlic dodge! You broke free from Count Dickula — boost incoming…'
            : 'Nice! You broke free — boost incoming…';
        setQteFlash(null);
        gfx?.play('qteOk');
        showRpgPopup(dickQteSuccessGrade(halloweenRef.current, christmasRef.current), 1600);
        setHud((h) => ({ ...h, message: st.message }));
        return;
      }
      if (f < DICK_QTE_OPEN) {
        st.message = 'Too early — wait for TAP NOW!';
        setHud((h) => ({ ...h, message: st.message }));
        return;
      }
      st.dickCatch.qteResolved = true;
      st.dickCatch.qteSuccess = false;
      setQteFlash(null);
      gfx?.play('qteFail');
      st.message = 'Missed the QTE — here comes the boot-back…';
      setHud((h) => ({ ...h, message: st.message }));
      return;
    }

    if (st.phase === PHASE.READY) {
      // Ignore taps while dice are spinning / revealing — click dismisses result instead.
      if (fortuneUi?.mode === 'rolling') return;
      if (fortuneUi?.mode === 'result') {
        if (fortuneTimerRef.current) {
          window.clearTimeout(fortuneTimerRef.current);
          fortuneTimerRef.current = null;
        }
        beginPowerMeter({ inputGraceMs: 550 });
        return;
      }
      // Space / tap = Kick (skip the dice). Dice needs the Fortune button.
      chooseKick();
    } else if (st.phase === PHASE.POWER) {
      if (Date.now() < powerInputIgnoreUntilRef.current) return;
      st.power = meterValue(st.powerT);
      const pct = Math.round(st.power * 100);
      if (pct >= 99) st.power = 1;
      const showPct = Math.round(st.power * 100);
      if (showPct >= 100 && st.bountyStats) st.bountyStats.lockedPerfectComponent = true;
      showRpgPopup(gradePower(showPct));
      gfx?.play(showPct >= 100 ? 'perfect' : 'lock');
      st.phase = PHASE.ANGLE;
      st.angleT = Math.random();
      st.message = 'Tap to set angle — chase 45°…';
      setHud((h) => ({ ...h, phase: st.phase, message: st.message }));
    } else if (st.phase === PHASE.ANGLE) {
      st.angleDeg = 15 + meterValue(st.angleT) * 60;
      if (isPerfectAngle(st.angleDeg) && st.bountyStats) st.bountyStats.lockedPerfectComponent = true;
      st.perfectLaunch = isPerfectPower(st.power) && isPerfectAngle(st.angleDeg);
      showRpgPopup(gradeAngle(st.angleDeg));
      gfx?.play(st.perfectLaunch ? 'perfect' : 'lock');
      if (st.perfectLaunch) gfx?.play('jingleHit', { vol: 0.7 });
      st.phase = PHASE.RUNUP;
      st.runup = 0;
      st.message = st.perfectLaunch
        ? 'PERFECT LAUNCH — here comes the boot…'
        : 'Here comes the boot…';
      setHud((h) => ({ ...h, phase: st.phase, message: st.message }));
    } else if (st.phase === PHASE.LANDED) {
      if (st.punishRevenge && st.punishRevenge.stage !== 'done') return;
      if (speedTicketUi) setSpeedTicketUi(null);
      if (st.attempt < attempts) {
        initShot({
          keepBest: true,
          attempt: st.attempt + 1,
          roundBest: st.roundBest,
          attemptDistances: st.attemptDistances || [],
          roundBestUsedEnergyDrink: st.roundBestUsedEnergyDrink,
          bonusGoGranted: Boolean(st.bonusGoGranted),
          roundMaxFlashMph: Math.round(st.roundMaxFlashMph || 0),
          roundFlashLocation: st.roundFlashLocation || '',
        });
      } else if (!competitiveRef.current) {
        initShot({ keepBest: true, attempt: 1, freshRound: true });
      }
    }
  }, [initShot, showRpgPopup, chooseKick, beginPowerMeter, fortuneUi, speedTicketUi]);

  /** Dev cheat (sandbox / practice only): Y = perfect launch, or smoker boost in flight. */
  const doCheatY = useCallback(() => {
    if (!devCheatsRef.current || competitiveRef.current) return;
    const st = stateRef.current;
    if (!st) return;

    if (st.phase === PHASE.READY || st.phase === PHASE.POWER || st.phase === PHASE.ANGLE) {
      st.power = 1;
      st.angleDeg = 45;
      st.perfectLaunch = true;
      st.fortuneChosen = true;
      st.fortuneMult = st.fortuneMult || 1;
      st.phase = PHASE.RUNUP;
      st.runup = 0;
      st.mechX = MECH_START_X;
      st.message = 'CHEAT · perfect launch — here comes the boot…';
      setFortuneUi((u) => ({ ...u, mode: null }));
      showRpgPopup({
        label: 'CHEAT · Perfect!',
        sub: '100% power · 45° angle',
        gold: true,
        color: '#fbbf24',
        glow: '#f59e0b',
      });
      setHud((h) => ({ ...h, phase: st.phase, message: st.message }));
      return;
    }

    if (st.phase === PHASE.FLIGHT) {
      if (st.dickCatch || st.chelleReact) return;
      applySmokerBoost(st.box, (st.caughtCheating || st.punished) ? CAUGHT_CHEAT_SPEED_FACTOR : 1);
      st.peggleFx = createPegglePostHitFx({
        x: st.box.x,
        y: st.box.y,
        peakZoom: PEGGLE_TARGET_SPECS.smoker.peakZoom,
        color: PEGGLE_TARGET_SPECS.smoker.color,
      });
      st.message = christmasRef.current
        ? 'CHEAT · festive snowman break boost!'
        : halloweenRef.current
          ? 'CHEAT · grave break boost!'
          : 'CHEAT · smoke break boost!';
      showRpgPopup(smokerBoostGrade(true, halloweenRef.current, christmasRef.current), 1600);
      setHud((h) => ({
        ...h,
        phase: st.phase,
        distance: Math.floor(st.distance),
        message: st.message,
      }));
    }
  }, [showRpgPopup]);

  /** Dev cheat (sandbox / practice only): U = tiny forward nudge to help test rare events. */
  const doCheatU = useCallback(() => {
    if (!devCheatsRef.current || competitiveRef.current) return;
    const st = stateRef.current;
    if (!st || st.phase !== PHASE.FLIGHT || st.dickCatch || st.chelleReact) return;
    st.box.vx += 4.5;
    st.message = 'CHEAT · little speed nudge';
    setHud((h) => ({
      ...h,
      phase: st.phase,
      distance: Math.floor(st.distance),
      speedMph: speedMphFromBox(st.box),
      altitudeM: Math.floor(altitudeMetresFromBox(st.box)),
      message: st.message,
    }));
  }, []);

  /** Dev cheat: M = spawn Julies Car ahead; L = spawn Little Dick ahead. */
  const doCheatSpawn = useCallback((type) => {
    if (!devCheatsRef.current || competitiveRef.current) return;
    const st = stateRef.current;
    if (!st) return;
    if (st.phase === PHASE.FLIGHT && (st.dickCatch || st.chelleReact)) return;
    spawnDevPropAhead(st, type);
    setHud((h) => ({ ...h, message: st.message }));
  }, []);

  const toggleFullscreen = useCallback(async () => {
    const el = stageRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement === el) {
        await document.exitFullscreen();
      } else {
        await el.requestFullscreen();
      }
    } catch {
      // ignore — browser may block without user gesture
    }
  }, []);

  useEffect(() => {
    const onFullscreenChange = () => {
      setFullscreen(document.fullscreenElement === stageRef.current);
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  useEffect(() => {
    initShot({ keepBest: true, attempt: 1, freshRound: true });
  }, [initShot, mode]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    let raf = 0;
    let lastTs = 0;
    let simAccum = 0;
    let vfxAccum = 0;

    const syncCanvasSize = () => {
      const stage = stageRef.current;
      if (!stage || !ctx) return;
      const cssW = Math.max(320, Math.floor(stage.clientWidth || 0) || W);
      const cssH = Math.max(140, Math.round(cssW * (H / W)));
      const dpr = Math.min(2.5, window.devicePixelRatio || 1);
      const bufW = Math.max(1, Math.floor(cssW * dpr));
      const bufH = Math.max(1, Math.floor(cssH * dpr));
      if (canvas.width !== bufW || canvas.height !== bufH) {
        canvas.width = bufW;
        canvas.height = bufH;
      }
      if (canvas.style.width !== `${cssW}px`) canvas.style.width = `${cssW}px`;
      if (canvas.style.height !== `${cssH}px`) canvas.style.height = `${cssH}px`;
      // Keep gameplay authored in logical W×H; stretch crisply to the stage.
      ctx.setTransform(bufW / W, 0, 0, bufH / H, 0, 0);
    };

    syncCanvasSize();
    const ro = typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(() => syncCanvasSize())
      : null;
    if (ro && stageRef.current) ro.observe(stageRef.current);
    window.addEventListener('resize', syncCanvasSize);

    const syncHud = (st) => {
      setHud({
        phase: st.phase,
        distance: Math.floor(st.distance),
        speedMph: speedMphFromBox(st.box),
        altitudeM: Math.floor(altitudeMetresFromBox(st.box)),
        best: st.best,
        attempt: st.attempt || 1,
        maxAttempts: st.maxAttempts || MAX_ATTEMPTS,
        roundBest: st.roundBest || 0,
        airCombo: st.airCombo || 0,
        windLabel: st.windNow?.label || st.windProfile?.label || 'Calm',
        fortuneMult: Number(st.fortuneMult) || 1,
        message: st.message,
      });
    };

    const advanceFlightStep = (st, tun, gfx, frac = 1, opts = null) => {
      const ignoreHazards = Boolean(opts?.ignoreHazards);
      st.frame += frac;
        const box = st.box;
        const forecast = st.yardForecast || null;
        const effGravity = Number(forecast?.gravityOverride) || tun.gravity;
        const effGroundDrag = Number(forecast?.groundDragOverride) || tun.groundDrag;
        const effFriction = Number(forecast?.frictionOverride) || tun.friction;
        const effSackBounce = tun.sackBounce * (Number(forecast?.sackBounceMult) || 1);
        const nearGround = box.y >= GROUND_Y - 14 || box.onGround;
        if (st.v2 && st.windProfile) {
          const wind = sampleWind(st.windProfile, st.frame);
          st.windNow = wind;
          if (nearGround) {
            // Ground contact kills most wind push so a tailwind can't perpetual-slide.
            const gScale = tun.groundWindScale ?? 0.06;
            box.vx += wind.ax * gScale * frac;
            // No vertical loft while scraping asphalt
          } else {
            box.vx += wind.ax * frac;
            box.vy += wind.ay * frac;
          }
        }
        box.vy += effGravity * frac;
        const airD = Math.pow(tun.airDrag, frac);
        box.vx *= airD;
        box.vy *= airD;
        box.x += box.vx * frac;
        box.y += box.vy * frac;
        box.rot += box.spin * frac;
        st.distance = (box.x - BOX_REST_X) / PX_PER_METRE;
        st.biomeNow = getBiomeAtKm(Math.max(0, st.distance / 1000));

        // Emit cosmetic flight trail
        if (!christmasRef.current && !halloweenRef.current) {
          emitCosmeticTrail(trailParticlesRef.current, box, cosmeticsRef.current?.equippedTrail || 'classic', st.frame);
        }

        // Peak telemetry for scorecard
        const nowMph = speedMphFromBox(box);
        const nowAlt = Math.floor(altitudeMetresFromBox(box));
        if (nowMph > (st.peakSpeedMph || 0)) st.peakSpeedMph = nowMph;
        if (nowAlt > (st.peakAltitudeM || 0)) st.peakAltitudeM = nowAlt;

        // Live rival overtake ticker
        if (Array.isArray(st.rivals) && st.rivals.length > 0 && box.vx > 0) {
          for (const rv of st.rivals) {
            if (st.passedRivalUids?.has(rv.uid)) continue;
            if (st.distance >= Number(rv.distanceM)) {
              st.passedRivalUids?.add(rv.uid);
              const firstName = String(rv.fullName || 'Rival').split(' ')[0];
              const matchesWr = (st.recordChases || []).some(
                (rc) => (rc.kind === 'wr' || rc.kind === 'pr_wr') && Math.abs(rc.distanceM - Number(rv.distanceM)) <= 1,
              );
              if (!matchesWr) {
                gfx?.play('coin', { vol: 0.7 });
                popupFnRef.current?.({
                  label: `PASSED ${firstName.toUpperCase()}!`,
                  sub: `${formatDistance(rv.distanceM)} beaten!`,
                  gold: true,
                  color: '#38bdf8',
                  glow: '#0ea5e9',
                }, 1400);
              }
            }
          }
        }

        // Live PR & WR overtake ticker
        if (Array.isArray(st.recordChases) && st.recordChases.length > 0 && box.vx > 0) {
          for (const rc of st.recordChases) {
            if (st.passedRecordIds?.has(rc.id)) continue;
            if (st.distance >= rc.distanceM) {
              st.passedRecordIds?.add(rc.id);
              const isWr = rc.kind === 'wr' || rc.kind === 'pr_wr';
              gfx?.play(isWr ? 'jingleWin' : 'coin', { vol: 0.8 });
              popupFnRef.current?.({
                label: rc.kind === 'pr_wr'
                  ? 'NEW PR & WORLD RECORD!'
                  : (rc.kind === 'wr' ? 'NEW WORLD RECORD!' : 'NEW PERSONAL BEST!'),
                sub: `${formatDistance(rc.distanceM)} smashed!`,
                gold: true,
                color: isWr ? '#fbbf24' : '#c084fc',
                glow: isWr ? '#f59e0b' : '#a855f7',
              }, isWr ? 2100 : 1600);
            }
          }
        }

        // Daily bounty checker (fire once per unclaimed bounty)
        const triggerBounty = (bountyId) => {
          if (claimedBountiesRef.current.has(bountyId)) return;
          const active = (bountiesRef.current || []).find((b) => b.id === bountyId);
          if (!active) return;
          claimedBountiesRef.current.add(bountyId);
          gfx?.play('jingleWin', { vol: 0.7 });
          popupFnRef.current?.({
            label: 'BOUNTY COMPLETE!',
            sub: `${active.label} · +${active.coins} coins`,
            gold: true,
            color: '#4ade80',
            glow: '#22c55e',
          }, 1900);
          onClaimBountyRef.current?.(bountyId);
        };
        if (st.bountyStats?.lockedPerfectComponent) triggerBounty('perfect_lock');
        if (st.bountyStats?.sacksHit >= 3) triggerBounty('hit_3_sacks');
        if (st.bountyStats?.hitRamp) triggerBounty('hit_ramp');
        if (st.bountyStats?.hitWash) triggerBounty('hit_wash');
        if (st.bountyStats?.oilSlideM >= 100) triggerBounty('oil_slide');
        if ((st.maxAirCombo || 0) >= 3) triggerBounty('air_combo_3');
        if (st.distance >= 5000) triggerBounty('reach_wootton');
        if (st.distance >= 1000 && !st.superRageUsed) triggerBounty('no_drink_1km');

        // Northampton milestones
        if (!st.hitMilestones) st.hitMilestones = new Set();
        const kmNow = st.distance / 1000;
        for (const milestone of DISTANCE_MILESTONES) {
          if (kmNow >= milestone.km && !st.hitMilestones.has(milestone.km)) {
            st.hitMilestones.add(milestone.km);
            st.furthestLandmark = milestone.label.replace(/!$/, '');
            popupFnRef.current?.(milestoneGrade(milestone), 1700);
            st.message = milestone.label;
          }
        }

        ensurePropsAround(st, box);

        // Birds + balloons drift slowly while you're in flight
        for (let i = 0; i < st.items.length; i += 1) {
          const it = st.items[i];
          if (it.type === 'bird' && !it.hit) {
            it.x += (it.dir || 1) * 0.35 * frac;
          } else if (it.type === 'balloon' && !it.hit) {
            it.x += 0.12 * frac;
            it.y += Math.sin(st.frame * 0.05 + (it.bobPhase || 0)) * 0.15 * frac;
          }
        }

        for (let i = 0; i < st.items.length; i += 1) {
          const it = st.items[i];
          const id = it.id || `${it.type}-${i}`;
          if (it.type === 'coach' && !ignoreHazards) {
            const left = it.x;
            const right = it.x + it.w;
            const top = GROUND_Y - it.h;
            if (
              box.x > left - 8
              && box.x < right + 8
              && box.y > top - 6
              && box.y < GROUND_Y + 4
            ) {
              if (!st.hitIds.has(id)) {
                st.hitIds.add(id);
                bumpHitTally(st, 'coach');
                registerAirCombo(st, box, popupFnRef.current);
                box.vx *= tun.coachSlow;
                box.vy *= tun.coachSlow;
                box.spin *= 0.55;
                if (box.y > top && box.vy > 0) {
                  box.y = top - 2;
                  box.vy = Math.min(box.vy, 2);
                }
                st.message = christmasRef.current
                  ? 'Hit a Holiday Express Coach — slowed down!'
                  : halloweenRef.current
                    ? 'Hit a Phantom Ghost Coach — slowed down!'
                    : 'Hit a coach — slowed down!';
                gfx?.play('coach');
                gfx?.dust(box.x, GROUND_Y, box.vx >= 0 ? 1 : -1);
                gfx?.addShake(3);
                syncHud(st);
              } else {
                box.vx *= Math.pow(tun.coachDrag, frac);
              }
            }
          } else if (it.type === 'sack') {
            const dx = box.x - it.x;
            const dy = box.y - (GROUND_Y - it.r);
            if (dx * dx + dy * dy < (it.r + 14) ** 2 && box.vy > 0) {
              const bounceId = `${id}-${Math.floor(box.x / 40)}`;
              if (!st.hitIds.has(bounceId)) {
                st.hitIds.add(bounceId);
                bumpHitTally(st, 'sack');
                if (st.bountyStats) st.bountyStats.sacksHit = (st.bountyStats.sacksHit || 0) + 1;
                registerAirCombo(st, box, popupFnRef.current);
                box.vy = -effSackBounce * (0.9 + Math.random() * 0.35);
                if (st.returningFromBoot) {
                  box.vx = Math.max(Math.abs(box.vx) * tun.sackBoost, 14);
                  st.returningFromBoot = false;
                  st.message = christmasRef.current
                    ? 'Santa Toy Sack bounce — back downrange!'
                    : halloweenRef.current
                      ? 'Giant pumpkin bounce — back downrange!'
                      : 'Sack trampoline — back downrange!';
                } else {
                  box.vx *= tun.sackBoost;
                  st.message = christmasRef.current
                    ? "Santa's Toy Sack trampoline!"
                    : halloweenRef.current
                      ? 'Giant Jack-o\'-Lantern bounce!'
                      : 'Rubbish sack trampoline!';
                }
                box.spin = -box.spin * 1.15;
                gfx?.play('sack', { vol: 0.8, rate: 0.92 + Math.random() * 0.16 });
                syncHud(st);
              }
            }
          } else if (it.type === 'smoker') {
            const dx = box.x - it.x;
            const dy = box.y - (GROUND_Y - 34);
            if (dx * dx + dy * dy < 36 ** 2) {
              if (!st.hitIds.has(id)) {
                st.hitIds.add(id);
                bumpHitTally(st, 'smoker');
                registerAirCombo(st, box, popupFnRef.current);
                applySmokerBoost(box, (st.caughtCheating || st.punished) ? CAUGHT_CHEAT_SPEED_FACTOR : 1);
                const rescue = Boolean(it.returnRescue) || Boolean(st.returningFromBoot);
                st.returningFromBoot = false;
                st.message = rescue
                  ? (christmasRef.current
                    ? 'Festive break save — back downrange!'
                    : halloweenRef.current
                      ? 'Graveyard break save — back downrange!'
                      : 'Smoke break save — back downrange!')
                  : (christmasRef.current
                    ? 'Warm mulled cider break — sent flying!'
                    : halloweenRef.current
                      ? 'Graveyard shift break — sent flying!'
                      : 'Driver on a ciggy break — sent flying!');
                gfx?.play('smoker', { vol: 0.9 });
                gfx?.burst(box.x, box.y, {
                  count: 16,
                  color: christmasRef.current ? '#fef08a' : halloweenRef.current ? '#4ade80' : '#fb923c',
                  speed: 5,
                  life: 24,
                });
                gfx?.addShake(7);
                st.peggleFx = promotePeggleFxToHit(st.peggleFx, {
                  x: it.x,
                  y: GROUND_Y - 34,
                  peakZoom: PEGGLE_TARGET_SPECS.smoker.peakZoom,
                  color: PEGGLE_TARGET_SPECS.smoker.color,
                });
                playPeggleSfx('hit', sfxMutedRef.current);
                popupFnRef.current?.(smokerBoostGrade(false, halloweenRef.current, christmasRef.current), 1600);
                syncHud(st);
              }
            }
          } else if (it.type === 'macan') {
            const dx = box.x - (it.x + 46);
            const dy = box.y - (GROUND_Y - 20);
            if (dx * dx + dy * dy < 48 ** 2) {
              if (!st.hitIds.has(id)) {
                st.hitIds.add(id);
                bumpHitTally(st, 'macan');
                st.kickBadges?.add('macan');
                registerAirCombo(st, box, popupFnRef.current);
                applyMacanBoost(box, (st.caughtCheating || st.punished) ? CAUGHT_CHEAT_SPEED_FACTOR : 1);
                st.returningFromBoot = false;
                st.message = christmasRef.current
                  ? 'SLEIGH-MACAN!'
                  : halloweenRef.current
                    ? 'BAT-MACAN!'
                    : 'JULIES CAR!';
                gfx?.play('macan', { vol: 0.95 });
                gfx?.burst(box.x, box.y, {
                  count: 22,
                  color: christmasRef.current ? '#facc15' : halloweenRef.current ? '#c084fc' : '#e2e8f0',
                  speed: 6.5,
                  life: 28,
                });
                gfx?.addShake(9);
                st.peggleFx = promotePeggleFxToHit(st.peggleFx, {
                  x: it.x + 46,
                  y: GROUND_Y - 20,
                  peakZoom: PEGGLE_TARGET_SPECS.macan.peakZoom,
                  color: PEGGLE_TARGET_SPECS.macan.color,
                });
                playPeggleSfx('hit', sfxMutedRef.current);
                popupFnRef.current?.(macanBoostGrade(halloweenRef.current, christmasRef.current), 2000);
                syncHud(st);
              }
            }
          } else if (it.type === 'chelle') {
            // Must land on her (descending) — she stands startled, then yeets 3× Macan
            const dx = box.x - it.x;
            const dy = box.y - (GROUND_Y - 24);
            if (dx * dx + dy * dy < 38 ** 2 && box.vy > 0 && !st.hitIds.has(id)) {
              st.hitIds.add(id);
              bumpHitTally(st, 'chelle');
              st.kickBadges?.add('chelle');
              registerAirCombo(st, box, popupFnRef.current);
              st.peggleFx = null;
              playPeggleSfx('stop');
              st.chelleReact = { x: it.x, frame: 0 };
              box.vx = 0;
              box.vy = 0;
              box.x = it.x + 6;
              box.y = GROUND_Y - 22;
              st.message = christmasRef.current
                ? "Elf Chelle: I'm wrapping gifts!"
                : halloweenRef.current
                  ? "Witch Chelle: I'm casting a hex!"
                  : "Chelle: I'm trying to read!";
              syncHud(st);
            }
          } else if (it.type === 'littleDick') {
            // Must land on him (descending) to get the catch-and-reboot
            const dx = box.x - it.x;
            const dy = box.y - (GROUND_Y - 30);
            if (dx * dx + dy * dy < 40 ** 2 && box.vy > 0 && !st.hitIds.has(id)) {
              st.hitIds.add(id);
              bumpHitTally(st, 'littleDick');
              st.peggleFx = null;
              playPeggleSfx('stop');
              const returnRescue = Boolean(it.returnRescue) || Boolean(st.returningFromBoot);
              st.dickCatch = {
                x: it.x,
                frame: 0,
                facing: 1,
                qteResolved: false,
                qteSuccess: false,
                returnRescue,
              };
              box.vx = 0;
              box.vy = 0;
              box.x = it.x;
              box.y = GROUND_Y - 28;
              st.message = returnRescue
                ? (christmasRef.current
                  ? 'Santa Dick again — comeback catch!'
                  : halloweenRef.current
                    ? 'Count Dickula again — comeback catch!'
                    : 'Little Dick again — comeback catch!')
                : (christmasRef.current
                  ? 'Landed on Santa Dick!'
                  : halloweenRef.current
                    ? 'Landed on Count Dickula!'
                    : 'Landed on Little Dick!');
              syncHud(st);
            }
          } else if (it.type === 'bird' && !ignoreHazards) {
            const by = it.y ?? (GROUND_Y - 80);
            const dx = box.x - it.x;
            const dy = box.y - by;
            if (dx * dx + dy * dy < 22 ** 2 && !st.hitIds.has(id)) {
              st.hitIds.add(id);
              bumpHitTally(st, 'bird');
              registerAirCombo(st, box, popupFnRef.current);
              it.hit = true;
              box.vx *= tun.birdSlow;
              box.vy *= 0.96;
              box.spin *= -0.8;
              if (christmasRef.current) {
                playChristmasSfx('reindeer', sfxMutedRef.current);
              } else if (halloweenRef.current) {
                playHalloweenSfx('bat', sfxMutedRef.current);
              } else {
                gfx?.play('bird', { vol: 0.75, rate: 0.9 + Math.random() * 0.2 });
              }
              st.message = christmasRef.current
                ? 'Flying reindeer strike — sleigh bells everywhere!'
                : halloweenRef.current
                  ? 'Vampire bat strike — wings everywhere!'
                  : 'Bird strike — feathers everywhere!';
              popupFnRef.current?.(birdHitGrade(halloweenRef.current, christmasRef.current), 900);
              syncHud(st);
            }
          } else if (it.type === 'balloon' && !ignoreHazards) {
            const by = it.y ?? (GROUND_Y - 120);
            const scale = Number(it.scale) || 1;
            const hitR = 26 * scale;
            const dx = box.x - it.x;
            const dy = box.y - (by - 18 * scale);
            if (dx * dx + dy * dy < hitR * hitR && !st.hitIds.has(id)) {
              st.hitIds.add(id);
              bumpHitTally(st, 'balloon');
              registerAirCombo(st, box, popupFnRef.current);
              it.hit = true;
              box.vx *= tun.balloonSlow ?? 0.68;
              box.vy *= tun.balloonVyDamp ?? 0.55;
              box.spin *= -0.7;
              st.message = christmasRef.current
                ? 'Giant Christmas bauble — slowed right down!'
                : halloweenRef.current
                  ? 'Jack-o\'-Lantern dirigible — slowed right down!'
                  : 'Hot-air balloon — slowed right down!';
              popupFnRef.current?.(balloonHitGrade(halloweenRef.current, christmasRef.current), 1100);
              gfx?.play('balloon', { vol: 0.85, rate: 0.9 + Math.random() * 0.2 });
              syncHud(st);
            }
          } else if (it.type === 'oilSpill') {
            const dx = box.x - it.x;
            const dy = box.y - GROUND_Y;
            if (Math.abs(dx) < 40 && Math.abs(dy) < 18 && !box.oiled) {
              box.oiled = true;
              bumpHitTally(st, 'oilSpill');
              if (christmasRef.current) {
                playChristmasSfx('ice', sfxMutedRef.current);
              } else if (halloweenRef.current) {
                playHalloweenSfx('slime', sfxMutedRef.current);
              } else {
                gfx?.play('oil', { vol: 0.75 });
              }
              st.message = christmasRef.current
                ? 'Skated across black ice — frosted!'
                : halloweenRef.current
                  ? 'Drove through ectoplasm slime — coated!'
                  : 'Drove through the oil spill — coated!';
              popupFnRef.current?.(oilSpillGrade(halloweenRef.current, christmasRef.current), 1100);
              syncHud(st);
            }
          } else if ((it.type === 'cone' || it.type === 'drum') && !ignoreHazards) {
            const cx = it.x;
            const cy = GROUND_Y - (it.type === 'drum' ? 14 : 10);
            const dx = box.x - cx;
            const dy = box.y - cy;
            if (dx * dx + dy * dy < 18 ** 2 && !st.hitIds.has(id)) {
              st.hitIds.add(id);
              bumpHitTally(st, it.type === 'drum' ? 'drum' : 'cone');
              registerAirCombo(st, box, popupFnRef.current);
              if (it.type === 'drum' && st.newProps) {
                it.spilled = true;
                box.oiled = true;
                st.items.push({
                  type: 'oilSpill',
                  x: it.x + 10,
                  id: `spill-${st.items.length}-${it.x | 0}`,
                });
                box.vy = Math.min(box.vy, -4);
                box.spin *= -1.1;
                gfx?.play('drum', { vol: 0.85 });
                if (christmasRef.current) {
                  playChristmasSfx('ice', sfxMutedRef.current);
                } else if (halloweenRef.current) {
                  playHalloweenSfx('slime', sfxMutedRef.current);
                } else {
                  gfx?.play('oil', { vol: 0.65 });
                }
                st.message = christmasRef.current
                  ? 'Festive barrel burst — sheet of black ice!'
                  : halloweenRef.current
                    ? 'Witch cauldron burst — ectoplasm slime!'
                    : 'Oil drum burst — toolbox coated!';
                popupFnRef.current?.(oilSpillGrade(halloweenRef.current, christmasRef.current), 1200);
              } else {
                gfx?.play(it.type === 'drum' ? 'drum' : 'cone', {
                  vol: 0.75,
                  rate: 0.92 + Math.random() * 0.16,
                });
                box.vx *= 0.92;
                box.vy = Math.min(box.vy, -5);
                box.spin *= -1;
                st.message = it.type === 'cone'
                  ? (christmasRef.current
                    ? 'Mini Christmas tree ping!'
                    : halloweenRef.current
                      ? 'Candy-corn witch hat ping!'
                      : 'Traffic cone ping!')
                  : (christmasRef.current
                    ? 'Festive nog barrel clang!'
                    : halloweenRef.current
                      ? 'Witch cauldron clang!'
                      : 'Oil drum clang!');
              }
              syncHud(st);
            }
          } else if (it.type === 'socket10mm' && !it.collected) {
            const sy = it.y ?? (GROUND_Y - 120);
            const dx = box.x - it.x;
            const dy = box.y - sy;
            if (dx * dx + dy * dy < 34 ** 2 && !st.hitIds.has(id)) {
              it.collected = true;
              st.hitIds.add(id);
              bumpHitTally(st, 'socket10mm');
              st.kickBadges?.add('socket10mm');
              registerAirCombo(st, box, popupFnRef.current);
              box.vx = Math.max(Math.abs(box.vx) * 2.2, 34);
              box.vy = -34;
              box.onGround = false;
              st.returningFromBoot = false;
              gfx?.play('socket10mm', { vol: 0.95 });
              gfx?.burst(box.x, box.y, { count: 22, color: '#fef08a', speed: 6, life: 28 });
              gfx?.addShake(8);
              st.peggleFx = promotePeggleFxToHit(st.peggleFx, {
                x: it.x,
                y: sy,
                peakZoom: PEGGLE_TARGET_SPECS.socket10mm.peakZoom,
                color: PEGGLE_TARGET_SPECS.socket10mm.color,
              });
              playPeggleSfx('hit', sfxMutedRef.current);
              popupFnRef.current?.(socket10mmGrade(), 1900);
              onFlightCoinRef.current?.({
                slot: it.slot ?? 101,
                amount: 10,
                dayKey: dayKeyRef.current,
                source: 'socket_10mm',
              });
              syncHud(st);
            }
          } else if (it.type === 'ramp') {
            const dx = box.x - (it.x + 28);
            const dy = box.y - (GROUND_Y - 12);
            if (Math.abs(dx) < 34 && Math.abs(dy) < 26 && !st.hitIds.has(id)) {
              st.hitIds.add(id);
              bumpHitTally(st, 'ramp');
              if (st.bountyStats) st.bountyStats.hitRamp = true;
              registerAirCombo(st, box, popupFnRef.current);
              box.vx = Math.max(Math.abs(box.vx) * 1.15, 26);
              box.vy = -Math.min(32, Math.max(18, Math.abs(box.vx) * 0.22));
              box.spin = 0.45;
              box.onGround = false;
              st.returningFromBoot = false;
              gfx?.play('ramp', { vol: 0.85 });
              gfx?.burst(box.x, GROUND_Y - 8, { count: 14, color: '#facc15', speed: 4.5, life: 22 });
              gfx?.addShake(5);
              st.peggleFx = promotePeggleFxToHit(st.peggleFx, {
                x: it.x + 28,
                y: GROUND_Y - 12,
                peakZoom: PEGGLE_TARGET_SPECS.ramp.peakZoom,
                color: PEGGLE_TARGET_SPECS.ramp.color,
              });
              playPeggleSfx('hit', sfxMutedRef.current);
              popupFnRef.current?.(motRampGrade(), 1300);
              syncHud(st);
            }
          } else if (it.type === 'wash') {
            const dx = box.x - it.x;
            const dy = box.y - (GROUND_Y - 38);
            if (Math.abs(dx) < 32 && Math.abs(dy) < 42 && !st.hitIds.has(id)) {
              st.hitIds.add(id);
              bumpHitTally(st, 'wash');
              if (st.bountyStats) st.bountyStats.hitWash = true;
              const washedOil = Boolean(box.oiled);
              box.oiled = false;
              registerAirCombo(st, box, popupFnRef.current);
              box.vx = Math.max(Math.abs(box.vx) * 1.38, 24);
              if (box.vy > -8) box.vy = -12;
              box.onGround = false;
              st.returningFromBoot = false;
              gfx?.play('wash', { vol: 0.85 });
              gfx?.burst(box.x, box.y, { count: 18, color: '#bae6fd', speed: 5, life: 24 });
              st.peggleFx = promotePeggleFxToHit(st.peggleFx, {
                x: it.x,
                y: GROUND_Y - 38,
                peakZoom: PEGGLE_TARGET_SPECS.wash.peakZoom,
                color: PEGGLE_TARGET_SPECS.wash.color,
              });
              playPeggleSfx('hit', sfxMutedRef.current);
              popupFnRef.current?.(jetWashGrade(washedOil), 1300);
              syncHud(st);
            }
          } else if (it.type === 'speedCam' && !it.flashed) {
            const dx = box.x - (it.x + 26);
            if (Math.abs(dx) < 46 && box.y > GROUND_Y - 260 && !st.hitIds.has(id)) {
              st.hitIds.add(id);
              it.flashed = true;
              bumpHitTally(st, 'speedCam');
              st.kickBadges?.add('speedCam');
              st.camFlash = 10;
              const mphNow = Math.round(speedMphFromBox(box));
              const locNow = st.biomeNow?.name || 'Lion Way, Northampton';
              if (mphNow > (st.kickMaxFlashMph || 0)) {
                st.kickMaxFlashMph = mphNow;
                st.kickFlashLocation = locNow;
              }
              if (mphNow > (st.roundMaxFlashMph || 0)) {
                st.roundMaxFlashMph = mphNow;
                st.roundFlashLocation = locNow;
              }
              gfx?.play('speedCam', { vol: 0.9 });
              st.peggleFx = promotePeggleFxToHit(st.peggleFx, {
                x: it.x + 26,
                y: GROUND_Y - 36,
                peakZoom: PEGGLE_TARGET_SPECS.speedCam.peakZoom,
                color: PEGGLE_TARGET_SPECS.speedCam.color,
              });
              playPeggleSfx('hit', sfxMutedRef.current);
              popupFnRef.current?.(speedCamGrade(mphNow), 1600);
              syncHud(st);
            }
          } else if (it.type === 'flightCoin' && st.v2 && !it.collected) {
            const cy = it.y ?? (GROUND_Y - 52);
            const dx = box.x - it.x;
            const dy = box.y - cy;
            const distSq = dx * dx + dy * dy;
            // Gentle magnet pull when flying near a coin in the cluster
            if (distSq < 85 ** 2 && distSq > 30 ** 2 && !st.collectedCoinSlots?.has(it.slot)) {
              it.x += dx * 0.14;
              it.y = cy + dy * 0.14;
            }
            if (distSq < 30 ** 2 && !st.collectedCoinSlots?.has(it.slot)) {
              it.collected = true;
              st.hitIds.add(id);
              bumpHitTally(st, 'flightCoin');
              if (!st.collectedCoinSlots) st.collectedCoinSlots = new Set();
              st.collectedCoinSlots.add(it.slot);
              // Mark sibling coins in this vertical cluster collected too
              for (const sib of st.items) {
                if (sib.type === 'flightCoin' && sib.slot === it.slot) sib.collected = true;
              }
              st.coinsGrabbed = (st.coinsGrabbed || 0) + 1;
              const amount = it.amount || FLIGHT_COIN_AMOUNT;
              st.message = christmasRef.current
                ? `Festive Gold Star! +${amount} coins to your wallet`
                : halloweenRef.current
                  ? `Trick-or-Treat candy! +${amount} coins to your wallet`
                  : `Flight coin! +${amount} to your wallet`;
              gfx?.play('coin', { vol: 0.85 });
              popupFnRef.current?.(flightCoinGrade(amount, halloweenRef.current, christmasRef.current), 1200);
              onFlightCoinRef.current?.({
                slot: it.slot,
                amount,
                dayKey: dayKeyRef.current,
                source: 'flight_coin',
              });
              syncHud(st);
            }
          }
        }

        if (box.y >= GROUND_Y - 10) {
          box.y = GROUND_Y - 10;
          if (st.v2 && st.airCombo) {
            st.airCombo = 0;
          }
          const biomeNow = st.biomeNow || getBiomeAtKm(Math.max(0, st.distance / 1000));
          const isIcy = Boolean(biomeNow?.icy && !box.oiled && !christmasRef.current && !halloweenRef.current);
          const wetGrass = Boolean(st.v2 && st.windProfile?.mode === 'storm');
          const bounceDamp = wetGrass
            ? (tun.wetGrassBounceDamp ?? 0.1)
            : (tun.bounceDamp ?? 0.36);
          const baseFric = box.oiled
            ? tun.oilFriction
            : (isIcy ? (effFriction + tun.oilFriction) * 0.5 : effFriction);
          const baseDrag = box.oiled
            ? tun.oilGroundDrag
            : (isIcy ? (effGroundDrag + tun.oilGroundDrag) * 0.5 : effGroundDrag);
          const bounceFric = wetGrass
            ? (tun.wetGrassFriction ?? 0.62)
            : baseFric;
          const slideDrag = wetGrass
            ? (tun.wetGrassGroundDrag ?? 0.82)
            : baseDrag;
          const bounceMinVy = wetGrass
            ? (tun.wetGrassBounceMinVy ?? 4.2)
            : (tun.grassBounceMinVy ?? 2.35);
          const impactVy = Math.abs(box.vy);
          if (box.oiled && st.bountyStats) {
            if (st.bountyStats.oilSlideStartX == null) {
              st.bountyStats.oilSlideStartX = box.x;
            } else {
              st.bountyStats.oilSlideM = Math.max(
                st.bountyStats.oilSlideM || 0,
                (box.x - st.bountyStats.oilSlideStartX) / PX_PER_METRE,
              );
            }
          }
          if (impactVy > bounceMinVy) {
            box.vy = -box.vy * bounceDamp;
            box.vx *= bounceFric;
            box.spin *= wetGrass ? 0.55 : 0.92;
            gfx?.play(wetGrass ? 'grass' : 'bounce', { vol: wetGrass ? 0.7 : 0.45, rate: 0.9 + Math.random() * 0.2 });
            if (biomeNow?.id && biomeNow.id !== 'uk' && !christmasRef.current && !halloweenRef.current) {
              gfx?.burst(box.x, GROUND_Y, { count: 7, color: biomeNow.particleColor || '#bae6fd', speed: 2.6, life: 20 });
            } else {
              gfx?.dust(box.x, GROUND_Y, box.vx >= 0 ? 1 : -1);
            }
            if (impactVy > 4) gfx?.addShake(Math.min(6, impactVy * 0.35));
            if (wetGrass && impactVy > 3.2) {
              st.landThump = Math.max(st.landThump || 0, Math.min(14, 6 + Math.floor(impactVy)));
              if (!st._wetThumpNoted) {
                st._wetThumpNoted = true;
                st.message = 'Wet grass — THUMP!';
                syncHud(st);
              }
            }
          } else {
            box.vy = 0;
            box.vx *= Math.pow(slideDrag, frac);
            // Extra bite once it's truly sliding (kills leftover tailwind crawl)
            if (Math.abs(box.vx) > 0) {
              const bite = wetGrass ? 0.96 : (box.oiled ? 0.995 : 0.988);
              box.vx *= Math.pow(bite, frac);
            }
            const spinD = wetGrass ? 0.85 : (box.oiled ? 0.97 : 0.94);
            box.spin *= Math.pow(spinD, frac);
            box.onGround = true;
            if (Math.abs(box.vx) < tun.stopSpeed) {
              box.vx = 0;
              st.peggleFx = null;
              playPeggleSfx('stop');
              gfx?.play('land', { vol: 0.7 });
              const afterMachBoot = Boolean(st.punishRevenge?.afterBoot);
              st.phase = PHASE.LANDED;
              const dist = Math.floor(st.distance);

              if (afterMachBoot) {
                st.punishRevenge = null;
                const maxAttempts = st.maxAttempts || MAX_ATTEMPTS;
                if (st.attempt < maxAttempts) {
                  st.message = `Mach 2 boot done · scored ${formatDistance(st.roundBest)}. Tap for attempt ${st.attempt + 1}/${maxAttempts}`;
                } else if (competitiveRef.current) {
                  st.message = `Mach 2 boot done · scored ${formatDistance(st.roundBest)}. Round locked.`;
                } else {
                  st.message = `Mach 2 boot done · scored ${formatDistance(st.roundBest)}. Tap for a new round`;
                }
                syncHud(st);
              } else {
                if (!Array.isArray(st.attemptDistances)) st.attemptDistances = [];
                // Highest distance wins — negatives are valid (and hilarious)
                const prevBest = st.attemptDistances.length === 0 ? null : st.roundBest;
                const kickHighlights = {
                  peakMph: Math.round(st.peakSpeedMph || 0),
                  peakAltM: Math.round(st.peakAltitudeM || 0),
                  maxCombo: Math.max(0, st.maxAirCombo || 0),
                  landmark: st.furthestLandmark || '',
                  badges: [...(st.kickBadges || [])],
                };
                if (prevBest === null || dist > prevBest) {
                  st.roundBest = dist;
                  st.roundBestUsedEnergyDrink = Boolean(st.superRageUsed);
                  st.roundBestHighlights = kickHighlights;
                }
                st.attemptDistances = [...st.attemptDistances, dist];
                setAttemptStrip([...st.attemptDistances]);
                if (dist > st.best) {
                  st.best = dist;
                  writeToolboxBest(dist);
                }
                const kickFlashMph = Math.round(st.kickMaxFlashMph || 0);
                let ticketInfo = null;
                if (kickFlashMph > 0) {
                  if (kickFlashMph > 250 && !st.bonusGoGranted) {
                    st.bonusGoGranted = true;
                    st.maxAttempts = (st.maxAttempts || MAX_ATTEMPTS) + 1;
                    ticketInfo = {
                      mph: kickFlashMph,
                      location: st.kickFlashLocation || 'Lion Way, Northampton',
                      reward: 'bonus_go',
                      capHit: false,
                    };
                    gfx?.play('jingleWin', { vol: 0.75 });
                  } else {
                    ticketInfo = {
                      mph: kickFlashMph,
                      location: st.kickFlashLocation || 'Lion Way, Northampton',
                      reward: 'coins',
                      capHit: kickFlashMph > 250 && Boolean(st.bonusGoGranted),
                    };
                    onFlightCoinRef.current?.({
                      slot: 160 + st.attempt,
                      amount: 5,
                      dayKey: dayKeyRef.current,
                      source: 'speed_cam',
                    });
                  }
                }
                const maxAttempts = st.maxAttempts || MAX_ATTEMPTS;
                const finalize = st.attempt >= maxAttempts;
                const roundMaxFlash = Math.round(st.roundMaxFlashMph || 0);
                const submittedHighlights = {
                  ...(st.roundBestHighlights || kickHighlights),
                  ...(roundMaxFlash > 0 ? {
                    maxFlashMph: roundMaxFlash,
                    flashLocation: st.roundFlashLocation || '',
                    speedTicketReward: st.bonusGoGranted ? 'bonus_go' : 'coins',
                  } : {}),
                };
                if (ticketInfo && (!competitiveRef.current || !finalize)) {
                  setSpeedTicketUi({
                    ...ticketInfo,
                    nextAttempt: st.attempt < maxAttempts ? st.attempt + 1 : null,
                    maxAttempts,
                  });
                }
                if (st.punished) {
                  setHaHaFlash(true);
                  st.punishRevenge = {
                    stage: 'wait',
                    frame: 0,
                    x: 0,
                    facing: -1,
                  };
                  st.message = `Attempt ${st.attempt} · ${formatDistance(dist)}. HA-HA…`;
                  if (competitiveRef.current && st.lastSubmittedAttempt !== st.attempt) {
                    st.lastSubmittedAttempt = st.attempt;
                    if (finalize) {
                      st.roundReported = true;
                      setRoundDone(true);
                    }
                    onRoundCompleteRef.current?.({
                      distanceM: st.roundBest,
                      attempts: [...st.attemptDistances],
                      energyDrinkUsed: Boolean(st.roundBestUsedEnergyDrink),
                      bonusGoGranted: Boolean(st.bonusGoGranted),
                      highlights: submittedHighlights,
                      finalize,
                    });
                  }
                } else {
                  // Save every attempt (not only the last) so a reload cannot wipe a finished kick.
                  if (competitiveRef.current && st.lastSubmittedAttempt !== st.attempt) {
                    st.lastSubmittedAttempt = st.attempt;
                    if (finalize) {
                      st.roundReported = true;
                      setRoundDone(true);
                    }
                    onRoundCompleteRef.current?.({
                      distanceM: st.roundBest,
                      attempts: [...st.attemptDistances],
                      energyDrinkUsed: Boolean(st.roundBestUsedEnergyDrink),
                      bonusGoGranted: Boolean(st.bonusGoGranted),
                      highlights: submittedHighlights,
                      finalize,
                    });
                  }
                  if (st.attempt < maxAttempts) {
                    st.message = ticketInfo?.reward === 'bonus_go'
                      ? `BONUS GO UNLOCKED (${kickFlashMph} mph)! Tap for attempt ${st.attempt + 1}/${maxAttempts}`
                      : (competitiveRef.current
                        ? `Attempt ${st.attempt} · ${formatDistance(dist)}. Saving… Tap for attempt ${st.attempt + 1}/${maxAttempts}`
                        : `Attempt ${st.attempt} · ${formatDistance(dist)}. Tap for attempt ${st.attempt + 1}/${maxAttempts}`);
                  } else if (competitiveRef.current) {
                    st.message = `Round locked · best ${formatDistance(st.roundBest)}. Saving score…`;
                  } else {
                    st.message = dist < 0
                      ? `Round over · best ${formatDistance(st.roundBest)}. (Yes, negative is allowed.) Tap for a new round`
                      : `Round over · best ${formatDistance(st.roundBest)}. Tap for a new round`;
                  }
                }
                syncHud(st);
              }
            }
          }
        }

        st.camX = box.x - W * 0.35;
        const rawDxF = st.camX - (st._prevCamX ?? st.camX);
        st._prevCamX = st.camX;
        const dirF = rawDxF < 0 ? -1 : 1;
        const maxStepF = 20 * frac;
        const smoothF = maxStepF > 0 ? maxStepF * (1 - Math.exp(-Math.abs(rawDxF) / Math.max(0.001, maxStepF))) : 0;
        st.sceneryX = (st.sceneryX || 0) + dirF * smoothF;
        if (Math.floor(st.frame / 6) !== Math.floor((st.frame - frac) / 6)) syncHud(st);

    };
    const step = (ts) => {
      const st = stateRef.current;
      const tun = tuningRef.current || DEFAULT_TUNING;
      const bar = BAR_SPEED[modeRef.current] || BAR_SPEED.careful;
      const gfx = gfxRef.current;
      syncCanvasSize();
      if (!st) {
        raf = requestAnimationFrame(step);
        return;
      }
      const rawDt = lastTs ? (ts - lastTs) / 1000 : TOOLBOX_SIM_DT;
      lastTs = ts;
      // Cap so a backgrounded tab doesn't spiral when it returns
      const dt = Math.min(0.05, Math.max(0, rawDt));

      // Power / angle meters are already wall-clock (Hz-independent).
      if (st.phase === PHASE.POWER) {
        st.powerT += bar.power * dt;
        st.power = meterValue(st.powerT);
      } else if (st.phase === PHASE.ANGLE) {
        st.angleT += bar.angle * dt;
        st.angleDeg = 15 + meterValue(st.angleT) * 60;
      }

      // True Peggle-style pre-impact & near-miss constant-crawl slow motion.
      st.peggleCooldown = Math.max(0, (st.peggleCooldown || 0) - dt * 60);
      let peggleActive = false;
      let dramaticEnv = 0;
      let trailScale = 1;
      let simSteps = 0;

      if (st.phase === PHASE.FLIGHT && st.peggleFx && !st.dickCatch && !st.chelleReact) {
        peggleActive = true;
        const fxRes = stepPeggleFx(st.peggleFx, st.box, dt);
        dramaticEnv = fxRes.zoomEnv;
        trailScale = fxRes.effScale;
        if (fxRes.nearMiss) {
          playPeggleSfx('miss', sfxMutedRef.current);
          popupFnRef.current?.({
            label: 'SO CLOSE!',
            sub: 'Missed by inches!',
            gold: false,
            color: '#bae6fd',
            glow: '#38bdf8',
          }, 950);
        } else if (fxRes.endedApproach) {
          playPeggleSfx('stop');
        }
        const stepFrac = (dt * 60) * fxRes.effScale;
        if (stepFrac > 0) {
          st._renderPrev = captureToolboxRenderPose(st);
          advanceFlightStep(st, tun, gfx, Math.min(1, stepFrac), { ignoreHazards: true });
          vfxAccum += stepFrac;
          while (vfxAccum >= 1) {
            gfx?.tickVfx();
            vfxAccum -= 1;
          }
        }
        if (st.kickFlash > 0 && fxRes.effScale > 0) st.kickFlash = Math.max(0, st.kickFlash - stepFrac);
        if (st.camFlash > 0) st.camFlash = Math.max(0, st.camFlash - Math.max(0.25, stepFrac));
        st.zoom = 1;
        simAccum = 0;
        if (fxRes.done) {
          st.peggleFx = null;
          playPeggleSfx('stop');
          st.peggleCooldown = 18;
          dramaticEnv = 0;
          trailScale = 1;
        }
      } else {
        // Fixed-timestep gameplay @ 60 Hz; display still paints every monitor refresh.
        simAccum += dt;
        while (simAccum >= TOOLBOX_SIM_DT && simSteps < TOOLBOX_MAX_SIM_STEPS) {
          st._renderPrev = captureToolboxRenderPose(st);
          simAccum -= TOOLBOX_SIM_DT;
          simSteps += 1;
          if (st.phase !== PHASE.FLIGHT || st.dickCatch || st.chelleReact) {
            st.frame += 1;
          }
          gfx?.tickVfx();

        if (st.phase === PHASE.RUNUP) {
        st.runup += 1;
        const t = Math.min(1, st.runup / RUNUP_FRAMES);
        const eased = t * t;
        st.mechX = MECH_START_X + (MECH_KICK_X - MECH_START_X) * eased;
        if (st.runup === KICK_FRAME) st.kickFlash = 10;
        if (st.runup >= LAUNCH_FRAME) {
          const rad = (st.angleDeg * Math.PI) / 180;
          const speedFactor = (st.caughtCheating || st.punished) ? CAUGHT_CHEAT_SPEED_FACTOR : 1;
          let speed = launchSpeedForPower(st.power, tun);
          if (st.perfectLaunch) {
            speed *= PERFECT_LAUNCH_BOOST;
            st.kickBadges?.add('perfectLaunch');
            popupFnRef.current?.(perfectLaunchGrade(), 1700);
          }
          if (st.superRageArmed) {
            speed *= SUPER_RAGE_BOOST;
            st.superRageArmed = false;
            st.superRageUsed = true;
            popupFnRef.current?.(superRageGrade(), 1800);
            if (typeof rageUiRef.current?.onConsumed === 'function') {
              rageUiRef.current.onConsumed();
            }
          }
          if (st.doubleSpeedArmed) {
            speed *= DOUBLE_SPEED_BOOST;
            st.doubleSpeedArmed = false;
            st.doubleSpeedUsed = true;
            st.kickBadges?.add('doubleSpeed');
            popupFnRef.current?.(doubleSpeedGrade(), 1800);
            if (typeof doubleSpeedUiRef.current?.onConsumed === 'function') {
              doubleSpeedUiRef.current.onConsumed();
            }
          }
          const fortuneMult = Number(st.fortuneMult) || 1;
          if (fortuneMult !== 1) {
            speed *= fortuneMult;
            if (fortuneMult === FORTUNE_SNAKE_MULT) st.kickBadges?.add('snakeEyes');
          }
          speed *= speedFactor;
          st.launchSpeed = speed;
          st.launchAngleDeg = st.angleDeg;
          st.box.x = BOX_REST_X;
          st.box.y = GROUND_Y - 12;
          st.box.vx = Math.cos(rad) * speed;
          st.box.vy = -Math.sin(rad) * speed;
          st.box.spin = 0.2 + st.power * 0.3;
          st.box.onGround = false;
          st.dickCatch = null;
          st.returningFromBoot = false;
          st.chelleReact = null;
          if (st.punished) spawnPunishmentCoachSwarm(st);
          if (st.qtePractice) {
            spawnQtePracticeDicks(st);
            st.message = christmasRef.current
              ? 'QTE PRACTICE — land on Santa Dick, then TAP NOW!'
              : halloweenRef.current
                ? 'QTE PRACTICE — land on Count Dickula, then TAP NOW!'
                : 'QTE PRACTICE — land on Little Dick, then TAP NOW!';
          }
          st.phase = PHASE.FLIGHT;
          if (!st.qtePractice) {
            st.message = st.punished
              ? (christmasRef.current
                ? 'Punishment — Holiday coaches everywhere!'
                : halloweenRef.current
                  ? 'Punishment — ghost coaches everywhere!'
                  : 'Punishment — coaches everywhere!')
              : st.caughtCheating
                ? 'Caught cheating — toolbox is sluggish…'
                : st.perfectLaunch
                  ? (christmasRef.current
                    ? 'Perfect launch!!! Fly, festive present, fly…'
                    : halloweenRef.current
                      ? 'Perfect launch!!! Fly, cursed pumpkin, fly…'
                      : 'Perfect launch!!! Fly, toolbox, fly…')
                  : (christmasRef.current
                    ? 'Fly, festive present, fly…'
                    : halloweenRef.current
                      ? 'Fly, cursed pumpkin, fly…'
                      : 'Fly, toolbox, fly…');
          }
          gfx?.play('kick', { vol: 0.9 });
          if (christmasRef.current) {
            playChristmasSfx('launch', sfxMutedRef.current);
          } else if (halloweenRef.current) {
            playHalloweenSfx('launch', sfxMutedRef.current);
          }
          gfx?.burst(st.box.x, st.box.y, {
            count: 14,
            color: christmasRef.current ? '#facc15' : halloweenRef.current ? '#f97316' : '#fbbf24',
            speed: 4.5,
            life: 22,
          });
          gfx?.dust(st.box.x, GROUND_Y, 1);
          gfx?.addShake(st.perfectLaunch ? 9 : 5);
          syncHud(st);
        }
      } else if (st.phase === PHASE.FLIGHT && st.dickCatch) {
        const box = st.box;
        const catchSt = st.dickCatch;
        const qteOn = dickQteEnabled(st);
        const returnRescue = Boolean(catchSt.returnRescue);
        catchSt.frame += 1;
        const f = catchSt.frame;
        // Hold toolbox while he catches / winds up / boots
        box.vx = 0;
        box.vy = 0;
        box.onGround = false;
        box.x = catchSt.x + (catchSt.facing < 0 ? -8 : 8);
        box.y = GROUND_Y - (f < 14 ? 28 : 18);
        box.rot = f < 14 ? -0.4 : 0.15;
        box.spin = 0;

        if (f === 1) {
          if (christmasRef.current) {
            playChristmasSfx('santa', sfxMutedRef.current);
          } else if (halloweenRef.current) {
            playHalloweenSfx('vampire', sfxMutedRef.current);
          }
          if (returnRescue) {
            catchSt.facing = 1;
            catchSt.qteResolved = true;
            catchSt.qteSuccess = true;
            st.message = christmasRef.current
              ? 'Santa Dick grabs it again — sending you FORWARD!'
              : halloweenRef.current
                ? 'Count Dickula grabs it again — sending you FORWARD!'
                : 'Little Dick grabs it again — sending you FORWARD!';
            popupFnRef.current?.(dickReturnRescueGrade(), 1800);
          } else {
            st.message = qteOn
              ? (christmasRef.current
                ? 'Santa Dick caught the present — get ready to TAP!'
                : halloweenRef.current
                  ? 'Count Dickula caught the pumpkin — get ready to TAP!'
                  : 'Little Dick caught the toolbox — get ready to TAP!')
              : (christmasRef.current
                ? 'Santa Dick caught the present!'
                : halloweenRef.current
                  ? 'Count Dickula caught the pumpkin!'
                  : 'Little Dick caught the toolbox!');
            // Short popup so it doesn’t cover the whole QTE window
            popupFnRef.current?.(littleDickRebootGrade(halloweenRef.current, christmasRef.current), qteOn ? 900 : 2000);
            if (qteOn) setQteFlash('ready');
          }
          syncHud(st);
        }
        if (qteOn && !returnRescue && !catchSt.qteResolved) {
          if (f === DICK_QTE_OPEN) {
            setQteFlash('go');
            setQteProgress(1);
            st.message = 'TAP NOW — Space / tap the screen!';
            gfx?.play('qte');
            syncHud(st);
          } else if (f > DICK_QTE_OPEN && f <= DICK_QTE_CLOSE) {
            setQteProgress(clamp(1 - (f - DICK_QTE_OPEN) / Math.max(1, DICK_QTE_CLOSE - DICK_QTE_OPEN), 0, 1));
          }
          if (f === DICK_QTE_CLOSE + 1) {
            catchSt.qteResolved = true;
            catchSt.qteSuccess = false;
            setQteFlash(null);
            setQteProgress(0);
            gfx?.play('qteFail');
            st.message = 'Missed the QTE — here comes the boot-back…';
            syncHud(st);
          }
        }
        if (f === DICK_QTE_TURN) {
          if (returnRescue || (qteOn && catchSt.qteSuccess)) {
            catchSt.facing = 1;
            st.message = returnRescue
              ? 'He winds up… and boots you back downrange!'
              : 'He winds up… but you wriggle free!';
          } else {
            catchSt.facing = -1; // betrayal — turns and boots BACK toward the start
            st.message = 'Oh no — he boots it BACK toward the start!';
          }
          syncHud(st);
        }
        if (f === DICK_QTE_FLASH) {
          st.kickFlash = 10;
        }
        if (f >= DICK_QTE_BOOT) {
          const rad = ((st.launchAngleDeg || 45) * Math.PI) / 180;
          const speedFactor = (st.caughtCheating || st.punished) ? CAUGHT_CHEAT_SPEED_FACTOR : 1;
          const speed = (st.launchSpeed || launchSpeedForPower(st.power, tun)) * speedFactor;
          setQteFlash(null);
          if (returnRescue || (qteOn && catchSt.qteSuccess)) {
            box.x = catchSt.x + 14;
            box.y = GROUND_Y - 18;
            applyDickQteBoost(box, speedFactor);
            st.kickFlash = 12;
            st.dickCatch = null;
            st.returningFromBoot = false;
            st.hitIds = new Set();
            if (!returnRescue) st.kickBadges?.add('dodgedDick');
            gfx?.play(returnRescue ? 'boost' : 'boost', { vol: 0.95 });
            gfx?.burst(box.x, box.y, { count: 18, color: '#f59e0b', speed: 5.5, life: 26 });
            gfx?.addShake(8);
            st.peggleFx = createPegglePostHitFx({
              x: box.x,
              y: box.y,
              peakZoom: PEGGLE_TARGET_SPECS.littleDick.peakZoom,
              color: PEGGLE_TARGET_SPECS.littleDick.color,
            });
            playPeggleSfx('hit', sfxMutedRef.current);
            st.message = returnRescue
              ? (christmasRef.current
                ? 'COMEBACK! Santa Dick boots you forward!'
                : halloweenRef.current
                  ? 'COMEBACK! Count Dickula boots you forward!'
                  : 'COMEBACK! Little Dick boots you forward!')
              : (christmasRef.current
                ? 'QTE! Santa Dick whiffs — present rockets onward!'
                : halloweenRef.current
                  ? 'QTE! Count Dickula whiffs — pumpkin rockets onward!'
                  : 'QTE! Little Dick whiffs — toolbox rockets onward!');
            if (!returnRescue) popupFnRef.current?.(dickQteSuccessGrade(halloweenRef.current, christmasRef.current), 1800);
            syncHud(st);
          } else {
            box.x = catchSt.x - 12;
            box.y = GROUND_Y - 14;
            // Same launch force, opposite direction (back toward kick-off)
            box.vx = -Math.cos(rad) * speed;
            box.vy = -Math.sin(rad) * speed;
            box.spin = -(0.2 + (st.power || 0.5) * 0.3);
            box.onGround = false;
            st.dickCatch = null;
            st.returningFromBoot = true;
            st.hitIds = new Set(); // re-collide with obstacles on the way back
            ensureReturnPathProps(st, box.x);
            seedReturnRescueProps(st, box.x);
            gfx?.play('metalHeavy', { vol: 0.85 });
            gfx?.addShake(10);
            st.message = christmasRef.current
              ? 'Santa Dick sent it BACK — catch him again to rebound!'
              : halloweenRef.current
                ? 'Count Dickula sent it BACK — catch him again to rebound!'
                : 'Little Dick sent it BACK — catch him again to rebound!';
            syncHud(st);
          }
        }
        st.distance = (box.x - BOX_REST_X) / PX_PER_METRE;
        st.camX = box.x - W * 0.35;
        if (st.frame % 6 === 0) syncHud(st);
      } else if (st.phase === PHASE.FLIGHT && st.chelleReact) {
        const box = st.box;
        const react = st.chelleReact;
        react.frame += 1;
        const f = react.frame;
        // Hold on her lap / in front while she stands startled, then yeets
        box.vx = 0;
        box.vy = 0;
        box.onGround = false;
        box.x = react.x + (f < 18 ? 6 : 18);
        box.y = GROUND_Y - (f < 18 ? 22 : 36);
        box.rot = f < 18 ? -0.25 : 0.55;
        box.spin = 0;

        if (f === 1) {
          st.message = christmasRef.current
            ? "Elf Chelle: I'm wrapping gifts!"
            : halloweenRef.current
              ? "Witch Chelle: I'm casting a hex!"
              : "Chelle: I'm trying to read!";
          popupFnRef.current?.(chelleStartledGrade(halloweenRef.current, christmasRef.current), 1800);
          syncHud(st);
        }
        if (f === 18) {
          if (christmasRef.current) {
            playChristmasSfx('elf', sfxMutedRef.current);
          } else if (halloweenRef.current) {
            playHalloweenSfx('witch', sfxMutedRef.current);
          }
          st.message = christmasRef.current
            ? 'Elf Chelle jingles and sleigh-launches the present!'
            : halloweenRef.current
              ? 'Witch Chelle cackles and hex-launches the pumpkin!'
              : 'Chelle recovers and launches the toolbox!';
          popupFnRef.current?.(chelleBoostGrade(halloweenRef.current, christmasRef.current), 2200);
          syncHud(st);
        }
        if (f === 28) {
          st.kickFlash = 12;
        }
        if (f >= 34) {
          const speedFactor = (st.caughtCheating || st.punished) ? CAUGHT_CHEAT_SPEED_FACTOR : 1;
          applyChelleBoost(box, speedFactor);
          box.x = react.x + 24;
          box.y = GROUND_Y - 40;
          st.chelleReact = null;
          st.returningFromBoot = false;
          gfx?.play('chelle', { vol: 0.9 });
          gfx?.burst(box.x, box.y, { count: 28, color: '#c4b5fd', speed: 7, life: 30 });
          gfx?.addShake(12);
          st.peggleFx = createPegglePostHitFx({
            x: box.x,
            y: box.y,
            peakZoom: PEGGLE_TARGET_SPECS.chelle.peakZoom,
            color: PEGGLE_TARGET_SPECS.chelle.color,
          });
          playPeggleSfx('hit', sfxMutedRef.current);
          st.message = st.caughtCheating
            ? 'CHELLE! (but you’re sluggish…)'
            : (christmasRef.current
              ? 'ELF CHELLE! 3× Sleigh-Macan!'
              : halloweenRef.current
                ? 'WITCH CHELLE! 3× Bat-Macan!'
                : 'CHELLE! 3× Julies Car!');
          syncHud(st);
        }
        st.distance = (box.x - BOX_REST_X) / PX_PER_METRE;
        st.camX = box.x - W * 0.35;
        if (st.frame % 6 === 0) syncHud(st);
      } else if (st.phase === PHASE.FLIGHT) {
        const fc = st.yardForecast || null;
        const speedPxNow = Math.hypot(st.box.vx || 0, st.box.vy || 0);
        const match = findIncomingPeggleTarget({
          box: st.box,
          items: st.items,
          hitIds: st.hitIds,
          dramatizedIds: st.dramatizedIds,
          groundY: GROUND_Y,
          gravity: Number(fc?.gravityOverride) || tun.gravity,
          airDrag: tun.airDrag,
          cooldownActive: (st.peggleCooldown || 0) > 0,
        });
        if (match) {
          if (match.distNow > PEGGLE_APPROACH_TRIGGER_DIST && speedPxNow > 1) {
            const preFrac = clamp((match.distNow - PEGGLE_APPROACH_TRIGGER_DIST) / speedPxNow, 0, 1);
            if (preFrac > 0.001) {
              advanceFlightStep(st, tun, gfx, preFrac, { ignoreHazards: true });
            }
          }
          if (st.phase === PHASE.FLIGHT && !st.dickCatch && !st.chelleReact && !st.peggleFx) {
            const distAfterPre = Math.hypot(
              (st.box.x || 0) - match.targetX,
              (st.box.y || 0) - match.targetY,
            );
            st.peggleFx = createPeggleApproachFx({ ...match, distNow: distAfterPre });
            st.dramatizedIds?.add(match.id);
            playPeggleSfx('approach', sfxMutedRef.current);
          }
          simAccum = 0;
        } else {
          advanceFlightStep(st, tun, gfx, 1);
          if (st.peggleFx) simAccum = 0;
        }
      } else if (st.phase === PHASE.LANDED && st.punishRevenge && st.punishRevenge.stage !== 'done') {
        const pr = st.punishRevenge;
        const box = st.box;
        pr.frame += 1;

        if (pr.stage === 'wait') {
          if (pr.frame >= PUNISH_HAHA_WAIT_FRAMES) {
            setHaHaFlash(false);
            pr.stage = 'walk';
            pr.frame = 0;
            pr.x = box.x + 440;
            pr.facing = -1;
            st.message = 'Little Dick walks in from the right…';
            syncHud(st);
          }
        } else if (pr.stage === 'walk') {
          pr.x -= 5.2;
          st.camX += ((pr.x - W * 0.55) - st.camX) * 0.08;
          if (pr.x <= box.x + 18) {
            pr.stage = 'grab';
            pr.frame = 0;
            pr.x = box.x + 10;
            st.message = 'Little Dick picks up the toolbox…';
            popupFnRef.current?.(littleDickRebootGrade(), 1800);
            syncHud(st);
          }
        } else if (pr.stage === 'grab') {
          box.vx = 0;
          box.vy = 0;
          box.onGround = false;
          box.x = pr.x - 8;
          box.y = GROUND_Y - (pr.frame < 18 ? 28 : 18);
          box.rot = pr.frame < 18 ? -0.35 : 0.2;
          box.spin = 0;
          if (pr.frame === 22) {
            pr.facing = -1;
            st.message = 'Little Dick winds up — MACH 2!';
            syncHud(st);
          }
          if (pr.frame === 34) st.kickFlash = 14;
          if (pr.frame >= 40) {
            const rad = (38 * Math.PI) / 180;
            const speed = MACH2_SPEED_PX;
            box.x = pr.x - 14;
            box.y = GROUND_Y - 16;
            box.vx = -Math.cos(rad) * speed;
            box.vy = -Math.sin(rad) * speed;
            box.spin = -0.85;
            box.onGround = false;
            st.hitIds = new Set();
            ensureReturnPathProps(st, box.x);
            seedReturnRescueProps(st, box.x);
            st.returningFromBoot = true;
            pr.stage = 'flight';
            pr.afterBoot = true;
            pr.shout = true;
            pr.shoutFrame = 0;
            st.phase = PHASE.FLIGHT;
            st.message = 'Little Dick: “Have that you dirty cheat!”';
            popupFnRef.current?.(littleDickMach2Grade(), 2800);
            syncHud(st);
          }
        }
      }

      // Keep the scream bubble alive a beat after the Mach 2 boot.
      if (st.punishRevenge?.shout && st.punishRevenge.stage === 'flight') {
        st.punishRevenge.shoutFrame = (st.punishRevenge.shoutFrame || 0) + 1;
        if (st.punishRevenge.shoutFrame > 90) st.punishRevenge.shout = false;
      }

      if (st.kickFlash > 0) st.kickFlash -= 1;
      if (st.camFlash > 0) st.camFlash -= 1;

      // Keep normal flight at crisp 1.0× zoom (zoom-in happens only during Peggle approach/hit).
      st.zoom = 1;

      if (st.phase !== PHASE.FLIGHT || st.dickCatch || st.chelleReact) {
        const rawCamDx = st.camX - (st._prevCamX ?? st.camX);
        st._prevCamX = st.camX;
        const camDir = rawCamDx < 0 ? -1 : 1;
        const smoothSceneryStep = 20 * (1 - Math.exp(-Math.abs(rawCamDx) / 20));
        st.sceneryX = (st.sceneryX || 0) + camDir * smoothSceneryStep;
      }
      } // end fixed-timestep while
      if (simSteps >= TOOLBOX_MAX_SIM_STEPS) simAccum = 0;
      } // end else (normal sim)

      // Interpolate between sim ticks so high-Hz monitors stay butter-smooth
      // while gameplay speed stays locked at 60 Hz.
      if (!st._renderPrev) st._renderPrev = captureToolboxRenderPose(st);
      const poseNow = captureToolboxRenderPose(st);
      const renderAlpha = (peggleActive || simSteps >= TOOLBOX_MAX_SIM_STEPS)
        ? 1
        : (simAccum / TOOLBOX_SIM_DT);
      const pose = lerpToolboxRenderPose(st._renderPrev, poseNow, renderAlpha);
      const zoom = pose.zoom || 1;
      const cam = pose.camX;
      const sceneryCam = pose.sceneryX;
      const boxDrawX = pose.boxX;
      const boxDrawY = pose.boxY;
      const boxDrawRot = pose.boxRot;
      const mechDrawX = pose.mechX;
      // Sub-frame for decorative animation (wings, sock flap) on high-Hz displays
      const animFrame = st.frame + (Number.isFinite(renderAlpha) ? renderAlpha : 0);
      const isChristmas = Boolean(christmasRef.current);
      const isHalloween = !isChristmas && Boolean(halloweenRef.current);
      const weatherMode = st.v2 && st.windProfile?.mode === 'storm'
        ? 'storm'
        : (st.v2 && st.windProfile?.mode === 'steady' ? 'steady' : 'calm');
      const wetWorld = weatherMode === 'storm';
      const biomeDrawn = (!isChristmas && !isHalloween)
        ? drawBiomeWorldBackground(ctx, {
          W,
          H,
          groundY: GROUND_Y,
          camX: sceneryCam,
          distanceKm: Math.max(0, (st.distance || 0) / 1000),
          frame: animFrame,
          gfx,
        })
        : null;
      if (isChristmas) {
        drawChristmasWorldBackground(ctx, {
          W,
          H,
          groundY: GROUND_Y,
          camX: sceneryCam,
          wet: wetWorld,
          frame: animFrame,
        });
      } else if (isHalloween) {
        drawHalloweenWorldBackground(ctx, {
          W,
          H,
          groundY: GROUND_Y,
          camX: sceneryCam,
          wet: wetWorld,
          frame: animFrame,
        });
      } else if (!biomeDrawn) {
        drawSky(ctx, sceneryCam, weatherMode);
        drawGround(ctx, sceneryCam, weatherMode);
      }

      const mph = speedMphFromBox(st.box);
      gfx?.setSpeedLines(st.phase === PHASE.FLIGHT ? clamp((mph - 80) / 220, 0, 1) : 0);
      const shake = gfx?.getShake?.() || { x: 0, y: 0 };

      const thump = Math.max(0, st.landThump || 0);
      if (thump > 0) {
        st.landThump = thump - 1;
        const mag = Math.min(7, thump * 0.55);
        ctx.save();
        ctx.translate(
          (Math.random() - 0.5) * mag * 2 + shake.x,
          mag * 0.85 + (Math.random() - 0.5) * mag + shake.y,
        );
      } else if (shake.x || shake.y) {
        ctx.save();
        ctx.translate(shake.x, shake.y);
      }

      const pivotX = W * 0.35;
      const fxZoom = st.peggleFx ? (1 + (st.peggleFx.peakZoom - 1) * dramaticEnv) : 1;
      const renderZoom = zoom * fxZoom;
      const boxSx = boxDrawX - cam;
      const targetSx = (st.peggleFx && st.peggleFx.stage === 'approach')
        ? clamp(st.peggleFx.targetX - cam, 90, W - 90)
        : boxSx;
      const focusX = st.peggleFx
        ? pivotX + (boxSx + (targetSx - boxSx) * 0.45 - pivotX) * dramaticEnv
        : pivotX;
      const boxSy = clamp(boxDrawY, 100, GROUND_Y - 12);
      const targetSy = (st.peggleFx && st.peggleFx.stage === 'approach')
        ? clamp(st.peggleFx.targetY, 100, GROUND_Y - 12)
        : boxSy;
      const focusY = st.peggleFx
        ? GROUND_Y + (boxSy + (targetSy - boxSy) * 0.4 - GROUND_Y) * dramaticEnv
        : GROUND_Y;
      const visMinSx = focusX + (-200 - focusX) / renderZoom;
      const visMaxSx = focusX + (W + 200 - focusX) / renderZoom;

      ctx.save();
      ctx.translate(focusX, focusY);
      ctx.scale(renderZoom, renderZoom);
      ctx.translate(-focusX, -focusY);

      ctx.fillStyle = isChristmas
        ? 'rgba(15, 23, 42, 0.55)'
        : isHalloween
          ? 'rgba(233,213,255,0.55)'
          : 'rgba(0,0,0,0.25)';
      ctx.font = '11px ui-monospace, monospace';
      const markEvery = 50;
      const minMark = Math.floor((visMinSx + cam - BOX_REST_X) / PX_PER_METRE / markEvery) * markEvery - markEvery;
      const maxMark = Math.ceil((visMaxSx + cam - BOX_REST_X) / PX_PER_METRE / markEvery) * markEvery + markEvery;
      for (let m = minMark; m <= maxMark; m += markEvery) {
        const sx = BOX_REST_X + m * PX_PER_METRE - cam;
        if (sx < visMinSx || sx > visMaxSx) continue;
        ctx.fillStyle = m < 0
          ? 'rgba(248,113,113,0.55)'
          : (isChristmas
            ? 'rgba(15, 23, 42, 0.55)'
            : isHalloween
              ? 'rgba(233,213,255,0.55)'
              : 'rgba(0,0,0,0.25)');
        ctx.fillRect(sx, GROUND_Y, 2, 8);
        ctx.fillText(`${m}m`, sx + 4, GROUND_Y + 18);
      }

      for (let i = 0; i < st.items.length; i += 1) {
        const it = st.items[i];
        const sx = it.x - cam;
        if (sx < visMinSx || sx > visMaxSx) continue;
        if (it.type === 'coach') {
          if (isChristmas) drawChristmasCoach(ctx, sx, GROUND_Y, it.w, it.h, animFrame);
          else if (isHalloween) drawHalloweenCoach(ctx, sx, GROUND_Y, it.w, it.h, animFrame);
          else drawCoach(ctx, sx, GROUND_Y, it.w, it.h, gfx?.img('coachCustom'));
        }
        else if (it.type === 'sack') {
          if (isChristmas) drawChristmasSack(ctx, sx, GROUND_Y, it.r);
          else if (isHalloween) drawHalloweenSack(ctx, sx, GROUND_Y, it.r, animFrame);
          else drawSack(ctx, sx, GROUND_Y, it.r, gfx?.img('sackCustom'));
        }
        else if (it.type === 'cone') {
          if (isChristmas) drawChristmasCone(ctx, sx, GROUND_Y);
          else if (isHalloween) drawHalloweenCone(ctx, sx, GROUND_Y);
          else drawCone(ctx, sx, GROUND_Y, gfx?.img('coneCustom'));
        }
        else if (it.type === 'drum') {
          if (isChristmas) drawChristmasDrum(ctx, sx, GROUND_Y, Boolean(it.spilled), animFrame);
          else if (isHalloween) drawHalloweenDrum(ctx, sx, GROUND_Y, Boolean(it.spilled), animFrame);
          else drawDrum(ctx, sx, GROUND_Y, Boolean(it.spilled), gfx?.img('drumCustom'), gfx?.img('oilPuddleCustom'));
        }
        else if (it.type === 'oilSpill') {
          if (isChristmas) drawChristmasOilSpill(ctx, sx, GROUND_Y, animFrame);
          else if (isHalloween) drawHalloweenOilSpill(ctx, sx, GROUND_Y, animFrame);
          else drawOilSpill(ctx, sx, GROUND_Y, animFrame, gfx?.img('oilPuddleCustom'));
        }
        else if (it.type === 'smoker') {
          const bob = Math.sin(animFrame * 0.12) * 1.5;
          if (!gfx?.drawCharSprite(ctx, 'smokerIdle', sx, GROUND_Y, { scale: 1.05, bob })) {
            drawSmoker(ctx, sx, GROUND_Y, animFrame);
          } else if (!isHalloween && !isChristmas) {
            // Keep the cigarette smoke puff from the procedural drawer
            ctx.save();
            ctx.globalAlpha = 0.55;
            ctx.fillStyle = 'rgba(200,200,200,0.5)';
            const puff = (animFrame * 0.08) % 1;
            ctx.beginPath();
            ctx.ellipse(sx + 10, GROUND_Y - 58 - puff * 18, 6 + puff * 4, 5 + puff * 3, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
          if (isChristmas) {
            drawChristmasSmokerOverlay(ctx, sx, GROUND_Y, animFrame);
          } else if (isHalloween) {
            drawHalloweenSmokerOverlay(ctx, sx, GROUND_Y, animFrame);
          }
        }
        else if (it.type === 'macan') {
          if (isChristmas) drawChristmasMacan(ctx, sx, GROUND_Y, animFrame);
          else if (isHalloween) drawHalloweenMacan(ctx, sx, GROUND_Y, animFrame);
          else drawMacan(ctx, sx, GROUND_Y, animFrame, gfx?.img('macanCustom'));
        }
        else if (it.type === 'chelle') {
          const reacting = st.chelleReact && st.chelleReact.x === it.x;
          let poseChelle = 'reading';
          let spr = 'chelleRead';
          if (reacting) {
            poseChelle = st.chelleReact.frame < 18 ? 'startled' : 'launch';
            spr = st.chelleReact.frame < 18 ? 'chelleIdle' : 'chelleLaunch';
          }
          if (!gfx?.drawCharSprite(ctx, spr, sx, GROUND_Y, { scale: 1.05 })) {
            drawChelle(ctx, sx, GROUND_Y, animFrame, poseChelle);
          }
          if (isChristmas) {
            drawChristmasChelleOverlay(ctx, sx, GROUND_Y, animFrame, Boolean(reacting), st.chelleReact?.frame || 0);
          } else if (isHalloween) {
            drawHalloweenChelleOverlay(ctx, sx, GROUND_Y, animFrame, Boolean(reacting), st.chelleReact?.frame || 0);
          } else if (reacting && st.chelleReact.frame < 22) {
            ctx.save();
            ctx.fillStyle = 'rgba(255,255,255,0.95)';
            ctx.strokeStyle = 'rgba(139,92,246,0.7)';
            ctx.lineWidth = 2;
            const bw = 132;
            const bh = 28;
            const bx = sx - bw / 2;
            const by = GROUND_Y - 118;
            ctx.beginPath();
            ctx.roundRect(bx, by, bw, bh, 8);
            ctx.fill();
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(sx - 6, by + bh);
            ctx.lineTo(sx, by + bh + 8);
            ctx.lineTo(sx + 6, by + bh);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = '#5b21b6';
            ctx.font = 'bold 11px Kenney Future Narrow, Kenney Future, system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText("I'm trying to read!", sx, by + bh / 2);
            ctx.restore();
          } else if (!reacting) {
            ctx.fillStyle = 'rgba(15, 23, 42, 0.75)';
            ctx.beginPath();
            ctx.roundRect(sx - 28, GROUND_Y - 92, 56, 16, 4);
            ctx.fill();
            ctx.fillStyle = '#ddd6fe';
            ctx.font = 'bold 10px Kenney Future Narrow, Kenney Future, system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('CHELLE', sx, GROUND_Y - 81);
          }
        }
        else if (it.type === 'littleDick') {
          const catching = st.dickCatch && st.dickCatch.x === it.x;
          const face = catching ? (st.dickCatch.facing || 1) : 1;
          const kicking = catching && st.dickCatch.frame >= DICK_QTE_FLASH && st.dickCatch.frame < DICK_QTE_BOOT + 8;
          const spr = kicking ? 'dickKick' : (catching ? 'dickHit' : 'dickIdle');
          const dickImg = kicking ? gfx?.img('dickKick') : gfx?.img('dickCustom');
          const drew = drawDickSprite(ctx, dickImg, sx, GROUND_Y, animFrame, {
            flip: face < 0,
            kicking,
            catching: Boolean(catching),
            hasPoseSprite: Boolean(kicking && gfx?.img('dickKick')),
          }) || gfx?.drawCharSprite(ctx, spr, sx, GROUND_Y, {
            flip: face < 0,
            scale: 1.1,
          });
          if (!drew) {
            ctx.save();
            ctx.translate(sx, GROUND_Y);
            ctx.scale(face < 0 ? -1 : 1, 1);
            drawMechanic(ctx, 0, 0, st.frame, { kicking, running: false });
            ctx.restore();
          }
          if (isChristmas) {
            drawChristmasDickOverlay(ctx, sx, GROUND_Y, animFrame, { face, catching: Boolean(catching) });
          } else if (isHalloween) {
            drawHalloweenDickOverlay(ctx, sx, GROUND_Y, animFrame, { face, catching: Boolean(catching) });
          } else if (!catching) {
            ctx.fillStyle = 'rgba(15, 23, 42, 0.75)';
            ctx.beginPath();
            ctx.roundRect(sx - 40, GROUND_Y - 96, 80, 16, 4);
            ctx.fill();
            ctx.fillStyle = '#fdba74';
            ctx.font = 'bold 10px Kenney Future Narrow, Kenney Future, system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('LITTLE DICK', sx, GROUND_Y - 85);
          }
        }
        else if (it.type === 'bird' && !it.hit) {
          if (isChristmas) drawChristmasBird(ctx, sx, it.y ?? (GROUND_Y - 80), animFrame, it.dir || 1);
          else if (isHalloween) drawHalloweenBird(ctx, sx, it.y ?? (GROUND_Y - 80), animFrame, it.dir || 1);
          else drawBird(ctx, sx, it.y ?? (GROUND_Y - 80), animFrame, it.dir || 1, gfx?.img('birdCustom'));
        }
        else if (it.type === 'balloon') {
          if (isChristmas) {
            drawChristmasBalloon(ctx, sx, it.y ?? (GROUND_Y - 120), animFrame, {
              scale: it.scale,
              color: it.color,
              colorDark: it.colorDark,
              bobPhase: it.bobPhase,
              hit: Boolean(it.hit),
            });
          } else if (isHalloween) {
            drawHalloweenBalloon(ctx, sx, it.y ?? (GROUND_Y - 120), animFrame, {
              scale: it.scale,
              color: it.color,
              colorDark: it.colorDark,
              bobPhase: it.bobPhase,
              hit: Boolean(it.hit),
            });
          } else {
            drawHotAirBalloon(ctx, sx, it.y ?? (GROUND_Y - 120), animFrame, {
              scale: it.scale,
              color: it.color,
              colorDark: it.colorDark,
              bobPhase: it.bobPhase,
              hit: Boolean(it.hit),
            }, gfx?.img('balloonCustom'));
          }
        }
        else if (it.type === 'socket10mm' && !it.collected) {
          drawSocket10mm(ctx, sx, it.y ?? (GROUND_Y - 120), animFrame, gfx?.img('socket10mmCustom'));
        }
        else if (it.type === 'ramp') {
          drawMotRamp(ctx, sx, GROUND_Y, gfx?.img('rampCustom'));
        }
        else if (it.type === 'wash') {
          drawJetWash(ctx, sx, GROUND_Y, animFrame, gfx?.img('washCustom'));
        }
        else if (it.type === 'speedCam') {
          drawSpeedCam(ctx, sx, GROUND_Y, animFrame, Boolean(it.flashed), gfx?.img('speedCamCustom'));
        }
        else if (it.type === 'flightCoin' && !it.collected) {
          if (!isChristmas && !isHalloween && it.altIdx === 0) {
            ctx.save();
            ctx.strokeStyle = 'rgba(251,191,36,0.28)';
            ctx.setLineDash([4, 6]);
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(sx, FLIGHT_COIN_ALTITUDES[0]);
            ctx.lineTo(sx, FLIGHT_COIN_ALTITUDES[FLIGHT_COIN_ALTITUDES.length - 1]);
            ctx.stroke();
            ctx.restore();
          }
          if (isChristmas) drawChristmasFlightCoin(ctx, sx, GROUND_Y, animFrame);
          else if (isHalloween) drawHalloweenFlightCoin(ctx, sx, GROUND_Y, animFrame);
          else drawFlightCoin(ctx, sx, animFrame, it.y ?? (GROUND_Y - 52), gfx?.img('coinCustom'));
        }
        else if (it.type === 'recordFlag' && it.marker) {
          drawRecordFlag(ctx, sx, it.marker);
        }
      }

      const running = st.phase === PHASE.RUNUP && st.runup < KICK_FRAME;
      const kicking = st.phase === PHASE.RUNUP && st.runup >= KICK_FRAME;
      if (mechDrawX - cam > visMinSx && mechDrawX - cam < visMaxSx) {
        let mechSpr = 'mechIdle';
        if (kicking) mechSpr = 'mechKick';
        else if (running) mechSpr = (Math.floor(animFrame / 6) % 2 === 0) ? 'mechWalkA' : 'mechWalkB';
        const mechBob = running ? -Math.abs(Math.sin(animFrame * 0.42)) * 5 : 0;
        if (!gfx?.drawCharSprite(ctx, mechSpr, mechDrawX - cam, GROUND_Y, { scale: 1.1, bob: mechBob })) {
          drawMechanic(ctx, mechDrawX - cam, GROUND_Y, animFrame, { kicking, running });
        }
        if (isChristmas) {
          drawChristmasMechanicOverlay(ctx, mechDrawX - cam, GROUND_Y, animFrame, { kicking, running });
        } else if (isHalloween) {
          drawHalloweenMechanicOverlay(ctx, mechDrawX - cam, GROUND_Y, animFrame, { kicking, running });
        }
      }

      // Punishment revenge: Little Dick walks in / grabs / boots Mach 2
      if (
        st.punishRevenge
        && (
          st.punishRevenge.stage === 'walk'
          || st.punishRevenge.stage === 'grab'
          || (st.punishRevenge.stage === 'flight' && st.punishRevenge.shout)
        )
      ) {
        const pr = st.punishRevenge;
        const sx = pr.x - cam;
        if (sx > visMinSx && sx < visMaxSx) {
          const kickingRevenge = pr.stage === 'grab' && pr.frame >= 30 && pr.frame < 42;
          const runningRevenge = pr.stage === 'walk';
          const revengeImg = kickingRevenge
            ? gfx?.img('dickKick')
            : (runningRevenge ? gfx?.img('dickRun') : gfx?.img('dickCustom'));
          const drewRevenge = drawDickSprite(ctx, revengeImg, sx, GROUND_Y, animFrame, {
            flip: pr.facing < 0,
            kicking: kickingRevenge,
            catching: pr.stage === 'grab',
            running: runningRevenge,
            hasPoseSprite: Boolean(
              (kickingRevenge && gfx?.img('dickKick'))
              || (runningRevenge && gfx?.img('dickRun')),
            ),
          });
          if (!drewRevenge) {
            ctx.save();
            ctx.translate(sx, GROUND_Y);
            ctx.scale(pr.facing < 0 ? -1 : 1, 1);
            drawMechanic(ctx, 0, 0, st.frame, {
              kicking: kickingRevenge,
              running: runningRevenge,
            });
            ctx.restore();
          }
          if (isChristmas) {
            drawChristmasDickOverlay(ctx, sx, GROUND_Y, animFrame, {
              face: pr.facing,
              catching: true,
            });
          } else if (isHalloween) {
            drawHalloweenDickOverlay(ctx, sx, GROUND_Y, animFrame, {
              face: pr.facing,
              catching: true,
            });
          }

          const shouting = Boolean(pr.shout) || (pr.stage === 'grab' && pr.frame >= 34);
          if (shouting) {
            ctx.save();
            ctx.fillStyle = 'rgba(255,255,255,0.96)';
            ctx.strokeStyle = 'rgba(234,88,12,0.75)';
            ctx.lineWidth = 2;
            const lines = ['Have that you', 'dirty cheat!'];
            const bw = 168;
            const bh = 40;
            const bx = sx - bw / 2;
            const by = GROUND_Y - 128;
            ctx.beginPath();
            ctx.roundRect(bx, by, bw, bh, 8);
            ctx.fill();
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(sx - 6, by + bh);
            ctx.lineTo(sx, by + bh + 8);
            ctx.lineTo(sx + 6, by + bh);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = '#9a3412';
            ctx.font = 'bold 12px Kenney Future Narrow, Kenney Future, system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(lines[0], sx, by + 13);
            ctx.fillText(lines[1], sx, by + 28);
            ctx.restore();
          } else if (!isHalloween && !isChristmas) {
            ctx.fillStyle = 'rgba(15, 23, 42, 0.75)';
            ctx.beginPath();
            ctx.roundRect(sx - 40, GROUND_Y - 96, 80, 16, 4);
            ctx.fill();
            ctx.fillStyle = '#fdba74';
            ctx.font = 'bold 10px Kenney Future Narrow, Kenney Future, system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('LITTLE DICK', sx, GROUND_Y - 85);
          }
        }
      }

      const oiled = Boolean(st.box.oiled);
      const equippedSkin = (!isChristmas && !isHalloween)
        ? (cosmeticsRef.current?.equippedSkin || 'classic')
        : 'classic';
      const drawBoxSprite = (sx, sy, rot, flying) => {
        if (isChristmas) {
          drawChristmasToolbox(ctx, sx, sy, rot, flying, oiled, animFrame);
          return;
        }
        if (isHalloween) {
          drawHalloweenToolbox(ctx, sx, sy, rot, flying, oiled, animFrame);
          return;
        }
        drawCustomToolbox(ctx, sx, sy, rot, flying, oiled, equippedSkin, animFrame, (dx, dy, dr, df) => {
          if (gfx?.drawToolboxSprite(ctx, dx, dy, dr, df, oiled)) return;
          drawToolbox(ctx, dx, dy, dr, df, oiled);
        });
      };
      if (st.phase === PHASE.FLIGHT && !isChristmas && !isHalloween) {
        drawCosmeticTrail(ctx, trailParticlesRef.current, cam, trailScale);
      }
      if (st.phase === PHASE.FLIGHT) {
        gfx?.drawTrailGhosts(ctx, {
          x: boxDrawX,
          y: boxDrawY,
          vx: st.box.vx,
          vy: st.box.vy,
          rot: boxDrawRot,
          spin: st.box.spin,
        }, cam, (gx, gy, grot) => drawBoxSprite(gx, gy, grot, true));
      }
      if (st.phase === PHASE.READY || st.phase === PHASE.POWER || st.phase === PHASE.ANGLE) {
        drawBoxSprite(boxDrawX - cam, boxDrawY, -0.15, false);
      } else if (st.phase === PHASE.RUNUP && st.runup < LAUNCH_FRAME) {
        drawBoxSprite(BOX_REST_X - cam, GROUND_Y - 12, -0.2, false);
      } else {
        drawBoxSprite(boxDrawX - cam, boxDrawY, boxDrawRot, st.phase === PHASE.FLIGHT);
      }

      gfx?.drawParticles(ctx, cam);

      if (st.kickFlash > 0) {
        const flashX = st.punishRevenge && (st.punishRevenge.stage === 'grab' || st.punishRevenge.stage === 'flight')
          ? st.punishRevenge.x - 18 - cam
          : st.dickCatch
            ? st.dickCatch.x - 18 - cam
            : st.chelleReact
              ? st.chelleReact.x + 22 - cam
              : MECH_KICK_X + 18 - cam;
        ctx.fillStyle = `rgba(255,220,120,${st.kickFlash / 10})`;
        ctx.beginPath();
        ctx.arc(flashX, GROUND_Y - 16, 22, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();

      if (thump > 0 || shake.x || shake.y) {
        ctx.restore();
      }

      gfx?.drawSpeedLines(ctx, W, H, GROUND_Y, mph > 80 ? clamp((mph - 80) / 220, 0, 1) : 0);

      if (weatherMode === 'storm') {
        if (isChristmas) {
          drawChristmasStormWeather(ctx, W, H, GROUND_Y, animFrame, st.windNow || st.windProfile);
        } else if (isHalloween) {
          drawHalloweenStormWeather(ctx, W, H, GROUND_Y, animFrame, st.windNow || st.windProfile);
        } else {
          drawStormWeather(ctx, animFrame, st.windNow || st.windProfile);
        }
      }

      if (st.camFlash > 0) {
        ctx.fillStyle = `rgba(255,255,255,${Math.min(0.85, st.camFlash / 10)})`;
        ctx.fillRect(0, 0, W, H);
      }

      if (dramaticEnv > 0.01 && st.peggleFx) {
        drawPeggleOverlay(ctx, {
          W,
          H,
          focusX,
          focusY,
          zoomEnv: dramaticEnv,
          color: st.peggleFx.color,
          elapsed: st.peggleFx.elapsed,
          stage: st.peggleFx.stage,
        });
      }

      if (st.v2 && (st.phase === PHASE.READY || st.phase === PHASE.POWER || st.phase === PHASE.ANGLE)) {
        drawWindSock(ctx, st.windNow || sampleWind(st.windProfile, animFrame), animFrame);
      }

      if (st.phase === PHASE.FLIGHT || st.phase === PHASE.LANDED) {
        drawTopStatsBar(ctx, st);
        if (st.phase === PHASE.FLIGHT && (st.box.vx || 0) >= 0) {
          const chaseTargets = (st.recordChases || [])
            .filter((rc) => !st.passedRecordIds?.has(rc.id) && rc.distanceM > st.distance)
            .map((rc) => {
              if (rc.kind === 'pr_wr') {
                return {
                  kind: 'pr_wr',
                  distanceM: rc.distanceM,
                  label: 'CHASING · PR & WR',
                  accent: '#fbbf24',
                  glow: '#f59e0b',
                  border: 'rgba(251,191,36,0.78)',
                };
              }
              if (rc.kind === 'wr') {
                return {
                  kind: 'wr',
                  distanceM: rc.distanceM,
                  label: `CHASING · ${rc.label}`,
                  accent: '#f472b6',
                  glow: '#ec4899',
                  border: 'rgba(244,114,182,0.75)',
                };
              }
              return {
                kind: 'pr',
                distanceM: rc.distanceM,
                label: 'CHASING · YOUR PR',
                accent: '#c084fc',
                glow: '#a855f7',
                border: 'rgba(192,132,252,0.72)',
              };
            });
          const nextRival = (st.rivals || []).find(
            (r) => !st.passedRivalUids?.has(r.uid) && Number(r.distanceM) > st.distance,
          );
          if (nextRival) {
            const rawName = String(nextRival.fullName || 'Rival').split(' ')[0];
            const rivalDist = Number(nextRival.distanceM);
            const matchedWr = chaseTargets.find(
              (t) => (t.kind === 'wr' || t.kind === 'pr_wr') && Math.abs(t.distanceM - rivalDist) <= 1,
            );
            if (matchedWr) {
              matchedWr.label = `CHASING · ${nextRival.rank ? `#${nextRival.rank} ` : ''}${rawName} · WR`;
            } else {
              chaseTargets.push({
                kind: 'rival',
                distanceM: rivalDist,
                label: `CHASING · ${nextRival.rank ? `#${nextRival.rank} ` : ''}${rawName}`,
                accent: '#38bdf8',
                glow: '#0ea5e9',
                border: 'rgba(56,189,248,0.62)',
              });
            }
          }
          chaseTargets.sort((a, b) => a.distanceM - b.distanceM);
          if (chaseTargets.length > 0) drawChaseTickers(ctx, chaseTargets, st.distance, animFrame);
        }
        if (st.phase === PHASE.FLIGHT) {
          // Screen-space position of the toolbox after camera zoom (pivot at focusX, focusY).
          const screenBoxX = focusX + (boxDrawX - cam - focusX) * renderZoom;
          const screenBoxY = focusY + (boxDrawY - focusY) * renderZoom;
          if (screenBoxY < STAT_BAR_H + 18) {
            drawToolboxOffscreenArrow(ctx, screenBoxX, animFrame);
          }
        }
        if (st.v2) {
          drawWindSock(ctx, st.windNow || sampleWind(st.windProfile, animFrame), animFrame);
          drawComboHud(ctx, st.airCombo || 0, animFrame);
        }
        if (st.phase === PHASE.FLIGHT && dickQteEnabled(st) && st.dickCatch) {
          drawDickQtePrompt(ctx, st.dickCatch, animFrame);
        }
        if (st.phase === PHASE.LANDED) {
          const dist = Math.floor(st.distance);
          const parts = formatDistanceParts(dist);
          ctx.save();
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.font = '600 14px Kenney Future Narrow, Kenney Future, system-ui, sans-serif';
          ctx.fillStyle = parts.negative
            ? 'rgba(252,165,165,0.95)'
            : 'rgba(226,232,240,0.9)';
          ctx.fillText(
            parts.negative
              ? 'Back behind the start…'
              : (dist >= st.best ? 'New best!' : `Best ${formatDistance(st.best)}`),
            W * 0.5,
            STAT_BAR_H + 22,
          );
          ctx.restore();
        }
      }

      if (st.phase === PHASE.FLIGHT || st.phase === PHASE.LANDED) {
        drawHitTally(ctx, st, isHalloween, isChristmas);
      }
      if (biomeDrawn) {
        drawBiomeHudPill(ctx, biomeDrawn, W, H);
      }

      if (st.phase === PHASE.POWER || st.phase === PHASE.ANGLE) {
        const isPower = st.phase === PHASE.POWER;
        const label = isPower ? 'POWER — Space / tap to lock' : 'ANGLE — Space / tap (45° ideal)';
        const meterX = 24;
        const meterY = STAT_BAR_H + 12;
        const padX = 12;
        const meterH = 58;

        ctx.save();
        ctx.font = '700 12px Kenney Future Narrow, Kenney Future, system-ui, sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        const labelW = ctx.measureText(label).width;
        const meterW = Math.min(W - meterX * 2, Math.max(240, Math.ceil(labelW) + padX * 2 + 4));
        const barW = meterW - padX * 2;
        const barX = meterX + padX;
        const barY = meterY + 30;
        const barH = 14;

        ctx.fillStyle = 'rgba(11,18,32,0.82)';
        ctx.beginPath();
        ctx.roundRect(meterX, meterY, meterW, meterH, 10);
        ctx.fill();
        ctx.strokeStyle = 'rgba(148,163,184,0.28)';
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.fillStyle = '#cbd5e1';
        ctx.fillText(label, barX, meterY + 17, barW);

        // Bar track (clipped to rounded rect)
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(barX, barY, barW, barH, 5);
        ctx.fillStyle = '#1e293b';
        ctx.fill();
        ctx.clip();

        if (isPower) {
          const pw = clamp(st.power, 0, 1) * barW;
          const grad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
          grad.addColorStop(0, '#22c55e');
          grad.addColorStop(0.7, '#eab308');
          grad.addColorStop(1, '#ef4444');
          ctx.fillStyle = grad;
          ctx.fillRect(barX, barY, pw, barH);
        } else {
          ctx.fillStyle = 'rgba(34,197,94,0.35)';
          ctx.fillRect(barX + barW * 0.42, barY, barW * 0.16, barH);
          const t = clamp((st.angleDeg - 15) / 60, 0, 1);
          ctx.fillStyle = '#38bdf8';
          ctx.fillRect(barX, barY, t * barW, barH);
        }
        ctx.restore();
        ctx.restore();
      }

      if (st.phase === PHASE.ANGLE) {
        const rad = (st.angleDeg * Math.PI) / 180;
        const rage = Boolean(st.superRageArmed);
        const doubleSpeed = Boolean(st.doubleSpeedArmed);
        const fortuneMult = Number(st.fortuneMult) || 1;
        let speed = launchSpeedForPower(st.power, tun);
        if (rage) speed *= SUPER_RAGE_BOOST;
        if (doubleSpeed) speed *= DOUBLE_SPEED_BOOST;
        if (fortuneMult !== 1) speed *= fortuneMult;
        let gx = BOX_REST_X;
        let gy = GROUND_Y - 12;
        let vx = Math.cos(rad) * speed;
        let vy = -Math.sin(rad) * speed;
        const points = [{ x: gx - cam, y: gy }];
        for (let i = 0; i < 55; i += 1) {
          vy += tun.gravity;
          gx += vx;
          gy += vy;
          if (gy > GROUND_Y - 10) break;
          points.push({ x: gx - cam, y: gy });
        }
        // Soft under-glow so the arc reads against sky/ground
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.setLineDash([]);
        ctx.strokeStyle = rage
          ? 'rgba(239,68,68,0.35)'
          : doubleSpeed
            ? 'rgba(34,211,238,0.4)'
            : fortuneMult > 1
              ? 'rgba(251,191,36,0.4)'
              : fortuneMult < 1
                ? 'rgba(251,113,133,0.35)'
                : 'rgba(255,255,255,0.55)';
        ctx.lineWidth = 7;
        ctx.beginPath();
        points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
        ctx.stroke();
        // Bright dashed aim line
        ctx.strokeStyle = rage
          ? 'rgba(248,113,113,0.98)'
          : doubleSpeed
            ? 'rgba(34,211,238,0.98)'
            : fortuneMult > 1
              ? 'rgba(251,191,36,0.95)'
              : fortuneMult < 1
                ? 'rgba(251,113,133,0.95)'
                : 'rgba(14,165,233,0.95)';
        ctx.lineWidth = 3.5;
        ctx.setLineDash([10, 7]);
        ctx.beginPath();
        points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
        ctx.stroke();
        ctx.setLineDash([]);
        // Origin marker
        ctx.fillStyle = rage ? '#f87171' : doubleSpeed ? '#22d3ee' : '#38bdf8';
        ctx.beginPath();
        ctx.arc(points[0].x, points[0].y, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(11,18,32,0.7)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      raf = requestAnimationFrame(step);
    };

    raf = requestAnimationFrame(step);
    return () => {
      playPeggleSfx('stop');
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', syncCanvasSize);
      ro?.disconnect();
    };
  }, []);

  /** Dev cheat (sandbox only): P = toggle punishment (10% power + HA-HA on land). */
  const doCheatPunish = useCallback(() => {
    if (!devCheatsRef.current || competitiveRef.current) return;
    setCheatPunished((prev) => {
      const next = !prev;
      const st = stateRef.current;
      if (st) {
        st.punished = next || Boolean(punished);
        st.message = next
          ? 'CHEAT · punishment ON — 10% power, coaches on kick, HA-HA on land'
          : 'CHEAT · punishment OFF';
        setHud((h) => ({ ...h, message: st.message }));
      }
      return next;
    });
  }, [punished]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.code === 'Space' || e.key === ' ') {
        e.preventDefault();
        doSpace();
        return;
      }
      if (!devCheatsRef.current) return;
      if (e.key === 'y' || e.key === 'Y' || e.code === 'KeyY') {
        if (e.repeat) return;
        e.preventDefault();
        doCheatY();
        return;
      }
      if (e.key === 'u' || e.key === 'U' || e.code === 'KeyU') {
        if (e.repeat) return;
        e.preventDefault();
        doCheatU();
        return;
      }
      if (e.key === 'm' || e.key === 'M' || e.code === 'KeyM') {
        if (e.repeat) return;
        e.preventDefault();
        doCheatSpawn('macan');
        return;
      }
      if (e.key === 'c' || e.key === 'C' || e.code === 'KeyC') {
        if (e.repeat) return;
        e.preventDefault();
        doCheatSpawn('chelle');
        return;
      }
      if (e.key === 'l' || e.key === 'L' || e.code === 'KeyL') {
        if (e.repeat) return;
        e.preventDefault();
        doCheatSpawn('littleDick');
        return;
      }
      if (e.key === 'p' || e.key === 'P' || e.code === 'KeyP') {
        if (e.repeat) return;
        e.preventDefault();
        doCheatPunish();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [doSpace, doCheatY, doCheatU, doCheatSpawn, doCheatPunish]);

  const maxAttemptsDisplay = hud.maxAttempts || (mode === 'allOrNothing'
    ? 1
    : ((TOOLBOX_V2_DEV && devCheats) ? MAX_ATTEMPTS_DEV_V2 : MAX_ATTEMPTS));
  const primaryLabel = hud.phase === PHASE.READY
    ? 'Kick'
    : hud.phase === PHASE.POWER
      ? 'Lock Power'
      : hud.phase === PHASE.ANGLE
        ? 'Lock Angle'
        : hud.phase === PHASE.LANDED
          ? ((hud.attempt || 1) < maxAttemptsDisplay ? 'Next Go' : (competitive ? 'Round Done' : 'New Round'))
          : 'Tap / Space';

  const activeForecast = yardForecast || yardForecastRef.current;
  const activeBounties = Array.isArray(bounties) ? bounties : bountiesRef.current;
  const activeClaimed = Array.isArray(claimedBounties) ? claimedBounties : [];

  const topBarNode = (
    <ToolboxTopBar
      forecast={activeForecast}
      bounties={activeBounties}
      claimedBounties={activeClaimed}
      attemptStrip={attemptStrip}
      formatDistance={formatDistance}
      walletBalance={coinsBalance}
      activeDrawer={activeDrawer}
      onToggleDrawer={onToggleDrawer}
      sfxMuted={sfxMuted}
      onToggleSfx={() => {
        gfxRef.current?.unlock();
        setSfxMuted((m) => !m);
      }}
      fullscreen={fullscreen}
      onToggleFullscreen={toggleFullscreen}
      practice={practice}
      practiceTheme={practiceTheme}
      onPracticeTheme={onPracticeTheme}
      seasonalLabel={seasonalLabel}
    />
  );

  const devToolsNode = (!competitive && devCheats) ? (
    <div className="flex flex-wrap gap-1.5 items-center pt-1.5 border-t border-slate-800/80">
      <span className="text-[10px] font-semibold uppercase tracking-wider text-amber-300/90 mr-1">
        Dev:
      </span>
      <button
        type="button"
        onClick={doCheatY}
        className="px-2 py-0.5 rounded-md text-[11px] font-medium border border-amber-500/40 bg-amber-500/10 text-amber-100 hover:bg-amber-500/20"
      >
        Y · {christmas ? 'Festive' : halloween ? 'Grave' : 'Smoker'}
      </button>
      <button
        type="button"
        onClick={doCheatU}
        className="px-2 py-0.5 rounded-md text-[11px] font-medium border border-sky-500/40 bg-sky-500/10 text-sky-100 hover:bg-sky-500/20"
      >
        U · Nudge
      </button>
      <button
        type="button"
        onClick={() => doCheatSpawn('macan')}
        className="px-2 py-0.5 rounded-md text-[11px] font-medium border border-purple-500/40 bg-purple-500/10 text-purple-100 hover:bg-purple-500/20"
      >
        M · Macan
      </button>
      <button
        type="button"
        onClick={() => doCheatSpawn('chelle')}
        className="px-2 py-0.5 rounded-md text-[11px] font-medium border border-fuchsia-500/40 bg-fuchsia-500/10 text-fuchsia-100 hover:bg-fuchsia-500/20"
      >
        C · Chelle
      </button>
      <button
        type="button"
        onClick={() => doCheatSpawn('littleDick')}
        className="px-2 py-0.5 rounded-md text-[11px] font-medium border border-rose-500/40 bg-rose-500/10 text-rose-100 hover:bg-rose-500/20"
      >
        L · Dick
      </button>
      <button
        type="button"
        onClick={doCheatPunish}
        className="px-2 py-0.5 rounded-md text-[11px] font-medium border border-slate-500/40 bg-slate-500/10 text-slate-200 hover:bg-slate-500/20"
      >
        P · Punish{cheatPunished ? ' ON' : ''}
      </button>
      <button
        type="button"
        onClick={() => doCheatSpawn('socket10mm')}
        className="px-2 py-0.5 rounded-md text-[11px] font-medium border border-amber-400/40 bg-amber-400/10 text-amber-100 hover:bg-amber-400/20"
      >
        10mm
      </button>
      <button
        type="button"
        onClick={() => doCheatSpawn('ramp')}
        className="px-2 py-0.5 rounded-md text-[11px] font-medium border border-yellow-400/40 bg-yellow-400/10 text-yellow-100 hover:bg-yellow-400/20"
      >
        Ramp
      </button>
      <button
        type="button"
        onClick={() => doCheatSpawn('wash')}
        className="px-2 py-0.5 rounded-md text-[11px] font-medium border border-cyan-400/40 bg-cyan-400/10 text-cyan-100 hover:bg-cyan-400/20"
      >
        Wash
      </button>
      <button
        type="button"
        onClick={() => doCheatSpawn('speedCam')}
        className="px-2 py-0.5 rounded-md text-[11px] font-medium border border-rose-400/40 bg-rose-400/10 text-rose-100 hover:bg-rose-400/20"
      >
        Cam
      </button>
    </div>
  ) : null;

  const bottomDockNode = (
    <ToolboxActionDock
      phase={hud.phase}
      message={hud.message}
      attempt={hud.attempt || 1}
      maxAttempts={maxAttemptsDisplay}
      windLabel={hud.windLabel || 'Calm'}
      roundBestLabel={formatDistance(hud.roundBest || 0)}
      allTimeLabel={formatDistance(hud.best)}
      fortuneMult={hud.fortuneMult}
      primaryLabel={primaryLabel}
      primaryDisabled={competitive && roundDone}
      onPrimary={doSpace}
      rageAvailable={rageAvailable}
      rageArmed={rageArmed}
      rageBusy={rageBusy}
      roundDone={roundDone}
      competitive={competitive}
      onArmRage={armSuperRage}
      doubleSpeedArmed={doubleSpeedArmed}
      doubleSpeedBusy={doubleSpeedBusy}
      doubleSpeedCost={DOUBLE_SPEED_COST}
      canAffordDoubleSpeed={!(
        typeof onBuyDoubleSpeed === 'function'
        && Number.isFinite(coinsBalance)
        && coinsBalance < DOUBLE_SPEED_COST
      )}
      onArmDoubleSpeed={armDoubleSpeed}
      rageError={rageError}
      doubleSpeedError={doubleSpeedError}
      onNewRound={!competitive ? () => initShot({ keepBest: true, attempt: 1, freshRound: true }) : null}
      onChangeMode={!competitive ? onChangeMode : null}
      devTools={devToolsNode}
      runNotice={devCheats && cheatPunished ? 'Punish cheat ON' : runNotice}
    />
  );

  return (
    <ToolboxWindowFrame frameRef={stageRef} topBar={topBarNode} bottomDock={bottomDockNode}>
      <RpgPopup popup={popup} />
      {drawerOverlay}
      {hud.phase === PHASE.READY && fortuneUi?.mode && !activeDrawer ? (
        <div
          className={`absolute inset-0 z-[25] flex items-center justify-center bg-slate-950/60 backdrop-blur-[2px] px-4 pointer-events-auto ${
            fortuneUi.mode === 'result' ? 'cursor-pointer' : ''
          }`}
          onClick={(e) => {
            e.stopPropagation();
            if (fortuneUi.mode !== 'result') return;
            if (fortuneTimerRef.current) {
              window.clearTimeout(fortuneTimerRef.current);
              fortuneTimerRef.current = null;
            }
            beginPowerMeter({ inputGraceMs: 550 });
          }}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-700/90 bg-slate-900/95 p-5 shadow-2xl space-y-3 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-black tracking-tight text-amber-200">
              {fortuneUi.mode === 'choice'
                ? 'Before you kick…'
                : fortuneUi.mode === 'rolling'
                  ? 'Rolling the dice…'
                  : fortuneUi.snakeEyes
                    ? 'SNAKE EYES!'
                    : 'Fortune result'}
            </h3>
            {fortuneUi.mode === 'choice' ? (
              <>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Kick normally, or risk the Dice of Fortune — snake eyes (1+1) = <span className="text-amber-200 font-semibold">×3 launch power</span>;
                  anything else = <span className="text-rose-300 font-semibold">−25% power</span>.
                </p>
                <div className="grid sm:grid-cols-2 gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      chooseKick();
                    }}
                    className="rounded-xl bg-gradient-to-b from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-slate-950 font-black px-4 py-3 text-sm transition shadow-lg"
                  >
                    Kick
                    <span className="block text-[10px] font-semibold opacity-80 mt-0.5">
                      Normal power · Space / tap
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      chooseFortune();
                    }}
                    className="rounded-xl border border-rose-400/50 bg-rose-500/20 hover:bg-rose-500/30 text-rose-100 font-bold px-4 py-3 text-sm transition shadow-lg"
                  >
                    🎲 Dice of Fortune
                    <span className="block text-[10px] font-medium text-rose-200/85 mt-0.5">
                      Snake eyes ×3 · else −25%
                    </span>
                  </button>
                </div>
              </>
            ) : (
              <div
                className="space-y-2"
                onClick={(e) => {
                  if (fortuneUi.mode !== 'result') return;
                  e.stopPropagation();
                  if (fortuneTimerRef.current) {
                    window.clearTimeout(fortuneTimerRef.current);
                    fortuneTimerRef.current = null;
                  }
                  beginPowerMeter({ inputGraceMs: 550 });
                }}
              >
                <div className="flex items-center justify-center gap-4 py-2">
                  <FortuneDieFace value={fortuneUi.d1} />
                  <FortuneDieFace value={fortuneUi.d2} />
                </div>
                {fortuneUi.mode === 'result' ? (
                  <>
                    <p className={`text-sm font-bold ${fortuneUi.snakeEyes ? 'text-amber-200' : 'text-rose-200'}`}>
                      {fortuneUi.snakeEyes ? '×3 launch power' : '−25% launch power'}
                    </p>
                    <p className="text-[11px] text-slate-400">Tap to continue</p>
                  </>
                ) : (
                  <p className="text-xs text-slate-400">Lady luck is deciding…</p>
                )}
              </div>
            )}
          </div>
        </div>
      ) : null}
      {speedTicketUi && hud.phase === PHASE.LANDED && !activeDrawer ? (
        <div
          className="absolute inset-0 z-[32] flex items-center justify-center bg-slate-950/70 backdrop-blur-[2px] px-4 pointer-events-auto"
          onClick={(e) => {
            e.stopPropagation();
            doSpace();
          }}
        >
          <SpeedingTicketCard
            mph={speedTicketUi.mph}
            location={speedTicketUi.location}
            reward={speedTicketUi.reward}
            capHit={speedTicketUi.capHit}
            formatSpeed={(m) => formatSpeedReadout(m).label}
            actionLabel={
              speedTicketUi.nextAttempt
                ? (speedTicketUi.reward === 'bonus_go'
                  ? `Take Bonus Go (${speedTicketUi.nextAttempt}/${speedTicketUi.maxAttempts})`
                  : `Next Go (${speedTicketUi.nextAttempt}/${speedTicketUi.maxAttempts})`)
                : 'Play Again'
            }
            onAction={doSpace}
          />
        </div>
      ) : null}
      {haHaFlash ? (
        <div className="absolute inset-0 z-30 flex items-center justify-center pointer-events-none bg-black/35">
          <img
            src="/toolbox-kick/nelson-ha-ha.gif"
            alt="HA-HA!"
            className="max-h-[85%] max-w-[90%] object-contain drop-shadow-2xl"
          />
        </div>
      ) : null}
      {qteFlash ? (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            doSpace();
          }}
          className={`absolute inset-0 z-40 flex flex-col items-center justify-center gap-2 cursor-pointer border-0 ${
            qteFlash === 'go' ? 'bg-amber-500/25' : 'bg-black/40'
          }`}
        >
          <span
            className={`text-4xl sm:text-5xl font-black tracking-tight drop-shadow-lg ${
              qteFlash === 'go' ? 'text-amber-200' : 'text-slate-200'
            }`}
          >
            {qteFlash === 'go' ? 'TAP NOW!' : 'Get ready…'}
          </span>
          {qteFlash === 'go' ? (
            <div className="w-48 h-2.5 rounded-full bg-slate-900/80 border border-slate-600/60 overflow-hidden">
              <div
                className="h-full transition-all duration-75"
                style={{
                  width: `${Math.round(qteProgress * 100)}%`,
                  backgroundColor: qteProgress > 0.55 ? '#22c55e' : qteProgress > 0.28 ? '#f59e0b' : '#ef4444',
                }}
              />
            </div>
          ) : null}
          <span className="text-sm font-semibold text-slate-100/90 px-4 text-center">
            {qteFlash === 'go'
              ? 'Space / tap here — stop the kickback!'
              : 'Little Dick has the toolbox…'}
          </span>
        </button>
      ) : null}
      <canvas
        ref={canvasRef}
        width={W}
        height={H}
        className={`block w-full h-auto touch-none cursor-pointer${
          fullscreen ? ' max-h-[calc(100vh-112px)] w-auto max-w-[min(100vw,calc((100vh-112px)*960/420))] mx-auto' : ''
        }`}
        style={{ imageRendering: 'auto', aspectRatio: `${W} / ${H}` }}
        tabIndex={0}
        role="img"
        aria-label="Little Dicks Toolbox game canvas"
        onClick={() => {
          canvasRef.current?.focus();
          doSpace();
        }}
      />
      {gfxReady ? (
        <p className="absolute bottom-1 left-2 z-10 text-[9px] text-slate-400/75 pointer-events-none">
          Art &amp; SFX · Kenney.nl (CC0)
        </p>
      ) : null}
    </ToolboxWindowFrame>
  );
}

function IntroBubble({ open, onClose, halloween = false, christmas = false }) {
  const [dontShowAgain, setDontShowAgain] = useState(true);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60">
      <div
        role="dialog"
        aria-labelledby="toolbox-kick-intro-title"
        className="w-full max-w-md"
      >
        <GameUiPanel
          title={christmas ? "🎄 Miracle on Lion Way" : halloween ? "🎃 Nightmare on Lion Way" : "Little Dicks Toolbox"}
          header={christmas ? "green" : halloween ? "red" : "yellow"}
          dark
          onClose={() => {
            if (dontShowAgain) markIntroSeen();
            onClose();
          }}
        >
          <div className="space-y-3">
            <h2 id="toolbox-kick-intro-title" className={`gui-font text-lg ${christmas ? 'text-emerald-200' : halloween ? 'text-orange-200' : 'text-amber-100'}`}>
              {christmas ? "🎄 Santa Dick's Christmas Workshop" : halloween ? "🎃 Little Dick's Halloween Nightmare" : "Little Dick is mad"}
            </h2>
            <img
              src="/toolbox-kick/little-dick.png"
              alt="Little Dick in an orange boilersuit, furious, holding a wrench"
              className="w-full rounded-xl border border-slate-600 object-cover object-top max-h-64"
            />
            {christmas ? (
              <div className="gui-card gui-card--dark px-4 py-3 space-y-2 border-emerald-500/40">
                <p className="text-sm text-emerald-100 leading-relaxed">
                  It&apos;s Christmas on Lion Way! The Northern Lights are shimmering over the snow-covered yard.
                  The toolboxes are gift-wrapped in crimson and gold ribbon, Elf Chelle is dashing around wrapping
                  presents, and drivers are warming up by jolly snowmen with mulled cider. Santa Dick is ready to
                  boot the gift box into orbit!
                </p>
                <p className="text-sm text-amber-200/90 leading-relaxed">
                  Watch out for candy-striped nog barrels, flying Rudolph reindeer, giant baubles, and Julie&apos;s
                  Turbo Sleigh-Macan!
                </p>
              </div>
            ) : halloween ? (
              <div className="gui-card gui-card--dark px-4 py-3 space-y-2 border-orange-500/40">
                <p className="text-sm text-orange-100 leading-relaxed">
                  It&apos;s Halloween on Lion Way! A blood moon rises over the yard. The toolboxes have turned into
                  cursed Jack-o&apos;-Lanterns, Chelle is flying past on a broomstick cackling wildly, and headless
                  drivers wander the yard. Little Dick has had enough — boot the pumpkin into the fog!
                </p>
                <p className="text-sm text-amber-200/90 leading-relaxed">
                  Super Rage drinks are bubbling with witch&apos;s brew. Spooky ghosts, tombstones and flying bats await.
                </p>
              </div>
            ) : (
              <div className="gui-card gui-card--dark px-4 py-3 space-y-2">
                <p className="text-sm text-slate-200 leading-relaxed">
                  Little Dick is mad. Drivers keep defecting buses, he can&apos;t get the part to fit,
                  and he&apos;s just dropped his 10mm right in the engine bay. He&apos;s about to kick
                  his toolbox — see how far it can go!
                </p>
                <p className="text-sm text-rose-200/90 leading-relaxed">
                  Once a week he can chug an energy drink for Super Rage (+80% speed on one kick).
                  Everyone&apos;s fridge refills on Monday.
                </p>
              </div>
            )}
            <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={dontShowAgain}
                onChange={(e) => setDontShowAgain(e.target.checked)}
                className="rounded border-slate-600"
              />
              Don&apos;t show again
            </label>
            <GameUiButton
              variant="accent"
              block
              onClick={() => {
                if (dontShowAgain) markIntroSeen();
                onClose();
              }}
            >
              {christmas ? "🎄 Let's kick (Festive mode)" : halloween ? "🎃 Let's kick (Spooky mode)" : "Let's kick"}
            </GameUiButton>
          </div>
        </GameUiPanel>
      </div>
    </div>
  );
}

function badgesFromHighlights(highlights) {
  const raw = Array.isArray(highlights?.badges) ? highlights.badges : [];
  return raw
    .map((key) => HIGHLIGHT_BADGE_META[key])
    .filter(Boolean);
}

export function ToolboxKickSandbox({ defaultHalloween = false, defaultChristmas = false } = {}) {
  const [introOpen, setIntroOpen] = useState(() => !defaultHalloween && !defaultChristmas && !hasSeenIntro());
  const [mode, setMode] = useState((defaultHalloween || defaultChristmas) ? 'careful' : null);
  const [themeMode, setThemeMode] = useState(() => (
    defaultChristmas ? 'christmas' : defaultHalloween ? 'halloween' : 'classic'
  ));
  const [activeDrawer, setActiveDrawer] = useState(null);
  const [sandboxCosmetics, setSandboxCosmetics] = useState({
    ownedSkins: TOOLBOX_SKINS.map((s) => s.id),
    equippedSkin: 'classic',
    ownedTrails: TOOLBOX_TRAILS.map((t) => t.id),
    equippedTrail: 'classic',
  });
  const christmasMode = themeMode === 'christmas';
  const halloweenMode = themeMode === 'halloween';
  /** Preview what staff see in Fun daily (not practice). */
  const [drinkPreview, setDrinkPreview] = useState('ready'); // ready | empty
  const todayKey = getLondonDayKey();
  const sandboxForecast = getDailyYardForecast(todayKey);
  const sandboxBounties = getDailyBounties(todayKey);
  const previewRage = drinkPreview === 'ready'
    ? { available: true, refillDayKey: '2026-09-14', boostPct: 80 }
    : { available: false, usedThisWeek: true, refillDayKey: '2026-09-14', boostPct: 80 };

  const toggleDrawer = useCallback((name) => {
    setActiveDrawer((prev) => (prev === name ? null : name));
  }, []);

  const sandboxDrawerOverlay = activeDrawer === 'brief' ? (
    <ToolboxBriefDrawer
      forecast={sandboxForecast}
      bounties={sandboxBounties}
      claimedBounties={[]}
      superRage={previewRage}
      practice={false}
      onClose={() => setActiveDrawer(null)}
    />
  ) : activeDrawer === 'shop' ? (
    <ToolboxShopDrawer
      skins={TOOLBOX_SKINS}
      trails={TOOLBOX_TRAILS}
      cosmetics={sandboxCosmetics}
      practice
      onAction={(_, cat, id) => {
        setSandboxCosmetics((prev) => (
          cat === 'skin' ? { ...prev, equippedSkin: id } : { ...prev, equippedTrail: id }
        ));
      }}
      onClose={() => setActiveDrawer(null)}
    />
  ) : null;

  const sandboxMarkers = useCallback(() => {
    const pr = readToolboxBest();
    const today = Math.max(pr, Math.floor(pr * 1.08) || 2500);
    const allTime = Math.max(today + 1800, 12000);
    return buildRecordMarkers({
      personalBestM: pr || 1800,
      personalBestLabel: 'Your PR',
      todayBestM: today || 4200,
      todayBestName: 'Today’s board leader',
      allTimeBestM: allTime,
      allTimeBestName: 'Wall of fame #1',
    });
  }, []);

  const claimFlightCoin = useCallback(async ({ slot, amount, dayKey, source }) => {
    try {
      const response = await fetch('/api/claimToolboxKickFlightCoin', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slot,
          amount: amount || FLIGHT_COIN_AMOUNT,
          dayKey: dayKey || todayKey,
          source: source || 'flight_coin',
        }),
      });
      await readJsonResponse(response);
    } catch {
      /* sandbox still shows the pickup FX even if wallet call fails */
    }
  }, [todayKey]);

  return (
    <div className="space-y-4">
      <IntroBubble open={introOpen} onClose={() => setIntroOpen(false)} halloween={halloweenMode} christmas={christmasMode} />

      <div className={`rounded-xl border px-4 py-3.5 space-y-2.5 ${
        christmasMode
          ? 'cl-dark-surface border-emerald-500/50 bg-gradient-to-r from-emerald-950/60 via-[#071822] to-red-950/50'
          : halloweenMode
            ? 'cl-dark-surface border-orange-500/50 bg-gradient-to-r from-purple-950/60 via-[#120722] to-orange-950/40'
            : 'border-purple-500/30 bg-purple-500/5'
      }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className={`text-sm font-semibold flex items-center gap-2 ${
              christmasMode ? 'text-emerald-200' : 'text-orange-200'
            }`}
            >
              <span>
                {christmasMode
                  ? '🎄 Miracle on Lion Way · Christmas Theme'
                  : halloweenMode
                    ? '🎃 Nightmare on Lion Way · Halloween Theme'
                    : '🔧 Little Dicks Toolbox · Theme Selector'}
              </span>
              <span className={`px-2 py-0.5 rounded-full text-[10px] uppercase tracking-wider font-bold ${
                christmasMode
                  ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/50'
                  : halloweenMode
                    ? 'bg-orange-500/25 text-orange-200 border border-orange-400/50'
                    : 'bg-slate-700/60 text-slate-300'
              }`}
              >
                {christmasMode ? 'Christmas' : halloweenMode ? 'Halloween' : 'Classic'}
              </span>
            </p>
            <p className="text-xs text-slate-300 mt-0.5">
              {christmasMode
                ? 'Northern Lights snowfield backdrop, gift-wrapped toolbox, Holiday Express coaches, Santa toy sacks, decorated mini trees, Rudolph reindeer, giant baubles, Sleigh-Macan, Elf Chelle, and Santa Dick!'
                : 'Switch between Christmas (Miracle on Lion Way), Halloween (Nightmare on Lion Way), or Classic yard theme.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setThemeMode('christmas')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                christmasMode
                  ? 'border-emerald-400/80 bg-emerald-500/30 text-emerald-100'
                  : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200 hover:bg-emerald-500/20'
              }`}
            >
              🎄 Christmas
            </button>
            <button
              type="button"
              onClick={() => setThemeMode('halloween')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                halloweenMode
                  ? 'border-orange-400/80 bg-orange-500/30 text-orange-100'
                  : 'border-orange-500/40 bg-orange-500/10 text-orange-200 hover:bg-orange-500/20'
              }`}
            >
              🎃 Halloween
            </button>
            <button
              type="button"
              onClick={() => setThemeMode('classic')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                themeMode === 'classic'
                  ? 'border-sky-400/80 bg-sky-500/30 text-sky-100'
                  : 'border-slate-500/40 bg-slate-500/10 text-slate-200 hover:bg-slate-500/20'
              }`}
            >
              🔧 Classic
            </button>
          </div>
        </div>
      </div>

      {TOOLBOX_V2_DEV ? (
        <div className="rounded-xl border border-amber-500/40 bg-gradient-to-br from-amber-500/15 via-[#0b1220] to-orange-500/10 px-4 py-4 space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-lg font-semibold text-amber-100 tracking-tight">
              Dick&apos;s Toolbox 2.0
            </h3>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-200/80">
              Dev preview
            </span>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">
            New features below are live in Fun Admin sandbox and on daily Fun.
          </p>
          <ul className="space-y-2.5">
            {TOOLBOX_V2_FEATURE_LIST.map((feat) => (
              <li key={feat.id} className="text-sm">
                <p className="font-semibold text-amber-50">{feat.title}</p>
                <p className="text-xs text-slate-400 leading-relaxed">{feat.blurb}</p>
              </li>
            ))}
          </ul>
          <p className="text-[11px] text-slate-500">
            Tip: pick <span className="text-slate-300">3 goes</span> — run 1 calm · 2 wind · 3 storm ·
            {' '}<span className="text-amber-200/90">run 4 QTE practice</span> (Little Dicks spawned close — land & tap).
            Softkey L still works any time.
          </p>
        </div>
      ) : null}

      <div className="rounded-xl border border-sky-500/35 bg-sky-500/10 px-4 py-3 space-y-2">
        <p className="text-sm font-semibold text-sky-100">Daily Fun preview</p>
        <p className="text-xs text-slate-300 leading-relaxed">
          Layout below matches what players see on the Fun tab (competitive copy, energy-drink banner,
          drink button). Dev cheats still work. Toggle ready/empty to preview both states.
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setDrinkPreview('ready')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
              drinkPreview === 'ready'
                ? 'border-rose-400/60 bg-rose-500/25 text-rose-100'
                : 'border-[#1a2540] text-slate-300 hover:bg-white/[0.04]'
            }`}
          >
            Preview · drink ready
          </button>
          <button
            type="button"
            onClick={() => setDrinkPreview('empty')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
              drinkPreview === 'empty'
                ? 'border-slate-400/50 bg-slate-500/25 text-slate-100'
                : 'border-[#1a2540] text-slate-300 hover:bg-white/[0.04]'
            }`}
          >
            Preview · drink empty
          </button>
          {!introOpen ? (
            <button
              type="button"
              onClick={() => setIntroOpen(true)}
              className="px-3 py-1.5 rounded-lg text-xs text-orange-200/90 border border-orange-500/30 hover:bg-orange-500/10"
            >
              Show intro again
            </button>
          ) : null}
        </div>
        <p className="text-[11px] text-slate-500">
          Dev keys: Y · U · M · C · L · P (punish) · Fullscreen on canvas. Cheats only in this sandbox.
        </p>
      </div>

      <p className="text-sm text-slate-400">
        One competitive round per London day. Furthest distance wins. Leaderboard resets each weekday.
      </p>

      {!mode ? (
        <ToolboxWindowFrame
          topBar={(
            <ToolboxTopBar
              forecast={sandboxForecast}
              bounties={sandboxBounties}
              claimedBounties={[]}
              activeDrawer={activeDrawer}
              onToggleDrawer={toggleDrawer}
              practice
            />
          )}
        >
          {sandboxDrawerOverlay}
          <ToolboxModeStage
            competitive
            onPick={setMode}
            title={christmasMode ? '🎄 Miracle on Lion Way' : halloweenMode ? '🎃 Nightmare on Lion Way' : "Little Dick's Toolbox"}
            forecast={sandboxForecast}
            bounties={sandboxBounties}
            claimedBounties={[]}
            onOpenBrief={() => setActiveDrawer('brief')}
          />
        </ToolboxWindowFrame>
      ) : (
        <ToolboxKickGame
          key={`${mode}-${drinkPreview}-${themeMode}-v2`}
          mode={mode}
          competitive={false}
          devCheats
          forceV2
          halloween={halloweenMode}
          christmas={christmasMode}
          dayKey={todayKey}
          recordMarkers={sandboxMarkers()}
          personalBestM={readToolboxBest() || 1800}
          worldRecord={{
            uid: 'sandbox-wr',
            fullName: 'Wall of fame #1',
            distanceM: Math.max((Math.max(readToolboxBest(), Math.floor(readToolboxBest() * 1.08) || 2500)) + 1800, 12000),
          }}
          onFlightCoin={claimFlightCoin}
          yardForecast={sandboxForecast}
          bounties={sandboxBounties}
          cosmetics={sandboxCosmetics}
          superRageAvailable={drinkPreview === 'ready'}
          onChangeMode={() => setMode(null)}
          activeDrawer={activeDrawer}
          onToggleDrawer={toggleDrawer}
          drawerOverlay={sandboxDrawerOverlay}
          practice
        />
      )}
    </div>
  );
}

export function ToolboxKickHalloweenSandbox() {
  return <ToolboxKickSandbox defaultHalloween />;
}

export function ToolboxKickChristmasSandbox() {
  return <ToolboxKickSandbox defaultChristmas />;
}

export function ToolboxKickDailyPanel({ currentUserUid = null, onAchievements = null, isAdmin = false }) {
  const todayKey = getLondonDayKey();
  const [dayKey, setDayKey] = useState(todayKey);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState('');
  const [game, setGame] = useState(null);
  const [leaderboard, setLeaderboard] = useState([]);
  const [allTimeRecord, setAllTimeRecord] = useState(null);
  const [serverPersonalBestM, setServerPersonalBestM] = useState(0);
  const [allTimeTop10, setAllTimeTop10] = useState([]);
  const [superRage, setSuperRage] = useState(null);
  const [walletBalance, setWalletBalance] = useState(null);
  const [yardForecast, setYardForecast] = useState(() => getDailyYardForecast(todayKey));
  const [bounties, setBounties] = useState(() => getDailyBounties(todayKey));
  const [claimedBounties, setClaimedBounties] = useState([]);
  const [cosmetics, setCosmetics] = useState({
    ownedSkins: ['classic'],
    equippedSkin: 'classic',
    ownedTrails: ['classic'],
    equippedTrail: 'classic',
  });
  const [shopBusy, setShopBusy] = useState(false);
  const [shopError, setShopError] = useState('');
  const [practiceTheme, setPracticeTheme] = useState(() => getToolboxDailyTheme(todayKey));
  const [activeDrawer, setActiveDrawer] = useState(null);
  const [mode, setMode] = useState(null);
  const [introOpen, setIntroOpen] = useState(() => !hasSeenIntro());
  const practice = dayKey !== todayKey;
  const roundLockedRef = useRef(false);

  useEffect(() => {
    setPracticeTheme(getToolboxDailyTheme(dayKey));
  }, [dayKey]);

  const load = useCallback(async (key) => {
    const params = new URLSearchParams();
    if (key && key !== todayKey) params.set('dayKey', key);
    const query = params.toString() ? `?${params}` : '';
    const response = await fetch(`/api/getDailyToolboxKick${query}`, { credentials: 'include' });
    const payload = (await readJsonResponse(response)) || {};
    if (!response.ok) throw new Error(payload.error || 'Failed to load Little Dicks Toolbox.');
    if (payload.weekend || payload.sittingOut) {
      setGame(null);
      setLeaderboard([]);
      setAllTimeRecord(null);
      setServerPersonalBestM(0);
      setAllTimeTop10([]);
      setSuperRage(null);
      setWalletBalance(null);
      setMode(null);
      roundLockedRef.current = false;
      setError(payload.message || 'Little Dicks Toolbox isn’t in today’s Fun rotation.');
      return;
    }
    setError('');
    setGame(payload.game || null);
    setLeaderboard(payload.leaderboard || []);
    setAllTimeRecord(payload.allTimeRecord || null);
    setServerPersonalBestM(Math.max(0, Math.floor(Number(payload.personalBestM) || 0)));
    setAllTimeTop10(Array.isArray(payload.allTimeTop10) ? payload.allTimeTop10 : []);
    setSuperRage(payload.superRage || null);
    setYardForecast(payload.yardForecast || getDailyYardForecast(key || todayKey));
    setBounties(Array.isArray(payload.bounties) ? payload.bounties : getDailyBounties(key || todayKey));
    setClaimedBounties(Array.isArray(payload.claimedBounties) ? payload.claimedBounties : []);
    if (payload.cosmetics) setCosmetics(payload.cosmetics);
    if (Number.isFinite(Number(payload.walletBalance))) {
      setWalletBalance(Math.max(0, Math.floor(Number(payload.walletBalance))));
    }
    const freshBonusReopen = Boolean(
      payload.game?.bonusReopenReason
      && (!Array.isArray(payload.game?.attempts) || payload.game.attempts.length === 0),
    );
    if (payload.game?.status === 'won' && payload.game?.roundComplete !== false) {
      setMode(payload.game.mode || 'careful');
      roundLockedRef.current = false;
    } else if (freshBonusReopen) {
      // Bonus reopened round: let the player pick their mode cleanly.
      setMode(null);
      roundLockedRef.current = false;
    } else if (
      payload.game?.status === 'in_progress'
      || (payload.game?.status === 'won' && payload.game?.roundComplete === false)
    ) {
      // Mid-round reload: resume the same mode (extra runs are logged server-side; no auto-nerf).
      setMode(payload.game.mode || 'careful');
      roundLockedRef.current = !practice;
    } else {
      setMode(null);
      roundLockedRef.current = false;
    }
  }, [todayKey, practice]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        await load(dayKey);
        if (cancelled || practice) return;

        const pending = readPendingToolboxScore();
        if (!pending || pending.dayKey !== dayKey) return;

        try {
          setSubmitting(true);
          const response = await fetch('/api/submitToolboxKickResult', {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              mode: pending.mode || 'careful',
              distanceM: pending.distanceM,
              attempts: Array.isArray(pending.attempts) ? pending.attempts : [pending.distanceM],
              energyDrinkUsed: Boolean(pending.energyDrinkUsed),
              bonusGoGranted: Boolean(pending.bonusGoGranted),
              highlights: pending.highlights || undefined,
              finalize: Boolean(pending.finalize),
              dayKey: dayKey !== todayKey ? dayKey : undefined,
            }),
          });
          const payload = (await readJsonResponse(response)) || {};
          if (cancelled) return;
          if (response.ok || payload.alreadySubmitted) {
            clearPendingToolboxScore(dayKey);
            if (payload.game) setGame(payload.game);
            if (Array.isArray(payload.leaderboard)) setLeaderboard(payload.leaderboard);
            if (payload.allTimeRecord !== undefined) setAllTimeRecord(payload.allTimeRecord || null);
            if (payload.allTimeTop10 !== undefined) {
              setAllTimeTop10(Array.isArray(payload.allTimeTop10) ? payload.allTimeTop10 : []);
            }
            if (payload.superRage) setSuperRage(payload.superRage);
            if (payload.game?.status === 'won' && payload.game?.roundComplete !== false) {
              setMode(payload.game.mode || pending.mode || 'careful');
              roundLockedRef.current = false;
            }
            setError('');
          } else if (!payload.needStart) {
            setError(payload.error || 'Could not recover your saved score. Keep this tab open and try again.');
          }
        } catch (flushErr) {
          if (!cancelled) {
            setError(flushErr.message || 'Could not recover your saved score.');
          }
        } finally {
          if (!cancelled) setSubmitting(false);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message || 'Failed to load Little Dicks Toolbox.');
          setGame(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [dayKey, load, practice, todayKey]);

  const startRound = useCallback(async (pickedMode) => {
    if (practice) {
      setMode(pickedMode);
      return;
    }
    try {
      setStarting(true);
      setError('');
      const response = await fetch('/api/startToolboxKickRound', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: pickedMode,
          dayKey: dayKey !== todayKey ? dayKey : undefined,
        }),
      });
      const payload = (await readJsonResponse(response)) || {};
      if (!response.ok) throw new Error(payload.error || 'Failed to lock today’s round.');
      if (Array.isArray(payload.leaderboard)) setLeaderboard(payload.leaderboard);
      if (payload.allTimeRecord !== undefined) setAllTimeRecord(payload.allTimeRecord || null);
      if (payload.allTimeTop10 !== undefined) {
        setAllTimeTop10(Array.isArray(payload.allTimeTop10) ? payload.allTimeTop10 : []);
      }
      if (payload.game) setGame(payload.game);

      if (payload.alreadySubmitted || (payload.game?.status === 'won' && payload.game?.roundComplete !== false)) {
        roundLockedRef.current = false;
        setMode(payload.game?.mode || pickedMode);
        return;
      }

      roundLockedRef.current = true;
      setMode(payload.game?.mode || pickedMode);

      // If a kick finished before the server round was open, flush the stashed score now.
      const pending = readPendingToolboxScore();
      if (pending && pending.dayKey === dayKey) {
        try {
          setSubmitting(true);
          const submitResponse = await fetch('/api/submitToolboxKickResult', {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              mode: pending.mode || pickedMode,
              distanceM: pending.distanceM,
              attempts: Array.isArray(pending.attempts) ? pending.attempts : [pending.distanceM],
              energyDrinkUsed: Boolean(pending.energyDrinkUsed),
              bonusGoGranted: Boolean(pending.bonusGoGranted),
              highlights: pending.highlights || undefined,
              finalize: Boolean(pending.finalize),
              dayKey: dayKey !== todayKey ? dayKey : undefined,
            }),
          });
          const submitPayload = (await readJsonResponse(submitResponse)) || {};
          if (submitResponse.ok || submitPayload.alreadySubmitted) {
            clearPendingToolboxScore(dayKey);
            if (submitPayload.game) setGame(submitPayload.game);
            if (Array.isArray(submitPayload.leaderboard)) setLeaderboard(submitPayload.leaderboard);
            if (submitPayload.allTimeRecord !== undefined) setAllTimeRecord(submitPayload.allTimeRecord || null);
            if (submitPayload.allTimeTop10 !== undefined) {
              setAllTimeTop10(Array.isArray(submitPayload.allTimeTop10) ? submitPayload.allTimeTop10 : []);
            }
            if (submitPayload.superRage) setSuperRage(submitPayload.superRage);
            if (submitPayload.game?.status === 'won' && submitPayload.game?.roundComplete !== false) {
              roundLockedRef.current = false;
            }
          }
        } catch {
          /* pending kept for next load */
        } finally {
          setSubmitting(false);
        }
      }
    } catch (err) {
      setError(err.message || 'Could not start your round.');
      setMode(null);
      roundLockedRef.current = false;
    } finally {
      setStarting(false);
    }
  }, [practice, dayKey, todayKey]);

  const submitRound = useCallback(async ({
    distanceM,
    attempts,
    energyDrinkUsed = false,
    bonusGoGranted = false,
    highlights = null,
    finalize = true,
  }) => {
    if (practice) return;
    const submitMode = mode || 'careful';
    writePendingToolboxScore({
      dayKey,
      mode: submitMode,
      distanceM,
      attempts: Array.isArray(attempts) ? attempts : [distanceM],
      energyDrinkUsed: Boolean(energyDrinkUsed),
      bonusGoGranted: Boolean(bonusGoGranted),
      highlights: highlights || undefined,
      finalize: Boolean(finalize),
    });
    try {
      setSubmitting(true);
      setError('');
      const response = await fetch('/api/submitToolboxKickResult', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: submitMode,
          distanceM,
          attempts,
          energyDrinkUsed: Boolean(energyDrinkUsed),
          bonusGoGranted: Boolean(bonusGoGranted),
          highlights: highlights || undefined,
          finalize: Boolean(finalize),
          dayKey: dayKey !== todayKey ? dayKey : undefined,
        }),
        keepalive: true,
      });
      const payload = (await readJsonResponse(response)) || {};
      if (!response.ok) throw new Error(payload.error || 'Failed to submit score.');
      clearPendingToolboxScore(dayKey);
      setGame(payload.game || null);
      if (finalize || payload.game?.roundComplete !== false) {
        roundLockedRef.current = false;
      }
      if (Array.isArray(payload.leaderboard)) setLeaderboard(payload.leaderboard);
      if (payload.allTimeRecord !== undefined) setAllTimeRecord(payload.allTimeRecord || null);
      if (payload.allTimeTop10 !== undefined) {
        setAllTimeTop10(Array.isArray(payload.allTimeTop10) ? payload.allTimeTop10 : []);
      }
      if (payload.superRage) setSuperRage(payload.superRage);
      if (finalize && Array.isArray(payload.achievements) && onAchievements) {
        onAchievements(payload.achievements);
      }
    } catch (err) {
      // Keep the round open and leave the pending stash so reload can recover the score.
      setError(`${err.message || 'Could not submit your score.'} Your kick is saved on this device — leave the tab open or refresh to retry.`);
    } finally {
      setSubmitting(false);
    }
  }, [practice, mode, dayKey, todayKey, onAchievements]);

  const activateSuperRage = useCallback(async () => {
    if (practice) return;
    const response = await fetch('/api/activateToolboxSuperRage', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    const payload = (await readJsonResponse(response)) || {};
    if (!response.ok) throw new Error(payload.error || 'Could not activate Super Rage.');
    if (payload.superRage) setSuperRage(payload.superRage);
  }, [practice]);

  const buyDoubleSpeed = useCallback(async () => {
    if (practice) return { walletBalance };
    const purchaseId = (typeof crypto !== 'undefined' && crypto.randomUUID)
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    const response = await fetch('/api/buyToolboxKickDoubleSpeed', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ purchaseId }),
    });
    const payload = (await readJsonResponse(response)) || {};
    if (!response.ok) {
      if (Number.isFinite(Number(payload.walletBalance))) {
        setWalletBalance(Math.max(0, Math.floor(Number(payload.walletBalance))));
      }
      throw new Error(payload.error || 'Could not buy double speed.');
    }
    if (Number.isFinite(Number(payload.walletBalance))) {
      setWalletBalance(Math.max(0, Math.floor(Number(payload.walletBalance))));
    }
    return payload;
  }, [practice, walletBalance]);

  const claimFlightCoin = useCallback(async ({ slot, amount, dayKey: coinDay, source }) => {
    if (practice) return;
    try {
      const response = await fetch('/api/claimToolboxKickFlightCoin', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slot,
          amount: amount || FLIGHT_COIN_AMOUNT,
          dayKey: coinDay || dayKey,
          source: source || 'flight_coin',
        }),
      });
      const payload = (await readJsonResponse(response)) || {};
      if (Number.isFinite(Number(payload.balance))) {
        setWalletBalance(Math.max(0, Math.floor(Number(payload.balance))));
      }
    } catch {
      /* pickup FX still shows; wallet claim is best-effort */
    }
  }, [practice, dayKey]);

  const claimBounty = useCallback(async (bountyId) => {
    if (practice || !bountyId) return;
    setClaimedBounties((prev) => (prev.includes(bountyId) ? prev : [...prev, bountyId]));
    try {
      const response = await fetch('/api/claimToolboxKickBounty', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bountyId, dayKey }),
      });
      const payload = (await readJsonResponse(response)) || {};
      if (Number.isFinite(Number(payload.balance))) {
        setWalletBalance(Math.max(0, Math.floor(Number(payload.balance))));
      }
    } catch {
      /* non-fatal */
    }
  }, [practice, dayKey]);

  const handleCosmeticAction = useCallback(async (action, category, itemId) => {
    if (practice) {
      setCosmetics((prev) => (
        category === 'skin' ? { ...prev, equippedSkin: itemId } : { ...prev, equippedTrail: itemId }
      ));
      return;
    }
    setShopBusy(true);
    setShopError('');
    try {
      const response = await fetch('/api/toolboxKickCosmetics', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, category, itemId }),
      });
      const payload = (await readJsonResponse(response)) || {};
      if (!response.ok) throw new Error(payload.error || 'Could not update cosmetic.');
      if (payload.cosmetics) setCosmetics(payload.cosmetics);
      if (Number.isFinite(Number(payload.walletBalance))) {
        setWalletBalance(Math.max(0, Math.floor(Number(payload.walletBalance))));
      }
    } catch (err) {
      setShopError(err.message || 'Could not update cosmetic.');
    } finally {
      setShopBusy(false);
    }
  }, [practice]);

  const toggleDrawer = useCallback((name) => {
    setActiveDrawer((prev) => (prev === name ? null : name));
  }, []);

  if (loading) return <p className="text-sm text-slate-400">Loading Little Dicks Toolbox…</p>;
  if (error && !game) return <p className="text-sm text-rose-300">{error}</p>;

  const myTop10Best = (allTimeTop10 || [])
    .filter((r) => r && r.uid && r.uid === currentUserUid)
    .reduce((m, r) => Math.max(m, Math.floor(Number(r.distanceM) || 0)), 0);
  const personalBestM = Math.max(
    0,
    readToolboxBest(),
    serverPersonalBestM,
    Math.floor(Number(game?.distanceM) || 0),
    myTop10Best,
  );
  const v2Markers = (() => {
    const todayBest = leaderboard[0];
    return buildRecordMarkers({
      personalBestM,
      personalBestLabel: 'Your PR',
      todayBestM: todayBest?.distanceM || 0,
      todayBestName: todayBest?.fullName || '',
      allTimeBestM: allTimeRecord?.distanceM || 0,
      allTimeBestName: allTimeRecord?.fullName || '',
    });
  })();

  const alreadyDone = game?.status === 'won' && game?.roundComplete !== false;
  const forfeited = Boolean(game?.forfeited);
  const punished = Boolean(game?.punished);
  const investigate = Boolean(game?.investigate);
  const runCount = Math.max(1, Math.floor(Number(game?.runCount) || 1));
  const speedNerfed = punished;
  const modeLabel = game?.mode === 'allOrNothing' || mode === 'allOrNothing' ? 'All or nothing' : '3 goes';
  const rageReady = practice || Boolean(superRage?.available);
  const dailyTheme = practice ? practiceTheme : getToolboxDailyTheme(dayKey || todayKey);
  const isChristmasDaily = dailyTheme === 'christmas';
  const isHalloweenDaily = dailyTheme === 'halloween';
  const freshBonusReopen = Boolean(
    !alreadyDone
    && game?.bonusReopenReason
    && (!Array.isArray(game?.attempts) || game.attempts.length === 0),
  );

  const seasonalLabel = isChristmasDaily
    ? '🎄 Festive'
    : isHalloweenDaily
      ? '🎃 Spooky'
      : practice
        ? 'Practice'
        : null;

  const dailyDrawerOverlay = activeDrawer === 'brief' ? (
    <ToolboxBriefDrawer
      forecast={yardForecast}
      bounties={bounties}
      claimedBounties={claimedBounties}
      superRage={superRage}
      practice={practice}
      onClose={() => setActiveDrawer(null)}
    />
  ) : activeDrawer === 'shop' ? (
    <ToolboxShopDrawer
      skins={TOOLBOX_SKINS}
      trails={TOOLBOX_TRAILS}
      cosmetics={cosmetics}
      walletBalance={walletBalance}
      practice={practice}
      onAction={handleCosmeticAction}
      busy={shopBusy}
      error={shopError}
      onClose={() => setActiveDrawer(null)}
    />
  ) : null;

  const stageTitle = isChristmasDaily
    ? '🎄 Miracle on Lion Way'
    : isHalloweenDaily
      ? '🎃 Nightmare on Lion Way'
      : "Little Dick's Toolbox";

  const sharedTopBar = (
    <ToolboxTopBar
      forecast={yardForecast}
      bounties={bounties}
      claimedBounties={claimedBounties}
      walletBalance={walletBalance}
      activeDrawer={activeDrawer}
      onToggleDrawer={toggleDrawer}
      practice={practice}
      practiceTheme={practiceTheme}
      onPracticeTheme={setPracticeTheme}
      seasonalLabel={seasonalLabel}
    />
  );

  return (
    <div className="space-y-3 w-full max-w-none pb-2">
      <div className="px-3 sm:px-4 flex flex-wrap items-center justify-between gap-2">
        <FunDayPicker
          dayKey={dayKey}
          todayKey={todayKey}
          onChange={setDayKey}
          allowFuture={Boolean(isAdmin)}
          gameKey="toolboxkick"
        />
        {error ? <p className="text-xs text-rose-300">{error}</p> : null}
      </div>

      <IntroBubble
        open={introOpen}
        onClose={() => setIntroOpen(false)}
        halloween={isHalloweenDaily}
        christmas={isChristmasDaily}
      />

      {alreadyDone ? (
        <ToolboxWindowFrame topBar={sharedTopBar}>
          {dailyDrawerOverlay}
          <ToolboxScorecardStage
            game={game}
            modeLabel={modeLabel}
            distanceLabel={formatDistance(game?.distanceM || 0)}
            forfeited={forfeited}
            punished={punished}
            investigate={investigate}
            submitting={submitting}
            formatDistance={formatDistance}
            formatSpeed={(mph) => formatSpeedReadout(mph).label}
            formatAltitude={(alt) => formatAltitudeReadout(alt).label}
            badges={badgesFromHighlights(game?.highlights)}
            onOpenShop={() => setActiveDrawer('shop')}
            onOpenBrief={() => setActiveDrawer('brief')}
          />
        </ToolboxWindowFrame>
      ) : !mode ? (
        <ToolboxWindowFrame topBar={sharedTopBar}>
          {dailyDrawerOverlay}
          <ToolboxModeStage
            title={stageTitle}
            competitive={!practice}
            busy={starting}
            onPick={startRound}
            freshBonusReopen={freshBonusReopen}
            bonusBestLabel={formatDistance(game?.distanceM || 0)}
            punished={punished}
            runCount={runCount}
            forecast={yardForecast}
            bounties={bounties}
            claimedBounties={claimedBounties}
            onOpenBrief={() => setActiveDrawer('brief')}
          />
        </ToolboxWindowFrame>
      ) : (
        <ToolboxKickGame
          key={`${dayKey}-${mode}-${speedNerfed ? 'nerf' : 'clean'}-${punished ? 'pun' : 'free'}-${isChristmasDaily ? 'festive' : isHalloweenDaily ? 'spooky' : 'biomes'}-${runCount}`}
          mode={mode}
          competitive={!practice}
          halloween={isHalloweenDaily}
          christmas={isChristmasDaily}
          onRoundComplete={practice ? null : submitRound}
          superRageAvailable={rageReady}
          onActivateSuperRage={practice ? null : activateSuperRage}
          walletBalance={walletBalance}
          onBuyDoubleSpeed={practice ? null : buyDoubleSpeed}
          onWalletBalance={setWalletBalance}
          caughtCheating={false}
          punished={punished}
          forceV2
          dayKey={dayKey}
          recordMarkers={v2Markers}
          onFlightCoin={practice ? null : claimFlightCoin}
          yardForecast={yardForecast}
          bounties={bounties}
          claimedBounties={claimedBounties}
          onClaimBounty={practice ? null : claimBounty}
          leaderboard={leaderboard}
          personalBestM={personalBestM}
          worldRecord={allTimeRecord}
          currentUserUid={currentUserUid}
          cosmetics={cosmetics}
          activeDrawer={activeDrawer}
          onToggleDrawer={toggleDrawer}
          drawerOverlay={dailyDrawerOverlay}
          practice={practice}
          practiceTheme={practiceTheme}
          onPracticeTheme={setPracticeTheme}
          seasonalLabel={seasonalLabel}
          runNotice={
            freshBonusReopen
              ? 'Bonus round'
              : punished
                ? 'Punished (10%)'
                : (runCount > 1 ? `Run ${runCount}` : '')
          }
        />
      )}

      <div className="space-y-3 px-2 sm:px-4">
        {!practice && allTimeRecord ? (
          <div className="cl-dark-surface rounded-xl border border-amber-500/35 bg-gradient-to-r from-amber-500/12 via-slate-900/90 to-slate-900/90 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-300">
              🏆 All-time record
            </span>
            <p className="text-amber-50">
              <span className="font-bold tabular-nums">{allTimeRecord.resultLabel || formatDistance(allTimeRecord.distanceM)}</span>
              {' · '}
              {allTimeRecord.fullName}
              {allTimeRecord.uid === currentUserUid ? ' (you)' : ''}
              {allTimeRecord.dayKey ? <span className="text-slate-400"> · {allTimeRecord.dayKey}</span> : null}
            </p>
          </div>
        ) : null}

        {!practice && leaderboard.length ? (
          <div className="cl-dark-surface rounded-2xl border border-slate-700/80 bg-[#0b1220] overflow-hidden">
            <div className="px-4 py-2.5 bg-slate-950/90 border-b border-slate-800/90 flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-sky-200">
                Today&apos;s board
              </h3>
              <span className="text-[11px] text-slate-400 tabular-nums">
                {leaderboard.length} player{leaderboard.length === 1 ? '' : 's'}
              </span>
            </div>
            <ol className="divide-y divide-slate-800/80">
              {leaderboard.map((row) => (
                <FunLeaderboardRow
                  key={row.uid || row.rank}
                  row={row}
                  currentUserUid={currentUserUid}
                  resultText={row.resultLabel || formatDistance(row.distanceM)}
                  badges={badgesFromHighlights(row.highlights)}
                  metaText={[
                    row.forfeited ? 'quit/reload' : null,
                    row.investigate ? `investigate · ${row.runCount || 0} runs` : null,
                    row.punished ? 'punished' : null,
                    row.mode === 'allOrNothing' ? 'All or nothing' : '3 goes',
                    row.energyDrinkUsed ? 'energy drink' : null,
                  ].filter(Boolean).join(' · ')}
                />
              ))}
            </ol>
          </div>
        ) : !practice && alreadyDone ? (
          <p className="text-sm text-slate-500 text-center py-4">You&apos;re on the board — waiting for more kicks.</p>
        ) : null}

        {!practice && alreadyDone && allTimeTop10.length ? (
          <div className="cl-dark-surface rounded-2xl border border-amber-500/30 bg-[#0b1220] overflow-hidden">
            <div className="px-4 py-2.5 bg-slate-950/90 border-b border-slate-800/90 flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-amber-200">
                Wall of fame · top 10
              </h3>
            </div>
            <ol className="divide-y divide-slate-800/80">
              {allTimeTop10.map((row) => (
                <FunLeaderboardRow
                  key={`${row.uid}-${row.dayKey}-${row.rank}`}
                  row={{
                    ...row,
                    rank: row.rank,
                    medal: row.rank === 1 ? 'gold' : row.rank === 2 ? 'silver' : row.rank === 3 ? 'bronze' : null,
                  }}
                  currentUserUid={currentUserUid}
                  resultText={row.resultLabel || formatDistance(row.distanceM)}
                  metaText={[
                    row.dayKey || null,
                    row.mode === 'allOrNothing' ? 'All or nothing' : '3 goes',
                    row.energyDrinkUsed ? 'energy drink' : null,
                  ].filter(Boolean).join(' · ')}
                />
              ))}
            </ol>
          </div>
        ) : null}
      </div>
    </div>
  );
}

export default ToolboxKickSandbox;
