import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

const COMBO_DURATION = 2.5;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, x) => a + (b - a) * x;
const P = (t, a, b) => clamp((t - a) / (b - a));
const easeOut = (x) => 1 - Math.pow(1 - x, 3);
const easeOutBack = (x) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
};

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function round2(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

function formatCompactCurrency(amount) {
  const numeric = Number(amount);
  if (!Number.isFinite(numeric)) return currencyFormatter.format(0);
  const sign = numeric < 0 ? '-' : '';
  const abs = Math.abs(numeric);
  if (abs >= 10000000) return `${sign}₹${(abs / 10000000).toFixed(2)}Cr`;
  if (abs >= 1000000) return `${sign}₹${(abs / 100000).toFixed(2)}L`;
  return currencyFormatter.format(numeric);
}

function formatAxisRupee(value) {
  const num = Number(value || 0);
  if (!Number.isFinite(num) || num <= 0) return '₹0';
  if (num >= 10000000) return `₹${(num / 10000000).toFixed(1)}Cr`;
  if (num >= 100000) return `₹${(num / 100000).toFixed(1)}L`;
  if (num >= 1000) return `₹${(num / 1000).toFixed(num >= 10000 ? 0 : 1)}k`;
  return `₹${Math.round(num)}`;
}

function shortenSlotLabel(text, maxLen = 8) {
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

function seg(k, x0, y0, x1, y1, col, lw = 2.5) {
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

// CB = bar % heights from expenses, CL = cumulative/trend % heights
function combo(k, w, h, u, CB, CL, meta = {}) {
  k.clearRect(0, 0, w, h);
  const light = Boolean(meta.light);
  const gridCol = light ? 'rgba(13, 12, 17, 0.12)' : 'rgba(236, 228, 253, 0.12)';
  const axisCol = light ? 'rgba(13, 12, 17, 0.28)' : 'rgba(236, 228, 253, 0.25)';
  const mintCol = light ? '#0bb874' : '#14f195';
  const mintGlow = light ? 'rgba(11, 184, 116, 0.22)' : 'rgba(20, 241, 149, 0.2)';
  const mintHover = light ? 'rgba(11, 184, 116, 0.26)' : 'rgba(20, 241, 149, 0.24)';
  const barFill = light ? 'rgba(124, 42, 232, 0.62)' : 'rgba(153, 69, 255, 0.55)';
  const barHover = light ? 'rgba(124, 42, 232, 0.86)' : 'rgba(153, 69, 255, 0.78)';
  const barStroke = light ? 'rgba(124, 42, 232, 0.75)' : 'rgba(171, 102, 255, 0.52)';
  const barHoverStroke = light ? '#0d0c11' : 'rgba(223, 205, 245, 0.82)';
  const dotCore = light ? '#ffffff' : '#0d0c11';
  const labelMuted = light ? 'rgba(75, 72, 89, 0.86)' : 'rgba(171, 171, 186, 0.78)';
  const labelActive = light ? '#0d0c11' : '#ffffff';
  const colHighlight = light ? 'rgba(124, 42, 232, 0.06)' : 'rgba(236, 228, 253, 0.045)';

  const isNarrow = w < 520;
  const floor = h - 32;
  const top = 22;
  const sc = (floor - top) / 100;
  const x0 = isNarrow ? 48 : 64;
  const x1 = w - (isNarrow ? 48 : 64);

  for (let i = 1; i <= 3; i += 1) {
    const y = lerp(floor, top, i / 3.4);
    seg(k, x0 + 4, y, x1 - 4, y, gridCol, 1.5);
  }

  seg(k, x0, top, x0, floor, axisCol, 2);
  seg(k, x1, top, x1, floor, mintCol, 2);
  seg(k, x0, floor, x1, floor, axisCol, 2);

  const fontSize = isNarrow ? 9 : 10;
  const barCeiling = Number(meta.barCeiling || 0);
  const cumCeiling = Number(meta.cumCeiling || 0);

  for (let i = 0; i <= 4; i += 1) {
    const y = lerp(floor, top, i / 4);
    seg(k, x0 - 7, y, x0, y, axisCol, 2);
    seg(k, x1, y, x1 + 7, y, mintCol, 2);

    if (i === 0 || i === 2 || i === 4) {
      const frac = i / 4;
      k.font = `500 ${fontSize}px "IBM Plex Mono", monospace`;
      k.textBaseline = 'middle';
      if (barCeiling > 0) {
        k.fillStyle = labelMuted;
        k.textAlign = 'right';
        k.fillText(formatAxisRupee(barCeiling * frac), x0 - 11, y);
      }
      if (cumCeiling > 0) {
        k.fillStyle = light ? '#089e62' : 'rgba(20, 241, 149, 0.82)';
        k.textAlign = 'left';
        k.fillText(formatAxisRupee(cumCeiling * frac), x1 + 11, y);
      }
    }
  }

  if (!CB.length) return;

  const slot = (x1 - x0) / CB.length;
  const bw = Math.min(36, Math.max(10, slot * 0.55));
  const activeIndex = Number.isInteger(meta.activeIndex) ? meta.activeIndex : -1;
  const barStep = CB.length > 1 ? Math.min(0.1, 0.68 / (CB.length - 1)) : 0;
  const dotStep = CL.length > 1 ? Math.min(0.14, 0.85 / (CL.length - 1)) : 0;

  if (activeIndex >= 0 && activeIndex < CB.length) {
    const colX = x0 + slot * activeIndex;
    k.fillStyle = colHighlight;
    k.fillRect(colX + 2, top, Math.max(0, slot - 4), floor - top);
  }

  CB.forEach((v, i) => {
    const t0 = 0.2 + i * barStep;
    const p = easeOut(P(u, t0, t0 + 0.36));
    if (p <= 0) return;
    const hh = Math.max(2, v * sc * p);
    const bx = x0 + slot * (i + 0.5) - bw / 2;
    const isHovered = i === activeIndex;
    rr(k, bx, floor - hh, bw, hh, 4);
    k.fillStyle = isHovered ? barHover : barFill;
    k.fill();
    k.strokeStyle = isHovered ? barHoverStroke : barStroke;
    k.lineWidth = 1;
    k.stroke();
  });

  const pts = CL.map((v, i) => [x0 + slot * (i + 0.5), floor - v * sc]);
  if (pts.length > 1) {
    const pl = P(u, 0.9, 1.7) * (pts.length - 1);
    if (pl > 0) {
      const drawTrendPath = () => {
        k.beginPath();
        k.moveTo(pts[0][0], pts[0][1]);
        const n = Math.floor(pl);
        for (let i = 1; i <= n; i += 1) {
          k.lineTo(pts[i][0], pts[i][1]);
        }
        if (n < pts.length - 1) {
          const f = pl - n;
          k.lineTo(lerp(pts[n][0], pts[n + 1][0], f), lerp(pts[n][1], pts[n + 1][1], f));
        }
        k.stroke();
      };

      k.lineJoin = 'round';
      k.lineCap = 'round';
      k.strokeStyle = mintGlow;
      k.lineWidth = 7;
      drawTrendPath();

      k.strokeStyle = mintCol;
      k.lineWidth = 3;
      drawTrendPath();
    }
  }

  pts.forEach(([x, y], i) => {
    const s = easeOutBack(P(u, 0.85 + i * dotStep, 1.05 + i * dotStep));
    if (s > 0) {
      const isHovered = i === activeIndex;
      if (isHovered) {
        dot(k, x, y, 10.5 * s, mintHover);
      }
      dot(k, x, y, (isHovered ? 7.2 : 6) * s, mintCol);
      dot(k, x, y, (isHovered ? 3 : 2.5) * s, dotCore);
    }
  });

  const labels = Array.isArray(meta.labels) ? meta.labels : [];
  const maxChars = slot < 44 ? 4 : (slot < 64 ? 6 : 9);
  k.font = `500 ${fontSize}px "IBM Plex Mono", monospace`;
  k.textAlign = 'center';
  k.textBaseline = 'top';
  labels.forEach((label, i) => {
    const cx = x0 + slot * (i + 0.5);
    k.fillStyle = i === activeIndex ? labelActive : labelMuted;
    k.fillText(shortenSlotLabel(label, maxChars), cx, floor + 11);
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
      CB: [],
      CL: [],
      labels: [],
      fullLabels: [],
      rawBars: [],
      rawCum: [],
      barCeiling: 0,
      cumCeiling: 0,
      peakAmount: 0,
      peakLabel: '',
      totalAmount: 0,
    };
  }

  let buckets = [];
  if (mode === 'category') {
    const map = new Map();
    valid.forEach((item) => {
      map.set(item.category, round2((map.get(item.category) || 0) + item.amount));
    });
    const sorted = Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
    if (sorted.length > 8) {
      const head = sorted.slice(0, 7);
      const rest = round2(sorted.slice(7).reduce((sum, [, val]) => sum + val, 0));
      head.push(['Other+', rest]);
      buckets = head.map(([label, amount]) => ({ label, fullLabel: label, amount }));
    } else {
      buckets = sorted.map(([label, amount]) => ({ label, fullLabel: label, amount }));
    }
  } else {
    const chronological = [...valid].sort(
      (a, b) => a.expense_date.localeCompare(b.expense_date) || a.id - b.id,
    );
    if (chronological.length <= 10) {
      buckets = chronological.map((item) => ({
        label: item.title.split(/\s+/)[0] || item.expense_date.slice(5),
        fullLabel: `${item.title} (${item.expense_date.slice(5)})`,
        amount: item.amount,
      }));
    } else {
      const byDay = new Map();
      chronological.forEach((item) => {
        const dayKey = item.expense_date || 'Unknown';
        const prev = byDay.get(dayKey) || { amount: 0, count: 0 };
        byDay.set(dayKey, { amount: round2(prev.amount + item.amount), count: prev.count + 1 });
      });
      buckets = Array.from(byDay.entries())
        .slice(-10)
        .map(([dayKey, info]) => ({
          label: dayKey.slice(5),
          fullLabel: `${dayKey} (${info.count} ${info.count === 1 ? 'entry' : 'entries'})`,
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
    ? Math.max(peakAmount / 0.92, budgetNum * 0.45)
    : Math.max(peakAmount / 0.92, 1);

  const cumCeiling = budgetNum > 0 && totalAmount >= budgetNum * 0.12
    ? Math.max(totalAmount, budgetNum) / 0.95
    : Math.max(totalAmount, 1) / 0.94;

  const CB = rawBars.map((val) => clamp((val / barCeiling) * 100, 4, 96));
  const CL = rawCum.map((val) => clamp((val / cumCeiling) * 100, 4, 98));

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
  const [mode, setMode] = useState('recent');
  const [activeIndex, setActiveIndex] = useState(-1);
  const [replayCount, setReplayCount] = useState(0);

  const panelRef = useRef(null);
  const stageRef = useRef(null);
  const canvasRef = useRef(null);
  const rafRef = useRef(null);
  const uRef = useRef(COMBO_DURATION);
  const enteredViewRef = useRef(false);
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
    if (activeIndex >= series.CB.length) {
      setActiveIndex(-1);
    }
  }, [activeIndex, series.CB.length]);

  const paintFrame = useCallback((uValue) => {
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    if (!canvas || !stage) return;
    const ctx = typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
    if (!ctx) return;

    const w = Math.max(260, Math.round((stage.clientWidth || 760) - 28));
    const h = Math.max(190, Math.round((stage.clientHeight || 296) - 20));
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const targetW = Math.round(w * dpr);
    const targetH = Math.round(h * dpr);

    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    if (typeof ctx.setTransform === 'function') {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    const currentSeries = seriesRef.current;
    combo(ctx, w, h, uValue, currentSeries.CB, currentSeries.CL, {
      labels: currentSeries.labels,
      barCeiling: currentSeries.barCeiling,
      cumCeiling: currentSeries.cumCeiling,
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
    if (!series.CB.length) {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      uRef.current = COMBO_DURATION;
      paintFrame(COMBO_DURATION);
      return;
    }

    if (enteredViewRef.current || animationTick > 0 || replayCount > 0) {
      enteredViewRef.current = true;
      runAnimation();
    } else {
      uRef.current = 0;
      paintFrame(0);
    }
  }, [series, animationTick, replayCount, paintFrame, runAnimation]);

  useEffect(() => {
    paintFrame(uRef.current);
  }, [activeIndex, theme, paintFrame]);

  useEffect(() => {
    const panel = panelRef.current;
    const stage = stageRef.current;
    if (!panel || !stage) return undefined;

    const triggerEnter = () => {
      if (enteredViewRef.current) return;
      enteredViewRef.current = true;
      if (seriesRef.current.CB.length) {
        runAnimation();
      }
    };

    const onScrollCheck = () => {
      if (enteredViewRef.current) {
        window.removeEventListener('scroll', onScrollCheck);
        return;
      }
      const rect = panel.getBoundingClientRect();
      if (rect.top <= (window.innerHeight || 900) + 40 || rect.bottom <= 0) {
        triggerEnter();
        window.removeEventListener('scroll', onScrollCheck);
      }
    };

    let io = null;
    if ('IntersectionObserver' in window) {
      io = new window.IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              triggerEnter();
              io.disconnect();
              window.removeEventListener('scroll', onScrollCheck);
            }
          });
        },
        { threshold: 0.12, rootMargin: '0px 0px -20px 0px' },
      );
      io.observe(panel);
      window.addEventListener('scroll', onScrollCheck, { passive: true });
    } else {
      triggerEnter();
    }

    const fallbackTimer = window.setTimeout(onScrollCheck, 800);
    const onResize = () => paintFrame(uRef.current);
    let ro = null;
    if (typeof window.ResizeObserver === 'function') {
      ro = new window.ResizeObserver(onResize);
      ro.observe(stage);
    }
    window.addEventListener('resize', onResize, { passive: true });
    window.addEventListener('orientationchange', onResize, { passive: true });

    return () => {
      window.clearTimeout(fallbackTimer);
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
      if (io) io.disconnect();
      if (ro) ro.disconnect();
      window.removeEventListener('scroll', onScrollCheck);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    };
  }, [paintFrame, runAnimation]);

  const handlePointer = (event) => {
    const canvas = canvasRef.current;
    if (!canvas || !series.CB.length) return;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width) return;
    const px = event.clientX - rect.left;
    const isNarrow = rect.width < 520;
    const x0 = isNarrow ? 48 : 64;
    const x1 = rect.width - (isNarrow ? 48 : 64);
    const slot = (x1 - x0) / series.CB.length;
    if (px < x0 || px > x1 || slot <= 0) {
      setActiveIndex(-1);
      return;
    }
    setActiveIndex(clamp(Math.floor((px - x0) / slot), 0, series.CB.length - 1));
  };

  const readoutText = useMemo(() => {
    if (!series.CB.length) return 'AWAITING TRANSACTIONS';
    if (activeIndex >= 0 && activeIndex < series.CB.length) {
      const pct = series.totalAmount > 0 ? (series.rawCum[activeIndex] / series.totalAmount) * 100 : 0;
      return `${series.fullLabels[activeIndex].toUpperCase()} · ${currencyFormatter.format(series.rawBars[activeIndex])}  |  CUMULATIVE ${currencyFormatter.format(series.rawCum[activeIndex])} (${pct.toFixed(0)}%)`;
    }
    return `PEAK ${shortenSlotLabel(series.peakLabel, 20).toUpperCase()} · ${currencyFormatter.format(series.peakAmount)}  |  HOVER OR TAP BARS`;
  }, [series, activeIndex]);

  return (
    <div
      ref={panelRef}
      id="spend-velocity"
      className="combo-telemetry-panel"
      data-reveal=""
      aria-labelledby="combo-chart-title"
    >
      <div className="combo-panel-head">
        <div className="combo-head-copy">
          <p className="mono-kicker combo-kicker">
            <span className="scan-dot" aria-hidden="true" />
            TELEMETRY // LIVE SPEND VELOCITY
          </p>
          <h3 id="combo-chart-title" className="combo-title">Expense bars &amp; cumulative trend</h3>
        </div>

        <div className="combo-head-controls">
          <div className="combo-mode-group" role="tablist" aria-label="Combo chart grouping">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'recent'}
              className={`combo-mode-btn ${mode === 'recent' ? 'active' : ''}`}
              onClick={() => {
                setMode('recent');
                setActiveIndex(-1);
                setReplayCount((c) => c + 1);
              }}
            >
              RECENT FLOW
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'category'}
              className={`combo-mode-btn ${mode === 'category' ? 'active' : ''}`}
              onClick={() => {
                setMode('category');
                setActiveIndex(-1);
                setReplayCount((c) => c + 1);
              }}
            >
              BY CATEGORY
            </button>
          </div>
          <button
            type="button"
            className="btn-ghost-mono combo-replay-btn"
            title="Replay 2.5s combo chart animation"
            onClick={() => setReplayCount((c) => c + 1)}
          >
            ↻ REPLAY
          </button>
        </div>
      </div>

      <div className="combo-legend-strip">
        <div className="combo-legend-items">
          <span className="combo-legend-item">
            <span className="combo-swatch combo-swatch-bar" aria-hidden="true" />
            <span>EXPENSE BARS (₹)</span>
          </span>
          <span className="combo-legend-item">
            <span className="combo-swatch combo-swatch-line" aria-hidden="true" />
            <span>CUMULATIVE TREND</span>
          </span>
        </div>
        <p className="combo-readout" aria-live="polite">{readoutText}</p>
      </div>

      <div ref={stageRef} className="combo-canvas-stage">
        <canvas
          ref={canvasRef}
          className="combo-canvas"
          role="img"
          aria-label="Animated bar and cumulative spending trend chart reflecting active expenses"
          onPointerMove={handlePointer}
          onPointerDown={handlePointer}
          onPointerLeave={() => setActiveIndex(-1)}
        />
        {!series.CB.length ? (
          <div className="combo-empty-overlay">
            <p className="mono-kicker">NO DATA IN VIEW</p>
            <strong>Record an expense to ignite live bars &amp; trend</strong>
            <span>Adding, editing, or deleting entries above automatically replays the spend velocity graph.</span>
          </div>
        ) : null}
      </div>

      <div className="combo-footer-bar">
        <div className="combo-stat">
          <span className="combo-stat-label">PEAK BAR</span>
          <strong className="combo-stat-value">{formatCompactCurrency(series.peakAmount)}</strong>
        </div>
        <div className="combo-stat">
          <span className="combo-stat-label">CUMULATIVE SPEND</span>
          <strong className="combo-stat-value combo-stat-mint">{formatCompactCurrency(series.totalAmount)}</strong>
        </div>
        <div className="combo-stat">
          <span className="combo-stat-label">ACTIVE SLOTS</span>
          <strong className="combo-stat-value">{String(series.CB.length).padStart(2, '0')}</strong>
        </div>
      </div>
    </div>
  );
}
