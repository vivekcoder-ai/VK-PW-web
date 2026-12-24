// Scoped CSS3 stylesheet for Chapter 12: Light — Visual Lab
// Strictly scoped under .vl-ch12-root to avoid colliding with any host app styles.

export const CH12_VISUAL_LAB_STYLE_ID = 'vl-ch12-styles';

export const CH12_VISUAL_LAB_CSS = `
.vl-ch12-root {
  --vl-bg: #000000;
  --vl-bg-alt: #030303;
  --vl-card: #0a0a0f;
  --vl-card-elev: #0f1018;
  --vl-border: rgba(255, 255, 255, 0.1);
  --vl-border-cyan: rgba(0, 243, 255, 0.38);
  --vl-border-purple: rgba(168, 85, 247, 0.42);
  --vl-cyan: #00f3ff;
  --vl-purple: #8b5cf6;
  --vl-purple-bright: #a855f7;
  --vl-amber: #fbbf24;
  --vl-emerald: #34d399;
  --vl-rose: #fb7185;
  --vl-text: #f8fafc;
  --vl-muted: #94a3b8;

  background: var(--vl-bg);
  color: var(--vl-text);
  font-family: system-ui, -apple-system, 'Segoe UI', sans-serif;
  min-height: 100%;
  padding: 20px;
  box-sizing: border-box;
}

.vl-ch12-root *,
.vl-ch12-root *::before,
.vl-ch12-root *::after {
  box-sizing: border-box;
}

.vl-ch12-wrap {
  max-width: 1280px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 24px;
}

/* Header Banner */
.vl-ch12-hero {
  background: radial-gradient(circle at 12% 0%, rgba(0, 243, 255, 0.12), transparent 45%),
              radial-gradient(circle at 88% 100%, rgba(139, 92, 246, 0.14), transparent 45%),
              var(--vl-card);
  border: 1px solid var(--vl-border-cyan);
  border-radius: 16px;
  padding: 22px 24px;
  box-shadow: 0 0 28px rgba(0, 243, 255, 0.08);
}

.vl-ch12-hero-top {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
}

.vl-ch12-kicker {
  font-size: 12px;
  font-weight: 600;
  color: var(--vl-cyan);
  letter-spacing: 0.02em;
  margin: 0 0 6px;
}

.vl-ch12-title {
  margin: 0;
  font-size: clamp(22px, 2.5vw, 30px);
  font-weight: 800;
  letter-spacing: -0.02em;
  color: #ffffff;
}

.vl-ch12-subtitle {
  margin: 6px 0 0;
  font-size: 13.5px;
  line-height: 1.55;
  color: var(--vl-muted);
  max-width: 740px;
}

.vl-ch12-quick-nav {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 16px;
  padding-top: 16px;
  border-top: 1px solid var(--vl-border);
}

.vl-ch12-nav-btn {
  appearance: none;
  border: 1px solid var(--vl-border);
  background: var(--vl-bg-alt);
  color: #cbd5e1;
  padding: 7px 12px;
  border-radius: 8px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  transition: border-color 0.18s ease, color 0.18s ease, box-shadow 0.18s ease, background 0.18s ease;
}

.vl-ch12-nav-btn:hover {
  border-color: var(--vl-cyan);
  color: #ffffff;
}

.vl-ch12-nav-btn.vl-active {
  border-color: var(--vl-cyan);
  background: rgba(0, 243, 255, 0.12);
  color: var(--vl-cyan);
  box-shadow: 0 0 12px rgba(0, 243, 255, 0.22);
}

/* Lab Section Card */
.vl-ch12-card {
  background: var(--vl-card);
  border: 1px solid var(--vl-border);
  border-radius: 16px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  scroll-margin-top: 20px;
}

.vl-ch12-card-head {
  padding: 18px 22px 14px;
  border-bottom: 1px solid var(--vl-border);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.02), transparent);
}

.vl-ch12-card-title {
  margin: 0;
  font-size: 17px;
  font-weight: 700;
  color: #ffffff;
  display: flex;
  align-items: center;
  gap: 10px;
}

.vl-ch12-num {
  font-family: ui-monospace, 'JetBrains Mono', monospace;
  font-size: 12px;
  font-weight: 700;
  color: var(--vl-cyan);
  font-variant-numeric: tabular-nums;
}

.vl-ch12-card-sub {
  margin: 3px 0 0;
  font-size: 12.5px;
  color: var(--vl-muted);
}

.vl-ch12-head-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

/* Canvas Viewport */
.vl-ch12-stage {
  position: relative;
  width: 100%;
  background: var(--vl-bg-alt);
  border-bottom: 1px solid var(--vl-border);
}

.vl-ch12-canvas {
  display: block;
  width: 100%;
  height: 340px;
  cursor: default;
}

.vl-ch12-canvas.vl-tall {
  height: 380px;
}

.vl-ch12-canvas.vl-interactive {
  cursor: pointer;
}

/* Control Bar */
.vl-ch12-controls {
  padding: 16px 22px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  background: var(--vl-card);
  border-bottom: 1px solid var(--vl-border);
}

.vl-ch12-ctrl-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px 18px;
}

/* Buttons */
.vl-ch12-btn {
  appearance: none;
  border: 1px solid var(--vl-border);
  background: #12131d;
  color: #e2e8f0;
  padding: 7px 14px;
  border-radius: 8px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  transition: all 0.16s ease;
}

.vl-ch12-btn:hover {
  border-color: rgba(0, 243, 255, 0.55);
  color: #ffffff;
}

.vl-ch12-btn.vl-btn-primary {
  border-color: var(--vl-cyan);
  background: rgba(0, 243, 255, 0.14);
  color: var(--vl-cyan);
  box-shadow: 0 0 14px rgba(0, 243, 255, 0.22);
}

.vl-ch12-btn.vl-btn-primary:hover {
  background: rgba(0, 243, 255, 0.22);
}

.vl-ch12-btn.vl-btn-purple {
  border-color: var(--vl-purple-bright);
  background: rgba(139, 92, 246, 0.18);
  color: #e9d5ff;
  box-shadow: 0 0 14px rgba(139, 92, 246, 0.26);
}

.vl-ch12-btn.vl-btn-purple:hover {
  background: rgba(139, 92, 246, 0.28);
}

.vl-ch12-btn.vl-btn-active {
  border-color: var(--vl-cyan);
  background: rgba(0, 243, 255, 0.16);
  color: var(--vl-cyan);
  box-shadow: 0 0 12px rgba(0, 243, 255, 0.2);
}

.vl-ch12-seg {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 4px;
  padding: 4px;
  border-radius: 10px;
  background: #050508;
  border: 1px solid var(--vl-border);
}

.vl-ch12-seg button {
  appearance: none;
  border: 1px solid transparent;
  background: transparent;
  color: #94a3b8;
  padding: 6px 12px;
  border-radius: 7px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  transition: all 0.16s ease;
}

.vl-ch12-seg button:hover {
  color: #f8fafc;
}

.vl-ch12-seg button.vl-seg-on {
  background: rgba(0, 243, 255, 0.14);
  border-color: rgba(0, 243, 255, 0.45);
  color: var(--vl-cyan);
  box-shadow: 0 0 10px rgba(0, 243, 255, 0.18);
}

.vl-ch12-seg button.vl-seg-purple {
  background: rgba(139, 92, 246, 0.2);
  border-color: rgba(168, 85, 247, 0.5);
  color: #e9d5ff;
  box-shadow: 0 0 10px rgba(139, 92, 246, 0.22);
}

/* Sliders */
.vl-ch12-slider-group {
  display: flex;
  flex-direction: column;
  gap: 5px;
  min-width: 190px;
  flex: 1 1 220px;
  max-width: 340px;
}

.vl-ch12-slider-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 12px;
  color: #cbd5e1;
}

.vl-ch12-slider-val {
  font-family: ui-monospace, 'JetBrains Mono', monospace;
  font-variant-numeric: tabular-nums;
  font-weight: 700;
  color: var(--vl-cyan);
}

.vl-ch12-range {
  -webkit-appearance: none;
  appearance: none;
  width: 100%;
  height: 5px;
  border-radius: 999px;
  background: #1e293b;
  outline: none;
  cursor: pointer;
}

.vl-ch12-range::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: var(--vl-cyan);
  border: 2px solid #000000;
  box-shadow: 0 0 10px rgba(0, 243, 255, 0.75);
  cursor: pointer;
}

.vl-ch12-range::-moz-range-thumb {
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: var(--vl-cyan);
  border: 2px solid #000000;
  box-shadow: 0 0 10px rgba(0, 243, 255, 0.75);
  cursor: pointer;
}

/* Checkboxes */
.vl-ch12-check {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 12px;
  font-weight: 500;
  color: #cbd5e1;
  cursor: pointer;
  user-select: none;
}

.vl-ch12-check input {
  width: 15px;
  height: 15px;
  accent-color: #00f3ff;
  cursor: pointer;
}

/* Readouts Strip */
.vl-ch12-readouts {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
  gap: 12px;
  padding: 14px 22px;
  background: #06060b;
  border-bottom: 1px solid var(--vl-border);
}

.vl-ch12-readout-item {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.vl-ch12-readout-label {
  font-size: 11px;
  color: var(--vl-muted);
}

.vl-ch12-readout-val {
  font-family: ui-monospace, 'JetBrains Mono', monospace;
  font-variant-numeric: tabular-nums;
  font-size: 13.5px;
  font-weight: 700;
  color: #ffffff;
}

.vl-ch12-readout-val.vl-cyan {
  color: var(--vl-cyan);
}

.vl-ch12-readout-val.vl-purple {
  color: #c084fc;
}

.vl-ch12-readout-val.vl-amber {
  color: var(--vl-amber);
}

.vl-ch12-readout-val.vl-emerald {
  color: var(--vl-emerald);
}

/* Definition Callout (Lab 5) */
.vl-ch12-def-box {
  padding: 12px 22px;
  background: rgba(139, 92, 246, 0.08);
  border-bottom: 1px solid var(--vl-border);
  font-size: 12.5px;
  line-height: 1.55;
  color: #e2e8f0;
}

.vl-ch12-def-box strong {
  color: var(--vl-cyan);
}

/* Hinglish Exam Insight Callout */
.vl-ch12-insight {
  padding: 13px 22px;
  background: linear-gradient(90deg, rgba(139, 92, 246, 0.14), rgba(0, 243, 255, 0.06));
  font-size: 12.5px;
  line-height: 1.6;
  color: #e2e8f0;
  display: flex;
  align-items: flex-start;
  gap: 10px;
}

.vl-ch12-insight-tag {
  font-size: 11px;
  font-weight: 700;
  color: #c084fc;
  white-space: nowrap;
  padding-top: 2px;
}

/* Lab 7 Synced Summary Table */
.vl-ch12-table-wrap {
  overflow-x: auto;
  border-bottom: 1px solid var(--vl-border);
  background: #040407;
}

.vl-ch12-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
  text-align: left;
}

.vl-ch12-table th {
  padding: 10px 14px;
  color: var(--vl-muted);
  font-weight: 600;
  border-bottom: 1px solid var(--vl-border);
  white-space: nowrap;
}

.vl-ch12-table td {
  padding: 10px 14px;
  color: #cbd5e1;
  border-bottom: 1px solid rgba(255, 255, 255, 0.05);
}

.vl-ch12-table tbody tr {
  cursor: pointer;
  transition: background 0.15s ease;
}

.vl-ch12-table tbody tr:hover {
  background: rgba(255, 255, 255, 0.04);
}

.vl-ch12-table tbody tr.vl-row-active {
  background: rgba(0, 243, 255, 0.12);
  box-shadow: inset 0 0 0 1px rgba(0, 243, 255, 0.45);
}

.vl-ch12-table tbody tr.vl-row-active td {
  color: #ffffff;
  font-weight: 600;
}

.vl-ch12-table tbody tr.vl-row-active td:first-child {
  color: var(--vl-cyan);
}

/* Lab 8 Applications Grid */
.vl-ch12-apps-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: 14px;
  padding: 18px 22px;
  background: var(--vl-bg-alt);
  border-bottom: 1px solid var(--vl-border);
}

.vl-ch12-app-card {
  background: var(--vl-card);
  border: 1px solid var(--vl-border);
  border-radius: 12px;
  padding: 14px;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 10px;
  transition: border-color 0.18s ease, box-shadow 0.18s ease, transform 0.18s ease;
  text-align: left;
}

.vl-ch12-app-card:hover {
  border-color: rgba(0, 243, 255, 0.5);
  transform: translateY(-1px);
}

.vl-ch12-app-card.vl-app-selected {
  border-color: var(--vl-cyan);
  box-shadow: 0 0 18px rgba(0, 243, 255, 0.18);
  background: #0d1018;
}

.vl-ch12-app-svg-box {
  width: 100%;
  height: 112px;
  border-radius: 8px;
  background: #030306;
  border: 1px solid rgba(255, 255, 255, 0.06);
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
}

.vl-ch12-app-meta {
  font-size: 11px;
  font-weight: 600;
  color: var(--vl-muted);
}

.vl-ch12-app-title {
  margin: 0;
  font-size: 14px;
  font-weight: 700;
  color: #ffffff;
}

.vl-ch12-app-desc {
  margin: 0;
  font-size: 12px;
  line-height: 1.5;
  color: #94a3b8;
}

.vl-ch12-app-detail {
  padding: 16px 22px;
  background: #070811;
  border-bottom: 1px solid var(--vl-border);
  display: grid;
  grid-template-columns: minmax(220px, 320px) 1fr;
  gap: 18px;
  align-items: center;
}

@media (max-width: 720px) {
  .vl-ch12-root {
    padding: 12px;
  }
  .vl-ch12-app-detail {
    grid-template-columns: 1fr;
  }
  .vl-ch12-canvas {
    height: 290px;
  }
  .vl-ch12-canvas.vl-tall {
    height: 330px;
  }
}

/* Subtle SVG ray pulse animation for Lab 8 (paused cleanly via .vl-paused) */
@keyframes vlCh12RayDash {
  from {
    stroke-dashoffset: 32;
  }
  to {
    stroke-dashoffset: 0;
  }
}

.vl-ch12-ray-anim {
  stroke-dasharray: 8 8;
  animation: vlCh12RayDash 1.1s linear infinite;
}

.vl-ch12-paused .vl-ch12-ray-anim {
  animation-play-state: paused;
}

@media (prefers-reduced-motion: reduce) {
  .vl-ch12-ray-anim {
    animation: none;
  }
}
`;

export function ensureCh12VisualLabStyles(): void {
  if (typeof document === 'undefined') return;
  if (document.getElementById(CH12_VISUAL_LAB_STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = CH12_VISUAL_LAB_STYLE_ID;
  style.textContent = CH12_VISUAL_LAB_CSS;
  document.head.appendChild(style);
}
