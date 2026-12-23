/**
 * New workplace props for Little Dick's Toolbox:
 *  - Lost 10mm Socket (rare gleaming airborne/yard pickup)
 *  - Coach Jet Wash (gantry wash that cleans oil & blasts you forward)
 *  - MOT Workshop Ramp (converts dying ground slide into a 45° launch)
 *  - Speed Camera Van (flashes your exact mph + coin bonus)
 */

export function drawSocket10mm(ctx, x, y, frame = 0, sprite = null) {
  const bob = Math.sin(frame * 0.14) * 5;
  const pulse = 1 + 0.12 * Math.sin(frame * 0.22);
  ctx.save();
  ctx.translate(x, y + bob);

  // Golden glint halo
  const halo = ctx.createRadialGradient(0, 0, 2, 0, 0, 26 * pulse);
  halo.addColorStop(0, 'rgba(254,240,138,0.85)');
  halo.addColorStop(0.45, 'rgba(251,191,36,0.35)');
  halo.addColorStop(1, 'rgba(251,191,36,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, 26 * pulse, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.rotate(Math.sin(frame * 0.1) * 0.35);
  if (sprite && sprite.width && sprite.height) {
    const drawH = 34;
    const drawW = drawH * (sprite.width / sprite.height);
    ctx.drawImage(sprite, -drawW / 2, -drawH / 2, drawW, drawH);
  } else {
    // Chrome/gold socket cylinder
    const grad = ctx.createLinearGradient(-10, -8, 10, 8);
    grad.addColorStop(0, '#fef08a');
    grad.addColorStop(0.5, '#f59e0b');
    grad.addColorStop(1, '#b45309');
    ctx.fillStyle = grad;
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-10, -8, 20, 16, 4);
    ctx.fill();
    ctx.stroke();
    // Knurled band
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fillRect(-7, -5, 4, 10);
    // Hex mouth
    ctx.fillStyle = '#451a03';
    ctx.beginPath();
    ctx.arc(6, 0, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Micro label
  ctx.fillStyle = 'rgba(15,23,42,0.82)';
  ctx.beginPath();
  ctx.roundRect(-20, -30, 40, 14, 4);
  ctx.fill();
  ctx.fillStyle = '#fde68a';
  ctx.font = '900 9px Kenney Future Narrow, Kenney Future, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('10mm!', 0, -23);

  ctx.restore();
}

export function drawJetWash(ctx, x, groundY, frame = 0, sprite = null) {
  ctx.save();
  ctx.translate(x, groundY);

  // Concrete pad shadow
  ctx.fillStyle = 'rgba(14,165,233,0.22)';
  ctx.beginPath();
  ctx.ellipse(0, 2, 34, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  if (sprite && sprite.width && sprite.height) {
    const drawH = 98;
    const drawW = drawH * (sprite.width / sprite.height);
    ctx.drawImage(sprite, -drawW / 2, -drawH + 4, drawW, drawH);
    // Subtle animated foam puffs near the base
    ctx.fillStyle = 'rgba(240,249,255,0.7)';
    for (let i = 0; i < 4; i += 1) {
      const fx = -14 + i * 10 + Math.sin(frame * 0.18 + i * 1.4) * 4;
      const fy = -6 - ((frame * 0.7 + i * 7) % 12);
      ctx.beginPath();
      ctx.arc(fx, fy, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  // Gantry arch pillars (Country Lion blue/yellow)
  ctx.fillStyle = '#1e3a8a';
  ctx.fillRect(-26, -68, 8, 68);
  ctx.fillRect(18, -68, 8, 68);
  ctx.fillStyle = '#facc15';
  ctx.fillRect(-26, -54, 8, 6);
  ctx.fillRect(18, -54, 8, 6);
  ctx.fillRect(-26, -24, 8, 6);
  ctx.fillRect(18, -24, 8, 6);
  // Overhead beam
  ctx.fillStyle = '#0ea5e9';
  ctx.strokeStyle = '#0c4a6e';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-30, -82, 60, 16, 4);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#fef9c3';
  ctx.font = '900 8px Kenney Future Narrow, Kenney Future, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('JET WASH', 0, -74);

  // Animated water jet curtains
  ctx.strokeStyle = 'rgba(186,230,253,0.75)';
  ctx.lineWidth = 2;
  for (let i = -14; i <= 14; i += 7) {
    const jitter = Math.sin(frame * 0.4 + i) * 2;
    ctx.beginPath();
    ctx.moveTo(i, -66);
    ctx.lineTo(i + 12 + jitter, -4);
    ctx.stroke();
  }
  // Foam puffs
  ctx.fillStyle = 'rgba(240,249,255,0.65)';
  for (let i = 0; i < 4; i += 1) {
    const fx = -12 + i * 9 + Math.sin(frame * 0.18 + i * 1.4) * 4;
    const fy = -8 - ((frame * 0.8 + i * 7) % 14);
    ctx.beginPath();
    ctx.arc(fx, fy, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

export function drawMotRamp(ctx, x, groundY, sprite = null) {
  const w = 56;
  const h = 24;
  ctx.save();
  ctx.translate(x, groundY);

  if (sprite && sprite.width && sprite.height) {
    const drawW = 78;
    const drawH = drawW * (sprite.height / sprite.width);
    ctx.fillStyle = 'rgba(0,0,0,0.26)';
    ctx.beginPath();
    ctx.ellipse(drawW * 0.5 - 8, 2, drawW * 0.45, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.drawImage(sprite, -8, -drawH + 4, drawW, drawH);
    ctx.restore();
    return;
  }

  // Shadow
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.fillRect(-4, 0, w + 8, 4);

  // Steel wedge pointing up-right
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(w, -h);
  ctx.lineTo(w, 0);
  ctx.closePath();
  ctx.fillStyle = '#334155';
  ctx.fill();
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Hazard yellow/black stripes along deck
  ctx.save();
  ctx.clip();
  ctx.fillStyle = '#facc15';
  for (let sx = -8; sx < w + 8; sx += 14) {
    ctx.beginPath();
    ctx.moveTo(sx, 0);
    ctx.lineTo(sx + 7, 0);
    ctx.lineTo(sx + 15, -h);
    ctx.lineTo(sx + 8, -h);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Top launch edge highlight
  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(w, -h);
  ctx.stroke();

  ctx.fillStyle = '#fef08a';
  ctx.font = '900 8px Kenney Future Narrow, Kenney Future, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('MOT', w * 0.72, -4);

  ctx.restore();
}

export function drawSpeedCam(ctx, x, groundY, frame = 0, flashed = false, sprite = null) {
  ctx.save();
  ctx.translate(x, groundY);

  if (sprite && sprite.width && sprite.height) {
    const drawH = 82;
    const drawW = drawH * (sprite.width / sprite.height);
    const drawX = 26 - drawW * 0.5;
    const drawY = -drawH + 2;

    // Soft shadow under the pole base
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(26, 2, 22, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.drawImage(sprite, drawX, drawY, drawW, drawH);

    if (flashed) {
      const fx = 26 + drawW * 0.25;
      const fy = -drawH * 0.60;
      const pulse = 18 + Math.sin(frame * 0.6) * 4;
      const grad = ctx.createRadialGradient(fx, fy, 2, fx, fy, pulse * 1.4);
      grad.addColorStop(0, 'rgba(255,255,255,0.98)');
      grad.addColorStop(0.45, 'rgba(254,240,138,0.85)');
      grad.addColorStop(1, 'rgba(254,240,138,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(fx, fy, pulse * 1.4, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
    return;
  }

  // Shadow
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(24, 2, 34, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  // White van body
  ctx.fillStyle = '#f8fafc';
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect(0, -34, 52, 30, 5);
  ctx.fill();
  ctx.stroke();

  // Front cab slope + windshield
  ctx.fillStyle = '#93c5fd';
  ctx.beginPath();
  ctx.roundRect(4, -29, 14, 12, 2);
  ctx.fill();

  // Battenburg yellow/blue stripe
  for (let i = 0; i < 6; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? '#facc15' : '#2563eb';
    ctx.fillRect(2 + i * 8, -14, 8, 5);
  }

  // Wheels
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(12, -2, 6.5, 0, Math.PI * 2);
  ctx.arc(40, -2, 6.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#94a3b8';
  ctx.beginPath();
  ctx.arc(12, -2, 2.5, 0, Math.PI * 2);
  ctx.arc(40, -2, 2.5, 0, Math.PI * 2);
  ctx.fill();

  // Camera lens on rear window / roof
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(36, -42, 12, 8);
  ctx.fillStyle = flashed ? '#fef08a' : '#38bdf8';
  ctx.beginPath();
  ctx.arc(36, -38, 3, 0, Math.PI * 2);
  ctx.fill();

  if (flashed) {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.arc(34, -38, 18 + Math.sin(frame * 0.6) * 4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Roof badge
  ctx.fillStyle = 'rgba(15,23,42,0.8)';
  ctx.beginPath();
  ctx.roundRect(8, -56, 36, 12, 3);
  ctx.fill();
  ctx.fillStyle = '#fde047';
  ctx.font = '800 8px Kenney Future Narrow, Kenney Future, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('CAM VAN', 26, -50);

  ctx.restore();
}

export function socket10mmGrade() {
  return {
    label: 'FOUND THE 10mm!!!',
    sub: '+10 coins · huge socket burst!',
    gold: true,
    epic: true,
    color: '#fef08a',
    glow: '#f59e0b',
  };
}

export function jetWashGrade(washedOil) {
  return {
    label: 'JET WASH BLAST!',
    sub: washedOil ? 'Oil washed off · high-pressure boost!' : 'High-pressure water boost!',
    gold: true,
    color: '#bae6fd',
    glow: '#0ea5e9',
  };
}

export function motRampGrade() {
  return {
    label: 'MOT RAMP LAUNCH!',
    sub: 'Up and away at 45°!',
    gold: true,
    color: '#fde047',
    glow: '#eab308',
  };
}

export function speedCamGrade(mph) {
  const rounded = Math.round(mph);
  const over250 = rounded > 250;
  return {
    label: `FLASH! ${rounded} MPH`,
    sub: over250
      ? 'OVER 250 MPH — Speeding ticket & bonus go!'
      : 'Caught on camera — ticket waiting at finish',
    gold: true,
    color: over250 ? '#fde047' : '#fda4af',
    glow: over250 ? '#f59e0b' : '#f43f5e',
  };
}
