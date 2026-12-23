/**
 * True Peggle-style pre-impact & near-miss slow-motion + zoom system.
 *
 * Key differences from multiplier-based slow-mo:
 *  1. Triggers BEFORE impact on approach — both predicted HITS and NARROW MISSES.
 *  2. Slows motion to a CONSTANT world-space crawl speed (px per 60Hz frame),
 *     completely independent of whether the toolbox was going 50 mph or Mach 5.
 *  3. Strictly whitelisted to the 8 big bonus items — never coaches, sacks, cones,
 *     drums, birds, balloons, oil spills, or regular flight coins.
 */

export const PEGGLE_APPROACH_CRAWL_PX = 2.2;
export const PEGGLE_POST_HIT_CRAWL_PX = 3.2;
export const PEGGLE_APPROACH_TRIGGER_DIST = 350;
export const PEGGLE_HIT_FREEZE_FRAMES = 9;
export const PEGGLE_HIT_HOLD_FRAMES = 28;
export const PEGGLE_RELEASE_FRAMES = 24;

export const PEGGLE_TARGET_SPECS = {
  smoker: {
    offsetX: 0,
    getY: (_, gy) => gy - 34,
    hitR: 36,
    nearMissPad: 48,
    peakZoom: 1.95,
    color: '#fbbf24',
    priority: 2,
  },
  macan: {
    offsetX: 46,
    getY: (_, gy) => gy - 20,
    hitR: 48,
    nearMissPad: 50,
    peakZoom: 2.02,
    color: '#e2e8f0',
    priority: 3,
  },
  chelle: {
    offsetX: 0,
    getY: (_, gy) => gy - 24,
    hitR: 38,
    nearMissPad: 48,
    descendingOnly: true,
    peakZoom: 2.08,
    color: '#c084fc',
    priority: 3,
  },
  littleDick: {
    offsetX: 0,
    getY: (_, gy) => gy - 30,
    hitR: 40,
    nearMissPad: 46,
    descendingOnly: true,
    peakZoom: 1.95,
    color: '#fb923c',
    priority: 3,
  },
  socket10mm: {
    offsetX: 0,
    getY: (it, gy) => it.y ?? (gy - 120),
    hitR: 34,
    nearMissPad: 50,
    peakZoom: 2.0,
    color: '#fde047',
    priority: 3,
  },
  ramp: {
    offsetX: 28,
    getY: (_, gy) => gy - 12,
    hitR: 34,
    nearMissPad: 42,
    peakZoom: 1.82,
    color: '#facc15',
    priority: 1,
  },
  wash: {
    offsetX: 0,
    getY: (_, gy) => gy - 38,
    hitR: 38,
    nearMissPad: 44,
    peakZoom: 1.82,
    color: '#38bdf8',
    priority: 1,
  },
  speedCam: {
    offsetX: 26,
    getY: (_, gy) => gy - 36,
    hitR: 46,
    nearMissPad: 44,
    peakZoom: 1.85,
    color: '#fb7185',
    priority: 1,
  },
};

function clamp(n, lo, hi) {
  return Math.max(lo, Math.min(hi, n));
}

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

function easeInOutQuad(t) {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

/**
 * Predict whether the toolbox is approaching a hit OR narrow miss on any
 * whitelisted big bonus item along its current ballistic trajectory.
 */
export function findIncomingPeggleTarget({
  box,
  items,
  hitIds,
  dramatizedIds,
  groundY,
  gravity = 0.2,
  airDrag = 0.9994,
  cooldownActive = false,
}) {
  if (!box || !Array.isArray(items) || items.length === 0) return null;
  const speedPx = Math.hypot(box.vx || 0, box.vy || 0);
  if (speedPx < 6) return null;

  const effectiveTriggerDist = Math.min(
    3600,
    Math.max(PEGGLE_APPROACH_TRIGGER_DIST, speedPx * 1.15),
  );

  let best = null;

  for (let i = 0; i < items.length; i += 1) {
    const it = items[i];
    const spec = PEGGLE_TARGET_SPECS[it?.type];
    if (!spec) continue;
    if (it.collected || it.flashed) continue;
    if (cooldownActive && spec.priority < 2) continue;

    const id = it.id || `${it.type}-${i}`;
    if (hitIds?.has(id) || dramatizedIds?.has(id)) continue;

    const tx = (it.x || 0) + (spec.offsetX || 0);
    const ty = spec.getY(it, groundY);
    const dx = tx - box.x;
    const dy = ty - box.y;
    const distNow = Math.hypot(dx, dy);

    if (distNow > effectiveTriggerDist || distNow <= 10) continue;
    // Target must be roughly ahead along the velocity vector
    if (dx * (box.vx || 0) + dy * (box.vy || 0) <= 0) continue;

    // Simulate ballistic trajectory forward in small steps (<= 12 px per step)
    let px = box.x;
    let py = box.y;
    let pvx = box.vx || 0;
    let pvy = box.vy || 0;
    let traveled = 0;
    let minDist = distNow;
    let vyAtClosest = pvy;

    const maxTravel = Math.max(460, distNow + 150);
    while (traveled < maxTravel) {
      const spd = Math.hypot(pvx, pvy);
      if (spd < 0.5) break;
      const stepPx = distNow > 600 ? 18 : 12;
      const frac = Math.min(1, stepPx / spd);
      pvy += gravity * frac;
      const drag = Math.pow(airDrag, frac);
      pvx *= drag;
      pvy *= drag;
      px += pvx * frac;
      py += pvy * frac;
      traveled += spd * frac;

      if (py >= groundY - 10) {
        py = groundY - 10;
        if (Math.abs(pvy) > 2.2) {
          pvy = -pvy * 0.55;
          pvx *= 0.985;
        } else {
          pvy = 0;
          pvx *= Math.pow(0.95, frac);
        }
      }

      const d = Math.hypot(px - tx, py - ty);
      if (d < minDist) {
        minDist = d;
        vyAtClosest = pvy;
      }
      // Once diverging well past closest point, stop early
      if (d > minDist + 36) break;
    }

    if (spec.descendingOnly && vyAtClosest <= 0) continue;
    if (minDist > spec.hitR + spec.nearMissPad) continue;

    const candidate = {
      id,
      type: it.type,
      targetX: tx,
      targetY: ty,
      hitR: spec.hitR,
      nearMissPad: spec.nearMissPad,
      peakZoom: spec.peakZoom,
      color: spec.color,
      priority: spec.priority,
      distNow,
      predictedHit: minDist <= spec.hitR,
      predictedMinDist: minDist,
    };

    if (
      !best
      || candidate.priority > best.priority
      || (candidate.priority === best.priority && candidate.distNow < best.distNow)
    ) {
      best = candidate;
    }
  }

  return best;
}

export function createPeggleApproachFx(match) {
  return {
    stage: 'approach',
    targetId: match.id,
    targetType: match.type,
    targetX: match.targetX,
    targetY: match.targetY,
    hitR: match.hitR,
    nearMissPad: match.nearMissPad,
    peakZoom: match.peakZoom || 1.9,
    color: match.color || '#fbbf24',
    elapsed: 0,
    zoomEnv: 0,
    minDistSeen: match.distNow,
    postFrame: 0,
    releaseFrame: 0,
    hitTarget: false,
    missNotified: false,
  };
}

export function createPegglePostHitFx({
  x = 0,
  y = 0,
  peakZoom = 1.95,
  color = '#fbbf24',
} = {}) {
  return {
    stage: 'hit',
    targetId: null,
    targetType: 'bonus',
    targetX: x,
    targetY: y,
    hitR: 36,
    nearMissPad: 0,
    peakZoom,
    color,
    elapsed: 0,
    zoomEnv: 0.35,
    minDistSeen: 0,
    postFrame: 0,
    releaseFrame: 0,
    hitTarget: true,
    missNotified: true,
  };
}

export function promotePeggleFxToHit(fx, { x, y, peakZoom, color } = {}) {
  if (!fx) return createPegglePostHitFx({ x, y, peakZoom, color });
  fx.stage = 'hit';
  fx.hitTarget = true;
  fx.postFrame = 0;
  if (Number.isFinite(x)) fx.targetX = x;
  if (Number.isFinite(y)) fx.targetY = y;
  if (Number.isFinite(peakZoom)) fx.peakZoom = Math.max(fx.peakZoom || 1.8, peakZoom);
  if (color) fx.color = color;
  return fx;
}

/**
 * Advance the Peggle slow-mo state machine by `dtSec` real wall-clock seconds.
 * Returns { done, effScale, zoomEnv, nearMiss }.
 *
 * Notice how effScale is computed from CONSTANT crawl px/frame divided by current
 * speedPx — so the visual world speed is IDENTICAL whether the toolbox entered
 * at 50 mph, 300 mph, or Mach 5!
 */
export function stepPeggleFx(fx, box, dtSec = 1 / 60) {
  if (!fx || !box) {
    return { done: true, effScale: 1, zoomEnv: 0, nearMiss: false, endedApproach: false };
  }
  const df = Math.max(0, Math.min(3, dtSec * 60));
  fx.elapsed += df;

  const speedPx = Math.hypot(box.vx || 0, box.vy || 0);
  const dist = Math.hypot((box.x || 0) - fx.targetX, (box.y || 0) - fx.targetY);
  let nearMiss = false;
  let endedApproach = false;
  let effScale = 1;

  if (fx.stage === 'approach') {
    const tZoom = clamp(fx.elapsed / 10, 0, 1);
    fx.zoomEnv = Math.max(fx.zoomEnv, easeOutCubic(tZoom));
    fx.minDistSeen = Math.min(fx.minDistSeen, dist);

    // Constant crawl speed (px per 60Hz frame), independent of current velocity.
    effScale = speedPx > 0.5
      ? clamp(PEGGLE_APPROACH_CRAWL_PX / speedPx, 0.0002, 0.32)
      : 0.32;

    const passedClosest = dist > fx.minDistSeen + 16 && fx.elapsed > 14;
    const timedOut = fx.elapsed > 260;
    const stalled = speedPx < 1.2;

    if (passedClosest || timedOut || stalled) {
      fx.stage = 'release';
      fx.releaseFrame = 0;
      endedApproach = true;
      if (
        !fx.hitTarget
        && !fx.missNotified
        && passedClosest
        && !stalled
        && fx.minDistSeen <= fx.hitR + fx.nearMissPad
      ) {
        fx.missNotified = true;
        nearMiss = true;
      }
    }
  } else if (fx.stage === 'hit') {
    fx.postFrame += df;
    fx.zoomEnv = Math.min(1, fx.zoomEnv + df / 8);

    if (fx.postFrame < PEGGLE_HIT_FREEZE_FRAMES) {
      // Pure crisp impact freeze while spotlight & zoom snap in
      effScale = 0;
    } else if (fx.postFrame < PEGGLE_HIT_FREEZE_FRAMES + PEGGLE_HIT_HOLD_FRAMES) {
      // Constant post-hit slow crawl
      effScale = speedPx > 0.5
        ? clamp(PEGGLE_POST_HIT_CRAWL_PX / speedPx, 0.0003, 0.35)
        : 0.35;
    } else {
      fx.stage = 'release';
      fx.releaseFrame = 0;
      effScale = speedPx > 0.5
        ? clamp(PEGGLE_POST_HIT_CRAWL_PX / speedPx, 0.0003, 0.35)
        : 0.35;
    }
  } else if (fx.stage === 'release') {
    fx.releaseFrame += df;
    const t = clamp(fx.releaseFrame / PEGGLE_RELEASE_FRAMES, 0, 1);
    fx.zoomEnv = 1 - easeInOutQuad(t);
    const baseCrawl = speedPx > 0.5
      ? clamp(PEGGLE_POST_HIT_CRAWL_PX / speedPx, 0.0005, 0.35)
      : 0.35;
    effScale = baseCrawl + (1 - baseCrawl) * Math.pow(t, 2.2);

    if (t >= 1) {
      return { done: true, effScale: 1, zoomEnv: 0, nearMiss: false, endedApproach: false };
    }
  }

  return {
    done: false,
    effScale,
    zoomEnv: clamp(fx.zoomEnv, 0, 1),
    nearMiss,
    endedApproach,
  };
}

export function drawPeggleOverlay(ctx, {
  W,
  H,
  focusX,
  focusY,
  zoomEnv,
  color = '#fbbf24',
  elapsed = 0,
  stage = 'approach',
}) {
  if (!(zoomEnv > 0.01)) return;
  const cx = Number.isFinite(focusX) ? focusX : W * 0.35;
  const cy = Number.isFinite(focusY) ? focusY : H * 0.55;
  const isHit = stage === 'hit';

  ctx.save();
  // Darkened radial spotlight vignette centered on the action
  const vig = ctx.createRadialGradient(cx, cy, 62, cx, cy, W * 0.72);
  vig.addColorStop(0, 'rgba(2, 6, 23, 0)');
  vig.addColorStop(0.45, `rgba(2, 6, 23, ${(isHit ? 0.24 : 0.16) * zoomEnv})`);
  vig.addColorStop(1, `rgba(2, 6, 23, ${(isHit ? 0.64 : 0.48) * zoomEnv})`);
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, W, H);

  // Rotating Peggle starburst rays (wall-clock elapsed keeps rotating during freeze)
  ctx.translate(cx, cy);
  ctx.rotate(elapsed * (isHit ? 0.03 : 0.016));
  const rayCount = 12;
  ctx.fillStyle = color;
  ctx.globalAlpha = (isHit ? 0.18 : 0.1) * zoomEnv;
  for (let i = 0; i < rayCount; i += 1) {
    const a0 = (i / rayCount) * Math.PI * 2;
    const a1 = a0 + (Math.PI / rayCount) * 0.45;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, W * 0.85, a0, a1);
    ctx.closePath();
    ctx.fill();
  }

  // Subtle focus ring pulsing around the target/toolbox midpoint
  ctx.globalAlpha = (isHit ? 0.42 : 0.26) * zoomEnv;
  ctx.strokeStyle = color;
  ctx.lineWidth = isHit ? 5 : 3;
  const ringR = (isHit ? 105 : 128) + Math.sin(elapsed * 0.18) * 6;
  ctx.beginPath();
  ctx.arc(0, 0, ringR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

const PEGGLE_ASSET_VER = 'sfx-cc0-v2';
const PEGGLE_SFX_URLS = {
  roll: `/toolbox-kick/assets/sfx/peggle_roll.mp3?v=${PEGGLE_ASSET_VER}`,
  hit: `/toolbox-kick/assets/sfx/peggle_hit.mp3?v=${PEGGLE_ASSET_VER}`,
  miss: `/toolbox-kick/assets/sfx/peggle_miss.mp3?v=${PEGGLE_ASSET_VER}`,
};

let peggleAudioCtx = null;
let peggleNoiseBuffer = null;
let activeApproach = null;
let pegglePreloadStarted = false;
const peggleBuffers = { roll: null, hit: null, miss: null };

function getPeggleAudioCtx() {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!peggleAudioCtx) peggleAudioCtx = new Ctx();
  if (peggleAudioCtx.state === 'suspended') {
    peggleAudioCtx.resume().catch(() => {});
  }
  return peggleAudioCtx;
}

export function preloadPeggleSfx() {
  if (pegglePreloadStarted) return;
  if (typeof window === 'undefined' || typeof fetch === 'undefined') return;
  pegglePreloadStarted = true;
  const ctx = getPeggleAudioCtx();
  if (!ctx) return;
  Object.entries(PEGGLE_SFX_URLS).forEach(([key, url]) => {
    fetch(url)
      .then((res) => (res.ok ? res.arrayBuffer() : null))
      .then((bytes) => (bytes ? ctx.decodeAudioData(bytes.slice(0)) : null))
      .then((decoded) => {
        if (decoded) peggleBuffers[key] = decoded;
      })
      .catch(() => {});
  });
}

function getNoiseBuffer(ctx) {
  if (peggleNoiseBuffer && peggleNoiseBuffer.sampleRate === ctx.sampleRate) {
    return peggleNoiseBuffer;
  }
  const len = Math.floor(ctx.sampleRate * 1.5);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i += 1) {
    data[i] = Math.random() * 2 - 1;
  }
  peggleNoiseBuffer = buf;
  return buf;
}

function stopPeggleApproach(fadeSec = 0.03) {
  const cur = activeApproach;
  if (!cur) return;
  activeApproach = null;
  if (cur.timerId != null) {
    clearInterval(cur.timerId);
    cur.timerId = null;
  }
  try {
    const now = cur.ctx.currentTime;
    const g = cur.masterGain.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(Math.max(0.0001, g.value), now);
    g.exponentialRampToValueAtTime(0.0001, now + fadeSec);
    const stopAt = now + fadeSec + 0.025;
    for (const node of cur.nodes) {
      try {
        node.stop(stopAt);
      } catch {
        // node may already have stopped
      }
    }
    setTimeout(() => {
      try {
        cur.masterGain.disconnect();
      } catch {
        // ignore
      }
    }, Math.ceil((fadeSec + 0.08) * 1000));
  } catch {
    // ignore audio teardown errors
  }
}

export function playPeggleSfx(type, muted = false) {
  // Always silence any active drumroll first so overlaps never linger.
  stopPeggleApproach(type === 'stop' ? 0.045 : 0.02);
  if (type === 'stop' || muted) return;
  preloadPeggleSfx();

  try {
    const ctx = getPeggleAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const noiseBuf = getNoiseBuffer(ctx);

    if (type === 'approach') {
      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(1, now);
      masterGain.connect(ctx.destination);
      const nodes = [];
      const state = { ctx, masterGain, nodes, timerId: null };
      activeApproach = state;

      const maxDur = 4.6;
      const trackNode = (node) => {
        nodes.push(node);
        // Keep tracked node list bounded during long approaches.
        if (nodes.length > 64) nodes.shift();
        return node;
      };

      // 1) Orchestral D7 tension swell (D3, A3, C4, F#4) through sweeping lowpass
      const hasRealRoll = Boolean(peggleBuffers.roll);
      const chordFilter = ctx.createBiquadFilter();
      chordFilter.type = 'lowpass';
      chordFilter.Q.setValueAtTime(1.2, now);
      chordFilter.frequency.setValueAtTime(340, now);
      chordFilter.frequency.exponentialRampToValueAtTime(1550, now + 2.4);

      const chordGain = ctx.createGain();
      const chordPeak = hasRealRoll ? 0.032 : 0.05;
      chordGain.gain.setValueAtTime(0.001, now);
      chordGain.gain.linearRampToValueAtTime(chordPeak, now + 1.8);
      chordGain.gain.setValueAtTime(chordPeak, now + 4.3);
      chordGain.gain.exponentialRampToValueAtTime(0.0005, now + maxDur);

      chordFilter.connect(chordGain);
      chordGain.connect(masterGain);

      const chordFreqs = [146.83, 220.0, 261.63, 369.99];
      chordFreqs.forEach((f, idx) => {
        const osc = trackNode(ctx.createOscillator());
        const vGain = ctx.createGain();
        osc.type = idx % 2 === 0 ? 'sawtooth' : 'triangle';
        osc.frequency.setValueAtTime(f * 0.992, now);
        osc.frequency.exponentialRampToValueAtTime(f * 1.006, now + 3.0);
        osc.detune.setValueAtTime((idx - 1.5) * 4.5, now);
        vGain.gain.setValueAtTime(1 / chordFreqs.length, now);
        osc.connect(vGain);
        vGain.connect(chordFilter);
        osc.start(now);
        osc.stop(now + maxDur + 0.04);
      });

      if (hasRealRoll) {
        // Real CC0 acoustic snare/drum roll swelling toward impact
        const rollSrc = trackNode(ctx.createBufferSource());
        rollSrc.buffer = peggleBuffers.roll;
        rollSrc.loop = true;
        const rollGain = ctx.createGain();
        rollGain.gain.setValueAtTime(0.38, now);
        rollGain.gain.linearRampToValueAtTime(0.85, now + 2.0);
        rollGain.gain.setValueAtTime(0.85, now + 4.25);
        rollGain.gain.exponentialRampToValueAtTime(0.001, now + maxDur);
        rollSrc.connect(rollGain);
        rollGain.connect(masterGain);
        rollSrc.start(now);
        rollSrc.stop(now + maxDur + 0.04);
        return;
      }

      // 2) Accelerating snare drumroll + timpani heartbeat scheduled in small lookahead chunks
      let nextSnareT = now;
      let snareIdx = 0;
      let nextHeartT = now;

      const scheduleChunk = () => {
        if (activeApproach !== state) return;
        const tNow = ctx.currentTime;
        const elapsed = tNow - now;
        if (elapsed >= 4.38) {
          stopPeggleApproach(0.18);
          return;
        }
        const horizon = Math.min(now + 4.35, tNow + 0.16);

        while (nextSnareT < horizon) {
          const prog = clamp((nextSnareT - now) / 2.2, 0, 1);
          const env = 0.025 + (0.115 - 0.025) * prog;
          const accent = snareIdx % 2 === 0 ? 1.0 : 0.82;

          // Snare wire noise burst
          const src = trackNode(ctx.createBufferSource());
          src.buffer = noiseBuf;
          const bp = ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.setValueAtTime(1550 + prog * 280, nextSnareT);
          bp.Q.setValueAtTime(1.4, nextSnareT);
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.0005, nextSnareT);
          g.gain.linearRampToValueAtTime(env * accent, nextSnareT + 0.004);
          g.gain.exponentialRampToValueAtTime(0.0005, nextSnareT + 0.048);
          src.connect(bp);
          bp.connect(g);
          g.connect(masterGain);
          const offset = Math.random() * 0.9;
          src.start(nextSnareT, offset, 0.06);

          // Subtle snare shell body ping
          const body = trackNode(ctx.createOscillator());
          const bodyG = ctx.createGain();
          body.type = 'triangle';
          body.frequency.setValueAtTime(215, nextSnareT);
          body.frequency.exponentialRampToValueAtTime(135, nextSnareT + 0.035);
          bodyG.gain.setValueAtTime(env * accent * 0.24, nextSnareT);
          bodyG.gain.exponentialRampToValueAtTime(0.0005, nextSnareT + 0.038);
          body.connect(bodyG);
          bodyG.connect(masterGain);
          body.start(nextSnareT);
          body.stop(nextSnareT + 0.045);

          // Tightening roll spacing: 0.062s → 0.038s
          const step = 0.062 - (0.062 - 0.038) * prog;
          nextSnareT += step;
          snareIdx += 1;
        }

        while (nextHeartT < horizon) {
          const kick = trackNode(ctx.createOscillator());
          const kickG = ctx.createGain();
          kick.type = 'sine';
          kick.frequency.setValueAtTime(92, nextHeartT);
          kick.frequency.exponentialRampToValueAtTime(56, nextHeartT + 0.14);
          kickG.gain.setValueAtTime(0.001, nextHeartT);
          kickG.gain.linearRampToValueAtTime(0.11, nextHeartT + 0.01);
          kickG.gain.exponentialRampToValueAtTime(0.0005, nextHeartT + 0.19);
          kick.connect(kickG);
          kickG.connect(masterGain);
          kick.start(nextHeartT);
          kick.stop(nextHeartT + 0.21);
          nextHeartT += 0.32;
        }
      };

      scheduleChunk();
      state.timerId = setInterval(scheduleChunk, 80);
    } else if (type === 'hit') {
      // 1) Bright cymbal crash (always adds crisp impact shimmer)
      const cym = ctx.createBufferSource();
      cym.buffer = noiseBuf;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(3200, now);
      const shimmer = ctx.createBiquadFilter();
      shimmer.type = 'peaking';
      shimmer.frequency.setValueAtTime(6800, now);
      shimmer.gain.setValueAtTime(4, now);
      const cymG = ctx.createGain();
      cymG.gain.setValueAtTime(0.001, now);
      cymG.gain.linearRampToValueAtTime(peggleBuffers.hit ? 0.095 : 0.13, now + 0.008);
      cymG.gain.exponentialRampToValueAtTime(0.0005, now + 1.12);
      cym.connect(hp);
      hp.connect(shimmer);
      shimmer.connect(cymG);
      cymG.connect(ctx.destination);
      cym.start(now, 0, 1.15);

      if (peggleBuffers.hit) {
        const hitSrc = ctx.createBufferSource();
        hitSrc.buffer = peggleBuffers.hit;
        const hitGain = ctx.createGain();
        hitGain.gain.setValueAtTime(0.65, now);
        hitSrc.connect(hitGain);
        hitGain.connect(ctx.destination);
        hitSrc.start(now);
        return;
      }

      // 2) Timpani impact slam
      const timp = ctx.createOscillator();
      const timpG = ctx.createGain();
      timp.type = 'sine';
      timp.frequency.setValueAtTime(135, now);
      timp.frequency.exponentialRampToValueAtTime(46, now + 0.36);
      timpG.gain.setValueAtTime(0.001, now);
      timpG.gain.linearRampToValueAtTime(0.22, now + 0.006);
      timpG.gain.exponentialRampToValueAtTime(0.0005, now + 0.42);
      timp.connect(timpG);
      timpG.connect(ctx.destination);
      timp.start(now);
      timp.stop(now + 0.45);

      // 3) Triumphant G-major brass fanfare stab (G3, B3, D4, G4)
      const brassFilter = ctx.createBiquadFilter();
      brassFilter.type = 'lowpass';
      brassFilter.Q.setValueAtTime(1.1, now);
      brassFilter.frequency.setValueAtTime(2800, now);
      brassFilter.frequency.exponentialRampToValueAtTime(1150, now + 0.85);
      const brassGain = ctx.createGain();
      brassGain.gain.setValueAtTime(0.001, now);
      brassGain.gain.linearRampToValueAtTime(0.09, now + 0.018);
      brassGain.gain.setValueAtTime(0.078, now + 0.16);
      brassGain.gain.exponentialRampToValueAtTime(0.0005, now + 0.94);
      brassFilter.connect(brassGain);
      brassGain.connect(ctx.destination);

      const fanfare = [196.0, 246.94, 293.66, 392.0];
      fanfare.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const vg = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f, now);
        osc.detune.setValueAtTime((idx - 1.5) * 5, now);
        vg.gain.setValueAtTime(1 / fanfare.length, now);
        osc.connect(vg);
        vg.connect(brassFilter);
        osc.start(now);
        osc.stop(now + 0.98);
      });

      // 4) Sparkle ascending chime arpeggio (G4, B4, D5, G5)
      [392.0, 493.88, 587.33, 783.99].forEach((f, idx) => {
        const t0 = now + idx * 0.038;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(f, t0);
        g.gain.setValueAtTime(0.001, t0);
        g.gain.linearRampToValueAtTime(0.055, t0 + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0005, t0 + 0.55);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(t0);
        osc.stop(t0 + 0.58);
      });
    } else if (type === 'miss') {
      if (peggleBuffers.miss) {
        const missSrc = ctx.createBufferSource();
        missSrc.buffer = peggleBuffers.miss;
        const missGain = ctx.createGain();
        missGain.gain.setValueAtTime(0.6, now);
        missSrc.connect(missGain);
        missGain.connect(ctx.destination);
        missSrc.start(now);
        return;
      }
      // Abrupt brush-stop tick
      const tick = ctx.createBufferSource();
      tick.buffer = noiseBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(900, now);
      bp.Q.setValueAtTime(1.5, now);
      const tickG = ctx.createGain();
      tickG.gain.setValueAtTime(0.05, now);
      tickG.gain.exponentialRampToValueAtTime(0.0005, now + 0.024);
      tick.connect(bp);
      bp.connect(tickG);
      tickG.connect(ctx.destination);
      tick.start(now, 0.2, 0.03);

      // Deflated two-step muted trombone "waa-wahhh"
      const hornFilter = ctx.createBiquadFilter();
      hornFilter.type = 'lowpass';
      hornFilter.frequency.setValueAtTime(750, now);
      hornFilter.connect(ctx.destination);

      const notes = [
        { start: 0, end: 0.15, f0: 330, f1: 245, peak: 0.08 },
        { start: 0.14, end: 0.44, f0: 235, f1: 140, peak: 0.08 },
      ];
      notes.forEach((n) => {
        ['triangle', 'sawtooth'].forEach((wave, wi) => {
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = wave;
          osc.frequency.setValueAtTime(n.f0, now + n.start);
          osc.frequency.exponentialRampToValueAtTime(n.f1, now + n.end);
          const lvl = n.peak * (wi === 0 ? 0.65 : 0.35);
          g.gain.setValueAtTime(0.001, now + n.start);
          g.gain.linearRampToValueAtTime(lvl, now + n.start + 0.018);
          g.gain.exponentialRampToValueAtTime(0.0005, now + n.end);
          osc.connect(g);
          g.connect(hornFilter);
          osc.start(now + n.start);
          osc.stop(now + n.end + 0.02);
        });
      });
    }
  } catch {
    // ignore audio context errors
  }
}
