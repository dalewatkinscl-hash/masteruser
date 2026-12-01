/**
 * Fun weekday rotation — mirrors functions/funRotation.js (Europe/London day keys).
 * Hardcoded defaults; live settings come from /api/getFunRotation.
 */

export const FUN_GAMES_BASE = [
  { key: 'trivia', label: 'Daily Trivia' },
  { key: 'wordle', label: 'Daily Wordle' },
  { key: 'nonogram', label: 'Daily Nonogram' },
  { key: 'sokoban', label: 'Daily Sokoban' },
  { key: 'boggle', label: 'Daily Boggle' },
  { key: 'connections', label: 'Daily Connections' },
];

export const ENCLOSE_LIVE_FROM = '2026-08-04';
export const ENCLOSE_GAME = { key: 'enclose', label: 'Daily Enclose' };

export const LETTERBOX_LIVE_FROM = '2026-08-05';
export const LETTERBOX_GAME = { key: 'letterbox', label: 'Daily Letter Box' };

export const PIPES_LIVE_FROM = '2026-08-26';
export const PIPES_GAME = { key: 'pipes', label: 'Daily Pipes' };

export const TOOLBOX_KICK_LIVE_FROM = '2026-08-26';
export const TOOLBOX_HALLOWEEN_LIVE_FROM = '2026-10-20';
export const TOOLBOX_CHRISTMAS_LIVE_FROM = '2026-11-11';
export const TOOLBOX_KICK_GAME = { key: 'toolboxkick', label: 'Little Dicks Toolbox' };

/** Live on Fun from this London day key. */
export const WANTED_LIVE_FROM = '2026-09-08';
export const WANTED_GAME = { key: 'wanted', label: 'Daily Wanted' };

/** Always offered on Fun from this London day (not counted in weekday sit-outs). */
export const COUNTRY_HOLES_LIVE_FROM = '2026-10-14';
export const COUNTRY_HOLES_GAME = { key: 'countryholes', label: 'Country Holes' };

/** Always offered on Fun from this London day (not counted in weekday sit-outs). */
export const COACH_PARK_LIVE_FROM = '2026-11-25';
export const COACH_PARK_GAME = { key: 'coachpark', label: 'Coach Park' };

/** Soft launch / O×5 secret unlock from this day. */
export const STACK_WALK_PREVIEW_FROM = '2026-09-18';
/** Joins Fun rotation (normal play) from this Europe/London day. */
export const STACK_WALK_LIVE_FROM = '2026-09-19';
export const STACK_WALK_GAME = { key: 'stackwalk', label: "O Dell's Amazon Run" };

export const PERMANENT_FUN_FROM = '2026-08-27';

export const DEFAULT_PERMANENT_GAME_KEYS = ['wordle', 'toolboxkick', 'wanted', 'boggle', 'connections'];
export const DEFAULT_ROTATED_DAILY_COUNT = 4;

/** @deprecated Prefer DEFAULT_PERMANENT_GAME_KEYS. */
export const PERMANENT_GAME_KEYS = DEFAULT_PERMANENT_GAME_KEYS;

export const FUN_GAME_ROSTER = [
  ...FUN_GAMES_BASE,
  ENCLOSE_GAME,
  LETTERBOX_GAME,
  PIPES_GAME,
  TOOLBOX_KICK_GAME,
  WANTED_GAME,
  STACK_WALK_GAME,
  COUNTRY_HOLES_GAME,
  COACH_PARK_GAME,
];

export const ROTATION_START_DAY_KEY = '2026-08-03';
export const ROTATION_START = ROTATION_START_DAY_KEY;

/** @deprecated Prefer rotatedDailyCount + permanent keys. */
export const DAILY_GAME_COUNT = DEFAULT_PERMANENT_GAME_KEYS.length + DEFAULT_ROTATED_DAILY_COUNT;

const DAY_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;
const ALL_ROSTER_KEYS = FUN_GAME_ROSTER.map((g) => g.key);

/** Live settings from /api/getFunRotation — keeps FunDayPicker in sync with the server. */
let clientRotationSettings = null;

export function getDefaultRotationSettings() {
  return {
    permanentGameKeys: [...DEFAULT_PERMANENT_GAME_KEYS],
    rotatedDailyCount: DEFAULT_ROTATED_DAILY_COUNT,
    source: 'default',
  };
}

export function setClientRotationSettings(raw) {
  if (!raw || typeof raw !== 'object') {
    clientRotationSettings = null;
    return null;
  }
  clientRotationSettings = normalizeRotationSettings({
    ...raw,
    source: raw.source || 'api',
  });
  return clientRotationSettings;
}

export function getClientRotationSettings() {
  return clientRotationSettings || getDefaultRotationSettings();
}

export function normalizeRotationSettings(raw = {}) {
  const defaults = getDefaultRotationSettings();
  const allowed = new Set(ALL_ROSTER_KEYS);
  const rawPermanent = Array.isArray(raw.permanentGameKeys)
    ? raw.permanentGameKeys.map((k) => String(k || '').trim()).filter(Boolean)
    : null;
  // Drop removed games (e.g. legacy coinflip) before validating.
  let permanentGameKeys = rawPermanent
    ? rawPermanent.filter((k) => allowed.has(k))
    : [...defaults.permanentGameKeys];
  permanentGameKeys = [...new Set(permanentGameKeys)];

  // Upgrade pre-stackwalk / coinflip-era defaults so Boggle + Connections stay permanent.
  const oldDefault = permanentGameKeys.length === 3
    && permanentGameKeys.includes('wordle')
    && permanentGameKeys.includes('toolboxkick')
    && permanentGameKeys.includes('wanted');
  const droppedUnknown = Array.isArray(rawPermanent)
    && rawPermanent.some((k) => !allowed.has(k));
  const missingModernPermanents = !permanentGameKeys.includes('boggle')
    || !permanentGameKeys.includes('connections');
  if (oldDefault || (droppedUnknown && missingModernPermanents && permanentGameKeys.includes('wordle'))) {
    permanentGameKeys = [...defaults.permanentGameKeys];
  }

  let rotatedDailyCount = Number(raw.rotatedDailyCount);
  if (!Number.isFinite(rotatedDailyCount)) {
    rotatedDailyCount = defaults.rotatedDailyCount;
  }
  if (droppedUnknown && missingModernPermanents && rotatedDailyCount === 5) {
    rotatedDailyCount = defaults.rotatedDailyCount;
  }
  rotatedDailyCount = Math.max(0, Math.min(ALL_ROSTER_KEYS.length, Math.floor(rotatedDailyCount)));

  return {
    permanentGameKeys,
    rotatedDailyCount,
    source: raw.source || 'client',
    updatedAt: raw.updatedAt || null,
    updatedByUid: raw.updatedByUid || null,
    updatedByName: raw.updatedByName || null,
  };
}

export function getRosterForDay(dayKey) {
  const key = String(dayKey || '');
  const roster = [...FUN_GAMES_BASE];
  if (key >= ENCLOSE_LIVE_FROM) roster.push(ENCLOSE_GAME);
  if (key >= LETTERBOX_LIVE_FROM) roster.push(LETTERBOX_GAME);
  if (key >= PIPES_LIVE_FROM) roster.push(PIPES_GAME);
  if (key >= TOOLBOX_KICK_LIVE_FROM) roster.push(TOOLBOX_KICK_GAME);
  if (key >= WANTED_LIVE_FROM) roster.push(WANTED_GAME);
  if (key >= STACK_WALK_LIVE_FROM) roster.push(STACK_WALK_GAME);
  if (key >= COUNTRY_HOLES_LIVE_FROM) roster.push(COUNTRY_HOLES_GAME);
  if (key >= COACH_PARK_LIVE_FROM) roster.push(COACH_PARK_GAME);
  return roster;
}

export function isEncloseLive(dayKey) {
  return String(dayKey || '') >= ENCLOSE_LIVE_FROM;
}

export function isEnclosePracticeDay(dayKey) {
  return DAY_KEY_RE.test(String(dayKey || '')) && !isWeekendDayKey(dayKey) && !isEncloseLive(dayKey);
}

export function isLetterboxLive(dayKey) {
  return String(dayKey || '') >= LETTERBOX_LIVE_FROM;
}

export function isLetterboxPracticeDay(dayKey) {
  return DAY_KEY_RE.test(String(dayKey || '')) && !isWeekendDayKey(dayKey) && !isLetterboxLive(dayKey);
}

export function isPipesLive(dayKey) {
  return String(dayKey || '') >= PIPES_LIVE_FROM;
}

export function isPipesPracticeDay(dayKey) {
  return DAY_KEY_RE.test(String(dayKey || '')) && !isWeekendDayKey(dayKey) && !isPipesLive(dayKey);
}

export function isToolboxKickLive(dayKey) {
  return String(dayKey || '') >= TOOLBOX_KICK_LIVE_FROM;
}

export function isWantedLive(dayKey) {
  return String(dayKey || '') >= WANTED_LIVE_FROM;
}

export function isStackWalkLive(dayKey) {
  return String(dayKey || '') >= STACK_WALK_LIVE_FROM;
}

export function isStackWalkPreviewDay(dayKey) {
  const key = String(dayKey || '');
  return key >= STACK_WALK_PREVIEW_FROM && key < STACK_WALK_LIVE_FROM;
}

export function isCoachParkLive(dayKey) {
  return String(dayKey || '') >= COACH_PARK_LIVE_FROM;
}

export function addDaysToDayKey(dayKey, deltaDays) {
  const [year, month, day] = String(dayKey || '').split('-').map(Number);
  if (!year || !month || !day) return '';
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() + deltaDays);
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function weekdayIndexUtc(dayKey) {
  const [year, month, day] = String(dayKey || '').split('-').map(Number);
  if (!year || !month || !day) return -1;
  return new Date(Date.UTC(year, month - 1, day, 12)).getUTCDay();
}

export function isWeekendDayKey(dayKey) {
  const dow = weekdayIndexUtc(dayKey);
  return dow === 0 || dow === 6;
}

export function isWeekdayDayKey(dayKey) {
  return DAY_KEY_RE.test(String(dayKey || '')) && !isWeekendDayKey(dayKey);
}

function weekdayOrdinalFromRotationStart(dayKey) {
  if (!DAY_KEY_RE.test(String(dayKey || '')) || dayKey < ROTATION_START_DAY_KEY) return -1;
  let cursor = ROTATION_START_DAY_KEY;
  let ordinal = 0;
  while (cursor < dayKey) {
    if (isWeekdayDayKey(cursor)) ordinal += 1;
    cursor = addDaysToDayKey(cursor, 1);
    if (!cursor) return -1;
  }
  if (!isWeekdayDayKey(dayKey)) return -1;
  return ordinal;
}

function pickDailyGames(rosterKeys, ordinal, dailyCount) {
  const n = rosterKeys.length;
  const count = Math.max(0, Math.min(n, Number(dailyCount) || 0));
  if (n <= count || ordinal < 0) {
    return { games: [...rosterKeys], sitOuts: [] };
  }
  const sitOutCount = n - count;
  // Evenly space sit-outs around the pool (offset by day) so adjacent games
  // aren't dunked together for a whole week.
  const used = new Set();
  const sitOuts = [];
  for (let i = 0; i < sitOutCount; i += 1) {
    let idx = (Math.floor((i * n) / sitOutCount) + ordinal) % n;
    let guard = 0;
    while (used.has(idx) && guard < n) {
      idx = (idx + 1) % n;
      guard += 1;
    }
    used.add(idx);
    sitOuts.push(rosterKeys[idx]);
  }
  const sitOutSet = new Set(sitOuts);
  return {
    games: rosterKeys.filter((g) => !sitOutSet.has(g)),
    sitOuts,
  };
}

function alwaysOnGameKeys(dayKey, rosterKeys) {
  const keys = [];
  if (dayKey >= COUNTRY_HOLES_LIVE_FROM && rosterKeys.includes('countryholes')) {
    keys.push('countryholes');
  }
  if (dayKey >= COACH_PARK_LIVE_FROM && rosterKeys.includes('coachpark')) {
    keys.push('coachpark');
  }
  return keys;
}

function pickGamesForDay(rosterKeys, ordinal, dayKey, settings) {
  const permanentKeys = (settings.permanentGameKeys || [])
    .filter((k) => rosterKeys.includes(k));
  const usePermanent = dayKey >= PERMANENT_FUN_FROM;
  const alwaysOn = alwaysOnGameKeys(dayKey, rosterKeys);
  const permanent = [...new Set([...(usePermanent ? permanentKeys : []), ...alwaysOn])];
  const rotating = rosterKeys.filter((k) => !permanent.includes(k));

  let rotatedCount = Number(settings.rotatedDailyCount);
  if (!Number.isFinite(rotatedCount)) rotatedCount = DEFAULT_ROTATED_DAILY_COUNT;

  if (!usePermanent) {
    rotatedCount = permanentKeys.length + Math.max(0, Math.floor(rotatedCount));
    return pickDailyGames(rosterKeys, ordinal, rotatedCount);
  }

  const picked = pickDailyGames(rotating, ordinal, Math.floor(rotatedCount));
  return {
    games: [...permanent, ...picked.games],
    sitOuts: picked.sitOuts,
  };
}

export function nextMondayDayKey(fromDayKey) {
  let cursor = String(fromDayKey || '');
  for (let i = 0; i < 8; i += 1) {
    if (weekdayIndexUtc(cursor) === 1) return cursor;
    cursor = addDaysToDayKey(cursor, 1);
  }
  return cursor;
}

function countWordFor(n) {
  if (n === 5) return 'five';
  if (n === 6) return 'six';
  if (n === 7) return 'seven';
  if (n === 8) return 'eight';
  return String(n);
}

export function getFunRotationForDay(dayKey, settingsInput = null) {
  const key = DAY_KEY_RE.test(String(dayKey || '')) ? dayKey : '';
  const settings = normalizeRotationSettings(
    settingsInput || clientRotationSettings || getDefaultRotationSettings(),
  );

  if (!key || isWeekendDayKey(key)) {
    const monday = nextMondayDayKey(key || '2026-08-03');
    return {
      dayKey: key,
      closed: true,
      reason: 'weekend',
      message: `Fun games are weekday-only — back Monday ${monday}.`,
      games: [],
      sitOut: null,
      sitOuts: [],
      rotationActive: Boolean(key && key >= ROTATION_START_DAY_KEY),
      labels: [],
      nextOpenDayKey: monday,
      permanentGameKeys: settings.permanentGameKeys,
      rotatedDailyCount: settings.rotatedDailyCount,
      encloseLive: Boolean(key && key >= ENCLOSE_LIVE_FROM),
      enclosePractice: false,
      letterboxLive: Boolean(key && key >= LETTERBOX_LIVE_FROM),
      letterboxPractice: false,
      pipesLive: Boolean(key && key >= PIPES_LIVE_FROM),
      pipesPractice: false,
      toolboxKickLive: Boolean(key && key >= TOOLBOX_KICK_LIVE_FROM),
      wantedLive: Boolean(key && key >= WANTED_LIVE_FROM),
      stackWalkLive: Boolean(key && key >= STACK_WALK_LIVE_FROM),
      countryHolesLive: Boolean(key && key >= COUNTRY_HOLES_LIVE_FROM),
      coachParkLive: Boolean(key && key >= COACH_PARK_LIVE_FROM),
    };
  }

  const roster = getRosterForDay(key);
  const rosterKeys = roster.map((g) => g.key);
  const rotationActive = key >= ROTATION_START_DAY_KEY;
  let sitOuts = [];
  let games = [...rosterKeys];

  if (rotationActive) {
    const ordinal = weekdayOrdinalFromRotationStart(key);
    const picked = pickGamesForDay(rosterKeys, ordinal, key, settings);
    games = picked.games;
    sitOuts = picked.sitOuts;
  }

  const sitOut = sitOuts[0] || null;
  const labelMap = Object.fromEntries(FUN_GAME_ROSTER.map((g) => [g.key, g.label]));
  const sitOutLabels = sitOuts.map((g) => labelMap[g] || g);
  const countWord = countWordFor(games.length);
  return {
    dayKey: key,
    closed: false,
    reason: 'ok',
    message: sitOuts.length
      ? `Today’s ${countWord}: ${games.map((g) => labelMap[g]).join(', ')}. Sitting out: ${sitOutLabels.join(', ')}.`
      : `All ${rosterKeys.length} daily games are on today.`,
    games,
    sitOut,
    sitOuts,
    rotationActive,
    labels: games.map((g) => ({ key: g, label: labelMap[g] })),
    nextOpenDayKey: key,
    permanentGameKeys: settings.permanentGameKeys,
    rotatedDailyCount: settings.rotatedDailyCount,
    encloseLive: key >= ENCLOSE_LIVE_FROM,
    enclosePractice: key < ENCLOSE_LIVE_FROM && !isWeekendDayKey(key),
    letterboxLive: key >= LETTERBOX_LIVE_FROM,
    letterboxPractice: key < LETTERBOX_LIVE_FROM && !isWeekendDayKey(key),
    pipesLive: key >= PIPES_LIVE_FROM,
    pipesPractice: key < PIPES_LIVE_FROM && !isWeekendDayKey(key),
    toolboxKickLive: key >= TOOLBOX_KICK_LIVE_FROM,
    wantedLive: key >= WANTED_LIVE_FROM,
    stackWalkLive: key >= STACK_WALK_LIVE_FROM,
    countryHolesLive: key >= COUNTRY_HOLES_LIVE_FROM,
    coachParkLive: key >= COACH_PARK_LIVE_FROM,
  };
}

export function isGameAvailableOnDay(gameKey, dayKey, settings = null) {
  const rotation = getFunRotationForDay(dayKey, settings);
  if (rotation.closed) return false;
  return rotation.games.includes(String(gameKey || ''));
}
