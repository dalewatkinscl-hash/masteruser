/**
 * Dick's Toolbox 2.0 — shared helpers (dev/sandbox first).
 * Daily wind is seeded from the London day key so every player shares conditions.
 */

export const TOOLBOX_V2_FEATURE_LIST = [
  {
    id: 'biomes',
    title: 'World Biomes',
    blurb: 'Crossfade from the UK Countryside across the English Channel, Europe, Sahara & Africa, Antarctica, Orbit, and Deep Space as you fly.',
  },
  {
    id: 'fair',
    title: 'Fair uniform attempts',
    blurb: 'All 3 goes share the exact same seeded course and steady daily wind — no punishing storm on go 3.',
  },
  {
    id: 'forecast',
    title: 'Daily yard forecast & bounties',
    blurb: 'A fresh shared modifier every weekday plus 2 bite-sized side bounties for bonus portal coins.',
  },
  {
    id: 'props',
    title: 'New workplace props',
    blurb: 'Chase the lost 10mm socket, hit MOT Workshop Ramps, blast through Coach Jet Washes, and trip Speed Camera vans.',
  },
  {
    id: 'cosmetics',
    title: 'Skins, trails & scorecards',
    blurb: 'Unlock cosmetic toolbox skins & flight trails with coins, race a live rival ticker, and show off run badges.',
  },
];

export const FLIGHT_COIN_AMOUNT = 5;
export const FLIGHT_COIN_MAX_SLOTS = 24;

/** FNV-1a style hash → uint32 seed from day key (+ optional salt). */
export function daySeed(dayKey, salt = '') {
  const str = `${String(dayKey || '1970-01-01')}|${salt}`;
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function mulberry32(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

/**
 * Uniform fair daily wind profile for all competitive attempts (1, 2, 3, All or Nothing).
 * Attempt 4+ (dev sandbox QTE practice) stays calm so you can focus on the tap.
 *
 * Angle: 0° = tailwind (+x downrange), 90° = lift, 180° = headwind (pushes back).
 */
function windDirLabel(angleDeg) {
  const ax = Math.cos((Number(angleDeg) || 0) * Math.PI / 180);
  if (ax < -0.35) return 'headwind';
  if (ax > 0.45) return 'tailwind';
  return 'crosswind';
}

export function windProfileForAttempt({
  dayKey,
  attempt = 1,
  maxAttempts = 3,
  forceTailwind = false,
}) {
  const att = Math.max(1, Math.floor(Number(attempt) || 1));
  void maxAttempts;
  if (att >= 4) {
    // Attempt 4+ (dev QTE practice): calm skies so you can focus on the tap
    return {
      mode: 'calm',
      label: 'QTE practice',
      angleDeg: 0,
      speed: 0,
      seed: daySeed(dayKey, 'qte-practice'),
    };
  }
  const rng = mulberry32(daySeed(dayKey, 'daily-wind'));
  if (forceTailwind) {
    const angleDeg = -10 + rng() * 30;
    const speed = 0.75 + rng() * 0.5;
    return {
      mode: 'steady',
      label: 'Steady tailwind',
      angleDeg,
      speed,
      seed: daySeed(dayKey, 'daily-wind'),
    };
  }
  // Balanced daily wind: 25% mild headwind, 35% cross/lift, 40% tailwind — identical across all 3 goes.
  const band = rng();
  let angleDeg;
  let speed;
  if (band < 0.25) {
    angleDeg = 145 + rng() * 50; // mild headwind
    speed = 0.35 + rng() * 0.3;
  } else if (band < 0.6) {
    angleDeg = 45 + rng() * 65; // cross / lift
    speed = 0.4 + rng() * 0.45;
  } else {
    angleDeg = -15 + rng() * 50; // tailwind
    speed = 0.5 + rng() * 0.55;
  }
  const dir = windDirLabel(angleDeg);
  return {
    mode: 'steady',
    label: `Steady ${dir}`,
    angleDeg,
    speed,
    seed: daySeed(dayKey, 'daily-wind'),
  };
}

/** Instantaneous wind force for physics + windsock UI. */
export function sampleWind(profile, frame = 0) {
  if (!profile || profile.mode === 'calm' || !(profile.speed > 0)) {
    return {
      mode: 'calm',
      label: 'Calm',
      angleDeg: 0,
      speed: 0,
      ax: 0,
      ay: 0,
    };
  }
  let angleDeg = Number(profile.angleDeg) || 0;
  let speed = Number(profile.speed) || 0;
  if (profile.mode === 'storm') {
    const swirl = Number(profile.swirl) || 0.03;
    const swirlAmp = Number(profile.swirlAmp) || 55;
    const pulse = Number(profile.pulse) || 0.02;
    angleDeg += Math.sin(frame * swirl) * swirlAmp;
    speed *= 0.65 + 0.55 * (0.5 + 0.5 * Math.sin(frame * pulse + 1.2));
  }
  const rad = (angleDeg * Math.PI) / 180;
  // 0° = push toolbox downrange (+x); 180° = headwind push-back (−x); 90° = lift.
  const ax = Math.cos(rad) * speed * 0.045;
  const ay = -Math.sin(rad) * speed * 0.028;
  return {
    mode: profile.mode,
    label: profile.label || (profile.mode === 'storm' ? 'Storm' : 'Wind'),
    angleDeg,
    speed,
    ax,
    ay,
  };
}

/**
 * Coin pickup distances — same for everyone on a given London day.
 * Spacing ~15–20 km, starting at 15 km.
 */
export function buildFlightCoinPlan(dayKey, { maxKm = 220 } = {}) {
  const rng = mulberry32(daySeed(dayKey, 'flight-coins'));
  const slots = [];
  let km = 15;
  let slot = 0;
  while (km <= maxKm && slot < FLIGHT_COIN_MAX_SLOTS) {
    slots.push({
      slot,
      km,
      amount: FLIGHT_COIN_AMOUNT,
    });
    km += 15 + rng() * 5;
    slot += 1;
  }
  return slots;
}

/**
 * Distance marker flags (metres from kick-off).
 * Dedupes when two records share nearly the same distance.
 */
export function buildRecordMarkers({
  personalBestM = 0,
  personalBestLabel = 'Your PR',
  todayBestM = 0,
  todayBestName = '',
  allTimeBestM = 0,
  allTimeBestName = '',
} = {}) {
  const markers = [];
  const push = (kind, distanceM, title, sub, color) => {
    const d = Math.floor(Number(distanceM) || 0);
    if (!(d > 80)) return;
    const clash = markers.some((m) => Math.abs(m.distanceM - d) < 40);
    if (clash) return;
    markers.push({ kind, distanceM: d, title, sub: sub || '', color });
  };
  push('pr', personalBestM, personalBestLabel, '', '#38bdf8');
  push(
    'today',
    todayBestM,
    "Today's best",
    todayBestName ? String(todayBestName).slice(0, 28) : '',
    '#fbbf24',
  );
  push(
    'record',
    allTimeBestM,
    'All-time best',
    allTimeBestName ? String(allTimeBestName).slice(0, 28) : '',
    '#f472b6',
  );
  return markers.sort((a, b) => a.distanceM - b.distanceM);
}
