/**
 * World Biomes for Little Dick's Toolbox.
 * Smoothly crossfades sky, horizon silhouettes, ground strip, and particle colour
 * as distance progresses from the Northamptonshire yard to Deep Space.
 */

const BIOMES = [
  {
    id: 'uk',
    name: 'UK Countryside',
    icon: '🇬🇧',
    fromKm: 0,
    toKm: 190,
    icy: false,
    particleColor: 'rgba(180,160,120,0.85)',
    skyTop: [125, 211, 252],
    skyBottom: [224, 242, 254],
    groundTop: [124, 179, 66],
    groundBottom: [47, 74, 44],
    pillText: '#f8fafc',
  },
  {
    id: 'channel',
    name: 'English Channel',
    icon: '🌊',
    fromKm: 190,
    toKm: 350,
    icy: false,
    particleColor: '#7dd3fc',
    skyTop: [56, 189, 248],
    skyBottom: [186, 230, 253],
    groundTop: [14, 116, 144],
    groundBottom: [12, 74, 110],
    pillText: '#bae6fd',
  },
  {
    id: 'europe',
    name: 'Continental Europe',
    icon: '🗼',
    fromKm: 350,
    toKm: 1600,
    icy: false,
    particleColor: '#fcd34d',
    skyTop: [99, 102, 241],
    skyBottom: [253, 186, 116],
    groundTop: [194, 142, 92],
    groundBottom: [120, 74, 42],
    pillText: '#fde68a',
  },
  {
    id: 'africa',
    name: 'Sahara & Africa',
    icon: '🏜️',
    fromKm: 1600,
    toKm: 10500,
    icy: false,
    particleColor: '#fde68a',
    skyTop: [14, 165, 233],
    skyBottom: [254, 215, 170],
    groundTop: [234, 179, 8],
    groundBottom: [161, 98, 7],
    pillText: '#fef08a',
  },
  {
    id: 'antarctica',
    name: 'Antarctica',
    icon: '🧊',
    fromKm: 10500,
    toKm: 20000,
    icy: true,
    particleColor: '#e0f2fe',
    skyTop: [15, 23, 42],
    skyBottom: [56, 189, 248],
    groundTop: [224, 242, 254],
    groundBottom: [125, 211, 252],
    pillText: '#e0f2fe',
  },
  {
    id: 'orbit',
    name: 'Stratosphere & Orbit',
    icon: '🛰️',
    fromKm: 20000,
    toKm: 384400,
    icy: false,
    particleColor: '#bae6fd',
    skyTop: [2, 6, 23],
    skyBottom: [30, 58, 138],
    groundTop: [51, 65, 85],
    groundBottom: [15, 23, 42],
    pillText: '#bae6fd',
  },
  {
    id: 'space',
    name: 'Deep Space',
    icon: '🚀',
    fromKm: 384400,
    toKm: Infinity,
    icy: false,
    particleColor: '#c4b5fd',
    skyTop: [2, 2, 10],
    skyBottom: [24, 16, 48],
    groundTop: [100, 116, 139],
    groundBottom: [30, 41, 59],
    pillText: '#ddd6fe',
  },
];

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function lerpRgb(c1, c2, t) {
  const r = Math.round(lerp(c1[0], c2[0], t));
  const g = Math.round(lerp(c1[1], c2[1], t));
  const b = Math.round(lerp(c1[2], c2[2], t));
  return `rgb(${r},${g},${b})`;
}

function lerpRgbArr(c1, c2, t) {
  return [
    Math.round(lerp(c1[0], c2[0], t)),
    Math.round(lerp(c1[1], c2[1], t)),
    Math.round(lerp(c1[2], c2[2], t)),
  ];
}

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function getBiomeBlend(rawKm) {
  const km = Math.max(0, Number(rawKm) || 0);
  let idx = 0;
  for (let i = 0; i < BIOMES.length; i += 1) {
    if (km >= BIOMES[i].fromKm) idx = i;
  }
  const curr = BIOMES[idx];
  const next = BIOMES[idx + 1] || null;
  if (!next) {
    return { curr, next: null, blend: 0, km };
  }
  const span = Math.max(10, curr.toKm - curr.fromKm);
  const fadeW = Math.min(span * 0.2, 600);
  const startFade = curr.toKm - fadeW;
  if (km > startFade) {
    return { curr, next, blend: clamp01((km - startFade) / fadeW), km };
  }
  return { curr, next: null, blend: 0, km };
}

export function getBiomeAtKm(rawKm) {
  const km = Math.max(0, Number(rawKm) || 0);
  let curr = BIOMES[0];
  let nextKm = BIOMES[1].fromKm;
  for (let i = 0; i < BIOMES.length; i += 1) {
    if (km >= BIOMES[i].fromKm) {
      curr = BIOMES[i];
      nextKm = BIOMES[i + 1] ? BIOMES[i + 1].fromKm : null;
    }
  }
  return {
    id: curr.id,
    name: curr.name,
    icon: curr.icon,
    icy: Boolean(curr.icy),
    particleColor: curr.particleColor,
    nextKm,
  };
}

function drawStars(ctx, W, groundY, camX, frame, alpha) {
  if (alpha <= 0.02) return;
  ctx.save();
  for (let i = 0; i < 64; i += 1) {
    const seed = i * 97.31;
    const x = ((seed * 19.7 - camX * (0.015 + (i % 3) * 0.008)) % W + W) % W;
    const y = (seed * 7.13) % (groundY - 24);
    const twinkle = 0.45 + 0.55 * Math.sin(frame * 0.06 + i * 1.7);
    ctx.globalAlpha = alpha * twinkle;
    ctx.fillStyle = i % 7 === 0 ? '#bae6fd' : (i % 11 === 0 ? '#fde68a' : '#f8fafc');
    const r = i % 9 === 0 ? 2 : 1.1;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawBiomeDetails(ctx, biomeId, { W, H, groundY, camX, frame, alpha }) {
  if (alpha <= 0.02) return;
  ctx.save();
  ctx.globalAlpha = alpha;

  if (biomeId === 'channel') {
    // Distant white cliffs of Dover
    ctx.fillStyle = 'rgba(241,245,249,0.72)';
    const offset = ((camX * 0.08) % (W + 320) + (W + 320)) % (W + 320);
    for (let x = -offset - 120; x < W + 240; x += 420) {
      ctx.beginPath();
      ctx.moveTo(x, groundY);
      ctx.lineTo(x + 28, groundY - 58);
      ctx.lineTo(x + 115, groundY - 62);
      ctx.lineTo(x + 145, groundY - 40);
      ctx.lineTo(x + 168, groundY);
      ctx.closePath();
      ctx.fill();
    }
    // Distant ferry silhouette
    const fx = ((620 - camX * 0.06) % (W + 200) + (W + 200)) % (W + 200) - 80;
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.moveTo(fx, groundY - 4);
    ctx.lineTo(fx + 54, groundY - 4);
    ctx.lineTo(fx + 62, groundY - 14);
    ctx.lineTo(fx - 4, groundY - 14);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(fx + 8, groundY - 26, 36, 12);
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(fx + 22, groundY - 34, 8, 8);
    // Animated wave crests
    ctx.strokeStyle = 'rgba(224,242,254,0.6)';
    ctx.lineWidth = 2;
    const waveShift = (camX * 0.55 + frame * 1.6) % 48;
    for (let x = -waveShift; x < W + 48; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, groundY + 6);
      ctx.quadraticCurveTo(x + 12, groundY - 1 + Math.sin(frame * 0.1 + x * 0.05) * 3, x + 24, groundY + 6);
      ctx.quadraticCurveTo(x + 36, groundY + 12, x + 48, groundY + 6);
      ctx.stroke();
    }
  } else if (biomeId === 'europe') {
    // Distant Eiffel-style tower silhouette
    const ex = ((760 - camX * 0.05) % (W + 460) + (W + 460)) % (W + 460) - 100;
    ctx.fillStyle = 'rgba(67,56,202,0.45)';
    ctx.beginPath();
    ctx.moveTo(ex - 26, groundY);
    ctx.quadraticCurveTo(ex - 8, groundY - 58, ex - 2, groundY - 135);
    ctx.lineTo(ex + 2, groundY - 135);
    ctx.quadraticCurveTo(ex + 8, groundY - 58, ex + 26, groundY);
    ctx.lineTo(ex + 13, groundY);
    ctx.quadraticCurveTo(ex, groundY - 34, ex - 13, groundY);
    ctx.closePath();
    ctx.fill();
    // Rolling Tuscan hills + cypress trees
    ctx.fillStyle = 'rgba(120,53,15,0.28)';
    const hOff = ((camX * 0.16) % 320 + 320) % 320;
    for (let x = -hOff - 160; x < W + 240; x += 320) {
      ctx.beginPath();
      ctx.ellipse(x + 140, groundY + 6, 200, 62, 0, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = 'rgba(20,83,45,0.45)';
      ctx.beginPath();
      ctx.ellipse(x + 70, groundY - 52, 6, 22, 0, 0, Math.PI * 2);
      ctx.ellipse(x + 86, groundY - 46, 5, 18, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(120,53,15,0.28)';
    }
  } else if (biomeId === 'africa') {
    // Blazing sun
    const sx = W * 0.78;
    const sy = 96;
    const sunGrad = ctx.createRadialGradient(sx, sy, 8, sx, sy, 68);
    sunGrad.addColorStop(0, 'rgba(254,249,195,0.98)');
    sunGrad.addColorStop(0.45, 'rgba(251,191,36,0.65)');
    sunGrad.addColorStop(1, 'rgba(251,146,60,0)');
    ctx.fillStyle = sunGrad;
    ctx.beginPath();
    ctx.arc(sx, sy, 68, 0, Math.PI * 2);
    ctx.fill();
    // Layered desert dunes
    const dOff1 = ((camX * 0.12) % 360 + 360) % 360;
    ctx.fillStyle = 'rgba(217,119,6,0.36)';
    for (let x = -dOff1 - 180; x < W + 280; x += 360) {
      ctx.beginPath();
      ctx.moveTo(x, groundY);
      ctx.quadraticCurveTo(x + 160, groundY - 82, x + 360, groundY);
      ctx.fill();
    }
    const dOff2 = ((camX * 0.24) % 280 + 280) % 280;
    ctx.fillStyle = 'rgba(245,158,11,0.5)';
    for (let x = -dOff2 - 140; x < W + 240; x += 280) {
      ctx.beginPath();
      ctx.moveTo(x, groundY);
      ctx.quadraticCurveTo(x + 130, groundY - 46, x + 280, groundY);
      ctx.fill();
    }
    // Distant pyramid silhouette
    const px = ((460 - camX * 0.04) % (W + 400) + (W + 400)) % (W + 400) - 80;
    ctx.fillStyle = 'rgba(180,83,9,0.45)';
    ctx.beginPath();
    ctx.moveTo(px - 42, groundY);
    ctx.lineTo(px, groundY - 64);
    ctx.lineTo(px + 42, groundY);
    ctx.closePath();
    ctx.fill();
  } else if (biomeId === 'antarctica') {
    // Aurora ribbons
    const bands = [
      { y: 66, col: 'rgba(52,211,153,0.22)' },
      { y: 92, col: 'rgba(56,189,248,0.2)' },
      { y: 112, col: 'rgba(167,139,250,0.16)' },
    ];
    for (const band of bands) {
      ctx.strokeStyle = band.col;
      ctx.lineWidth = 22;
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let x = 0; x <= W; x += 40) {
        const y = band.y + Math.sin(x * 0.008 + frame * 0.025 + band.y) * 18;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    // Jagged icebergs
    const iOff = ((camX * 0.14) % 340 + 340) % 340;
    ctx.fillStyle = 'rgba(224,242,254,0.68)';
    for (let x = -iOff - 100; x < W + 240; x += 340) {
      ctx.beginPath();
      ctx.moveTo(x, groundY);
      ctx.lineTo(x + 36, groundY - 72);
      ctx.lineTo(x + 70, groundY - 46);
      ctx.lineTo(x + 104, groundY - 88);
      ctx.lineTo(x + 148, groundY);
      ctx.closePath();
      ctx.fill();
    }
    // Slick ice sheen on ground
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    const gOff = ((camX * 0.5) % 90 + 90) % 90;
    for (let x = -gOff; x < W + 90; x += 90) {
      ctx.fillRect(x, groundY + 12, 42, 4);
    }
  } else if (biomeId === 'orbit') {
    drawStars(ctx, W, groundY, camX, frame, alpha);
    // Curved glowing blue Earth limb
    const limbGrad = ctx.createRadialGradient(W * 0.5, groundY + 760, 740, W * 0.5, groundY + 760, 825);
    limbGrad.addColorStop(0, 'rgba(29,78,216,0.55)');
    limbGrad.addColorStop(0.6, 'rgba(56,189,248,0.4)');
    limbGrad.addColorStop(1, 'rgba(56,189,248,0)');
    ctx.fillStyle = limbGrad;
    ctx.beginPath();
    ctx.arc(W * 0.5, groundY + 760, 825, Math.PI, 0);
    ctx.fill();
    // Drifting satellite silhouette
    const sx = ((W * 0.65 - frame * 0.35 - camX * 0.03) % (W + 120) + (W + 120)) % (W + 120) - 60;
    const sy = 96 + Math.sin(frame * 0.03) * 8;
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(sx - 6, sy - 4, 12, 8);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(sx - 24, sy - 3, 15, 6);
    ctx.fillRect(sx + 9, sy - 3, 15, 6);
  } else if (biomeId === 'space') {
    drawStars(ctx, W, groundY, camX, frame, alpha);
    // Subtle nebula glow
    const neb = ctx.createRadialGradient(W * 0.25, 110, 10, W * 0.25, 110, 210);
    neb.addColorStop(0, 'rgba(139,92,246,0.22)');
    neb.addColorStop(1, 'rgba(139,92,246,0)');
    ctx.fillStyle = neb;
    ctx.fillRect(0, 0, W, groundY);
    // Parallax Moon / Mars / ringed Saturn
    const planets = [
      { bx: 240, y: 112, r: 24, col: '#cbd5e1', ring: false, rate: 0.015 },
      { bx: 580, y: 88, r: 18, col: '#f97316', ring: false, rate: 0.02 },
      { bx: 820, y: 128, r: 28, col: '#fde68a', ring: true, rate: 0.012 },
    ];
    for (const p of planets) {
      const px = ((p.bx - camX * p.rate) % (W + 240) + (W + 240)) % (W + 240) - 80;
      ctx.fillStyle = p.col;
      ctx.beginPath();
      ctx.arc(px, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      if (p.ring) {
        ctx.strokeStyle = 'rgba(253,230,138,0.65)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.ellipse(px, p.y, p.r * 1.9, p.r * 0.45, -0.25, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    // Lunar crater dots along ground strip
    ctx.fillStyle = 'rgba(15,23,42,0.35)';
    const cOff = ((camX * 0.5) % 120 + 120) % 120;
    for (let x = -cOff; x < W + 120; x += 120) {
      ctx.beginPath();
      ctx.ellipse(x + 30, groundY + 26, 18, 5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
  void H;
}

export function drawBiomeWorldBackground(ctx, {
  W,
  H,
  groundY,
  camX = 0,
  distanceKm = 0,
  frame = 0,
  gfx = null,
}) {
  const { curr, next, blend, km } = getBiomeBlend(distanceKm);

  // Delegate pure UK Countryside cleanly to Kenney GFX background when available
  if (curr.id === 'uk' && !next && gfx) {
    const used = gfx.drawWorldBackground(ctx, {
      W,
      H,
      groundY,
      camX,
      wet: false,
      frame,
    });
    if (used) return getBiomeAtKm(km);
  }

  // Africa subtly shifts toward savannah amber sunset past 5,800 km (Equator)
  let currSkyTop = curr.skyTop;
  let currSkyBottom = curr.skyBottom;
  if (curr.id === 'africa' && km > 5800) {
    const s = clamp01((km - 5800) / 3500);
    currSkyTop = lerpRgbArr(curr.skyTop, [124, 45, 18], s);
    currSkyBottom = lerpRgbArr(curr.skyBottom, [251, 146, 60], s);
  }

  const skyTop = next ? lerpRgb(currSkyTop, next.skyTop, blend) : lerpRgb(currSkyTop, currSkyTop, 0);
  const skyBot = next ? lerpRgb(currSkyBottom, next.skyBottom, blend) : lerpRgb(currSkyBottom, currSkyBottom, 0);
  const gTop = next ? lerpRgb(curr.groundTop, next.groundTop, blend) : lerpRgb(curr.groundTop, curr.groundTop, 0);
  const gBot = next ? lerpRgb(curr.groundBottom, next.groundBottom, blend) : lerpRgb(curr.groundBottom, curr.groundBottom, 0);

  const skyGrad = ctx.createLinearGradient(0, 0, 0, groundY);
  skyGrad.addColorStop(0, skyTop);
  skyGrad.addColorStop(1, skyBot);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, W, groundY);

  // Draw current and (if fading) next biome details
  drawBiomeDetails(ctx, curr.id, { W, H, groundY, camX, frame, alpha: next ? 1 - blend : 1 });
  if (next) {
    drawBiomeDetails(ctx, next.id, { W, H, groundY, camX, frame, alpha: blend });
  }

  // Ground strip
  const groundGrad = ctx.createLinearGradient(0, groundY - 6, 0, H);
  groundGrad.addColorStop(0, gTop);
  groundGrad.addColorStop(1, gBot);
  ctx.fillStyle = groundGrad;
  ctx.fillRect(0, groundY - 4, W, H - groundY + 4);

  // Subtle horizon lip
  ctx.fillStyle = curr.id === 'channel'
    ? 'rgba(186,230,253,0.75)'
    : curr.id === 'antarctica'
      ? 'rgba(255,255,255,0.85)'
      : 'rgba(255,255,255,0.18)';
  ctx.fillRect(0, groundY - 3, W, 4);

  return getBiomeAtKm(km);
}

export function drawBiomeHudPill(ctx, biome, W, H) {
  if (!biome) return;
  const text = `${biome.icon} ${biome.name}`;
  ctx.save();
  ctx.font = '800 11px Kenney Future Narrow, Kenney Future, system-ui, Segoe UI, sans-serif';
  const tw = ctx.measureText(text).width;
  const px = 10;
  const py = H - 40;
  const pw = tw + 16;
  const ph = 20;
  ctx.fillStyle = 'rgba(11,18,32,0.72)';
  ctx.strokeStyle = biome.icy ? 'rgba(125,211,252,0.6)' : 'rgba(148,163,184,0.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(px, py, pw, ph, 10);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = biome.pillText || '#f8fafc';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, px + 8, py + ph / 2 + 0.5);
  ctx.restore();
  void W;
}
