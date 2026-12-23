/**
 * Cosmetic Toolbox Skins & Flight Trails (non-P2W coin shop).
 * Catalog matches functions/toolboxKick.js.
 */

export const TOOLBOX_SKINS = [
  {
    id: 'classic',
    name: 'Classic Brass',
    cost: 0,
    blurb: "Dick's trusty yard toolbox",
    previewColor: '#c4a035',
  },
  {
    id: 'ducttape',
    name: 'Duct-Taped Box',
    cost: 50,
    blurb: 'Held together with gaffer tape & hope',
    previewColor: '#94a3b8',
  },
  {
    id: 'chrome',
    name: 'Chrome Snap-on',
    cost: 75,
    blurb: 'Mirror-finish garage flex',
    previewColor: '#e2e8f0',
  },
  {
    id: 'milk_crate',
    name: 'Milk Crate',
    cost: 100,
    blurb: 'Peak depot improvisation',
    previewColor: '#2563eb',
  },
  {
    id: 'gold',
    name: 'Solid Gold',
    cost: 200,
    blurb: 'Gleaming 24k workshop royalty',
    previewColor: '#facc15',
  },
  {
    id: 'rocket',
    name: 'Rocket Box',
    cost: 250,
    blurb: 'Twin thruster jets in flight',
    previewColor: '#ef4444',
  },
];

export const TOOLBOX_TRAILS = [
  {
    id: 'classic',
    name: 'Classic Motion',
    cost: 0,
    blurb: 'Clean speed lines & ghosts',
    previewColor: '#94a3b8',
  },
  {
    id: 'sparks',
    name: 'Angle Grinder Sparks',
    cost: 60,
    blurb: 'Hot amber sparks showering behind',
    previewColor: '#f97316',
  },
  {
    id: 'exhaust',
    name: 'Diesel Exhaust',
    cost: 80,
    blurb: 'Billowing depot smoke puffs',
    previewColor: '#475569',
  },
  {
    id: 'rainbow',
    name: 'Rainbow Ribbon',
    cost: 120,
    blurb: 'Full-spectrum streak across the sky',
    previewColor: '#ec4899',
  },
  {
    id: 'sockets',
    name: '10mm Shower',
    cost: 150,
    blurb: 'Tumbling mini 10mm sockets',
    previewColor: '#fbbf24',
  },
];

export function drawCustomToolbox(ctx, sx, sy, rot, flying, oiled, skinId, frame, fallbackDraw) {
  if (!skinId || skinId === 'classic') {
    fallbackDraw(sx, sy, rot, flying);
    return;
  }

  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(rot);

  // Ground shadow
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath();
  ctx.ellipse(0, 12, 18, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  if (skinId === 'ducttape') {
    ctx.fillStyle = oiled ? '#475569' : '#b91c1c';
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-17, -11, 34, 20, 3);
    ctx.fill();
    ctx.stroke();
    // Silver duct tape strips
    ctx.fillStyle = '#cbd5e1';
    ctx.save();
    ctx.rotate(-0.28);
    ctx.fillRect(-19, -3, 38, 6);
    ctx.rotate(0.55);
    ctx.fillRect(-4, -13, 7, 26);
    ctx.restore();
    // Handle
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, -12, 6, Math.PI, 0);
    ctx.stroke();
  } else if (skinId === 'chrome') {
    const grad = ctx.createLinearGradient(-18, -12, 18, 12);
    grad.addColorStop(0, '#f8fafc');
    grad.addColorStop(0.35, '#94a3b8');
    grad.addColorStop(0.55, '#ffffff');
    grad.addColorStop(1, '#475569');
    ctx.fillStyle = oiled ? '#64748b' : grad;
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-18, -12, 36, 22, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(-16, -3, 32, 4);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(-5, -16, 10, 5);
  } else if (skinId === 'milk_crate') {
    ctx.fillStyle = oiled ? '#1e3a5f' : '#2563eb';
    ctx.strokeStyle = '#1e3a8a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-16, -13, 32, 24, 3);
    ctx.fill();
    ctx.stroke();
    // Cutout slats
    ctx.fillStyle = 'rgba(15,23,42,0.45)';
    for (let cx = -11; cx <= 7; cx += 9) {
      ctx.fillRect(cx, -8, 5, 14);
    }
    ctx.fillStyle = '#60a5fa';
    ctx.fillRect(-16, -13, 32, 3);
  } else if (skinId === 'gold') {
    const grad = ctx.createLinearGradient(-18, -12, 18, 12);
    grad.addColorStop(0, '#fef08a');
    grad.addColorStop(0.45, '#f59e0b');
    grad.addColorStop(0.7, '#fde047');
    grad.addColorStop(1, '#b45309');
    ctx.shadowColor = '#f59e0b';
    ctx.shadowBlur = 10;
    ctx.fillStyle = oiled ? '#854d0e' : grad;
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-18, -12, 36, 22, 4);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#fef9c3';
    ctx.fillRect(-5, -16, 10, 6);
    // Sparkle glint
    if (Math.sin(frame * 0.25) > 0.3) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(8, -7, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (skinId === 'rocket') {
    if (flying) {
      // Flame jets behind box
      const flick = 14 + Math.sin(frame * 0.9) * 5;
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.moveTo(-18, -5);
      ctx.lineTo(-18 - flick, -1);
      ctx.lineTo(-18, 3);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.moveTo(-18, -3);
      ctx.lineTo(-18 - flick * 0.6, -1);
      ctx.lineTo(-18, 1);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = oiled ? '#7f1d1d' : '#dc2626';
    ctx.strokeStyle = '#450a0a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-18, -11, 34, 20, 4);
    ctx.fill();
    ctx.stroke();
    // Nosecone stripe
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(6, -10, 5, 18);
    // Side fin
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.moveTo(-14, -11);
    ctx.lineTo(-22, -18);
    ctx.lineTo(-6, -11);
    ctx.closePath();
    ctx.fill();
  }

  if (oiled) {
    ctx.fillStyle = 'rgba(20,18,4,0.45)';
    ctx.beginPath();
    ctx.ellipse(2, 0, 10, 4, 0.25, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

const RAINBOW_COLORS = ['#ef4444', '#f97316', '#facc15', '#22c55e', '#38bdf8', '#a855f7'];

export function emitCosmeticTrail(particles, box, trailId, frame) {
  if (!trailId || trailId === 'classic' || !box) return;
  const speed = Math.hypot(box.vx || 0, box.vy || 0);
  if (speed < 3) return;

  if (trailId === 'sparks') {
    for (let i = 0; i < 2; i += 1) {
      particles.push({
        x: box.x + (Math.random() - 0.5) * 10,
        y: box.y + (Math.random() - 0.5) * 10,
        vx: -box.vx * 0.12 + (Math.random() - 0.5) * 2.4,
        vy: -box.vy * 0.08 + (Math.random() - 0.5) * 2.4,
        life: 16 + Math.random() * 10,
        max: 26,
        size: 2.2 + Math.random() * 1.8,
        color: Math.random() > 0.4 ? '#fbbf24' : '#f97316',
        kind: 'spark',
      });
    }
  } else if (trailId === 'exhaust' && frame % 2 === 0) {
    particles.push({
      x: box.x - (box.vx || 0) * 0.4,
      y: box.y + (Math.random() - 0.5) * 6,
      vx: -0.6 + (Math.random() - 0.5) * 0.5,
      vy: -0.8 - Math.random() * 0.6,
      life: 28,
      max: 28,
      size: 6 + Math.random() * 4,
      color: 'rgba(71,85,105,0.65)',
      kind: 'smoke',
    });
  } else if (trailId === 'rainbow') {
    particles.push({
      x: box.x,
      y: box.y,
      vx: 0,
      vy: 0,
      life: 26,
      max: 26,
      size: 10,
      color: RAINBOW_COLORS[Math.floor(frame / 2) % RAINBOW_COLORS.length],
      kind: 'ribbon',
    });
  } else if (trailId === 'sockets' && frame % 4 === 0) {
    particles.push({
      x: box.x,
      y: box.y,
      vx: -box.vx * 0.1 + (Math.random() - 0.5) * 1.8,
      vy: -1.5 - Math.random() * 1.8,
      life: 32,
      max: 32,
      size: 5,
      rot: Math.random() * Math.PI * 2,
      color: '#fde047',
      kind: 'socket',
    });
  }

  // Cap memory
  if (particles.length > 90) {
    particles.splice(0, particles.length - 90);
  }
}

export function drawCosmeticTrail(ctx, particles, camX, stepScale = 1) {
  const s = Math.max(0, Number(stepScale) || 0);
  for (let i = particles.length - 1; i >= 0; i -= 1) {
    const p = particles[i];
    p.life -= s;
    p.x += (p.vx || 0) * s;
    p.y += (p.vy || 0) * s;
    if (p.kind === 'socket') {
      p.vy += 0.14 * s;
      p.rot = (p.rot || 0) + 0.2 * s;
    } else if (p.kind === 'smoke') {
      p.size += 0.22 * s;
    }
    if (p.life <= 0) {
      particles.splice(i, 1);
      continue;
    }
    const alpha = Math.max(0, p.life / p.max);
    ctx.save();
    ctx.globalAlpha = p.kind === 'ribbon' ? alpha * 0.72 : alpha;
    const sx = p.x - camX;
    if (p.kind === 'socket') {
      ctx.translate(sx, p.y);
      ctx.rotate(p.rot || 0);
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 1;
      ctx.fillRect(-4, -3, 8, 6);
      ctx.strokeRect(-4, -3, 8, 6);
    } else {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(sx, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
