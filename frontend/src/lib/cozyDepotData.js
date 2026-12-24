/**
 * Country Lion Depot (Coach Depot v2 — Cozy)
 * Core game data, balanced economy, 4 cozy eras, 12-sprite unified catalog,
 * routes, milestones, and localStorage persistence.
 */

export const STORAGE_KEY = 'cozy-coach-depot-v2';
export const GRID_SIZE = 10;
export const GATE_TILE = { x: 5, y: 6 };
export const INITIAL_HQ = { x: 4, y: 4 };
export const MAX_CHARM_TIP_PCT = 40;

export const SPRITE_BASE = '/cozy-depot/sprites';
export const SPRITE_VER = 'v2';

export const SPRITE_FILES = {
  hq_age1: 'hq_age1.png',
  hq_age2: 'hq_age2.png',
  hq_age3: 'hq_age3.png',
  workshop: 'workshop.png',
  fuel: 'fuel.png',
  canteen: 'canteen.png',
  decor_gate: 'decor_gate.png',
  coach_red: 'coach_red.png',
  coach_red_nw: 'coach_red_nw.png',
  coach_green: 'coach_green.png',
  coach_green_nw: 'coach_green_nw.png',
  coach_ev: 'coach_ev.png',
  coach_ev_nw: 'coach_ev_nw.png',
  tree_oak: 'tree_oak.png',
  tree_autumn: 'tree_autumn.png',
};

export function spriteUrl(key) {
  const file = SPRITE_FILES[key];
  return file ? `${SPRITE_BASE}/${file}?v=${SPRITE_VER}` : '';
}

export function tileKey(x, y) {
  return `${x},${y}`;
}

export function parseTileKey(key) {
  const [x, y] = String(key || '').split(',').map(Number);
  return { x, y };
}

export function isValidTile(x, y) {
  return Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < GRID_SIZE && y < GRID_SIZE;
}

export const ERAS = [
  {
    id: 1,
    name: 'Village Yard',
    roman: 'I',
    tagline: 'A humble portakabin, tea cabin & sunny country lane.',
    hqSprite: 'hq_age1',
    globalFareMult: 1.0,
    groundTheme: 'gravel',
    fee: 0,
    minLevel: 1,
    requiredBuildings: [],
    minCharm: 0,
  },
  {
    id: 2,
    name: 'County Fleet',
    roman: 'II',
    tagline: 'Red-brick HQ, Heritage Green coaches & regional tours.',
    hqSprite: 'hq_age2',
    globalFareMult: 1.12,
    groundTheme: 'stone',
    fee: 900,
    minLevel: 3,
    requiredBuildings: ['canteen', 'workshop'],
    minCharm: 0,
  },
  {
    id: 3,
    name: 'Royal Class Hub',
    roman: 'III',
    tagline: 'Sunlit glass atrium HQ, EV canopy & flagship double-deckers.',
    hqSprite: 'hq_age3',
    globalFareMult: 1.25,
    groundTheme: 'tarmac',
    fee: 2800,
    minLevel: 6,
    requiredBuildings: ['fuel'],
    minCharm: 35,
  },
  {
    id: 4,
    name: 'Heritage Pride',
    roman: 'IV',
    tagline: 'The finest countryside coach depot in Britain.',
    hqSprite: 'hq_age3',
    globalFareMult: 1.45,
    groundTheme: 'heritage',
    fee: 6500,
    minLevel: 9,
    requiredBuildings: [],
    minCharm: 70,
    requiresEvCoach: true,
  },
];

export const BUILD_CATEGORIES = [
  { id: 'yard', label: 'Yard' },
  { id: 'facilities', label: 'Facilities' },
  { id: 'charm', label: 'Charm' },
];

export const BUILDINGS = {
  hq: {
    key: 'hq',
    name: 'Depot Headquarters',
    category: 'hq',
    cost: 0,
    era: 1,
    sprite: 'hq_age1',
    badge: 'HQ',
    blurb: 'Heart of the Country Lion yard. Upgrades automatically with each Era.',
    removable: false,
    movable: true,
    isTileOverlay: false,
    charm: 0,
  },
  bay: {
    key: 'bay',
    name: 'Parking Bay',
    category: 'yard',
    cost: 180,
    era: 1,
    sprite: null,
    badge: '+1 Fleet Cap',
    blurb: 'Painted coach bay. Houses one coach from your fleet.',
    removable: true,
    movable: true,
    isTileOverlay: true,
    charm: 0,
  },
  road: {
    key: 'road',
    name: 'Yard Road',
    category: 'yard',
    cost: 25,
    era: 1,
    sprite: null,
    badge: 'Auto-tile',
    blurb: 'Crisp tarmac drive with kerbs and dashed markings.',
    removable: true,
    movable: false,
    isTileOverlay: true,
    charm: 1,
  },
  canteen: {
    key: 'canteen',
    name: "Driver's Tea Cabin",
    category: 'facilities',
    cost: 320,
    era: 1,
    sprite: 'canteen',
    badge: '-15% Time',
    blurb: 'Fresh tea & bacon rolls keep routes snappy (max 2 stack to -25%).',
    removable: true,
    movable: true,
    isTileOverlay: false,
    charm: 4,
    timeBonus: 0.15,
  },
  workshop: {
    key: 'workshop',
    name: 'Workshop & MOT Bay',
    category: 'facilities',
    cost: 480,
    era: 1,
    sprite: 'workshop',
    badge: '+15% Fares',
    blurb: 'Top-notch mechanics keep the fleet purring and boost route fares.',
    removable: true,
    movable: true,
    isTileOverlay: false,
    charm: 2,
    fareBonus: 0.15,
  },
  fuel: {
    key: 'fuel',
    name: 'Fuel & EV Canopy',
    category: 'facilities',
    cost: 850,
    era: 2,
    sprite: 'fuel',
    badge: '-10% Time · +20% EV',
    blurb: 'Faster turnarounds plus rapid charging bonus for Eco-Tourers.',
    removable: true,
    movable: true,
    isTileOverlay: false,
    charm: 3,
    timeBonus: 0.1,
    evFareBonus: 0.2,
  },
  tree_oak: {
    key: 'tree_oak',
    name: 'English Oak Tree',
    category: 'charm',
    cost: 75,
    era: 1,
    sprite: 'tree_oak',
    badge: '+8 Charm',
    blurb: 'Sunlit countryside oak. Boosts passenger tips across the yard.',
    removable: true,
    movable: true,
    isTileOverlay: false,
    charm: 8,
  },
  tree_autumn: {
    key: 'tree_autumn',
    name: 'Golden Autumn Oak',
    category: 'charm',
    cost: 90,
    era: 1,
    sprite: 'tree_autumn',
    badge: '+10 Charm',
    blurb: 'Warm amber autumn foliage that glows at golden hour.',
    removable: true,
    movable: true,
    isTileOverlay: false,
    charm: 10,
  },
  decor_garden: {
    key: 'decor_garden',
    name: 'Garden Bench & Lamp',
    category: 'charm',
    cost: 115,
    era: 1,
    sprite: null,
    badge: '+10 Charm · Dusk Glow',
    blurb: 'English flowerbed, oak bench & Victorian lamp (awaiting sprite).',
    removable: true,
    movable: true,
    isTileOverlay: false,
    charm: 10,
  },
};

export const BUILDABLE_ORDER = [
  'bay',
  'road',
  'canteen',
  'workshop',
  'fuel',
  'tree_oak',
  'tree_autumn',
];

export const COACH_TIERS = {
  classic: {
    id: 'classic',
    tier: 1,
    name: 'Country Lion Classic Coach',
    shortName: 'Classic Red',
    sprite: 'coach_red',
    spriteBack: 'coach_red_nw',
    cost: 280,
    era: 1,
    fareMult: 1.0,
    speedMult: 1.0,
    blurb: 'Signature crimson touring coach with cream & gold stripe.',
  },
  heritage: {
    id: 'heritage',
    tier: 2,
    name: 'Heritage Green Country Tourer',
    shortName: 'Heritage Green',
    sprite: 'coach_green',
    spriteBack: 'coach_green_nw',
    cost: 820,
    era: 2,
    fareMult: 1.65,
    speedMult: 1.12,
    blurb: 'British racing green & cream excursion coach for scenic tours.',
  },
  ev: {
    id: 'ev',
    tier: 3,
    name: 'Flagship Royal Eco-Tourer',
    shortName: 'Eco-Tourer',
    sprite: 'coach_ev',
    spriteBack: 'coach_ev_nw',
    cost: 2100,
    era: 3,
    fareMult: 2.6,
    speedMult: 1.25,
    blurb: 'Luxury double-decker eco-tourer with panoramic glass roof.',
  },
};

export const COACH_ORDER = ['classic', 'heritage', 'ev'];

export const COACH_FACINGS = ['SE', 'SW', 'NW', 'NE'];

export function nextCoachFacing(cur) {
  const idx = COACH_FACINGS.indexOf(cur || 'SE');
  return COACH_FACINGS[(idx + 1) % COACH_FACINGS.length];
}

export const ROUTES = [
  {
    id: 'school_run',
    name: 'Village School Run',
    shortName: 'School Run',
    durationSec: 25,
    baseFare: 65,
    baseXp: 15,
    era: 1,
    minTier: 1,
    requiredBuildings: [],
    accent: '#d97706',
    description: 'Morning drop-off along the leafy village lanes.',
  },
  {
    id: 'market_shuttle',
    name: 'Northampton Market Shuttle',
    shortName: 'Market',
    durationSec: 45,
    baseFare: 125,
    baseXp: 28,
    era: 1,
    minTier: 1,
    requiredBuildings: [],
    accent: '#ea580c',
    description: 'Busy Thursday market shoppers heading into town.',
  },
  {
    id: 'silverstone',
    name: 'Silverstone Circuit Transfer',
    shortName: 'Silverstone',
    durationSec: 75,
    baseFare: 250,
    baseXp: 48,
    era: 1,
    minTier: 1,
    requiredBuildings: ['workshop'],
    accent: '#b91c1c',
    description: 'Grandstand express for race day enthusiasts.',
  },
  {
    id: 'cotswolds',
    name: 'Cotswolds Tea & Gardens',
    shortName: 'Cotswolds',
    durationSec: 110,
    baseFare: 420,
    baseXp: 78,
    era: 2,
    minTier: 2,
    requiredBuildings: ['canteen'],
    accent: '#15803d',
    description: 'Scenic cream-tea day trip through honey-stone villages.',
  },
  {
    id: 'london_theatre',
    name: 'London West End Theatre',
    shortName: 'West End',
    durationSec: 165,
    baseFare: 720,
    baseXp: 120,
    era: 2,
    minTier: 2,
    requiredBuildings: ['fuel'],
    accent: '#7c3aed',
    description: 'Gleaming evening coach straight to Shaftesbury Avenue.',
  },
  {
    id: 'highlands',
    name: 'Royal Class Highlands Tour',
    shortName: 'Highlands',
    durationSec: 240,
    baseFare: 1480,
    baseXp: 220,
    era: 3,
    minTier: 3,
    requiredBuildings: ['fuel'],
    accent: '#0f766e',
    description: 'Flagship multi-day luxury tour through the Scottish glens.',
  },
];

export const MILESTONES = [
  {
    id: 'first_route',
    title: 'Complete your first route',
    reward: 100,
    target: 1,
    progress: (s) => s.stats.routesCompleted,
  },
  {
    id: 'build_canteen',
    title: "Build a Driver's Tea Cabin",
    reward: 160,
    target: 1,
    progress: (s) => countBuildings(s, 'canteen'),
  },
  {
    id: 'charm_30',
    title: 'Reach 30 Depot Charm',
    reward: 180,
    target: 30,
    progress: (s) => computeStats(s).charm,
  },
  {
    id: 'build_workshop',
    title: 'Build a Workshop & MOT Bay',
    reward: 240,
    target: 1,
    progress: (s) => countBuildings(s, 'workshop'),
  },
  {
    id: 'expand_yard',
    title: 'Expand your yard by 2 tiles',
    reward: 200,
    target: 2,
    progress: (s) => s.stats.tilesExpanded,
  },
  {
    id: 'three_bays',
    title: 'Have 3 Parking Bays',
    reward: 220,
    target: 3,
    progress: (s) => countBuildings(s, 'bay'),
  },
  {
    id: 'reach_era2',
    title: 'Advance to Era II — County Fleet',
    reward: 400,
    target: 2,
    progress: (s) => s.era,
  },
  {
    id: 'own_heritage_coach',
    title: 'Buy a Heritage Green Tourer',
    reward: 350,
    target: 1,
    progress: (s) => s.coaches.filter((c) => c.tierId === 'heritage').length,
  },
  {
    id: 'build_fuel',
    title: 'Build a Fuel & EV Canopy',
    reward: 450,
    target: 1,
    progress: (s) => countBuildings(s, 'fuel'),
  },
  {
    id: 'routes_10',
    title: 'Complete 10 Routes',
    reward: 500,
    target: 10,
    progress: (s) => s.stats.routesCompleted,
  },
  {
    id: 'reach_era3',
    title: 'Advance to Era III — Royal Class Hub',
    reward: 850,
    target: 3,
    progress: (s) => s.era,
  },
  {
    id: 'own_ev_coach',
    title: 'Buy a Flagship Eco-Tourer',
    reward: 900,
    target: 1,
    progress: (s) => s.coaches.filter((c) => c.tierId === 'ev').length,
  },
];

export const COACH_NAMES = [
  'Bramble', 'Sherwood', 'Clover', 'Pippin', 'Saffron', 'Kestrel',
  'Mabel', 'Thistle', 'Damson', 'Marigold', 'Blenheim', 'Windsor',
  'Cotswold', 'Oakhaven', 'Meadow', 'Larkspur', 'Fallow', 'Sovereign',
];

export function xpForLevel(level) {
  const lvl = Math.max(1, Math.floor(level));
  return Math.round(45 * Math.pow(lvl, 1.45));
}

export function levelFromXp(totalXp) {
  let xp = Math.max(0, Math.floor(Number(totalXp) || 0));
  let level = 1;
  while (level < 50 && xp >= xpForLevel(level)) {
    xp -= xpForLevel(level);
    level += 1;
  }
  return {
    level,
    xpIntoLevel: xp,
    xpNeeded: xpForLevel(level),
    progress: Math.min(1, xp / Math.max(1, xpForLevel(level))),
  };
}

export function countBuildings(state, key) {
  if (!state?.placements) return 0;
  let n = 0;
  for (const p of state.placements) {
    if (p.type === key) n += 1;
  }
  return n;
}

export function getEraInfo(eraId) {
  return ERAS.find((e) => e.id === eraId) || ERAS[0];
}

export function getHqSpriteForEra(eraId) {
  return getEraInfo(eraId).hqSprite || 'hq_age1';
}

export function expansionTileCost(tilesExpanded = 0) {
  const n = Math.max(0, Math.floor(Number(tilesExpanded) || 0));
  return Math.round(150 + n * 70 + Math.pow(Math.max(0, n - 1), 1.55) * 18);
}

export function isAdjacentToOwned(ownedKeys, x, y) {
  const set = ownedKeys instanceof Set ? ownedKeys : new Set(ownedKeys || []);
  if (set.has(tileKey(x, y))) return false;
  return (
    set.has(tileKey(x + 1, y))
    || set.has(tileKey(x - 1, y))
    || set.has(tileKey(x, y + 1))
    || set.has(tileKey(x, y - 1))
  );
}

export function computeStats(state) {
  const placements = state?.placements || [];
  let charm = 0;
  let canteenCount = 0;
  let hasWorkshop = false;
  let hasFuel = false;
  let bayCount = 0;

  for (const p of placements) {
    const def = BUILDINGS[p.type];
    if (!def) continue;
    charm += Number(def.charm) || 0;
    if (p.type === 'canteen') canteenCount += 1;
    else if (p.type === 'workshop') hasWorkshop = true;
    else if (p.type === 'fuel') hasFuel = true;
    else if (p.type === 'bay') bayCount += 1;
  }

  const eraInfo = getEraInfo(state?.era || 1);
  const charmTipPct = Math.min(MAX_CHARM_TIP_PCT, Math.floor(charm / 10) * 5);
  const charmTipMult = 1 + charmTipPct / 100;

  const canteenReduction = canteenCount >= 2 ? 0.25 : (canteenCount === 1 ? 0.15 : 0);
  const fuelReduction = hasFuel ? 0.10 : 0;
  const totalTimeReduction = Math.min(0.45, canteenReduction + fuelReduction);

  const facilityFareBonus = hasWorkshop ? 0.15 : 0;

  return {
    charm,
    charmTipPct,
    charmTipMult,
    canteenCount,
    hasWorkshop,
    hasFuel,
    bayCount,
    fleetCount: (state?.coaches || []).length,
    totalTimeReduction,
    facilityFareBonus,
    evFareBonus: hasFuel ? 0.20 : 0,
    eraInfo,
    globalFareMult: eraInfo.globalFareMult,
  };
}

export function previewRoute(route, coach, state) {
  const stats = computeStats(state);
  const tier = COACH_TIERS[coach?.tierId] || COACH_TIERS.classic;
  const polishMult = coach?.polished ? 1.1 : 1.0;
  const evBonus = tier.id === 'ev' ? stats.evFareBonus : 0;
  const fare = Math.round(
    route.baseFare
    * tier.fareMult
    * (1 + stats.facilityFareBonus + evBonus)
    * stats.charmTipMult
    * stats.globalFareMult
    * polishMult,
  );
  const durationSec = Math.max(
    10,
    Math.round((route.durationSec * (1 - stats.totalTimeReduction)) / tier.speedMult),
  );
  const xp = Math.round(route.baseXp * (tier.id === 'ev' ? 1.2 : 1));
  return { fare, durationSec, xp, charmTipPct: stats.charmTipPct };
}

export function routeLockReason(route, state) {
  if ((state?.era || 1) < route.era) {
    return `Requires Era ${getEraInfo(route.era).roman}`;
  }
  for (const reqKey of route.requiredBuildings || []) {
    if (countBuildings(state, reqKey) < 1) {
      return `Build ${BUILDINGS[reqKey]?.name || reqKey}`;
    }
  }
  if (route.minTier > 1) {
    const hasCoach = (state?.coaches || []).some(
      (c) => (COACH_TIERS[c.tierId]?.tier || 1) >= route.minTier,
    );
    if (!hasCoach) {
      const needed = COACH_ORDER.map((id) => COACH_TIERS[id]).find((t) => t.tier >= route.minTier);
      return `Own a ${needed?.shortName || 'better coach'}`;
    }
  }
  return null;
}

export function canCoachRunRoute(coach, route) {
  if (!coach || !route) return false;
  if (coach.status !== 'idle') return false;
  const tier = COACH_TIERS[coach.tierId]?.tier || 1;
  return tier >= (route.minTier || 1);
}

export function getNextEraRequirements(state) {
  const nextEra = ERAS.find((e) => e.id === (state?.era || 1) + 1);
  if (!nextEra) return null;
  const { level } = levelFromXp(state?.xp || 0);
  const stats = computeStats(state);
  const checks = [
    {
      id: 'level',
      label: `Reach Level ${nextEra.minLevel}`,
      detail: `Now Lv ${level}`,
      ok: level >= nextEra.minLevel,
    },
    ...(nextEra.requiredBuildings || []).map((bk) => ({
      id: `bld_${bk}`,
      label: `Build ${BUILDINGS[bk]?.name || bk}`,
      detail: countBuildings(state, bk) > 0 ? 'Built' : 'Missing',
      ok: countBuildings(state, bk) > 0,
    })),
    ...(nextEra.minCharm > 0
      ? [{
        id: 'charm',
        label: `Reach ${nextEra.minCharm} Depot Charm`,
        detail: `Now ${stats.charm}`,
        ok: stats.charm >= nextEra.minCharm,
      }]
      : []),
    ...(nextEra.requiresEvCoach
      ? [{
        id: 'ev_coach',
        label: 'Own a Flagship Eco-Tourer',
        detail: (state?.coaches || []).some((c) => c.tierId === 'ev') ? 'Owned' : 'Missing',
        ok: (state?.coaches || []).some((c) => c.tierId === 'ev'),
      }]
      : []),
    {
      id: 'fee',
      label: `Advance fee £${nextEra.fee.toLocaleString()}`,
      detail: `Treasury £${Math.floor(state?.money || 0).toLocaleString()}`,
      ok: (state?.money || 0) >= nextEra.fee,
    },
  ];
  return {
    nextEra,
    checks,
    canAdvance: checks.every((c) => c.ok),
  };
}

export function getActiveMilestones(state) {
  const claimed = new Set(state?.claimedMilestones || []);
  const pending = [];
  for (const m of MILESTONES) {
    if (claimed.has(m.id)) continue;
    const current = Math.min(m.target, m.progress(state));
    pending.push({
      ...m,
      current,
      done: current >= m.target,
    });
    if (pending.length >= 3) break;
  }
  return pending;
}

export function formatMoney(n) {
  return `£${Math.floor(Number(n) || 0).toLocaleString('en-GB')}`;
}

export function formatTimer(sec) {
  const s = Math.max(0, Math.ceil(Number(sec) || 0));
  if (s >= 60) {
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${String(r).padStart(2, '0')}`;
  }
  return `${s}s`;
}

export function createInitialDepotState() {
  const ownedTiles = [];
  for (let x = 3; x <= 6; x += 1) {
    for (let y = 3; y <= 6; y += 1) {
      ownedTiles.push(tileKey(x, y));
    }
  }
  return {
    version: 2,
    money: 620,
    xp: 0,
    era: 1,
    ownedTiles,
    placements: [
      { id: 'hq_1', type: 'hq', x: INITIAL_HQ.x, y: INITIAL_HQ.y, placedAt: 0 },
      { id: 'road_1', type: 'road', x: 5, y: 6, placedAt: 0 },
      { id: 'road_2', type: 'road', x: 5, y: 5, placedAt: 0 },
      { id: 'road_3', type: 'road', x: 4, y: 5, placedAt: 0 },
      { id: 'bay_1', type: 'bay', x: 3, y: 5, facing: 'SE', placedAt: 0 },
      { id: 'bay_2', type: 'bay', x: 6, y: 5, facing: 'NW', placedAt: 0 },
      { id: 'tree_1', type: 'tree_oak', x: 3, y: 3, placedAt: 0 },
      { id: 'tree_2', type: 'tree_autumn', x: 6, y: 3, placedAt: 0 },
      { id: 'tree_3', type: 'tree_oak', x: 3, y: 6, placedAt: 0 },
    ],
    coaches: [
      {
        id: 'coach_1',
        name: 'Bramble',
        tierId: 'classic',
        bayId: 'bay_1',
        facing: 'SE',
        status: 'idle',
        routeId: null,
        routeEndsAt: null,
        routeDurationMs: 0,
        pendingFare: 0,
        pendingXp: 0,
        polished: false,
        trips: 0,
      },
    ],
    claimedMilestones: [],
    stats: {
      routesCompleted: 0,
      totalEarned: 0,
      tilesExpanded: 0,
    },
    nextId: 12,
    lastSavedAt: Date.now(),
  };
}

export function reconcileOfflineRoutes(state, now = Date.now()) {
  if (!state || !Array.isArray(state.coaches)) return state;
  let changed = false;
  const coaches = state.coaches.map((c) => {
    if ((c.status === 'on_route' || c.status === 'driving_out') && c.routeEndsAt && now >= c.routeEndsAt) {
      changed = true;
      return { ...c, status: 'ready' };
    }
    if (c.status === 'driving_in') {
      changed = true;
      return { ...c, status: 'ready' };
    }
    return c;
  });
  return changed ? { ...state, coaches } : state;
}

export function loadDepotState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialDepotState();
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.version !== 2 || !Array.isArray(parsed.ownedTiles) || !Array.isArray(parsed.placements)) {
      return createInitialDepotState();
    }
    // Migrate old tier IDs & swap legacy procedural garden bench to matching oak sprite
    const migratedCoaches = (parsed.coaches || []).map((c) => {
      if (c.tierId === 'mini') return { ...c, tierId: 'classic' };
      if (c.tierId === 'red') return { ...c, tierId: 'heritage' };
      return c;
    });
    const migratedPlacements = (parsed.placements || []).map((p) => (
      p.type === 'decor_garden' ? { ...p, type: 'tree_autumn' } : p
    ));
    return reconcileOfflineRoutes({ ...parsed, coaches: migratedCoaches, placements: migratedPlacements });
  } catch {
    return createInitialDepotState();
  }
}

export function saveDepotState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...state, lastSavedAt: Date.now() }));
  } catch {
    /* ignore storage quota errors */
  }
}
