import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

const COMBO_DURATION = 2.2;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, x) => a + (b - a) * x;
const P = (t, a, b) => clamp((t - a) / (b - a));
const easeOut = (x) => 1 - Math.pow(1 - x, 3);
const easeOutBack = (x) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
};

const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function round2(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

function formatCompactINR(amount) {
  const n = Number(amount);
  if (!Number.isFinite(n)) return inrFormatter.format(0);
  const sign = n < 0 ? '-' : '';
  const abs = Math.abs(n);
  if (abs >= 10000000) return `${sign}₹${(abs / 10000000).toFixed(2)}Cr`;
  if (abs >= 1000000) return `${sign}₹${(abs / 100000).toFixed(2)}L`;
  return inrFormatter.format(n);
}

function formatAxisRupee(value) {
  const num = Number(value || 0);
  if (!Number.isFinite(num) || num <= 0) return '₹0';
  if (num >= 10000000) return `₹${(num / 10000000).toFixed(1)}Cr`;
  if (num >= 100000) return `₹${(num / 100000).toFixed(1)}L`;
  if (num >= 1000) return `₹${(num / 1000).toFixed(num >= 10000 ? 0 : 1)}k`;
  return `₹${Math.round(num)}`;
}

function shortenLabel(text, maxLen = 9) {
  const clean = String(text || '').trim();
  if (!clean) return '—';
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, Math.max(1, maxLen - 1))}…`;
}

function rr(k, x, y, w, h, r) {
  k.beginPath();
  if (typeof k.roundRect === 'function') {
    k.roundRect(x, y, w, h, r);
    return;
  }
  const rad = Math.max(0, Math.min(r, w / 2, h / 2));
  k.moveTo(x + rad, y);
  k.lineTo(x + w - rad, y);
  k.quadraticCurveTo(x + w, y, x + w, y + rad);
  k.lineTo(x + w, y + h - rad);
  k.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  k.lineTo(x + rad, y + h);
  k.quadraticCurveTo(x, y + h, x, y + h - rad);
  k.lineTo(x, y + rad);
  k.quadraticCurveTo(x, y, x + rad, y);
  k.closePath();
}

function seg(k, x0, y0, x1, y1, col, lw = 1.5) {
  k.strokeStyle = col;
  k.lineWidth = lw;
  k.lineCap = 'round';
  k.beginPath();
  k.moveTo(x0, y0);
  k.lineTo(x1, y1);
  k.stroke();
}

function dot(k, x, y, r, col) {
  if (r <= 0.05) return;
  k.fillStyle = col;
  k.beginPath();
  k.arc(x, y, r, 0, Math.PI * 2);
  k.fill();
}

function drawSmoothSpline(k, pts, progress) {
  if (pts.length < 2 || progress <= 0) return;
  const totalSegs = pts.length - 1;
  const maxSeg = clamp(progress, 0, 1) * totalSegs;
  const fullCount = Math.floor(maxSeg);

  k.beginPath();
  k.moveTo(pts[0][0], pts[0][1]);
  for (let i = 0; i < fullCount; i += 1) {
    const p0 = pts[i];
    const p1 = pts[i + 1];
    const midX = (p0[0] + p1[0]) / 2;
    k.bezierCurveTo(midX, p0[1], midX, p1[1], p1[0], p1[1]);
  }
  if (fullCount < totalSegs) {
    const frac = maxSeg - fullCount;
    const p0 = pts[fullCount];
    const p1 = pts[fullCount + 1];
    const endX = lerp(p0[0], p1[0], frac);
    const endY = lerp(p0[1], p1[1], frac);
    const midX = (p0[0] + endX) / 2;
    k.bezierCurveTo(midX, p0[1], midX, endY, endX, endY);
  }
  k.stroke();
}

function combo(k, w, h, u, CB, CL, meta = {}) {
  k.clearRect(0, 0, w, h);
  const light = Boolean(meta.light);
  const gridCol = light ? 'rgba(15, 23, 42, 0.08)' : 'rgba(255, 255, 255, 0.07)';
  const axisCol = light ? 'rgba(15, 23, 42, 0.22)' : 'rgba(255, 255, 255, 0.18)';
  const mintCol = light ? '#059669' : '#10B981';
  const mintGlow = light ? 'rgba(5, 150, 105, 0.22)' : 'rgba(16, 185, 129, 0.26)';
  const violetTop = light ? '#7C3AED' : '#8B5CF6';
  const violetBot = light ? 'rgba(124, 58, 237, 0.16)' : 'rgba(139, 92, 246, 0.22)';
  const violetHoverTop = light ? '#6D28D9' : '#A78BFA';
  const dotCore = light ? '#FFFFFF' : '#0E1117';
  const labelMuted = light ? '#475569' : '#9CA3AF';
  const labelActive = light ? '#0F172A' : '#F3F4F6';
  const colHighlight = light ? 'rgba(124, 58, 237, 0.06)' : 'rgba(139, 92, 246, 0.07)';

  const isNarrow = w < 480;
  const floor = h - 34;
  const top = 22;
  const sc = (floor - top) / 100;
  const x0 = isNarrow ? 46 : 60;
  const x1 = w - (isNarrow ? 46 : 60);

  for (let i = 1; i <= 3; i += 1) {
    const y = lerp(floor, top, i / 3.4);
    seg(k, x0 + 2, y, x1 - 2, y, gridCol, 1);
  }

  seg(k, x0, top, x0, floor, axisCol, 1.5);
  seg(k, x1, top, x1, floor, mintCol, 1.5);
  seg(k, x0, floor, x1, floor, axisCol, 1.5);

  const fontSize = isNarrow ? 9.5 : 10.5;
  const barCeiling = Number(meta.barCeiling || 0);
  const cumCeiling = Number(meta.cumCeiling || 0);

  for (let i = 0; i <= 4; i += 1) {
    const y = lerp(floor, top, i / 4);
    seg(k, x0 - 5, y, x0, y, axisCol, 1.5);
    seg(k, x1, y, x1 + 5, y, mintCol, 1.5);

    if (i === 0 || i === 2 || i === 4) {
      const frac = i / 4;
      k.font = `500 ${fontSize}px "JetBrains Mono", monospace`;
      k.textBaseline = 'middle';
      if (barCeiling > 0) {
        k.fillStyle = labelMuted;
        k.textAlign = 'right';
        k.fillText(formatAxisRupee(barCeiling * frac), x0 - 9, y);
      }
      if (cumCeiling > 0) {
        k.fillStyle = mintCol;
        k.textAlign = 'left';
        k.fillText(formatAxisRupee(cumCeiling * frac), x1 + 9, y);
      }
    }
  }

  if (!CB.length) return;

  const slot = (x1 - x0) / CB.length;
  const bw = Math.min(44, Math.max(14, slot * 0.52));
  const activeIndex = Number.isInteger(meta.activeIndex) ? meta.activeIndex : -1;
  const barStep = CB.length > 1 ? Math.min(0.1, 0.56 / (CB.length - 1)) : 0;
  const dotStep = CL.length > 1 ? Math.min(0.12, 0.68 / (CL.length - 1)) : 0;

  if (activeIndex >= 0 && activeIndex < CB.length) {
    const colX = x0 + slot * activeIndex;
    k.fillStyle = colHighlight;
    k.fillRect(colX + 2, top, Math.max(0, slot - 4), floor - top);
  }

  CB.forEach((v, i) => {
    const t0 = 0.14 + i * barStep;
    const p = easeOut(P(u, t0, t0 + 0.38));
    if (p <= 0) return;
    const hh = Math.max(4, v * sc * p);
    const bx = x0 + slot * (i + 0.5) - bw / 2;
    const by = floor - hh;
    const isHovered = i === activeIndex;

    const grad = k.createLinearGradient(0, by, 0, floor);
    grad.addColorStop(0, isHovered ? violetHoverTop : violetTop);
    grad.addColorStop(1, violetBot);
    k.fillStyle = grad;

    rr(k, bx, by, bw, hh, 5);
    k.fill();

    k.strokeStyle = isHovered ? labelActive : 'rgba(139, 92, 246, 0.58)';
    k.lineWidth = isHovered ? 1.5 : 1;
    k.stroke();
  });

  const pts = CL.map((v, i) => [x0 + slot * (i + 0.5), floor - v * sc]);
  if (pts.length > 1) {
    const splineProg = P(u, 0.72, 1.58);
    if (splineProg > 0) {
      k.save();
      k.lineJoin = 'round';
      k.lineCap = 'round';
      k.strokeStyle = mintGlow;
      k.lineWidth = 7.5;
      drawSmoothSpline(k, pts, splineProg);

      k.strokeStyle = mintCol;
      k.lineWidth = 2.8;
      drawSmoothSpline(k, pts, splineProg);
      k.restore();
    }
  }

  pts.forEach(([x, y], i) => {
    const s = easeOutBack(P(u, 0.75 + i * dotStep, 0.96 + i * dotStep));
    if (s > 0) {
      const isHovered = i === activeIndex;
      if (isHovered) dot(k, x, y, 10.5 * s, mintGlow);
      dot(k, x, y, (isHovered ? 6.8 : 5.5) * s, mintCol);
      dot(k, x, y, (isHovered ? 2.8 : 2.3) * s, dotCore);
    }
  });

  const labels = Array.isArray(meta.labels) ? meta.labels : [];
  const maxChars = slot < 48 ? 5 : (slot < 72 ? 8 : 11);
  k.font = `500 ${fontSize}px "JetBrains Mono", monospace`;
  k.textAlign = 'center';
  k.textBaseline = 'top';
  labels.forEach((label, i) => {
    const cx = x0 + slot * (i + 0.5);
    k.fillStyle = i === activeIndex ? labelActive : labelMuted;
    k.fillText(shortenLabel(label, maxChars), cx, floor + 11);
  });
}

function buildComboSeries(items, mode, budget) {
  const valid = (Array.isArray(items) ? items : [])
    .map((item) => ({
      id: Number(item.id || 0),
      title: String(item.title || 'Expense').trim() || 'Expense',
      category: String(item.category || 'Other').trim() || 'Other',
      amount: round2(Number(item.amount || 0)),
      expense_date: String(item.expense_date || ''),
    }))
    .filter((item) => Number.isFinite(item.amount) && item.amount > 0);

  if (!valid.length) {
    return {
      CB: [], CL: [], labels: [], fullLabels: [], rawBars: [], rawCum: [],
      barCeiling: 0, cumCeiling: 0, peakAmount: 0, peakLabel: '', totalAmount: 0,
    };
  }

  let buckets = [];
  if (mode === 'category') {
    const map = new Map();
    valid.forEach((item) => {
      map.set(item.category, round2((map.get(item.category) || 0) + item.amount));
    });
    buckets = Array.from(map.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([label, amount]) => ({ label, fullLabel: label, amount }));
  } else {
    const chrono = [...valid].sort(
      (a, b) => a.expense_date.localeCompare(b.expense_date) || a.id - b.id,
    );
    if (chrono.length <= 8) {
      buckets = chrono.map((item) => ({
        label: item.title.split(/\s+/)[0] || item.expense_date.slice(5),
        fullLabel: `${item.title} (${item.expense_date.slice(5)})`,
        amount: item.amount,
      }));
    } else {
      const byDay = new Map();
      chrono.forEach((item) => {
        const dayKey = item.expense_date || 'Other';
        const prev = byDay.get(dayKey) || { amount: 0, count: 0 };
        byDay.set(dayKey, { amount: round2(prev.amount + item.amount), count: prev.count + 1 });
      });
      buckets = Array.from(byDay.entries()).slice(-8).map(([dayKey, info]) => ({
        label: dayKey.slice(5),
        fullLabel: `${dayKey} (${info.count} txns)`,
        amount: info.amount,
      }));
    }
  }

  const rawBars = buckets.map((b) => b.amount);
  let running = 0;
  const rawCum = rawBars.map((val) => {
    running = round2(running + val);
    return running;
  });

  const totalAmount = running;
  let peakAmount = 0;
  let peakLabel = '';
  buckets.forEach((b) => {
    if (b.amount > peakAmount) {
      peakAmount = b.amount;
      peakLabel = b.fullLabel;
    }
  });

  const budgetNum = Number(budget || 0);
  const barCeiling = rawBars.length === 1 && budgetNum > 0
    ? Math.max(peakAmount / 0.9, budgetNum * 0.45)
    : Math.max(peakAmount / 0.9, 1);

  const cumCeiling = budgetNum > 0 && totalAmount >= budgetNum * 0.15
    ? Math.max(totalAmount, budgetNum) / 0.94
    : Math.max(totalAmount, 1) / 0.92;

  const CB = rawBars.map((val) => clamp((val / barCeiling) * 100, 5, 96));
  const CL = rawCum.map((val) => clamp((val / cumCeiling) * 100, 6, 97));

  return {
    CB,
    CL,
    labels: buckets.map((b) => b.label),
    fullLabels: buckets.map((b) => b.fullLabel),
    rawBars,
    rawCum,
    barCeiling,
    cumCeiling,
    peakAmount,
    peakLabel,
    totalAmount,
  };
}

export default function ComboExpenseChart({ expenses, budget, animationTick = 0, theme = 'dark' }) {
  const [mode, setMode] = useState('category');
  const [activeIndex, setActiveIndex] = useState(-1);
  const [pointerPos, setPointerPos] = useState({ x: 16, y: 16 });
  const [replayCount, setReplayCount] = useState(0);

  const stageRef = useRef(null);
  const canvasRef = useRef(null);
  const rafRef = useRef(null);
  const uRef = useRef(COMBO_DURATION);
  const activeIndexRef = useRef(-1);
  const themeRef = useRef(theme);
  themeRef.current = theme;

  const series = useMemo(
    () => buildComboSeries(expenses, mode, budget),
    [expenses, mode, budget],
  );
  const seriesRef = useRef(series);
  seriesRef.current = series;

  useEffect(() => {
    activeIndexRef.current = activeIndex;
  }, [activeIndex]);

  useEffect(() => {
    if (activeIndex >= series.CB.length) setActiveIndex(-1);
  }, [activeIndex, series.CB.length]);

  const paintFrame = useCallback((uValue) => {
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    if (!canvas || !stage) return;
    const ctx = typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
    if (!ctx) return;

    const w = Math.max(260, Math.round(stage.clientWidth || 640));
    const h = Math.max(200, Math.round(stage.clientHeight || 296));
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const targetW = Math.round(w * dpr);
    const targetH = Math.round(h * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const cur = seriesRef.current;
    combo(ctx, w, h, uValue, cur.CB, cur.CL, {
      labels: cur.labels,
      barCeiling: cur.barCeiling,
      cumCeiling: cur.cumCeiling,
      activeIndex: activeIndexRef.current,
      light: themeRef.current === 'light',
    });
  }, []);

  const runAnimation = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    const reduced = typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced || !seriesRef.current.CB.length) {
      uRef.current = COMBO_DURATION;
      paintFrame(COMBO_DURATION);
      return;
    }
    uRef.current = 0;
    const startTs = performance.now();
    const step = (now) => {
      const elapsed = Math.min(COMBO_DURATION, Math.max(0, (now - startTs) / 1000));
      uRef.current = elapsed;
      paintFrame(elapsed);
      if (elapsed < COMBO_DURATION) {
        rafRef.current = window.requestAnimationFrame(step);
      } else {
        rafRef.current = null;
        uRef.current = COMBO_DURATION;
      }
    };
    rafRef.current = window.requestAnimationFrame(step);
  }, [paintFrame]);

  useEffect(() => {
    runAnimation();
    return () => {
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
    };
  }, [series, animationTick, replayCount, runAnimation]);

  useEffect(() => {
    paintFrame(uRef.current);
  }, [activeIndex, theme, paintFrame]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return undefined;
    const onResize = () => paintFrame(uRef.current);
    let ro = null;
    if (typeof window.ResizeObserver === 'function') {
      ro = new window.ResizeObserver(onResize);
      ro.observe(stage);
    }
    window.addEventListener('resize', onResize, { passive: true });
    return () => {
      if (ro) ro.disconnect();
      window.removeEventListener('resize', onResize);
    };
  }, [paintFrame]);

  const handlePointer = (event) => {
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    if (!canvas || !stage || !series.CB.length) return;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width) return;
    const px = event.clientX - rect.left;
    const py = event.clientY - rect.top;
    const isNarrow = rect.width < 480;
    const x0 = isNarrow ? 46 : 60;
    const x1 = rect.width - (isNarrow ? 46 : 60);
    const slot = (x1 - x0) / series.CB.length;
    if (px < x0 || px > x1 || slot <= 0) {
      setActiveIndex(-1);
      return;
    }
    const idx = clamp(Math.floor((px - x0) / slot), 0, series.CB.length - 1);
    setActiveIndex(idx);
    setPointerPos({
      x: clamp(px + 12, 10, Math.max(10, (stage.clientWidth || 500) - 210)),
      y: clamp(py - 54, 10, 190),
    });
  };

  const activeTooltip = useMemo(() => {
    if (activeIndex < 0 || activeIndex >= series.CB.length) return null;
    const pct = series.totalAmount > 0 ? (series.rawBars[activeIndex] / series.totalAmount) * 100 : 0;
    return {
      label: series.fullLabels[activeIndex],
      pct: pct.toFixed(1),
      bar: inrFormatter.format(series.rawBars[activeIndex]),
      cum: inrFormatter.format(series.rawCum[activeIndex]),
    };
  }, [activeIndex, series]);

  const readoutText = useMemo(() => {
    if (!series.CB.length) return 'AWAITING TRANSACTIONS';
    if (activeTooltip) {
      return `${activeTooltip.label.toUpperCase()} · ${activeTooltip.bar} (${activeTooltip.pct}%) | CUM ${activeTooltip.cum}`;
    }
    return `PEAK ${shortenLabel(series.peakLabel, 18).toUpperCase()} · ${inrFormatter.format(series.peakAmount)}  |  HOVER OR TAP BARS`;
  }, [series, activeTooltip]);

  return (
    <article id="spend-velocity" className="glass-card combo-panel" aria-labelledby="combo-chart-title">
      <header className="panel-head">
        <div>
          <p className="card-kicker">
            <span className="live-dot-mint" aria-hidden="true" />
            COMBO TELEMETRY // CANVAS 2D
          </p>
          <h3 id="combo-chart-title" className="card-heading">Expense Bars &amp; Cumulative Spline</h3>
        </div>
        <div className="panel-controls">
          <div className="segmented-tabs" role="tablist" aria-label="Combo chart grouping">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'category'}
              className={`seg-btn ${mode === 'category' ? 'is-active' : ''}`}
              onClick={() => {
                setMode('category');
                setActiveIndex(-1);
                setReplayCount((c) => c + 1);
              }}
            >
              By Category
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'recent'}
              className={`seg-btn ${mode === 'recent' ? 'is-active' : ''}`}
              onClick={() => {
                setMode('recent');
                setActiveIndex(-1);
                setReplayCount((c) => c + 1);
              }}
            >
              Recent Flow
            </button>
          </div>
          <button
            type="button"
            className="btn-icon-mono"
            title="Replay bar and spline animation"
            onClick={() => setReplayCount((c) => c + 1)}
          >
            ↻ Replay
          </button>
        </div>
      </header>

      <div className="combo-legend-bar">
        <div className="legend-items">
          <span className="legend-chip"><span className="swatch-violet" aria-hidden="true" />Expense Bars (₹)</span>
          <span className="legend-chip"><span className="swatch-mint" aria-hidden="true" />Cumulative Spline</span>
        </div>
        <p className="combo-readout mono-num" aria-live="polite">{readoutText}</p>
      </div>

      <div ref={stageRef} className="combo-canvas-stage">
        <canvas
          ref={canvasRef}
          className="combo-canvas"
          role="img"
          aria-label="Interactive Canvas 2D bar and cumulative spending spline chart"
          onPointerMove={handlePointer}
          onPointerDown={handlePointer}
          onPointerLeave={() => setActiveIndex(-1)}
        />
        {activeTooltip ? (
          <div className="canvas-tooltip mono-num" style={{ left: pointerPos.x, top: pointerPos.y }}>
            <div style={{ fontWeight: 600 }}>{activeTooltip.label} · {activeTooltip.pct}%</div>
            <div style={{ color: '#10B981' }}>Bar: {activeTooltip.bar} · Cum: {activeTooltip.cum}</div>
          </div>
        ) : null}
        {!series.CB.length ? (
          <div className="canvas-empty-overlay">
            <span className="card-kicker">AWAITING ENTRIES</span>
            <strong>Record an expense to render spend velocity</strong>
          </div>
        ) : null}
      </div>

      <footer className="combo-stats-footer">
        <div className="mini-stat">
          <span className="mini-stat-label">PEAK BAR</span>
          <strong className="mini-stat-value mono-num">{formatCompactINR(series.peakAmount)}</strong>
        </div>
        <div className="mini-stat">
          <span className="mini-stat-label">CUMULATIVE</span>
          <strong className="mini-stat-value mono-num stat-accent-mint">{formatCompactINR(series.totalAmount)}</strong>
        </div>
        <div className="mini-stat">
          <span className="mini-stat-label">ACTIVE SLOTS</span>
          <strong className="mini-stat-value mono-num">{String(series.CB.length).padStart(2, '0')}</strong>
        </div>
      </footer>
    </article>
  );
}
