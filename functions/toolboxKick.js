'use strict';

/**
 * Toolbox Kick — daily competitive helpers (distance leaderboard).
 * Super Rage = one energy drink per London week; everyone refills Monday.
 */

const TOOLBOX_KICK_LIVE_FROM = '2026-08-26';
/** Cap high enough for solar-system milestones; stay within Number.MAX_SAFE_INTEGER. */
const MAX_DISTANCE_M = 9_000_000_000_000_000;
const SUPER_RAGE_BOOST_PCT = 80;
const SUPER_RAGE_COLLECTION = 'toolbox_kick_powerups';

function getLondonDayKey(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/London',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

function addDaysToDayKey(dayKey, deltaDays) {
  const [year, month, day] = String(dayKey || '').split('-').map(Number);
  if (!year || !month || !day) return '';
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() + deltaDays);
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Monday (Europe/London week) containing this day key. */
function getLondonWeekStartDayKey(dayKey = getLondonDayKey()) {
  const key = String(dayKey || getLondonDayKey());
  const [year, month, day] = key.split('-').map(Number);
  if (!year || !month || !day) return key;
  const dow = new Date(Date.UTC(year, month - 1, day, 12)).getUTCDay(); // 0=Sun
  const daysFromMonday = dow === 0 ? 6 : dow - 1;
  return addDaysToDayKey(key, -daysFromMonday);
}

function getNextMondayDayKey(dayKey = getLondonDayKey()) {
  const weekStart = getLondonWeekStartDayKey(dayKey);
  return addDaysToDayKey(weekStart, 7);
}

function normalizeMode(mode) {
  return mode === 'allOrNothing' ? 'allOrNothing' : 'careful';
}

function serializeToolboxKickGame(data = {}) {
  const status = data.status || 'in_progress';
  const roundComplete = data.roundComplete === false
    ? false
    : (status === 'won' ? data.roundComplete !== false : Boolean(data.roundComplete));
  const runCount = Math.max(1, Math.floor(Number(data.runCount) || 1));
  return {
    dayKey: data.dayKey || '',
    status,
    mode: normalizeMode(data.mode),
    distanceM: clampDistance(data.distanceM),
    attempts: Array.isArray(data.attempts)
      ? data.attempts.map((n) => clampDistance(n))
      : [],
    energyDrinkUsed: Boolean(data.energyDrinkUsed),
    // Legacy flag — no longer auto-set on reload. Admin punishment still nerfs.
    caughtCheating: Boolean(data.caughtCheating),
    punished: Boolean(data.punished),
    roundComplete,
    bonusGoGranted: Boolean(data.bonusGoGranted),
    runCount,
    reloadCount: Math.max(0, Math.floor(Number(data.reloadCount) || 0)),
    extraRuns: Math.max(0, runCount - 1),
    // Soft threshold — bonus reopen days bump runCount without meaning cheat.
    investigate: runCount > 25,
    forfeited: Boolean(data.forfeited),
    forfeitReason: data.forfeitReason || null,
    bonusReopenReason: data.bonusReopenReason || null,
    highlights: data.highlights ? sanitizeToolboxHighlights(data.highlights) : null,
    startedAt: data.startedAt?.toDate?.()?.toISOString?.() || data.startedAt || null,
    completedAt: data.completedAt?.toDate?.()?.toISOString?.() || data.completedAt || null,
  };
}

/** Admin-punished players still get per-attempt live score logging. */
function isToolboxKickTrackedGame(data = {}) {
  return Boolean(data.punished);
}

function isToolboxKickRoundFullyDone(data = {}) {
  if (!data || data.status !== 'won') return false;
  if (data.roundComplete === false) return false;
  return true;
}

function compareToolboxKickRows(a, b) {
  if (b.distanceM !== a.distanceM) return b.distanceM - a.distanceM;
  const aAt = a.completedAt || '';
  const bAt = b.completedAt || '';
  return String(aAt).localeCompare(String(bAt));
}

/** Negative distances are valid — Little Dick can boot the toolbox back past the start. */
function formatDistanceLabel(metres) {
  const raw = clampDistance(metres);
  const m = Math.abs(raw);
  const sign = raw < 0 ? '−' : '';
  if (m < 1000) return `${sign}${m.toLocaleString('en-GB')} m`;
  const km = m / 1000;
  if (km >= 149_597_870) {
    const au = km / 149_597_870;
    return `${sign}${au >= 10 ? au.toFixed(1) : au.toFixed(2)} AU`;
  }
  if (km >= 1_000_000_000) return `${sign}${(km / 1_000_000_000).toFixed(2)} billion km`;
  if (km >= 1_000_000) return `${sign}${(km / 1_000_000).toFixed(1)} million km`;
  if (km >= 10_000) return `${sign}${Math.round(km).toLocaleString('en-GB')} km`;
  return `${sign}${km.toFixed(1)} km`;
}

function toolboxKickResultLabel(row) {
  if (row?.resultLabelOverride) return String(row.resultLabelOverride);
  if (row?.forfeited) return 'Forfeit · quit/reload';
  return formatDistanceLabel(row.distanceM);
}

/**
 * Record an extra start/reload without auto-punishing.
 * Speeds stay normal; runCount > 3 is flagged for investigation.
 */
function markToolboxKickExtraRun(existing = {}, { FieldValue, reason = 'reload' } = {}) {
  const prevRuns = Math.max(1, Math.floor(Number(existing.runCount) || 1));
  const prevReloads = Math.max(0, Math.floor(Number(existing.reloadCount) || 0));
  const runEntry = {
    at: new Date().toISOString(),
    reason,
    distanceMAtTime: clampDistance(existing.distanceM),
    attemptsAtTime: Array.isArray(existing.attempts)
      ? existing.attempts.map((n) => clampDistance(n))
      : [],
  };
  const priorRuns = Array.isArray(existing.runs) ? existing.runs.slice(-20) : [];
  return {
    runCount: prevRuns + 1,
    reloadCount: prevReloads + 1,
    lastRunReason: reason,
    runs: [...priorRuns, runEntry],
    // Clear any legacy auto-cheat flag so players are not stuck at 10% speed.
    caughtCheating: false,
    cheatReason: null,
    updatedAt: FieldValue ? FieldValue.serverTimestamp() : new Date().toISOString(),
  };
}

/** @deprecated — kept for older call sites; prefer markToolboxKickExtraRun. */
function markToolboxKickCaughtCheating(existing = {}, opts = {}) {
  return markToolboxKickExtraRun(existing, opts);
}

/** Shame score when a competitive round is abandoned (legacy). */
const TOOLBOX_KICK_FORFEIT_DISTANCE_M = 0;

function buildToolboxKickForfeitPayload({
  existing = {},
  uid,
  fullName,
  email,
  dayKey,
  reason = 'abandoned',
  FieldValue,
}) {
  return {
    uid: uid || existing.uid || '',
    fullName: fullName || existing.fullName || 'Colleague',
    email: email || existing.email || '',
    dayKey: dayKey || existing.dayKey || '',
    status: 'won',
    mode: normalizeMode(existing.mode),
    distanceM: TOOLBOX_KICK_FORFEIT_DISTANCE_M,
    attempts: Array.isArray(existing.attempts) && existing.attempts.length
      ? existing.attempts
      : [TOOLBOX_KICK_FORFEIT_DISTANCE_M],
    energyDrinkUsed: Boolean(existing.energyDrinkUsed),
    caughtCheating: true,
    forfeited: true,
    forfeitReason: reason,
    completedAt: FieldValue ? FieldValue.serverTimestamp() : new Date().toISOString(),
    updatedAt: FieldValue ? FieldValue.serverTimestamp() : new Date().toISOString(),
  };
}

function serializeToolboxKickAllTimeRecord(row) {
  if (!row || !row.uid) return null;
  return {
    uid: row.uid,
    fullName: row.fullName || 'Colleague',
    distanceM: clampDistance(row.distanceM),
    dayKey: row.dayKey || '',
    mode: normalizeMode(row.mode),
    energyDrinkUsed: Boolean(row.energyDrinkUsed),
    completedAt: row.completedAt || null,
    resultLabel: formatDistanceLabel(row.distanceM),
  };
}

/**
 * From won-game docs, find the overall WR and each player's personal best.
 */
function collectToolboxKickRecords(docs = []) {
  let worldRecord = null;
  const personalBests = new Map();

  docs.forEach((doc) => {
    const data = typeof doc.data === 'function' ? (doc.data() || {}) : (doc || {});
    if ((data.status || '') !== 'won') return;
    if (data.forfeited) return;
    if (data.shameScore) return;
    const distanceM = clampDistance(data.distanceM);
    const uid = data.uid || doc.id || '';
    if (!uid) return;
    const completedAt = data.completedAt?.toDate?.()?.toISOString?.()
      || data.completedAt
      || null;
    const entry = {
      uid,
      fullName: data.fullName || 'Colleague',
      distanceM,
      dayKey: data.dayKey || '',
      mode: normalizeMode(data.mode),
      energyDrinkUsed: Boolean(data.energyDrinkUsed),
      completedAt,
    };

    if (!worldRecord || compareToolboxKickRows(entry, worldRecord) < 0) {
      worldRecord = entry;
    }
    const prev = personalBests.get(uid);
    if (!prev || compareToolboxKickRows(entry, prev) < 0) {
      personalBests.set(uid, entry);
    }
  });

  return {
    worldRecord: serializeToolboxKickAllTimeRecord(worldRecord),
    personalBests,
  };
}

/** Best individual kicks ever — top N by distance (one row per kick, not per player). */
function collectToolboxKickAllTimeTop(docs = [], limit = 10) {
  const entries = [];

  docs.forEach((doc) => {
    const data = typeof doc.data === 'function' ? (doc.data() || {}) : (doc || {});
    if ((data.status || '') !== 'won') return;
    if (data.forfeited) return;
    if (data.shameScore) return;
    const distanceM = clampDistance(data.distanceM);
    const uid = data.uid || doc.id || '';
    if (!uid) return;
    const completedAt = data.completedAt?.toDate?.()?.toISOString?.()
      || data.completedAt
      || null;
    entries.push({
      uid,
      fullName: data.fullName || 'Colleague',
      distanceM,
      dayKey: data.dayKey || '',
      mode: normalizeMode(data.mode),
      energyDrinkUsed: Boolean(data.energyDrinkUsed),
      completedAt,
    });
  });

  entries.sort(compareToolboxKickRows);
  return entries.slice(0, Math.max(1, limit)).map((row, index) => ({
    rank: index + 1,
    ...serializeToolboxKickAllTimeRecord(row),
  }));
}

function clampDistance(value) {
  const n = Math.floor(Number(value));
  if (!Number.isFinite(n)) return 0;
  return Math.max(-MAX_DISTANCE_M, Math.min(MAX_DISTANCE_M, n));
}

function parseUsedAt(raw) {
  if (!raw) return null;
  if (typeof raw.toDate === 'function') {
    const d = raw.toDate();
    return d instanceof Date && !Number.isNaN(d.getTime()) ? d : null;
  }
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? null : d;
}

function resolveUsedWeekKey(docData = {}) {
  if (docData.lastUsedWeekKey && /^\d{4}-\d{2}-\d{2}$/.test(String(docData.lastUsedWeekKey))) {
    return String(docData.lastUsedWeekKey);
  }
  if (docData.lastUsedDayKey && /^\d{4}-\d{2}-\d{2}$/.test(String(docData.lastUsedDayKey))) {
    return getLondonWeekStartDayKey(docData.lastUsedDayKey);
  }
  const last = parseUsedAt(docData.lastUsedAt);
  if (last) return getLondonWeekStartDayKey(getLondonDayKey(last));
  return null;
}

/**
 * One energy drink per London Mon–Sun week. Everyone refills on Monday.
 */
function getSuperRageStatus(docData = {}, dayKey = getLondonDayKey()) {
  const todayKey = /^\d{4}-\d{2}-\d{2}$/.test(String(dayKey)) ? dayKey : getLondonDayKey();
  const weekKey = getLondonWeekStartDayKey(todayKey);
  const refillDayKey = getNextMondayDayKey(todayKey);
  const usedWeekKey = resolveUsedWeekKey(docData);
  const usedThisWeek = Boolean(usedWeekKey && usedWeekKey === weekKey);

  return {
    available: !usedThisWeek,
    usedThisWeek,
    weekKey,
    refillDayKey,
    availableAt: usedThisWeek ? `${refillDayKey}T00:00:00+01:00` : null,
    boostPct: SUPER_RAGE_BOOST_PCT,
    refillLabel: 'Monday',
  };
}

const TOOLBOX_COSMETICS_COLLECTION = 'toolbox_kick_cosmetics';

function daySeed(dayKey, salt = '') {
  const str = `${String(dayKey || '1970-01-01')}|${salt}`;
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

const YARD_FORECASTS = [
  { id: 'tea_break', label: 'Tea Break Rush', icon: '☕', blurb: '2× Smoking Driver spawns across the yard', smokerRateMult: 2.0 },
  { id: 'bouncy_bins', label: 'Bouncy Bin Day', icon: '🗑️', blurb: 'Rubbish sacks bounce +25% higher and spawn more often', sackBounceMult: 1.25, sackRateMult: 1.35 },
  { id: 'mot_day', label: 'MOT Inspection Day', icon: '🔧', blurb: '2× Workshop Ramps and Coach Jet Washes', rampRateMult: 2.2, washRateMult: 1.8 },
  { id: 'low_gravity', label: 'Low-Gravity Yard', icon: '🪶', blurb: 'Lighter gravity for soaring trajectories', gravityOverride: 0.165 },
  { id: 'slick_tarmac', label: 'Slick Tarmac', icon: '🧊', blurb: 'Lower ground friction — slides stretch further', groundDragOverride: 0.962, frictionOverride: 0.99 },
  { id: 'northampton_express', label: 'Northampton Express', icon: '💨', blurb: 'Guaranteed brisk tailwind pushing every kick downrange', forceTailwind: true },
];

function getDailyYardForecast(dayKey) {
  const rng = mulberry32(daySeed(dayKey, 'yard-forecast'));
  const idx = Math.floor(rng() * YARD_FORECASTS.length);
  return YARD_FORECASTS[idx] || YARD_FORECASTS[0];
}

const DAILY_BOUNTY_POOL = [
  { id: 'hit_3_sacks', label: 'Bounce off 3 rubbish sacks in one kick', coins: 15 },
  { id: 'hit_ramp', label: 'Launch off an MOT Workshop Ramp', coins: 10 },
  { id: 'hit_wash', label: 'Blast through a Coach Jet Wash', coins: 10 },
  { id: 'oil_slide', label: 'Get coated in oil and slide 100 m on the ground', coins: 15 },
  { id: 'air_combo_3', label: 'Chain a 3× Airborne Combo', coins: 15 },
  { id: 'reach_wootton', label: 'Reach Wootton (5 km) in a single kick', coins: 15 },
  { id: 'perfect_lock', label: 'Lock 100% Power or a 45° Angle', coins: 10 },
  { id: 'no_drink_1km', label: 'Clear 1 km without an Energy Drink', coins: 10 },
];

function getDailyBounties(dayKey) {
  const rng = mulberry32(daySeed(dayKey, 'daily-bounties'));
  const pool = [...DAILY_BOUNTY_POOL];
  const picked = [];
  while (picked.length < 2 && pool.length > 0) {
    const idx = Math.floor(rng() * pool.length);
    picked.push(pool.splice(idx, 1)[0]);
  }
  return picked;
}

const TOOLBOX_SKINS_CATALOG = {
  classic: { id: 'classic', name: 'Classic Brass', cost: 0 },
  ducttape: { id: 'ducttape', name: 'Duct-Taped Box', cost: 50 },
  chrome: { id: 'chrome', name: 'Chrome Snap-on', cost: 75 },
  milk_crate: { id: 'milk_crate', name: 'Milk Crate', cost: 100 },
  gold: { id: 'gold', name: 'Solid Gold', cost: 200 },
  rocket: { id: 'rocket', name: 'Rocket Box', cost: 250 },
};

const TOOLBOX_TRAILS_CATALOG = {
  classic: { id: 'classic', name: 'Classic Motion', cost: 0 },
  sparks: { id: 'sparks', name: 'Angle Grinder Sparks', cost: 60 },
  exhaust: { id: 'exhaust', name: 'Diesel Exhaust', cost: 80 },
  rainbow: { id: 'rainbow', name: 'Rainbow Ribbon', cost: 120 },
  sockets: { id: 'sockets', name: '10mm Shower', cost: 150 },
};

const ALLOWED_HIGHLIGHT_BADGES = new Set([
  'chelle',
  'macan',
  'dodgedDick',
  'snakeEyes',
  'socket10mm',
  'perfectLaunch',
  'doubleSpeed',
  'speedCam',
]);

function sanitizeToolboxHighlights(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const peakMph = Math.max(0, Math.min(100000, Math.round(Number(raw.peakMph) || 0)));
  const peakAltM = Math.max(0, Math.min(1000000000, Math.round(Number(raw.peakAltM) || 0)));
  const maxCombo = Math.max(0, Math.min(999, Math.floor(Number(raw.maxCombo) || 0)));
  const landmark = String(raw.landmark || '').trim().slice(0, 48);
  const rawBadges = Array.isArray(raw.badges) ? raw.badges : [];
  const badges = [...new Set(
    rawBadges.map((b) => String(b || '').trim()).filter((b) => ALLOWED_HIGHLIGHT_BADGES.has(b)),
  )].slice(0, 8);
  const maxFlashMph = Math.max(0, Math.min(100000, Math.round(Number(raw.maxFlashMph) || 0)));
  const flashLocation = String(raw.flashLocation || '').trim().slice(0, 48);
  const rawTicketReward = String(raw.speedTicketReward || '').trim();
  const speedTicketReward = (rawTicketReward === 'bonus_go' || rawTicketReward === 'coins')
    ? rawTicketReward
    : '';
  return {
    peakMph,
    peakAltM,
    maxCombo,
    landmark,
    badges,
    ...(maxFlashMph > 0 ? { maxFlashMph } : {}),
    ...(flashLocation ? { flashLocation } : {}),
    ...(speedTicketReward ? { speedTicketReward } : {}),
  };
}

function normalizeToolboxCosmetics(raw = {}) {
  const rawSkins = Array.isArray(raw.ownedSkins) ? raw.ownedSkins : [];
  const ownedSkins = [...new Set(['classic', ...rawSkins.filter((id) => Boolean(TOOLBOX_SKINS_CATALOG[id]))])];
  const equippedSkin = ownedSkins.includes(raw.equippedSkin) ? raw.equippedSkin : 'classic';
  const rawTrails = Array.isArray(raw.ownedTrails) ? raw.ownedTrails : [];
  const ownedTrails = [...new Set(['classic', ...rawTrails.filter((id) => Boolean(TOOLBOX_TRAILS_CATALOG[id]))])];
  const equippedTrail = ownedTrails.includes(raw.equippedTrail) ? raw.equippedTrail : 'classic';
  return {
    ownedSkins,
    equippedSkin,
    ownedTrails,
    equippedTrail,
  };
}

module.exports = {
  TOOLBOX_KICK_LIVE_FROM,
  SUPER_RAGE_BOOST_PCT,
  SUPER_RAGE_COLLECTION,
  TOOLBOX_COSMETICS_COLLECTION,
  TOOLBOX_KICK_FORFEIT_DISTANCE_M,
  getLondonDayKey,
  addDaysToDayKey,
  getLondonWeekStartDayKey,
  getNextMondayDayKey,
  normalizeMode,
  serializeToolboxKickGame,
  isToolboxKickTrackedGame,
  isToolboxKickRoundFullyDone,
  compareToolboxKickRows,
  formatDistanceLabel,
  toolboxKickResultLabel,
  serializeToolboxKickAllTimeRecord,
  collectToolboxKickRecords,
  collectToolboxKickAllTimeTop,
  markToolboxKickCaughtCheating,
  markToolboxKickExtraRun,
  buildToolboxKickForfeitPayload,
  clampDistance,
  getSuperRageStatus,
  daySeed,
  mulberry32,
  YARD_FORECASTS,
  getDailyYardForecast,
  DAILY_BOUNTY_POOL,
  getDailyBounties,
  TOOLBOX_SKINS_CATALOG,
  TOOLBOX_TRAILS_CATALOG,
  ALLOWED_HIGHLIGHT_BADGES,
  sanitizeToolboxHighlights,
  normalizeToolboxCosmetics,
};
