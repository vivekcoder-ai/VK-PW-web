// Pure Vanilla JS + HTML5 Canvas Optics Engine: Labs 1–4 + Shared HiDPI Canvas Utilities
// Zero external dependencies; requestAnimationFrame runs ONLY while playing AND visible.

export interface LabController {
  id: string;
  shortTitle: string;
  element: HTMLElement;
  setVisible: (visible: boolean) => void;
  resize: () => void;
  destroy: () => void;
}

export const COLORS = {
  bg: '#030303',
  grid: 'rgba(255, 255, 255, 0.04)',
  cyan: '#00f3ff',
  cyanSoft: 'rgba(0, 243, 255, 0.45)',
  purple: '#a855f7',
  purpleDeep: '#8b5cf6',
  amber: '#fbbf24',
  emerald: '#34d399',
  rose: '#fb7185',
  white: '#f8fafc',
  muted: '#94a3b8',
  mirror: '#cbd5e1',
};

export function syncCanvasSize(canvas: HTMLCanvasElement): {
  ctx: CanvasRenderingContext2D;
  w: number;
  h: number;
} | null {
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(300, Math.round(rect.width || canvas.clientWidth || 720));
  const h = Math.max(240, Math.round(rect.height || canvas.clientHeight || 340));
  const targetW = Math.round(w * dpr);
  const targetH = Math.round(h * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w, h };
}

export function drawGridBg(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = COLORS.grid;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x <= w; x += 40) {
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, h);
  }
  for (let y = 0; y <= h; y += 40) {
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(w, y + 0.5);
  }
  ctx.stroke();
}

export function drawGlowRay(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  lineWidth = 2.2,
  dashed = false,
  arrowAt?: number
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.shadowColor = color;
  ctx.shadowBlur = dashed ? 4 : 10;
  if (dashed) {
    ctx.setLineDash([6, 6]);
  }
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.restore();

  if (typeof arrowAt === 'number' && arrowAt > 0 && arrowAt < 1) {
    const ax = x1 + (x2 - x1) * arrowAt;
    const ay = y1 + (y2 - y1) * arrowAt;
    const ang = Math.atan2(y2 - y1, x2 - x1);
    drawArrowHead(ctx, ax, ay, ang, color, 8);
  }
}

export function drawArrowHead(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  color: string,
  size = 8
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = 8;
  ctx.beginPath();
  ctx.moveTo(size * 0.6, 0);
  ctx.lineTo(-size * 0.7, -size * 0.48);
  ctx.lineTo(-size * 0.35, 0);
  ctx.lineTo(-size * 0.7, size * 0.48);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function drawPhotonPulse(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  t: number,
  color: string
): void {
  const clamped = ((t % 1) + 1) % 1;
  const px = x1 + (x2 - x1) * clamped;
  const py = y1 + (y2 - y1) * clamped;
  ctx.save();
  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = color;
  ctx.shadowBlur = 14;
  ctx.beginPath();
  ctx.arc(px, py, 3.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawMirrorSegment(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  hatchSide: 1 | -1 = 1
): void {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = (-dy / len) * hatchSide;
  const ny = (dx / len) * hatchSide;
  const tx = dx / len;
  const ty = dy / len;

  ctx.save();
  // Polished front glass edge
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 3.5;
  ctx.shadowColor = 'rgba(0, 243, 255, 0.35)';
  ctx.shadowBlur = 8;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  // Silvered hatching on opaque back side
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.55)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (let d = 6; d < len - 4; d += 11) {
    const bx = x1 + tx * d;
    const by = y1 + ty * d;
    ctx.moveTo(bx, by);
    ctx.lineTo(bx + nx * 10 - tx * 5, by + ny * 10 - ty * 5);
  }
  ctx.stroke();
  ctx.restore();
}

export function createAnimationDriver(
  onFrame: (dtSec: number) => void
): {
  setPlaying: (playing: boolean) => void;
  setVisible: (visible: boolean) => void;
  isPlaying: () => boolean;
  destroy: () => void;
} {
  let playing = true;
  let visible = false;
  let rafId = 0;
  let lastTs = 0;
  let destroyed = false;

  const stop = () => {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    lastTs = 0;
  };

  const tick = (ts: number) => {
    if (destroyed || !playing || !visible || document.hidden) {
      stop();
      return;
    }
    if (!lastTs) lastTs = ts;
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    onFrame(dt);
    rafId = requestAnimationFrame(tick);
  };

  const sync = () => {
    if (destroyed) {
      stop();
      return;
    }
    if (playing && visible && !document.hidden) {
      if (!rafId) {
        lastTs = 0;
        rafId = requestAnimationFrame(tick);
      }
    } else {
      stop();
    }
  };

  const onVisChange = () => sync();
  document.addEventListener('visibilitychange', onVisChange);

  return {
    setPlaying(next: boolean) {
      playing = next;
      sync();
    },
    setVisible(next: boolean) {
      visible = next;
      sync();
    },
    isPlaying: () => playing,
    destroy() {
      destroyed = true;
      stop();
      document.removeEventListener('visibilitychange', onVisChange);
    },
  };
}

// ============================================================================
// LAB 1: Regular (Plane) vs. Diffused Reflection Lab
// ============================================================================
export function createLab1RegularDiffused(): LabController {
  const card = document.createElement('section');
  card.className = 'vl-ch12-card';
  card.id = 'vl-ch12-lab-1';
  card.innerHTML = `
    <div class="vl-ch12-card-head">
      <div>
        <h3 class="vl-ch12-card-title">
          <span class="vl-ch12-num">01</span>
          Regular (Plane) vs. Diffused Reflection Lab
        </h3>
        <p class="vl-ch12-card-sub">
          Watch 5 parallel neon cyan rays strike a polished plane mirror vs. a microscopically rough non-shiny surface.
        </p>
      </div>
      <div class="vl-ch12-head-actions">
        <button type="button" class="vl-ch12-btn vl-btn-primary" data-role="play">Pause Rays</button>
        <button type="button" class="vl-ch12-btn" data-role="reset">Reset</button>
      </div>
    </div>
    <div class="vl-ch12-stage">
      <canvas class="vl-ch12-canvas" aria-label="Regular vs Diffused Reflection Canvas"></canvas>
    </div>
    <div class="vl-ch12-controls">
      <div class="vl-ch12-ctrl-row">
        <div class="vl-ch12-seg" role="group" aria-label="Surface Type">
          <button type="button" data-surface="smooth" class="vl-seg-on">Polished Plane Mirror</button>
          <button type="button" data-surface="rough">Rough / Non-Shiny Surface</button>
        </div>
        <div class="vl-ch12-slider-group">
          <div class="vl-ch12-slider-head">
            <span>Surface Roughness</span>
            <span class="vl-ch12-slider-val" data-val="roughness">0%</span>
          </div>
          <input type="range" class="vl-ch12-range" data-input="roughness" min="0" max="100" value="0" />
        </div>
      </div>
    </div>
    <div class="vl-ch12-readouts">
      <div class="vl-ch12-readout-item">
        <span class="vl-ch12-readout-label">Reflection Type</span>
        <span class="vl-ch12-readout-val vl-cyan" data-out="type">Regular / Plane Reflection</span>
      </div>
      <div class="vl-ch12-readout-item">
        <span class="vl-ch12-readout-label">Reflected Beam Pattern</span>
        <span class="vl-ch12-readout-val" data-out="beam">Parallel Reflected Beam</span>
      </div>
      <div class="vl-ch12-readout-item">
        <span class="vl-ch12-readout-label">Glare &amp; Visibility Indicator</span>
        <span class="vl-ch12-readout-val vl-amber" data-out="glare">High Glare (Mirror-Like)</span>
      </div>
    </div>
    <div class="vl-ch12-insight">
      <span class="vl-ch12-insight-tag">Exam Insight</span>
      <span>"DAV Exam Tip: Regular reflection polished surface (mirror/steel plate) par hota hai aur glare deta hai, jabki diffused reflection non-shiny rough surfaces par hota hai aur isi ki wajah se hum aas-paas ke objects dekh paate hain!"</span>
    </div>
  `;

  const canvas = card.querySelector('canvas') as HTMLCanvasElement;
  const playBtn = card.querySelector('[data-role="play"]') as HTMLButtonElement;
  const resetBtn = card.querySelector('[data-role="reset"]') as HTMLButtonElement;
  const smoothBtn = card.querySelector('[data-surface="smooth"]') as HTMLButtonElement;
  const roughBtn = card.querySelector('[data-surface="rough"]') as HTMLButtonElement;
  const roughSlider = card.querySelector('[data-input="roughness"]') as HTMLInputElement;
  const roughVal = card.querySelector('[data-val="roughness"]') as HTMLElement;
  const outType = card.querySelector('[data-out="type"]') as HTMLElement;
  const outBeam = card.querySelector('[data-out="beam"]') as HTMLElement;
  const outGlare = card.querySelector('[data-out="glare"]') as HTMLElement;

  let roughness = 0; // 0..100
  let phase = 0;

  // Deterministic micro-facet slopes for the 5 rays (so Law of Reflection holds locally on every bump!)
  const facetSlopes = [-0.42, 0.34, -0.52, 0.48, -0.26];

  const updateReadouts = () => {
    roughVal.textContent = `${roughness}%`;
    smoothBtn.classList.toggle('vl-seg-on', roughness < 15);
    roughBtn.classList.toggle('vl-seg-purple', roughness >= 15);
    roughBtn.classList.toggle('vl-seg-on', false);

    if (roughness < 15) {
      outType.textContent = 'Regular / Plane Reflection';
      outType.className = 'vl-ch12-readout-val vl-cyan';
      outBeam.textContent = 'Parallel Reflected Rays';
      outGlare.textContent = 'High Glare (Shiny Surface)';
      outGlare.className = 'vl-ch12-readout-val vl-amber';
    } else {
      outType.textContent = 'Diffused / Irregular Reflection';
      outType.className = 'vl-ch12-readout-val vl-purple';
      outBeam.textContent = 'Scattered in All Directions';
      outGlare.textContent = 'No Glare – Helps Us See Objects';
      outGlare.className = 'vl-ch12-readout-val vl-emerald';
    }
  };

  const draw = () => {
    const sized = syncCanvasSize(canvas);
    if (!sized) return;
    const { ctx, w, h } = sized;
    drawGridBg(ctx, w, h);

    const surfaceY = h * 0.72;
    const leftX = w * 0.1;
    const rightX = w * 0.9;
    const amp = (roughness / 100) * 16;

    // Draw Surface
    ctx.save();
    ctx.beginPath();
    const steps = 80;
    const surfPoints: Array<{ x: number; y: number }> = [];
    for (let i = 0; i <= steps; i++) {
      const x = leftX + ((rightX - leftX) * i) / steps;
      const bump =
        amp *
        (Math.sin(i * 0.95) * 0.55 +
          Math.cos(i * 1.9 + 0.7) * 0.35 +
          Math.sin(i * 3.1) * 0.2);
      const y = surfaceY + bump;
      surfPoints.push({ x, y });
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.lineTo(rightX, h - 14);
    ctx.lineTo(leftX, h - 14);
    ctx.closePath();
    ctx.fillStyle = roughness < 15 ? 'rgba(148, 163, 184, 0.14)' : 'rgba(139, 92, 246, 0.12)';
    ctx.fill();

    // Top edge of surface
    ctx.beginPath();
    surfPoints.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.strokeStyle = roughness < 15 ? '#e2e8f0' : '#a855f7';
    ctx.lineWidth = roughness < 15 ? 3.5 : 2.6;
    ctx.shadowColor = roughness < 15 ? COLORS.cyan : COLORS.purple;
    ctx.shadowBlur = 10;
    ctx.stroke();
    ctx.restore();

    if (roughness < 15) {
      // Mirror hatching underneath
      ctx.save();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.4)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = leftX + 10; x < rightX - 6; x += 14) {
        ctx.moveTo(x, surfaceY + 2);
        ctx.lineTo(x - 7, surfaceY + 13);
      }
      ctx.stroke();
      ctx.restore();
    }

    // 5 parallel incident rays arriving at 36 deg to normal
    const incidentAngle = (36 * Math.PI) / 180; // from vertical normal
    const dirInX = Math.sin(incidentAngle);
    const dirInY = Math.cos(incidentAngle);
    const raySpan = Math.min(w * 0.44, 340);
    const startHitX = w * 0.5 - raySpan * 0.42;
    const spacing = raySpan / 4;

    for (let i = 0; i < 5; i++) {
      const hitX = startHitX + i * spacing;
      const frac = (hitX - leftX) / (rightX - leftX);
      const ptIdx = Math.min(steps, Math.max(0, Math.round(frac * steps)));
      const hitY = surfPoints[ptIdx]?.y ?? surfaceY;

      // Incident origin above-left
      const inLen = Math.min(h * 0.62, 215);
      const srcX = hitX - dirInX * inLen;
      const srcY = hitY - dirInY * inLen;

      drawGlowRay(ctx, srcX, srcY, hitX, hitY, COLORS.cyan, 2.3, false, 0.55);

      // Local normal tilted by surface roughness * facetSlope
      const normalTilt = (roughness / 100) * facetSlopes[i] * 1.15; // radians
      const nx = Math.sin(normalTilt);
      const ny = -Math.cos(normalTilt);

      // Draw faint local normal when rough > 0
      if (roughness >= 15) {
        ctx.save();
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
        ctx.setLineDash([3, 4]);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(hitX, hitY);
        ctx.lineTo(hitX + nx * 42, hitY + ny * 42);
        ctx.stroke();
        ctx.restore();
      }

      // Reflect vector R = D - 2 (D . N) N
      const dot = dirInX * nx + dirInY * ny;
      let rx = dirInX - 2 * dot * nx;
      let ry = dirInY - 2 * dot * ny;
      // Guarantee reflected ray stays above surface
      if (ry > -0.15) ry = -0.25;
      const rMag = Math.hypot(rx, ry) || 1;
      rx /= rMag;
      ry /= rMag;

      const outLen = Math.min(h * 0.64, 225);
      const endX = hitX + rx * outLen;
      const endY = hitY + ry * outLen;
      const outColor = roughness < 15 ? COLORS.cyan : COLORS.purple;

      drawGlowRay(ctx, hitX, hitY, endX, endY, outColor, 2.3, false, 0.52);

      // Animated photons
      const p = (phase + i * 0.08) % 2;
      if (p < 1) {
        drawPhotonPulse(ctx, srcX, srcY, hitX, hitY, p, COLORS.cyan);
      } else {
        drawPhotonPulse(ctx, hitX, hitY, endX, endY, p - 1, outColor);
      }
    }

    // Labels
    ctx.fillStyle = COLORS.cyan;
    ctx.font = '600 12px system-ui, sans-serif';
    ctx.fillText('Parallel Incident Beam (5 Rays)', leftX + 6, 28);

    ctx.fillStyle = roughness < 15 ? COLORS.cyan : COLORS.purple;
    ctx.textAlign = 'right';
    ctx.fillText(
      roughness < 15 ? 'Parallel Reflected Beam (Regular)' : 'Scattered Rays (Diffused)',
      rightX - 6,
      28
    );
    ctx.textAlign = 'left';

    ctx.fillStyle = COLORS.muted;
    ctx.font = '500 11px system-ui, sans-serif';
    ctx.fillText(
      roughness < 15
        ? 'Smooth Polished Surface (All Normals Parallel)'
        : `Rough Surface (${roughness}% irregularity — Local Normals Tilted)`,
      leftX + 6,
      h - 22
    );
  };

  const driver = createAnimationDriver((dt) => {
    phase = (phase + dt * 1.15) % 2;
    draw();
  });

  const setRoughness = (val: number) => {
    roughness = Math.max(0, Math.min(100, val));
    roughSlider.value = String(roughness);
    updateReadouts();
    draw();
  };

  smoothBtn.addEventListener('click', () => setRoughness(0));
  roughBtn.addEventListener('click', () => setRoughness(78));
  roughSlider.addEventListener('input', () => setRoughness(Number(roughSlider.value)));

  playBtn.addEventListener('click', () => {
    const next = !driver.isPlaying();
    driver.setPlaying(next);
    playBtn.textContent = next ? 'Pause Rays' : 'Play Rays';
  });

  resetBtn.addEventListener('click', () => {
    phase = 0;
    setRoughness(0);
    driver.setPlaying(true);
    playBtn.textContent = 'Pause Rays';
  });

  updateReadouts();

  return {
    id: 'vl-ch12-lab-1',
    shortTitle: '1. Regular vs Diffused',
    element: card,
    setVisible: (v) => {
      driver.setVisible(v);
      if (v) draw();
    },
    resize: draw,
    destroy: () => driver.destroy(),
  };
}

// ============================================================================
// LAB 2: Laws of Reflection & Angle Simulator (Activity 2 + Ray Tracing)
// ============================================================================
export function createLab2LawsOfReflection(): LabController {
  const card = document.createElement('section');
  card.className = 'vl-ch12-card';
  card.id = 'vl-ch12-lab-2';
  card.innerHTML = `
    <div class="vl-ch12-card-head">
      <div>
        <h3 class="vl-ch12-card-title">
          <span class="vl-ch12-num">02</span>
          Laws of Reflection &amp; Angle Simulator (Activity 2)
        </h3>
        <p class="vl-ch12-card-sub">
          Verify ∠i = ∠r with an interactive protractor overlay and spot the classic DAV mirror-surface angle trap!
        </p>
      </div>
      <div class="vl-ch12-head-actions">
        <button type="button" class="vl-ch12-btn vl-btn-primary" data-role="play">Pause Photon</button>
        <button type="button" class="vl-ch12-btn" data-role="reset">Reset</button>
      </div>
    </div>
    <div class="vl-ch12-stage">
      <canvas class="vl-ch12-canvas" aria-label="Laws of Reflection Protractor Simulator"></canvas>
    </div>
    <div class="vl-ch12-controls">
      <div class="vl-ch12-ctrl-row">
        <div class="vl-ch12-slider-group">
          <div class="vl-ch12-slider-head">
            <span>Angle of Incidence (∠i)</span>
            <span class="vl-ch12-slider-val" data-val="angleI">45°</span>
          </div>
          <input type="range" class="vl-ch12-range" data-input="angleI" min="0" max="85" value="45" />
        </div>
        <div class="vl-ch12-ctrl-row" style="gap: 8px;">
          <button type="button" class="vl-ch12-btn" data-preset="0">Normal Incidence (0°)</button>
          <button type="button" class="vl-ch12-btn vl-btn-purple" data-preset="60">30° with Mirror (Trap!)</button>
          <button type="button" class="vl-ch12-btn vl-btn-active" data-preset="45">45° Standard</button>
        </div>
      </div>
      <div class="vl-ch12-ctrl-row">
        <label class="vl-ch12-check">
          <input type="checkbox" data-toggle="protractor" checked />
          Show Protractor Overlay
        </label>
        <label class="vl-ch12-check">
          <input type="checkbox" data-toggle="plane3d" />
          Plane of Incidence 3D Hint (2nd Law)
        </label>
      </div>
    </div>
    <div class="vl-ch12-readouts">
      <div class="vl-ch12-readout-item">
        <span class="vl-ch12-readout-label">Angle of Incidence (∠i)</span>
        <span class="vl-ch12-readout-val vl-cyan" data-out="i">45°</span>
      </div>
      <div class="vl-ch12-readout-item">
        <span class="vl-ch12-readout-label">Angle of Reflection (∠r = ∠i)</span>
        <span class="vl-ch12-readout-val vl-purple" data-out="r">45°</span>
      </div>
      <div class="vl-ch12-readout-item">
        <span class="vl-ch12-readout-label">Glancing Angle with Mirror (90° − ∠i)</span>
        <span class="vl-ch12-readout-val vl-amber" data-out="glancing">45°</span>
      </div>
      <div class="vl-ch12-readout-item">
        <span class="vl-ch12-readout-label">Angle Between Incident &amp; Reflected</span>
        <span class="vl-ch12-readout-val" data-out="total">90°</span>
      </div>
    </div>
    <div class="vl-ch12-insight">
      <span class="vl-ch12-insight-tag">Exam Insight</span>
      <span>"DAV Trap Alert! Examiner kabhi-kabhi ray aur mirror surface ke beech ka angle (jaise 30°) de deta hai—yaad rakho ∠i hamesha Normal se measure hota hai (90° - 30° = 60°)! Aur jab ray 0° (normal) par girti hai, toh woh apna path retrace karti hai."</span>
    </div>
  `;

  const canvas = card.querySelector('canvas') as HTMLCanvasElement;
  const playBtn = card.querySelector('[data-role="play"]') as HTMLButtonElement;
  const resetBtn = card.querySelector('[data-role="reset"]') as HTMLButtonElement;
  const slider = card.querySelector('[data-input="angleI"]') as HTMLInputElement;
  const valLabel = card.querySelector('[data-val="angleI"]') as HTMLElement;
  const presetBtns = Array.from(card.querySelectorAll('[data-preset]')) as HTMLButtonElement[];
  const protToggle = card.querySelector('[data-toggle="protractor"]') as HTMLInputElement;
  const planeToggle = card.querySelector('[data-toggle="plane3d"]') as HTMLInputElement;
  const outI = card.querySelector('[data-out="i"]') as HTMLElement;
  const outR = card.querySelector('[data-out="r"]') as HTMLElement;
  const outGlance = card.querySelector('[data-out="glancing"]') as HTMLElement;
  const outTotal = card.querySelector('[data-out="total"]') as HTMLElement;

  let angleDeg = 45;
  let showProtractor = true;
  let showPlane3D = false;
  let phase = 0;

  const updateReadouts = () => {
    const glance = 90 - angleDeg;
    valLabel.textContent = `${angleDeg}°`;
    outI.textContent = `${angleDeg}°`;
    outR.textContent = `${angleDeg}°`;
    outGlance.textContent = `${glance}°${angleDeg === 60 ? ' (Trap: ∠i = 60°!)' : ''}`;
    outTotal.textContent = `${angleDeg * 2}°${angleDeg === 0 ? ' (Retraces Path)' : ''}`;
    presetBtns.forEach((b) => {
      const p = Number(b.dataset.preset);
      b.classList.toggle('vl-btn-active', p === angleDeg);
    });
  };

  const draw = () => {
    const sized = syncCanvasSize(canvas);
    if (!sized) return;
    const { ctx, w, h } = sized;
    drawGridBg(ctx, w, h);

    const cx = w * 0.5;
    const mirrorY = h * 0.78;
    const mirrorHalf = Math.min(w * 0.38, 280);
    const rayLen = Math.min(h * 0.62, 215);

    // Optional 3D Plane of Incidence translucent sheet
    if (showPlane3D) {
      ctx.save();
      ctx.fillStyle = 'rgba(139, 92, 246, 0.11)';
      ctx.strokeStyle = 'rgba(168, 85, 247, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(cx - mirrorHalf * 0.72, mirrorY);
      ctx.lineTo(cx + mirrorHalf * 0.72, mirrorY);
      ctx.lineTo(cx + mirrorHalf * 0.86, mirrorY - rayLen * 0.96);
      ctx.lineTo(cx - mirrorHalf * 0.58, mirrorY - rayLen * 0.96);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#d8b4fe';
      ctx.font = '600 11px system-ui, sans-serif';
      ctx.fillText('Single Plane of Incidence (Incident Ray + Normal + Reflected Ray all lie here)', cx - mirrorHalf * 0.54, mirrorY - rayLen * 0.96 + 18);
      ctx.restore();
    }

    // Semicircular Protractor Overlay
    if (showProtractor) {
      const pr = Math.min(rayLen * 0.76, 155);
      ctx.save();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
      ctx.fillStyle = 'rgba(15, 23, 42, 0.32)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(cx, mirrorY, pr, Math.PI, 0, false);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Tick marks every 10 deg measured from Normal (0° at top)
      for (let d = -80; d <= 80; d += 10) {
        const rad = (-Math.PI / 2) + (d * Math.PI) / 180;
        const inner = d % 30 === 0 ? pr - 12 : pr - 6;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(rad) * inner, mirrorY + Math.sin(rad) * inner);
        ctx.lineTo(cx + Math.cos(rad) * pr, mirrorY + Math.sin(rad) * pr);
        ctx.strokeStyle = d === 0 ? COLORS.white : 'rgba(148, 163, 184, 0.35)';
        ctx.stroke();

        if (d % 30 === 0 && d !== 0) {
          ctx.fillStyle = 'rgba(148, 163, 184, 0.75)';
          ctx.font = '600 10px ui-monospace, monospace';
          ctx.textAlign = 'center';
          ctx.fillText(
            `${Math.abs(d)}°`,
            cx + Math.cos(rad) * (pr - 22),
            mirrorY + Math.sin(rad) * (pr - 22) + 3
          );
        }
      }
      ctx.restore();
    }

    // Plane Mirror
    drawMirrorSegment(ctx, cx - mirrorHalf, mirrorY, cx + mirrorHalf, mirrorY, 1);

    // Dashed Normal Line (ON)
    ctx.save();
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.65)';
    ctx.setLineDash([6, 5]);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx, mirrorY);
    ctx.lineTo(cx, mirrorY - rayLen - 16);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = '#e2e8f0';
    ctx.font = '700 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Normal (N) · 0°', cx, mirrorY - rayLen - 22);
    ctx.fillText('O', cx, mirrorY + 28);
    ctx.textAlign = 'left';

    const radI = (angleDeg * Math.PI) / 180;
    const inX = cx - Math.sin(radI) * rayLen;
    const inY = mirrorY - Math.cos(radI) * rayLen;
    const outX = cx + Math.sin(radI) * rayLen;
    const outY = mirrorY - Math.cos(radI) * rayLen;

    // Angle arcs for ∠i, ∠r, and Glancing Angle
    if (angleDeg > 0) {
      const arcR = 54;
      // ∠i arc (Normal to Incident)
      ctx.save();
      ctx.strokeStyle = COLORS.cyan;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, mirrorY, arcR, -Math.PI / 2 - radI, -Math.PI / 2, false);
      ctx.stroke();
      ctx.fillStyle = COLORS.cyan;
      ctx.font = '700 11px ui-monospace, monospace';
      const midI = -Math.PI / 2 - radI / 2;
      ctx.textAlign = 'center';
      ctx.fillText(`∠i=${angleDeg}°`, cx + Math.cos(midI) * (arcR + 22), mirrorY + Math.sin(midI) * (arcR + 22));

      // ∠r arc (Normal to Reflected)
      ctx.strokeStyle = COLORS.purple;
      ctx.beginPath();
      ctx.arc(cx, mirrorY, arcR, -Math.PI / 2, -Math.PI / 2 + radI, false);
      ctx.stroke();
      ctx.fillStyle = COLORS.purple;
      const midR = -Math.PI / 2 + radI / 2;
      ctx.fillText(`∠r=${angleDeg}°`, cx + Math.cos(midR) * (arcR + 22), mirrorY + Math.sin(midR) * (arcR + 22));

      // Glancing angle arc (Mirror to Incident)
      const gArcR = 36;
      ctx.strokeStyle = COLORS.amber;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(cx, mirrorY, gArcR, Math.PI, -Math.PI / 2 - radI, false);
      ctx.stroke();
      const midG = Math.PI + ((90 - angleDeg) * Math.PI) / 360;
      ctx.fillStyle = COLORS.amber;
      ctx.font = '700 10.5px ui-monospace, monospace';
      ctx.fillText(
        `${90 - angleDeg}°`,
        cx + Math.cos(midG) * (gArcR + 20),
        mirrorY + Math.sin(midG) * (gArcR + 20)
      );
      ctx.restore();
    } else {
      ctx.fillStyle = COLORS.emerald;
      ctx.font = '700 12px system-ui, sans-serif';
      ctx.fillText('Normal Incidence: ∠i = 0°, ∠r = 0° (Ray Retraces Path!)', cx + 16, mirrorY - rayLen * 0.55);
    }

    // Incident & Reflected Rays
    drawGlowRay(ctx, inX, inY, cx, mirrorY, COLORS.cyan, 2.8, false, 0.52);
    drawGlowRay(ctx, cx, mirrorY, outX, outY, COLORS.purple, 2.8, false, 0.54);

    // Laser emitter body at source
    ctx.save();
    ctx.translate(inX, inY);
    ctx.rotate(Math.atan2(mirrorY - inY, cx - inX));
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = COLORS.cyan;
    ctx.lineWidth = 1.5;
    ctx.fillRect(-26, -7, 26, 14);
    ctx.strokeRect(-26, -7, 26, 14);
    ctx.restore();

    // Animated photon pulse
    if (phase < 1) {
      drawPhotonPulse(ctx, inX, inY, cx, mirrorY, phase, COLORS.cyan);
    } else {
      drawPhotonPulse(ctx, cx, mirrorY, outX, outY, phase - 1, COLORS.purple);
    }

    // Point of incidence glow
    ctx.save();
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = COLORS.cyan;
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(cx, mirrorY, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Ray labels
    ctx.fillStyle = COLORS.cyan;
    ctx.font = '600 11.5px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Incident Ray (Torch / Laser)', 16, 26);
    ctx.fillStyle = COLORS.purple;
    ctx.textAlign = 'right';
    ctx.fillText('Reflected Ray', w - 16, 26);
    ctx.textAlign = 'left';
  };

  const driver = createAnimationDriver((dt) => {
    phase = (phase + dt * 1.1) % 2;
    draw();
  });

  const setAngle = (val: number) => {
    angleDeg = Math.max(0, Math.min(85, val));
    slider.value = String(angleDeg);
    updateReadouts();
    draw();
  };

  slider.addEventListener('input', () => setAngle(Number(slider.value)));
  presetBtns.forEach((btn) =>
    btn.addEventListener('click', () => setAngle(Number(btn.dataset.preset)))
  );
  protToggle.addEventListener('change', () => {
    showProtractor = protToggle.checked;
    draw();
  });
  planeToggle.addEventListener('change', () => {
    showPlane3D = planeToggle.checked;
    draw();
  });

  playBtn.addEventListener('click', () => {
    const next = !driver.isPlaying();
    driver.setPlaying(next);
    playBtn.textContent = next ? 'Pause Photon' : 'Play Photon';
  });

  resetBtn.addEventListener('click', () => {
    phase = 0;
    showProtractor = true;
    showPlane3D = false;
    protToggle.checked = true;
    planeToggle.checked = false;
    setAngle(45);
    driver.setPlaying(true);
    playBtn.textContent = 'Pause Photon';
  });

  updateReadouts();

  return {
    id: 'vl-ch12-lab-2',
    shortTitle: '2. Laws of Reflection',
    element: card,
    setVisible: (v) => {
      driver.setVisible(v);
      if (v) draw();
    },
    resize: draw,
    destroy: () => driver.destroy(),
  };
}

// ============================================================================
// LAB 3: Plane Mirror Image Formation, Lateral Inversion & Speed Lab
// ============================================================================
export function createLab3PlaneMirror(): LabController {
  const card = document.createElement('section');
  card.className = 'vl-ch12-card';
  card.id = 'vl-ch12-lab-3';
  card.innerHTML = `
    <div class="vl-ch12-card-head">
      <div>
        <h3 class="vl-ch12-card-title">
          <span class="vl-ch12-num">03</span>
          Plane Mirror Image Formation, Lateral Inversion &amp; Speed Lab (Activity 1)
        </h3>
        <p class="vl-ch12-card-sub">
          Explore virtual ray tracing (S'O = OS), lateral inversion, 2u relative mirror speed, minimum mirror height (h/2), and field of view.
        </p>
      </div>
      <div class="vl-ch12-head-actions">
        <button type="button" class="vl-ch12-btn vl-btn-primary" data-role="play">Pause</button>
        <button type="button" class="vl-ch12-btn" data-role="reset">Reset</button>
      </div>
    </div>
    <div class="vl-ch12-stage">
      <canvas class="vl-ch12-canvas vl-tall" aria-label="Plane Mirror Lab Canvas"></canvas>
    </div>
    <div class="vl-ch12-controls">
      <div class="vl-ch12-ctrl-row">
        <div class="vl-ch12-seg" role="group" aria-label="Plane Mirror Mode">
          <button type="button" data-mode="ray" class="vl-seg-on">Ray Diagram &amp; Distance</button>
          <button type="button" data-mode="lateral">Lateral Inversion</button>
          <button type="button" data-mode="speed">Mirror Speed (2u)</button>
          <button type="button" data-mode="fov">Field of View (P, Q, R)</button>
        </div>
        <div class="vl-ch12-seg" data-role="obj-picker" role="group" aria-label="Object Shape">
          <button type="button" data-obj="point" class="vl-seg-purple">Point S</button>
          <button type="button" data-obj="arrow">Arrow</button>
          <button type="button" data-obj="P">Letter P</button>
          <button type="button" data-obj="F">Letter F</button>
        </div>
      </div>

      <div class="vl-ch12-ctrl-row">
        <div class="vl-ch12-slider-group" data-group="dist">
          <div class="vl-ch12-slider-head">
            <span>Object Distance (OS)</span>
            <span class="vl-ch12-slider-val" data-val="dist">4.0 m</span>
          </div>
          <input type="range" class="vl-ch12-range" data-input="dist" min="1" max="10" step="0.5" value="4" />
        </div>

        <div class="vl-ch12-slider-group" data-group="height">
          <div class="vl-ch12-slider-head">
            <span>Object Height (h) → Min Mirror = h/2</span>
            <span class="vl-ch12-slider-val" data-val="height">1.6 m</span>
          </div>
          <input type="range" class="vl-ch12-range" data-input="height" min="1.0" max="2.2" step="0.1" value="1.6" />
        </div>

        <div class="vl-ch12-slider-group" data-group="speed" style="display:none;">
          <div class="vl-ch12-slider-head">
            <span>Car / Object Reverse Speed (u)</span>
            <span class="vl-ch12-slider-val" data-val="speed">4 m/s</span>
          </div>
          <input type="range" class="vl-ch12-range" data-input="speed" min="1" max="10" step="1" value="4" />
        </div>
      </div>

      <div class="vl-ch12-ctrl-row">
        <label class="vl-ch12-check">
          <input type="checkbox" data-toggle="virtual" checked />
          Show Virtual Extensions (Dashed)
        </label>
        <label class="vl-ch12-check">
          <input type="checkbox" data-toggle="screen" />
          Screen Test (Virtual Image Check)
        </label>
      </div>
    </div>
    <div class="vl-ch12-readouts">
      <div class="vl-ch12-readout-item">
        <span class="vl-ch12-readout-label">Object-to-Mirror (OS)</span>
        <span class="vl-ch12-readout-val vl-cyan" data-out="os">4.0 m</span>
      </div>
      <div class="vl-ch12-readout-item">
        <span class="vl-ch12-readout-label">Image-to-Mirror (S'O)</span>
        <span class="vl-ch12-readout-val vl-purple" data-out="so">4.0 m</span>
      </div>
      <div class="vl-ch12-readout-item">
        <span class="vl-ch12-readout-label" data-label="metric3">Total Object–Image Distance (2 × OS)</span>
        <span class="vl-ch12-readout-val vl-amber" data-out="total">8.0 m</span>
      </div>
      <div class="vl-ch12-readout-item">
        <span class="vl-ch12-readout-label" data-label="metric4">Min Mirror Height (h/2) · Nature</span>
        <span class="vl-ch12-readout-val vl-emerald" data-out="nature">0.80 m · Virtual, Erect, Same Size, Laterally Inverted</span>
      </div>
    </div>
    <div class="vl-ch12-insight">
      <span class="vl-ch12-insight-tag">Exam Insight</span>
      <span>"Super-Important DAV Numericals: (1) Agar object mirror ki taraf 1 m move kare, toh object aur image ke beech total distance 2 m kam hota hai! (2) Agar car 4 m/s se reverse ho rahi hai, toh image 8 m/s (2u) ki speed se aati dikhegi. (3) Full image dekhne ke liye mirror ki height kam se kam aadhi (h/2) honi chahiye."</span>
    </div>
  `;

  const canvas = card.querySelector('canvas') as HTMLCanvasElement;
  const playBtn = card.querySelector('[data-role="play"]') as HTMLButtonElement;
  const resetBtn = card.querySelector('[data-role="reset"]') as HTMLButtonElement;
  const modeBtns = Array.from(card.querySelectorAll('[data-mode]')) as HTMLButtonElement[];
  const objBtns = Array.from(card.querySelectorAll('[data-obj]')) as HTMLButtonElement[];
  const objPicker = card.querySelector('[data-role="obj-picker"]') as HTMLElement;
  const distSlider = card.querySelector('[data-input="dist"]') as HTMLInputElement;
  const heightSlider = card.querySelector('[data-input="height"]') as HTMLInputElement;
  const speedSlider = card.querySelector('[data-input="speed"]') as HTMLInputElement;
  const speedGroup = card.querySelector('[data-group="speed"]') as HTMLElement;
  const distVal = card.querySelector('[data-val="dist"]') as HTMLElement;
  const heightVal = card.querySelector('[data-val="height"]') as HTMLElement;
  const speedVal = card.querySelector('[data-val="speed"]') as HTMLElement;
  const virtualToggle = card.querySelector('[data-toggle="virtual"]') as HTMLInputElement;
  const screenToggle = card.querySelector('[data-toggle="screen"]') as HTMLInputElement;

  const outOs = card.querySelector('[data-out="os"]') as HTMLElement;
  const outSo = card.querySelector('[data-out="so"]') as HTMLElement;
  const outTotal = card.querySelector('[data-out="total"]') as HTMLElement;
  const outNature = card.querySelector('[data-out="nature"]') as HTMLElement;
  const lblMetric3 = card.querySelector('[data-label="metric3"]') as HTMLElement;

  let mode: 'ray' | 'lateral' | 'speed' | 'fov' = 'ray';
  let objType: 'point' | 'arrow' | 'P' | 'F' = 'point';
  let objDist = 4.0; // m (1..10)
  let objHeight = 1.6; // m
  let carSpeed = 4; // m/s
  let speedCarDist = 8.0; // live animated car distance in speed mode
  let showVirtual = true;
  let screenTest = false;
  let phase = 0;

  const updateReadouts = () => {
    const activeDist = mode === 'speed' ? speedCarDist : objDist;
    distVal.textContent = `${objDist.toFixed(1)} m`;
    heightVal.textContent = `${objHeight.toFixed(1)} m`;
    speedVal.textContent = `${carSpeed} m/s`;
    outOs.textContent = `${activeDist.toFixed(1)} m`;
    outSo.textContent = `${activeDist.toFixed(1)} m`;

    if (mode === 'speed') {
      lblMetric3.textContent = 'Relative Image Approach Speed (2u)';
      outTotal.textContent = `${carSpeed * 2} m/s (Distance: ${(activeDist * 2).toFixed(1)} m)`;
    } else {
      lblMetric3.textContent = 'Total Object–Image Distance (2 × OS)';
      outTotal.textContent = `${(activeDist * 2).toFixed(1)} m`;
    }

    outNature.textContent = `${(objHeight / 2).toFixed(2)} m min mirror · Virtual, Erect, Same Size, Laterally Inverted`;

    modeBtns.forEach((b) => b.classList.toggle('vl-seg-on', b.dataset.mode === mode));
    objBtns.forEach((b) => b.classList.toggle('vl-seg-purple', b.dataset.obj === objType));
    speedGroup.style.display = mode === 'speed' ? 'flex' : 'none';
    objPicker.style.display = mode === 'ray' || mode === 'lateral' ? 'inline-flex' : 'none';
  };

  const drawShape = (
    ctx: CanvasRenderingContext2D,
    x: number,
    cy: number,
    hPx: number,
    kind: 'point' | 'arrow' | 'P' | 'F',
    color: string,
    mirrored: boolean,
    alpha = 1
  ) => {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, cy);
    if (mirrored) ctx.scale(-1, 1);

    if (kind === 'point') {
      ctx.fillStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(0, 0, 6, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'arrow') {
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = 3.2;
      ctx.shadowColor = color;
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.moveTo(0, hPx / 2);
      ctx.lineTo(0, -hPx / 2);
      ctx.stroke();
      // Asymmetric flag on right side so lateral inversion is unmistakable
      ctx.beginPath();
      ctx.moveTo(0, -hPx / 2);
      ctx.lineTo(14, -hPx / 2 + 12);
      ctx.lineTo(0, -hPx / 2 + 22);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = 10;
      ctx.font = `800 ${Math.round(hPx * 0.92)}px ui-monospace, 'JetBrains Mono', monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(kind, 0, 0);
    }
    ctx.restore();
  };

  const draw = () => {
    const sized = syncCanvasSize(canvas);
    if (!sized) return;
    const { ctx, w, h } = sized;
    drawGridBg(ctx, w, h);

    const mx = w * 0.5;
    const myTop = 44;
    const myBot = h - 46;
    const cy = h * 0.5;

    // Mirror MM'
    drawMirrorSegment(ctx, mx, myTop, mx, myBot, 1);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '700 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('M', mx, myTop - 12);
    ctx.fillText("M'", mx, myBot + 20);
    ctx.textAlign = 'left';

    const maxPx = Math.min(w * 0.39, 310);

    if (mode === 'ray') {
      const distPx = (objDist / 10) * maxPx;
      const sx = mx - distPx;
      const six = mx + distPx;
      const hPx = (objHeight / 2.2) * 110;

      // Principal horizontal line S - O - S' with 90° right-angle marker at O
      ctx.save();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.38)';
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(sx, cy);
      ctx.lineTo(six, cy);
      ctx.stroke();
      ctx.setLineDash([]);
      // 90 deg square at O
      ctx.strokeStyle = COLORS.emerald;
      ctx.strokeRect(mx - 12, cy - 12, 12, 12);
      ctx.fillStyle = COLORS.emerald;
      ctx.font = '700 10.5px ui-monospace, monospace';
      ctx.fillText('90°', mx - 34, cy - 16);
      ctx.fillStyle = '#e2e8f0';
      ctx.fillText('O', mx + 6, cy + 14);
      ctx.restore();

      // Two reflection points A and B on mirror
      const ay = cy - 42;
      const by = cy - 92;

      // Normals AN and BN'
      ctx.save();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
      ctx.setLineDash([3, 4]);
      ctx.lineWidth = 1;
      [ay, by].forEach((py, idx) => {
        ctx.beginPath();
        ctx.moveTo(mx - 76, py);
        ctx.lineTo(mx, py);
        ctx.stroke();
        ctx.fillStyle = COLORS.muted;
        ctx.font = '600 10px system-ui, sans-serif';
        ctx.fillText(idx === 0 ? 'N' : "N'", mx - 88, py + 3);
        ctx.fillText(idx === 0 ? 'A' : 'B', mx + 6, py + 3);
      });
      ctx.restore();

      // Incident rays SA, SB and diverging reflected rays AP, BQ
      const points = [
        { py: ay, label: 'P' },
        { py: by, label: 'Q' },
      ];
      points.forEach(({ py, label }, idx) => {
        drawGlowRay(ctx, sx, cy, mx, py, COLORS.cyan, 2.2, false, 0.54);

        // Direction from S' through mirror point (mx, py) outward to the left
        const rdx = mx - six; // negative
        const rdy = py - cy;
        const rLen = Math.hypot(rdx, rdy) || 1;
        const extLen = Math.min(w * 0.36, 220);
        const rx = mx + (rdx / rLen) * extLen;
        const ry = py + (rdy / rLen) * extLen;
        drawGlowRay(ctx, mx, py, rx, ry, COLORS.purple, 2.2, false, 0.56);

        ctx.fillStyle = COLORS.purple;
        ctx.font = '700 11px system-ui, sans-serif';
        ctx.fillText(label, rx - 14, ry + 4);

        if (showVirtual) {
          drawGlowRay(ctx, mx, py, six, cy, 'rgba(168, 85, 247, 0.65)', 1.7, true);
        }

        // Photon pulse
        const p = (phase + idx * 0.25) % 2;
        if (p < 1) {
          drawPhotonPulse(ctx, sx, cy, mx, py, p, COLORS.cyan);
        } else {
          drawPhotonPulse(ctx, mx, py, rx, ry, p - 1, COLORS.purple);
        }
      });

      // Object S and Virtual Image S'
      drawShape(ctx, sx, cy, hPx, objType, COLORS.cyan, false, 1);
      drawShape(ctx, six, cy, hPx, objType, COLORS.purple, true, 0.85);

      ctx.fillStyle = COLORS.cyan;
      ctx.font = '700 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`Object S (${objDist.toFixed(1)}m)`, sx, cy + Math.max(26, hPx / 2 + 18));
      ctx.fillStyle = COLORS.purple;
      ctx.fillText(`Virtual Image S' (${objDist.toFixed(1)}m)`, six, cy + Math.max(26, hPx / 2 + 18));

      // Minimum Mirror Height h/2 bracket along mirror
      const minMirrorPx = hPx / 2;
      ctx.save();
      ctx.strokeStyle = COLORS.amber;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(mx - 2, cy - minMirrorPx / 2);
      ctx.lineTo(mx - 2, cy + minMirrorPx / 2);
      ctx.stroke();
      ctx.fillStyle = COLORS.amber;
      ctx.font = '600 10.5px ui-monospace, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(`Min Mirror = ${(objHeight / 2).toFixed(2)}m`, mx + 12, myTop + 14);
      ctx.restore();

      // Distance bar at bottom showing OS + S'O = 2 × OS
      ctx.save();
      const barY = h - 22;
      ctx.strokeStyle = COLORS.cyan;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(sx, barY);
      ctx.lineTo(mx - 2, barY);
      ctx.stroke();
      ctx.strokeStyle = COLORS.purple;
      ctx.beginPath();
      ctx.moveTo(mx + 2, barY);
      ctx.lineTo(six, barY);
      ctx.stroke();
      ctx.fillStyle = COLORS.amber;
      ctx.font = '700 11px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`S'O = OS = ${objDist.toFixed(1)} m  |  Total Distance = ${(objDist * 2).toFixed(1)} m`, mx, barY - 6);
      ctx.restore();

      // Screen Test Overlay behind mirror
      if (screenTest) {
        ctx.save();
        ctx.fillStyle = 'rgba(251, 113, 133, 0.14)';
        ctx.strokeStyle = COLORS.rose;
        ctx.lineWidth = 2;
        ctx.fillRect(six - 6, cy - 68, 12, 136);
        ctx.strokeRect(six - 6, cy - 68, 12, 136);
        ctx.fillStyle = COLORS.rose;
        ctx.font = '700 11px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('Paper Screen Behind Mirror:', six, cy - 88);
        ctx.fillText('NO IMAGE CAUGHT (Virtual!)', six, cy - 74);
        ctx.restore();
      }
    } else if (mode === 'lateral') {
      const distPx = Math.min(maxPx * 0.72, 175);
      const sx = mx - distPx;
      const six = mx + distPx;
      const letter = objType === 'F' ? 'F' : objType === 'arrow' ? 'DAV' : 'P';

      // Left-Right Symmetry guide arrows
      ctx.save();
      ctx.strokeStyle = 'rgba(0, 243, 255, 0.32)';
      ctx.setLineDash([4, 5]);
      ctx.beginPath();
      ctx.moveTo(sx + 28, cy - 34);
      ctx.lineTo(six - 28, cy - 34);
      ctx.moveTo(sx - 28, cy + 34);
      ctx.lineTo(six + 28, cy + 34);
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.font = '800 84px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = COLORS.cyan;
      ctx.shadowColor = COLORS.cyan;
      ctx.shadowBlur = 14;
      ctx.fillText(letter, sx, cy);

      ctx.translate(six, cy);
      ctx.scale(-1, 1);
      ctx.fillStyle = COLORS.purple;
      ctx.shadowColor = COLORS.purple;
      ctx.shadowBlur = 14;
      ctx.fillText(letter, 0, 0);
      ctx.restore();

      // Ambulance bonus strip at bottom
      ctx.save();
      ctx.fillStyle = COLORS.amber;
      ctx.font = '700 12px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('Why AMBULANCE is painted laterally inverted: Front driver mirror flips it readable!', mx, h - 18);
      ctx.fillStyle = COLORS.cyan;
      ctx.fillText('Object (Left → Right)', sx, cy + 68);
      ctx.fillStyle = COLORS.purple;
      ctx.fillText('Mirror Image (Right ← Left)', six, cy + 68);
      ctx.restore();
    } else if (mode === 'speed') {
      const distPx = (speedCarDist / 10) * maxPx;
      const cxCar = mx - distPx;
      const cxImg = mx + distPx;

      // Road line
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(20, cy + 28);
      ctx.lineTo(w - 20, cy + 28);
      ctx.stroke();

      // Draw Car (Real)
      const drawCar = (x: number, color: string, label: string, dir: 1 | -1) => {
        ctx.save();
        ctx.translate(x, cy + 4);
        ctx.fillStyle = color;
        ctx.shadowColor = color;
        ctx.shadowBlur = 12;
        ctx.fillRect(-30, -8, 60, 22);
        ctx.beginPath();
        ctx.moveTo(-18, -8);
        ctx.lineTo(-10, -22);
        ctx.lineTo(14, -22);
        ctx.lineTo(22, -8);
        ctx.closePath();
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#030303';
        ctx.beginPath();
        ctx.arc(-16, 16, 7, 0, Math.PI * 2);
        ctx.arc(16, 16, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.stroke();
        // Velocity vector
        drawGlowRay(ctx, 0, -34, dir * 56, -34, COLORS.amber, 2.5, false, 0.85);
        ctx.fillStyle = COLORS.amber;
        ctx.font = '700 11.5px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(label, dir * 24, -44);
        ctx.restore();
      };

      drawCar(cxCar, COLORS.cyan, `u = ${carSpeed} m/s →`, 1);
      drawCar(cxImg, COLORS.purple, `← u = ${carSpeed} m/s`, -1);

      ctx.fillStyle = COLORS.emerald;
      ctx.font = '700 13px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(
        `Relative Speed of Image w.r.t. Car = u + u = 2u = ${carSpeed * 2} m/s!`,
        mx,
        32
      );
      ctx.fillStyle = COLORS.muted;
      ctx.font = '600 11.5px ui-monospace, monospace';
      ctx.fillText(
        `OS = ${speedCarDist.toFixed(1)} m  |  S'O = ${speedCarDist.toFixed(1)} m  |  Car-to-Image = ${(speedCarDist * 2).toFixed(1)} m`,
        mx,
        h - 16
      );
      ctx.textAlign = 'left';
    } else {
      // Field of View (P, Q, R)
      const distPx = Math.min(maxPx * 0.55, 145);
      const sx = mx - distPx;
      const six = mx + distPx;
      const mTop = cy - 55;
      const mBot = cy + 55;

      // Redraw compact mirror for clear FOV cone
      drawGridBg(ctx, w, h);
      drawMirrorSegment(ctx, mx, mTop, mx, mBot, 1);

      // Reflected cone from S' through top and bottom edges of mirror
      const extend = (ex: number, ey: number) => {
        const dx = ex - six;
        const dy = ey - cy;
        const scale = (ex - 24) / Math.max(1, Math.abs(dx));
        return { x: ex + dx * scale, y: ey + dy * scale };
      };
      const topOut = extend(mx, mTop);
      const botOut = extend(mx, mBot);

      // Shaded Field of View Cone
      ctx.save();
      ctx.fillStyle = 'rgba(0, 243, 255, 0.1)';
      ctx.beginPath();
      ctx.moveTo(mx, mTop);
      ctx.lineTo(topOut.x, topOut.y);
      ctx.lineTo(botOut.x, botOut.y);
      ctx.lineTo(mx, mBot);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      drawGlowRay(ctx, sx, cy, mx, mTop, COLORS.cyan, 2, false, 0.5);
      drawGlowRay(ctx, sx, cy, mx, mBot, COLORS.cyan, 2, false, 0.5);
      drawGlowRay(ctx, mx, mTop, topOut.x, topOut.y, COLORS.purple, 2, false, 0.5);
      drawGlowRay(ctx, mx, mBot, botOut.x, botOut.y, COLORS.purple, 2, false, 0.5);
      if (showVirtual) {
        drawGlowRay(ctx, mx, mTop, six, cy, 'rgba(168,85,247,0.6)', 1.5, true);
        drawGlowRay(ctx, mx, mBot, six, cy, 'rgba(168,85,247,0.6)', 1.5, true);
      }

      drawShape(ctx, sx, cy, 30, 'point', COLORS.cyan, false, 1);
      drawShape(ctx, six, cy, 30, 'point', COLORS.purple, true, 0.85);

      // 3 Observer Eyes: P (outside top), Q (inside FOV), R (inside lower FOV)
      const eyes = [
        { name: 'Eye P', x: mx - distPx * 1.45, y: mTop - 58 },
        { name: 'Eye Q', x: mx - distPx * 1.55, y: cy - 16 },
        { name: 'Eye R', x: mx - distPx * 1.4, y: cy + 54 },
      ];
      eyes.forEach((eye) => {
        // Check if eye lies between the two cone rays
        const slopeTop = (mTop - cy) / (mx - six);
        const slopeBot = (mBot - cy) / (mx - six);
        const yMin = cy + slopeTop * (eye.x - six);
        const yMax = cy + slopeBot * (eye.x - six);
        const inside = eye.y >= Math.min(yMin, yMax) && eye.y <= Math.max(yMin, yMax);

        ctx.save();
        ctx.fillStyle = inside ? COLORS.emerald : COLORS.rose;
        ctx.shadowColor = inside ? COLORS.emerald : COLORS.rose;
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(eye.x, eye.y, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.font = '700 11.5px system-ui, sans-serif';
        ctx.fillText(
          `${eye.name}: ${inside ? 'SEES Image S\'' : 'Cannot See'}`,
          eye.x - 42,
          eye.y - 12
        );
        ctx.restore();
      });

      ctx.fillStyle = COLORS.cyan;
      ctx.font = '700 12px system-ui, sans-serif';
      ctx.fillText('Shaded Zone = Field of View (Reflected Rays Cone)', 16, 26);
    }
  };

  const driver = createAnimationDriver((dt) => {
    phase = (phase + dt * 1.0) % 2;
    if (mode === 'speed') {
      speedCarDist -= (carSpeed * dt) * 0.45;
      if (speedCarDist <= 1.2) speedCarDist = 9.0;
      updateReadouts();
    }
    draw();
  });

  modeBtns.forEach((btn) =>
    btn.addEventListener('click', () => {
      mode = (btn.dataset.mode as typeof mode) || 'ray';
      if (mode === 'speed') speedCarDist = 8.5;
      updateReadouts();
      draw();
    })
  );

  objBtns.forEach((btn) =>
    btn.addEventListener('click', () => {
      objType = (btn.dataset.obj as typeof objType) || 'point';
      updateReadouts();
      draw();
    })
  );

  distSlider.addEventListener('input', () => {
    objDist = Number(distSlider.value);
    updateReadouts();
    draw();
  });
  heightSlider.addEventListener('input', () => {
    objHeight = Number(heightSlider.value);
    updateReadouts();
    draw();
  });
  speedSlider.addEventListener('input', () => {
    carSpeed = Number(speedSlider.value);
    updateReadouts();
    draw();
  });
  virtualToggle.addEventListener('change', () => {
    showVirtual = virtualToggle.checked;
    draw();
  });
  screenToggle.addEventListener('change', () => {
    screenTest = screenToggle.checked;
    draw();
  });

  playBtn.addEventListener('click', () => {
    const next = !driver.isPlaying();
    driver.setPlaying(next);
    playBtn.textContent = next ? 'Pause' : 'Play';
  });

  resetBtn.addEventListener('click', () => {
    mode = 'ray';
    objType = 'point';
    objDist = 4.0;
    objHeight = 1.6;
    carSpeed = 4;
    speedCarDist = 8.0;
    showVirtual = true;
    screenTest = false;
    distSlider.value = '4';
    heightSlider.value = '1.6';
    speedSlider.value = '4';
    virtualToggle.checked = true;
    screenToggle.checked = false;
    driver.setPlaying(true);
    playBtn.textContent = 'Pause';
    updateReadouts();
    draw();
  });

  updateReadouts();

  return {
    id: 'vl-ch12-lab-3',
    shortTitle: '3. Plane Mirror & 2u',
    element: card,
    setVisible: (v) => {
      driver.setVisible(v);
      if (v) draw();
    },
    resize: draw,
    destroy: () => driver.destroy(),
  };
}

// ============================================================================
// LAB 4: Multiple Images & Kaleidoscope Simulator (Activity 3)
// ============================================================================
export function createLab4MultipleImages(): LabController {
  const card = document.createElement('section');
  card.className = 'vl-ch12-card';
  card.id = 'vl-ch12-lab-4';
  card.innerHTML = `
    <div class="vl-ch12-card-head">
      <div>
        <h3 class="vl-ch12-card-title">
          <span class="vl-ch12-num">04</span>
          Multiple Images &amp; Kaleidoscope Simulator (Activity 3)
        </h3>
        <p class="vl-ch12-card-sub">
          Adjust the hinge angle θ between two plane mirrors to see virtual images multiply on a circular locus plus a live Kaleidoscope preview.
        </p>
      </div>
      <div class="vl-ch12-head-actions">
        <button type="button" class="vl-ch12-btn vl-btn-primary" data-role="play">Pause</button>
        <button type="button" class="vl-ch12-btn" data-role="reset">Reset</button>
      </div>
    </div>
    <div class="vl-ch12-stage">
      <canvas class="vl-ch12-canvas vl-tall" aria-label="Multiple Images and Kaleidoscope Simulator"></canvas>
    </div>
    <div class="vl-ch12-controls">
      <div class="vl-ch12-ctrl-row">
        <div class="vl-ch12-slider-group">
          <div class="vl-ch12-slider-head">
            <span>Angle Between Mirrors (θ)</span>
            <span class="vl-ch12-slider-val" data-val="theta">60°</span>
          </div>
          <input type="range" class="vl-ch12-range" data-input="theta" min="0" max="180" step="5" value="60" />
        </div>
        <div class="vl-ch12-slider-group">
          <div class="vl-ch12-slider-head">
            <span>Object Angular Position</span>
            <span class="vl-ch12-slider-val" data-val="objPos">50%</span>
          </div>
          <input type="range" class="vl-ch12-range" data-input="objPos" min="15" max="85" value="50" />
        </div>
      </div>
      <div class="vl-ch12-ctrl-row" style="gap: 8px;">
        <button type="button" class="vl-ch12-btn" data-preset="0">0° (Parallel)</button>
        <button type="button" class="vl-ch12-btn" data-preset="30">30°</button>
        <button type="button" class="vl-ch12-btn" data-preset="45">45°</button>
        <button type="button" class="vl-ch12-btn vl-btn-active" data-preset="60">60° (Kaleidoscope)</button>
        <button type="button" class="vl-ch12-btn" data-preset="90">90° (Right Angle)</button>
      </div>
    </div>
    <div class="vl-ch12-readouts">
      <div class="vl-ch12-readout-item">
        <span class="vl-ch12-readout-label">Mirror Angle (θ)</span>
        <span class="vl-ch12-readout-val vl-cyan" data-out="theta">60°</span>
      </div>
      <div class="vl-ch12-readout-item">
        <span class="vl-ch12-readout-label">Number of Images Formed</span>
        <span class="vl-ch12-readout-val vl-purple" data-out="count">5 Images</span>
      </div>
      <div class="vl-ch12-readout-item">
        <span class="vl-ch12-readout-label">Formula Check</span>
        <span class="vl-ch12-readout-val vl-amber" data-out="formula">(360° / 60°) − 1 = 5</span>
      </div>
    </div>
    <div class="vl-ch12-insight">
      <span class="vl-ch12-insight-tag">Exam Insight</span>
      <span>"True/False &amp; MCQ Hotspot: Jab do plane mirrors parallel (0°) rakhe jaate hain, toh infinite (∞) images banti hain! Inclined mirrors ke multiple reflection concept par hi Kaleidoscope kaam karta hai."</span>
    </div>
  `;

  const canvas = card.querySelector('canvas') as HTMLCanvasElement;
  const playBtn = card.querySelector('[data-role="play"]') as HTMLButtonElement;
  const resetBtn = card.querySelector('[data-role="reset"]') as HTMLButtonElement;
  const thetaSlider = card.querySelector('[data-input="theta"]') as HTMLInputElement;
  const posSlider = card.querySelector('[data-input="objPos"]') as HTMLInputElement;
  const thetaVal = card.querySelector('[data-val="theta"]') as HTMLElement;
  const posVal = card.querySelector('[data-val="objPos"]') as HTMLElement;
  const presetBtns = Array.from(card.querySelectorAll('[data-preset]')) as HTMLButtonElement[];
  const outTheta = card.querySelector('[data-out="theta"]') as HTMLElement;
  const outCount = card.querySelector('[data-out="count"]') as HTMLElement;
  const outFormula = card.querySelector('[data-out="formula"]') as HTMLElement;

  let thetaDeg = 60;
  let objFrac = 0.5;
  let spin = 0;

  const computeImageCount = (deg: number): { label: string; count: number; formula: string } => {
    if (deg === 0) {
      return { label: '∞ (Infinite Images)', count: Infinity, formula: 'Parallel Mirrors → ∞ Reflections' };
    }
    const ratio = 360 / deg;
    const rounded = Math.round(ratio);
    const isExact = Math.abs(ratio - rounded) < 1e-6;
    if (isExact) {
      const n = rounded - 1;
      return {
        label: `${n} ${n === 1 ? 'Image' : 'Images'}`,
        count: n,
        formula: `(360° / ${deg}°) − 1 = ${n}`,
      };
    }
    const n = Math.floor(ratio);
    return {
      label: `${n} Images`,
      count: n,
      formula: `⌊360° / ${deg}°⌋ = ${n}`,
    };
  };

  const updateReadouts = () => {
    const info = computeImageCount(thetaDeg);
    thetaVal.textContent = thetaDeg === 0 ? '0° (Parallel)' : `${thetaDeg}°`;
    posVal.textContent = `${Math.round(objFrac * 100)}%`;
    outTheta.textContent = thetaDeg === 0 ? '0° (Parallel)' : `${thetaDeg}°`;
    outCount.textContent = info.label;
    outFormula.textContent = info.formula;
    presetBtns.forEach((b) =>
      b.classList.toggle('vl-btn-active', Number(b.dataset.preset) === thetaDeg)
    );
  };

  const drawKaleidoscopeMini = (
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    r: number,
    slices: number
  ) => {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = '#05050a';
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);

    const n = Math.max(4, Math.min(18, slices));
    const step = (Math.PI * 2) / n;
    for (let i = 0; i < n; i++) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(i * step + spin * 0.45);
      if (i % 2 === 1) ctx.scale(1, -1);

      // Bead 1 (Cyan diamond)
      ctx.fillStyle = 'rgba(0, 243, 255, 0.85)';
      ctx.beginPath();
      ctx.moveTo(r * 0.25, 0);
      ctx.lineTo(r * 0.48, r * 0.14);
      ctx.lineTo(r * 0.65, 0);
      ctx.lineTo(r * 0.48, -r * 0.14);
      ctx.closePath();
      ctx.fill();

      // Bead 2 (Purple orb)
      ctx.fillStyle = 'rgba(168, 85, 247, 0.85)';
      ctx.beginPath();
      ctx.arc(r * 0.72, r * 0.16, r * 0.09, 0, Math.PI * 2);
      ctx.fill();

      // Bead 3 (Gold spark)
      ctx.fillStyle = 'rgba(251, 191, 36, 0.9)';
      ctx.beginPath();
      ctx.arc(r * 0.32, r * 0.19, r * 0.055, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    // Outer neon ring
    ctx.save();
    ctx.strokeStyle = COLORS.purple;
    ctx.lineWidth = 2;
    ctx.shadowColor = COLORS.purple;
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = '#e2e8f0';
    ctx.font = '700 11.5px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Kaleidoscope View', cx, cy + r + 18);
    ctx.fillStyle = COLORS.muted;
    ctx.font = '500 10.5px ui-monospace, monospace';
    ctx.fillText(`${n}-fold symmetry`, cx, cy + r + 33);
    ctx.textAlign = 'left';
  };

  const draw = () => {
    const sized = syncCanvasSize(canvas);
    if (!sized) return;
    const { ctx, w, h } = sized;
    drawGridBg(ctx, w, h);

    const showSide = w >= 540;
    const stageW = showSide ? w * 0.68 : w;
    const cx = stageW * 0.5;
    const cy = h * 0.52;

    if (thetaDeg === 0) {
      // Parallel Mirrors (Infinite Images Tunnel!)
      const gap = Math.min(stageW * 0.24, 110);
      const topY = 56;
      const botY = h - 56;
      drawMirrorSegment(ctx, cx - gap / 2, topY, cx - gap / 2, botY, -1);
      drawMirrorSegment(ctx, cx + gap / 2, topY, cx + gap / 2, botY, 1);

      const ox = cx - gap / 2 + gap * objFrac;
      const oy = cy;

      // Draw receding infinite images on both sides
      for (let k = 1; k <= 5; k++) {
        const alpha = Math.max(0.14, 0.9 - k * 0.15);
        const lx = k % 2 === 1 ? cx - gap / 2 - (ox - (cx - gap / 2)) - (k - 1) * gap : ox - k * gap;
        const rx = k % 2 === 1 ? cx + gap / 2 + (cx + gap / 2 - ox) + (k - 1) * gap : ox + k * gap;

        [lx, rx].forEach((ix) => {
          if (ix > 18 && ix < stageW - 18) {
            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.fillStyle = COLORS.purple;
            ctx.shadowColor = COLORS.purple;
            ctx.shadowBlur = 10;
            ctx.beginPath();
            ctx.arc(ix, oy, Math.max(3.5, 7 - k * 0.6), 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        });
      }

      // Bouncing ray between parallel mirrors
      drawGlowRay(ctx, ox, oy, cx + gap / 2, oy - 36, COLORS.cyan, 1.8, false, 0.55);
      drawGlowRay(ctx, cx + gap / 2, oy - 36, cx - gap / 2, oy - 72, COLORS.purple, 1.6, false, 0.55);
      drawGlowRay(ctx, cx - gap / 2, oy - 72, cx + gap / 2, oy - 104, COLORS.purple, 1.4, false, 0.55);

      // Real object
      ctx.save();
      ctx.fillStyle = COLORS.cyan;
      ctx.shadowColor = COLORS.cyan;
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(ox, oy, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = COLORS.cyan;
      ctx.font = '700 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Parallel Mirrors (θ = 0°) → Infinite (∞) Images!', cx, 30);
      ctx.textAlign = 'left';

      if (showSide) {
        drawKaleidoscopeMini(ctx, w * 0.84, h * 0.46, Math.min(w * 0.12, 82), 12);
      }
      return;
    }

    // Inclined Hinged Mirrors at angle thetaDeg
    const radius = Math.min(stageW * 0.34, h * 0.36, 132);
    const mirrorLen = radius * 1.24;
    const thetaRad = (thetaDeg * Math.PI) / 180;

    // Circular locus passing through object & all virtual images
    ctx.save();
    ctx.strokeStyle = 'rgba(0, 243, 255, 0.2)';
    ctx.setLineDash([5, 5]);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Mirror 1 along angle 0 (rightward), Mirror 2 along -thetaRad (up-right/left)
    const m1x = cx + mirrorLen;
    const m1y = cy;
    const m2x = cx + Math.cos(-thetaRad) * mirrorLen;
    const m2y = cy + Math.sin(-thetaRad) * mirrorLen;

    drawMirrorSegment(ctx, cx, cy, m1x, m1y, 1);
    drawMirrorSegment(ctx, cx, cy, m2x, m2y, -1);

    // Angle arc at hinge
    ctx.save();
    ctx.strokeStyle = COLORS.amber;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 34, -thetaRad, 0, false);
    ctx.stroke();
    ctx.fillStyle = COLORS.amber;
    ctx.font = '700 11px ui-monospace, monospace';
    ctx.fillText(
      `θ=${thetaDeg}°`,
      cx + Math.cos(-thetaRad / 2) * 48 - 14,
      cy + Math.sin(-thetaRad / 2) * 48 + 4
    );
    ctx.restore();

    // Real object angle inside wedge [0, -thetaRad]
    const objAngle = -thetaRad * objFrac;
    const ox = cx + Math.cos(objAngle) * radius;
    const oy = cy + Math.sin(objAngle) * radius;

    // Compute exact reflected image angles via repeated mirror reflections
    const imageAngles: number[] = [];
    const addUnique = (ang: number) => {
      const norm = ((ang % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      const objNorm = ((objAngle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      if (Math.abs(norm - objNorm) < 0.03 || Math.abs(Math.abs(norm - objNorm) - Math.PI * 2) < 0.03) {
        return;
      }
      if (!imageAngles.some((a) => Math.abs(a - norm) < 0.03 || Math.abs(Math.abs(a - norm) - Math.PI * 2) < 0.03)) {
        imageAngles.push(norm);
      }
    };

    // Reflect iteratively across M1 (angle 0) and M2 (angle -thetaRad)
    const maxBounces = Math.min(24, Math.ceil(360 / Math.max(15, thetaDeg)) + 2);
    let a1 = objAngle;
    let a2 = objAngle;
    for (let k = 0; k < maxBounces; k++) {
      // Chain 1: start reflecting in M1 (a -> -a), then M2 (a -> -2*theta - a)
      a1 = k % 2 === 0 ? -a1 : -2 * thetaRad - a1;
      addUnique(a1);
      // Chain 2: start reflecting in M2, then M1
      a2 = k % 2 === 0 ? -2 * thetaRad - a2 : -a2;
      addUnique(a2);
    }

    // Limit strictly to theoretical image count when exact
    const theoretical = computeImageCount(thetaDeg).count;
    const finalImages = imageAngles.slice(0, Number.isFinite(theoretical) ? theoretical : 24);

    // Draw sample rays from Object to M1 and M2
    const m1HitX = cx + radius * 0.65;
    drawGlowRay(ctx, ox, oy, m1HitX, cy, COLORS.cyan, 1.7, false, 0.55);
    const firstImg1 = finalImages[0];
    if (typeof firstImg1 === 'number') {
      const i1x = cx + Math.cos(firstImg1) * radius;
      const i1y = cy + Math.sin(firstImg1) * radius;
      drawGlowRay(ctx, m1HitX, cy, i1x, i1y, 'rgba(168,85,247,0.45)', 1.3, true);
    }

    // Draw all Virtual Images around the circle
    finalImages.forEach((ang, idx) => {
      const ix = cx + Math.cos(ang) * radius;
      const iy = cy + Math.sin(ang) * radius;
      ctx.save();
      ctx.fillStyle = COLORS.purple;
      ctx.shadowColor = COLORS.purple;
      ctx.shadowBlur = 11;
      ctx.beginPath();
      ctx.arc(ix, iy, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#e9d5ff';
      ctx.font = '600 10px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`I${idx + 1}`, ix, iy - 10);
      ctx.restore();
    });

    // Draw Real Object
    ctx.save();
    ctx.fillStyle = COLORS.cyan;
    ctx.shadowColor = COLORS.cyan;
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.arc(ox, oy, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = COLORS.cyan;
    ctx.font = '700 11.5px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Object', ox, oy - 12);
    ctx.restore();

    // Hinge dot
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx, cy, 4, 0, Math.PI * 2);
    ctx.fill();

    if (showSide) {
      const slices = Math.max(4, Math.min(18, Math.round(360 / Math.max(20, thetaDeg))));
      drawKaleidoscopeMini(ctx, w * 0.84, h * 0.46, Math.min(w * 0.12, 82), slices);
    }
  };

  const driver = createAnimationDriver((dt) => {
    spin += dt;
    draw();
  });

  const setTheta = (deg: number) => {
    thetaDeg = Math.max(0, Math.min(180, deg));
    thetaSlider.value = String(thetaDeg);
    updateReadouts();
    draw();
  };

  thetaSlider.addEventListener('input', () => setTheta(Number(thetaSlider.value)));
  posSlider.addEventListener('input', () => {
    objFrac = Number(posSlider.value) / 100;
    updateReadouts();
    draw();
  });
  presetBtns.forEach((b) =>
    b.addEventListener('click', () => setTheta(Number(b.dataset.preset)))
  );
  playBtn.addEventListener('click', () => {
    const next = !driver.isPlaying();
    driver.setPlaying(next);
    playBtn.textContent = next ? 'Pause' : 'Play';
  });
  resetBtn.addEventListener('click', () => {
    objFrac = 0.5;
    posSlider.value = '50';
    setTheta(60);
    driver.setPlaying(true);
    playBtn.textContent = 'Pause';
  });

  updateReadouts();

  return {
    id: 'vl-ch12-lab-4',
    shortTitle: '4. Multiple Images',
    element: card,
    setVisible: (v) => {
      driver.setVisible(v);
      if (v) draw();
    },
    resize: draw,
    destroy: () => driver.destroy(),
  };
}
