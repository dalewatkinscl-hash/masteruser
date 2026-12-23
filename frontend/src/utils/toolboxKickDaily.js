/**
 * Daily Yard Forecasts, Daily Side Bounties, and Leaderboard Highlight Badges
 * for Little Dick's Toolbox. Mirrors functions/toolboxKick.js deterministic helpers.
 */
import { daySeed, mulberry32 } from './toolboxKickV2';

export const YARD_FORECASTS = [
  {
    id: 'tea_break',
    label: 'Tea Break Rush',
    icon: '☕',
    blurb: '2× Smoking Driver spawns across the yard',
    smokerRateMult: 2.0,
  },
  {
    id: 'bouncy_bins',
    label: 'Bouncy Bin Day',
    icon: '🗑️',
    blurb: 'Rubbish sacks bounce +25% higher and spawn more often',
    sackBounceMult: 1.25,
    sackRateMult: 1.35,
  },
  {
    id: 'mot_day',
    label: 'MOT Inspection Day',
    icon: '🔧',
    blurb: '2× Workshop Ramps and Coach Jet Washes',
    rampRateMult: 2.2,
    washRateMult: 1.8,
  },
  {
    id: 'low_gravity',
    label: 'Low-Gravity Yard',
    icon: '🪶',
    blurb: 'Lighter gravity for soaring trajectories',
    gravityOverride: 0.165,
  },
  {
    id: 'slick_tarmac',
    label: 'Slick Tarmac',
    icon: '🧊',
    blurb: 'Lower ground friction — slides stretch further',
    groundDragOverride: 0.962,
    frictionOverride: 0.99,
  },
  {
    id: 'northampton_express',
    label: 'Northampton Express',
    icon: '💨',
    blurb: 'Guaranteed brisk tailwind pushing every kick downrange',
    forceTailwind: true,
  },
];

export function getDailyYardForecast(dayKey) {
  const rng = mulberry32(daySeed(dayKey, 'yard-forecast'));
  const idx = Math.floor(rng() * YARD_FORECASTS.length);
  return YARD_FORECASTS[idx] || YARD_FORECASTS[0];
}

export const DAILY_BOUNTY_POOL = [
  {
    id: 'hit_3_sacks',
    label: 'Bounce off 3 rubbish sacks in one kick',
    coins: 15,
  },
  {
    id: 'hit_ramp',
    label: 'Launch off an MOT Workshop Ramp',
    coins: 10,
  },
  {
    id: 'hit_wash',
    label: 'Blast through a Coach Jet Wash',
    coins: 10,
  },
  {
    id: 'oil_slide',
    label: 'Get coated in oil and slide 100 m on the ground',
    coins: 15,
  },
  {
    id: 'air_combo_3',
    label: 'Chain a 3× Airborne Combo',
    coins: 15,
  },
  {
    id: 'reach_wootton',
    label: 'Reach Wootton (5 km) in a single kick',
    coins: 15,
  },
  {
    id: 'perfect_lock',
    label: 'Lock 100% Power or a 45° Angle',
    coins: 10,
  },
  {
    id: 'no_drink_1km',
    label: 'Clear 1 km without an Energy Drink',
    coins: 10,
  },
];

export function getDailyBounties(dayKey) {
  const rng = mulberry32(daySeed(dayKey, 'daily-bounties'));
  const pool = [...DAILY_BOUNTY_POOL];
  const picked = [];
  while (picked.length < 2 && pool.length > 0) {
    const idx = Math.floor(rng() * pool.length);
    picked.push(pool.splice(idx, 1)[0]);
  }
  return picked;
}

export const HIGHLIGHT_BADGE_META = {
  chelle: {
    label: 'Chelle',
    icon: '📚',
    title: 'Launched by Chelle',
    className: 'bg-fuchsia-500/20 text-fuchsia-200 border-fuchsia-500/40',
  },
  macan: {
    label: 'Macan',
    icon: '🚗',
    title: "Hit Julie's Car",
    className: 'bg-slate-400/20 text-slate-100 border-slate-400/40',
  },
  dodgedDick: {
    label: 'Dodged',
    icon: '⚡',
    title: 'Dodged Little Dick QTE',
    className: 'bg-amber-500/20 text-amber-200 border-amber-500/40',
  },
  snakeEyes: {
    label: 'Snake Eyes',
    icon: '🎲',
    title: 'Rolled Snake Eyes (×3)',
    className: 'bg-yellow-500/25 text-yellow-100 border-yellow-400/50',
  },
  socket10mm: {
    label: '10mm',
    icon: '🔩',
    title: 'Found the lost 10mm socket',
    className: 'bg-amber-400/25 text-amber-100 border-amber-300/50',
  },
  perfectLaunch: {
    label: 'Perfect',
    icon: '🎯',
    title: '100% power + 45° angle',
    className: 'bg-emerald-500/20 text-emerald-200 border-emerald-500/40',
  },
  doubleSpeed: {
    label: '×2 Boost',
    icon: '🚀',
    title: 'Used Double Speed boost',
    className: 'bg-cyan-500/20 text-cyan-200 border-cyan-500/40',
  },
  speedCam: {
    label: 'Flashed',
    icon: '📸',
    title: 'Caught by Speed Camera van',
    className: 'bg-rose-500/20 text-rose-200 border-rose-500/40',
  },
};
