import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArcElement,
  CategoryScale,
  Chart as ChartJS,
  Filler,
  Legend,
  LineElement,
  LinearScale,
  PointElement,
  Tooltip,
} from 'chart.js';
import { Doughnut, Line } from 'react-chartjs-2';
import { API_BASE_URL, api } from './api';
import ComboExpenseChart from './ComboExpenseChart';
import BehavioralFrequencyPanel from './BehavioralFrequencyPanel';
import HorizontalTickerMarquee from './HorizontalTickerMarquee';
import KineticIntroOverlay from './KineticIntroOverlay';
import ThemeToggleSwitch from './ThemeToggleSwitch';
import HeroScrambleTitle from './HeroScrambleTitle';

ChartJS.register(
  ArcElement,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Filler,
  Tooltip,
  Legend,
);

const MAX_AMOUNT = 100000000;
const DEFAULT_CATEGORIES = [
  'Housing',
  'Food & drink',
  'Transport',
  'Utilities',
  'Shopping',
  'Health',
  'Other',
];

const CATEGORY_COLORS = {
  Housing: '#9945ff',
  'Food & drink': '#14f195',
  Food: '#14f195',
  Bills: '#f59e0b',
  Travel: '#38bdf8',
  Tech: '#9945ff',
  Transport: '#dfcdf5',
  Utilities: '#55e9ab',
  Shopping: '#ab66ff',
  Health: '#f48252',
  Other: '#8c8c8c',
};

const AUTO_PLAN_DEFAULT_BUDGET = 10000;
const AUTO_PLAN_STORAGE_KEY = 'spendbook_luminous_vault_v1';

const FRESH_MERCHANT_POOLS = {
  Food: [
    'Swiggy Lunch Order',
    'Fresh Groceries & Veggies',
    'Specialty Coffee & Snacks',
    'Weekend Dinner Out',
    'Bakery & Milk Delivery',
    'Street Food & Chai',
  ],
  Bills: [
    'Fiber Broadband Wi-Fi',
    'Electricity Bill Split',
    'Mobile Prepaid Recharge',
    'Cloud Storage & OTT',
    'Water & Gas Cylinder',
  ],
  Travel: [
    'Metro & Local Transit Pass',
    'Petrol / Fuel Refill',
    'Uber / Rapido Commute',
    'Intercity Train Ticket',
    'Cab Airport Drop',
  ],
  Tech: [
    'Domain & Hosting Renewal',
    'GitHub / AI Tool Subscription',
    'USB-C Hub & Cable',
    'E-Book & Course Pass',
    'Mechanical Keycaps',
  ],
  Other: [
    'Pharmacy & Wellness',
    'Gym Monthly Pass',
    'Movie Tickets',
    'Gift & Stationery',
  ],
};

const CATEGORY_BASE_WEIGHTS = {
  Bills: 0.34,
  Food: 0.28,
  Travel: 0.17,
  Tech: 0.13,
  Other: 0.08,
};

const DYNAMIC_REGIME_RATIOS = [0.56, 0.78, 0.93, 1.12, 0.64, 0.86];

function isExampleExpenseRecord(item) {
  if (!item || typeof item !== 'object') return false;
  const title = String(item.title || '');
  const notes = String(item.notes || '');
  return Boolean(
    item.isExample
    || title.includes('[Auto]')
    || title.includes('[Example]')
    || notes.includes('[Auto]')
    || notes.includes('[Example]'),
  );
}

function formatWholeOrDecimalINR(amount) {
  const n = Number(amount);
  if (!Number.isFinite(n)) return '₹0';
  const isWhole = Math.abs(n - Math.round(n)) < 0.005;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: isWhole ? 0 : 2,
    maximumFractionDigits: isWhole ? 0 : 2,
  }).format(n);
}

function formatLiveTimestampIN(dateObj) {
  try {
    const dayMonth = dateObj.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
    const timeStr = dateObj
      .toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })
      .toUpperCase();
    return `${dayMonth}, ${timeStr}`;
  } catch (_err) {
    return todayDate();
  }
}

function shuffleList(list) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function roundToCleanStep(val, step) {
  return Math.max(step, Math.round(val / step) * step);
}

function buildFreshSpendPlanReact(ym, totalBudget, targetSpend, lockedRatio, plannerState) {
  const [y, m] = String(ym || todayMonth()).split('-').map(Number);
  const maxDay = (y && m) ? new Date(y, m, 0).getDate() : 28;
  const now = new Date();
  const baseDay = ym === todayMonth() ? now.getDate() : maxDay;
  const isoDate = `${ym}-${String(Math.max(1, Math.min(maxDay, baseDay))).padStart(2, '0')}`;
  const step = totalBudget >= 5000 ? 50 : 10;

  let effectiveTarget;
  if (lockedRatio) {
    effectiveTarget = roundToCleanStep(targetSpend, step);
  } else if (plannerState.targetTouched && targetSpend > 0) {
    effectiveTarget = roundToCleanStep(targetSpend * (0.85 + Math.random() * 0.30), step);
  } else {
    const baseRatio = DYNAMIC_REGIME_RATIOS[plannerState.clickCount % DYNAMIC_REGIME_RATIOS.length];
    effectiveTarget = roundToCleanStep(totalBudget * baseRatio * (0.88 + Math.random() * 0.24), step);
  }

  const allCats = ['Bills', 'Food', 'Travel', 'Tech', 'Other'];
  const itemCount = plannerState.clickCount % 2 === 0 ? 4 : 5;

  let chosen = [];
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const pickedCats = shuffleList(allCats).slice(0, itemCount);
    const next = pickedCats.map((cat) => {
      const pool = FRESH_MERCHANT_POOLS[cat] || ['Everyday Spend'];
      const freshPool = pool.filter((name) => !plannerState.lastMerchants.has(name));
      const candidates = freshPool.length > 0 ? freshPool : pool;
      const merchant = candidates[Math.floor(Math.random() * candidates.length)];
      const baseW = CATEGORY_BASE_WEIGHTS[cat] || 0.2;
      return { cat, merchant, weight: baseW * (0.85 + Math.random() * 0.30) };
    });
    const sig = next.map((e) => `${e.cat}:${e.merchant}`).sort().join('|');
    chosen = next;
    if (sig !== plannerState.lastSignature) {
      plannerState.lastSignature = sig;
      break;
    }
  }

  plannerState.lastMerchants = new Set(chosen.map((e) => e.merchant));
  if (!lockedRatio && plannerState.clickCount % 3 === 2 && chosen.length > 1) {
    chosen[chosen.length - 1].weight *= 1.85;
  }

  const totalW = chosen.reduce((s, e) => s + e.weight, 0) || 1;
  let allocated = 0;
  const amounts = chosen.map((entry, idx) => {
    if (idx === chosen.length - 1) {
      return roundToCleanStep(Math.max(step, effectiveTarget - allocated), step);
    }
    const amt = roundToCleanStep((entry.weight / totalW) * effectiveTarget, step);
    allocated += amt;
    return amt;
  });

  const actualSum = amounts.reduce((s, v) => s + v, 0);
  const utilPct = totalBudget > 0 ? Math.round((actualSum / totalBudget) * 100) : 0;

  let minuteCursor = Math.floor(Math.random() * 3);
  const items = chosen.map((entry, idx) => {
    if (idx > 0) minuteCursor += 5 + Math.floor(Math.random() * 14);
    const liveStamp = formatLiveTimestampIN(new Date(now.getTime() - minuteCursor * 60 * 1000));
    return {
      title: `${entry.merchant} [Auto]`,
      category: entry.cat,
      amount: amounts[idx],
      expense_date: isoDate,
      timestamp_label: liveStamp,
      notes: `[Auto] ${liveStamp} · ${utilPct}% runway batch`,
      isExample: true,
    };
  });

  plannerState.clickCount += 1;
  return { items, actualSum };
}

const PALETTE = ['#14f195', '#9945ff', '#dfcdf5', '#55e9ab', '#ab66ff', '#f48252', '#ff754a'];

const formatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function todayDate() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function todayMonth() {
  return todayDate().slice(0, 7);
}

function hasMoreThanTwoDecimals(rawValue) {
  const str = String(rawValue ?? '').trim();
  const dot = str.indexOf('.');
  if (dot === -1) return false;
  return str.slice(dot + 1).replace(/0+$/, '').length > 2;
}

function formatCompactCurrency(amount) {
  const numeric = Number(amount);
  if (!Number.isFinite(numeric)) return formatter.format(0);
  const sign = numeric < 0 ? '-' : '';
  const abs = Math.abs(numeric);
  if (abs >= 10000000) return `${sign}₹${(abs / 10000000).toFixed(2)}Cr`;
  if (abs >= 1000000) return `${sign}₹${(abs / 100000).toFixed(2)}L`;
  return formatter.format(numeric);
}

function categoryColor(name, idx = 0) {
  if (CATEGORY_COLORS[name]) return CATEGORY_COLORS[name];
  return PALETTE[idx % PALETTE.length];
}

function daysRemainingInMonth(ym) {
  const [y, m] = String(ym || todayMonth()).split('-').map(Number);
  if (!y || !m) return 1;
  const totalDays = new Date(y, m, 0).getDate();
  if (ym === todayMonth()) {
    return Math.max(1, totalDays - new Date().getDate() + 1);
  }
  return totalDays;
}

function csvSafeCell(value) {
  const raw = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

const emptyExpenseForm = {
  id: '',
  title: '',
  category: 'Food & drink',
  amount: '',
  expense_date: todayDate(),
  notes: '',
};

const CONTOUR_OFFSETS = [
  { x: -55, y: -33, stroke: 'rgba(153, 69, 255, 0.12)', width: 1.2 },
  { x: -45, y: -27, stroke: 'rgba(255, 255, 255, 0.08)', width: 1 },
  { x: -35, y: -21, stroke: 'rgba(255, 255, 255, 0.08)', width: 1 },
  { x: -25, y: -15, stroke: 'rgba(20, 241, 149, 0.10)', width: 1.1 },
  { x: -15, y: -9, stroke: 'rgba(255, 255, 255, 0.08)', width: 1 },
  { x: -5, y: -3, stroke: 'rgba(255, 255, 255, 0.09)', width: 1 },
  { x: 5, y: 3, stroke: 'rgba(153, 69, 255, 0.12)', width: 1.15 },
  { x: 15, y: 9, stroke: 'rgba(255, 255, 255, 0.08)', width: 1 },
  { x: 25, y: 15, stroke: 'rgba(255, 255, 255, 0.09)', width: 1 },
  { x: 35, y: 21, stroke: 'rgba(20, 241, 149, 0.12)', width: 1.15 },
  { x: 45, y: 27, stroke: 'rgba(255, 255, 255, 0.10)', width: 1 },
  { x: 55, y: 33, stroke: 'rgba(255, 255, 255, 0.12)', width: 1.2 },
];

const CORE_TEAM = [
  {
    index: '01 // CORE',
    initial: 'S',
    name: 'Suvadeep',
    badge: 'CORE BUILDER',
    bio: 'Co-creator of Spendbook, shaping how every rupee gets logged, filtered, and understood.',
    delay: 0,
    isCreator: false,
  },
  {
    index: '02 // CREATOR',
    initial: 'T',
    name: 'Tushar',
    role: 'Founder & Lead Architect',
    badge: 'PROJECT CREATOR',
    bio: 'Creator of Spendbook, architecting the precision paise engine, luminous interface, and real-time budget telemetry.',
    delay: 100,
    isCreator: true,
  },
  {
    index: '03 // CORE',
    initial: 'U',
    name: 'Utsab',
    badge: 'CORE BUILDER',
    bio: 'Co-creator of Spendbook, pushing every release toward sharper insight and smoother flow.',
    delay: 200,
    isCreator: false,
  },
];

const KINETIC_STREAKS = [
  { y: '12%', w: '34vw', dur: '7.5s', delay: '-1.2s', peak: 0.55, violet: false },
  { y: '24%', w: '46vw', dur: '10s', delay: '-6s', peak: 0.6, violet: true },
  { y: '39%', w: '28vw', dur: '6.4s', delay: '-3.4s', peak: 0.45, violet: false },
  { y: '55%', w: '40vw', dur: '8.8s', delay: '-0.6s', peak: 0.5, violet: true },
  { y: '68%', w: '52vw', dur: '11.5s', delay: '-8s', peak: 0.58, violet: false },
  { y: '83%', w: '30vw', dur: '7s', delay: '-4.6s', peak: 0.45, violet: true },
];

function BrandGlyph() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M4 16.5L7.6 13H20L16.4 16.5H4Z" fill="#14f195" />
      <path d="M4 11.75L7.6 8.25H20L16.4 11.75H4Z" fill="#ffffff" fillOpacity="0.92" />
      <path d="M4 7L7.6 3.5H20L16.4 7H4Z" fill="#9945ff" />
    </svg>
  );
}

function App() {
  const [activeMonth, setActiveMonth] = useState(todayMonth());
  const [summary, setSummary] = useState(null);
  const [expenses, setExpenses] = useState([]);
  const [budgetAmount, setBudgetAmount] = useState('0');
  const [expenseForm, setExpenseForm] = useState(emptyExpenseForm);
  const [activeCategory, setActiveCategory] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryChart, setCategoryChart] = useState({ labels: [], values: [] });
  const [historyChart, setHistoryChart] = useState({ labels: [], totals: [], budgets: [] });
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [budgetModalOpen, setBudgetModalOpen] = useState(false);
  const [comboTick, setComboTick] = useState(0);
  /* === THEME TOGGLE BUTTON START === */
  const [theme, setTheme] = useState(() => {
    try {
      const saved = window.localStorage.getItem('spendbook_theme_v1');
      return saved === 'light' ? 'light' : 'dark';
    } catch (_error) {
      return 'dark';
    }
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', theme === 'light' ? '#ffffff' : '#000000');
    }
    try {
      window.localStorage.setItem('spendbook_theme_v1', theme);
    } catch (_error) {
      // Ignore storage failures
    }
  }, [theme]);
  /* === THEME TOGGLE BUTTON END === */
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [pendingDeleteId, setPendingDeleteId] = useState(null);
  const [pulseMetrics, setPulseMetrics] = useState(false);

  const progressBarRef = useRef(null);
  const orbVioletRef = useRef(null);
  const orbMintRef = useRef(null);
  const orbLavenderRef = useRef(null);
  const ambientRibbonRef = useRef(null);
  const ambientStreaksRef = useRef(null);
  const ambientScanlinesRef = useRef(null);
  const heroStreaksRef = useRef(null);
  const heroRibbonRef = useRef(null);

  const showMessage = useCallback((text) => {
    setMessage(text);
    window.setTimeout(() => setMessage(''), 2800);
  }, []);

  const showError = useCallback((text) => {
    setErrorMessage(text);
    window.setTimeout(() => setErrorMessage(''), 4200);
  }, []);

  /* 60fps cross-platform scroll-reactive background parallax + navbar progress + reveal sweep */
  useEffect(() => {
    const reduced = typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const setGpu = (el, val) => {
      if (!el || !el.style) return;
      el.style.webkitTransform = val;
      el.style.transform = val;
    };

    const sweepReveals = () => {
      const vh = window.innerHeight || 900;
      document.querySelectorAll('[data-reveal]:not(.is-revealed)').forEach((el) => {
        const rect = el.getBoundingClientRect();
        if (rect.top <= vh + 24 || rect.bottom <= 0) {
          el.classList.add('is-revealed');
        }
      });
    };

    let targetScroll = window.scrollY || 0;
    let currentScroll = targetScroll;
    let rafId = null;

    const applyTransforms = (scrollPos) => {
      const vh = window.innerHeight || 900;
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - vh);
      const progress = Math.max(0, Math.min(1, scrollPos / maxScroll));
      const damp = (window.innerWidth || 1440) < 768 ? 0.55 : 1;

      if (progressBarRef.current) {
        setGpu(progressBarRef.current, `scaleX(${progress.toFixed(4)})`);
      }
      sweepReveals();
      if (reduced) return;

      if (orbVioletRef.current) {
        const vx = -progress * 150 * damp;
        const vy = progress * 190 * damp;
        const vScale = 1 + Math.sin(progress * Math.PI) * 0.16 * damp;
        setGpu(orbVioletRef.current, `translate3d(${vx.toFixed(2)}px, ${vy.toFixed(2)}px, 0) scale(${vScale.toFixed(3)})`);
        orbVioletRef.current.style.opacity = (0.92 - progress * 0.2).toFixed(3);
      }
      if (orbMintRef.current) {
        const mx = progress * 185 * damp;
        const my = -progress * 205 * damp;
        const mScale = 0.94 + Math.sin(progress * Math.PI * 1.15) * 0.2 * damp;
        setGpu(orbMintRef.current, `translate3d(${mx.toFixed(2)}px, ${my.toFixed(2)}px, 0) scale(${mScale.toFixed(3)})`);
        orbMintRef.current.style.opacity = (0.68 + Math.sin(progress * Math.PI) * 0.32).toFixed(3);
      }
      if (orbLavenderRef.current) {
        const lx = Math.sin(progress * Math.PI * 2) * 95 * damp;
        const ly = -progress * 120 * damp;
        setGpu(orbLavenderRef.current, `translate3d(${lx.toFixed(2)}px, ${ly.toFixed(2)}px, 0)`);
      }
      if (ambientRibbonRef.current) {
        const rx = -progress * 64 * damp;
        const ry = -progress * 124 * damp;
        const rot = (progress - 0.5) * 6.5 * damp;
        setGpu(ambientRibbonRef.current, `translate3d(${rx.toFixed(2)}px, ${ry.toFixed(2)}px, 0) rotate(${rot.toFixed(2)}deg)`);
      }
      if (ambientStreaksRef.current) {
        setGpu(ambientStreaksRef.current, `translate3d(0, ${(-progress * 90 * damp).toFixed(2)}px, 0)`);
      }
      if (ambientScanlinesRef.current) {
        const sy = (scrollPos * 0.1) % 32;
        setGpu(ambientScanlinesRef.current, `translate3d(0, ${(-sy).toFixed(2)}px, 0)`);
      }
      document.querySelectorAll('[data-depth]').forEach((layer) => {
        const depth = Number(layer.getAttribute('data-depth') || 0.1) * damp;
        const parent = layer.parentElement;
        if (!parent) return;
        const rect = parent.getBoundingClientRect();
        if (rect.bottom < -120 || rect.top > vh + 120) return;
        const centerOffset = rect.top + rect.height * 0.5 - vh * 0.5;
        setGpu(layer, `translate3d(0, ${(-centerOffset * depth).toFixed(2)}px, 0)`);
      });
      if (scrollPos < 1200) {
        if (heroStreaksRef.current) {
          setGpu(heroStreaksRef.current, `translate3d(${(scrollPos * 0.08 * damp).toFixed(2)}px, ${(scrollPos * 0.22 * damp).toFixed(2)}px, 0)`);
        }
        if (heroRibbonRef.current) {
          setGpu(heroRibbonRef.current, `translate3d(${(-scrollPos * 0.06 * damp).toFixed(2)}px, ${(scrollPos * 0.16 * damp).toFixed(2)}px, 0)`);
        }
      }
    };

    const tick = () => {
      rafId = null;
      if (document.hidden) return;
      const delta = targetScroll - currentScroll;
      if (Math.abs(delta) < 0.25 || reduced) {
        currentScroll = targetScroll;
        applyTransforms(currentScroll);
        return;
      }
      currentScroll += delta * 0.14;
      applyTransforms(currentScroll);
      rafId = window.requestAnimationFrame(tick);
    };

    const onScroll = () => {
      targetScroll = window.scrollY || 0;
      if (!rafId) rafId = window.requestAnimationFrame(tick);
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    window.addEventListener('orientationchange', onScroll, { passive: true });
    applyTransforms(targetScroll);

    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      window.removeEventListener('orientationchange', onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  /* Dual-engine IntersectionObserver scroll reveals + safety fallback */
  useEffect(() => {
    const reduced = typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const targets = Array.from(document.querySelectorAll('[data-reveal]'));

    if (reduced || typeof window.IntersectionObserver !== 'function') {
      targets.forEach((el) => el.classList.add('is-revealed'));
      return undefined;
    }

    document.documentElement.classList.add('motion-ready');
    const observer = new window.IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-revealed');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.05, rootMargin: '0px 0px -15px 0px' },
    );

    const sweep = () => {
      const vh = window.innerHeight || 900;
      targets.forEach((el) => {
        if (!el.classList.contains('is-revealed')) {
          const rect = el.getBoundingClientRect();
          if (rect.top <= vh + 24 || rect.bottom <= 0) {
            el.classList.add('is-revealed');
            observer.unobserve(el);
          }
        }
      });
    };

    targets.forEach((el) => {
      if (!el.classList.contains('is-revealed')) {
        const delay = Number(el.getAttribute('data-reveal-delay') || 0);
        el.style.transitionDelay = `${Math.min(200, Math.max(0, delay))}ms`;
        observer.observe(el);
      }
    });

    sweep();
    const fallbackTimer = window.setTimeout(sweep, 550);

    return () => {
      window.clearTimeout(fallbackTimer);
      observer.disconnect();
    };
  }, [expenses]);

  /* Touch-tap parity + Desktop magnetic CTA, 3D tilt team cards, and cursor shimmer */
  useEffect(() => {
    const reduced = typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return undefined;

    const cleanups = [];

    document.querySelectorAll('.team-card, .action-tile, .btn-primary').forEach((el) => {
      const addTap = () => el.classList.add('is-tapped');
      const removeTap = () => window.setTimeout(() => el.classList.remove('is-tapped'), 160);
      el.addEventListener('pointerdown', addTap, { passive: true });
      el.addEventListener('pointerup', removeTap, { passive: true });
      el.addEventListener('pointercancel', removeTap, { passive: true });
      cleanups.push(() => {
        el.removeEventListener('pointerdown', addTap);
        el.removeEventListener('pointerup', removeTap);
        el.removeEventListener('pointercancel', removeTap);
      });
    });

    const fine = typeof window.matchMedia === 'function'
      ? window.matchMedia('(pointer: fine)').matches
      : true;
    if (!fine) return () => cleanups.forEach((fn) => fn());

    document.querySelectorAll('[data-magnetic]').forEach((btn) => {
      const onMove = (event) => {
        const rect = btn.getBoundingClientRect();
        const relX = ((event.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 16;
        const relY = ((event.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 12;
        btn.style.setProperty('--mx', `${relX.toFixed(1)}px`);
        btn.style.setProperty('--my', `${relY.toFixed(1)}px`);
      };
      const onLeave = () => {
        btn.style.setProperty('--mx', '0px');
        btn.style.setProperty('--my', '0px');
      };
      btn.addEventListener('pointermove', onMove);
      btn.addEventListener('pointerleave', onLeave);
      cleanups.push(() => {
        btn.removeEventListener('pointermove', onMove);
        btn.removeEventListener('pointerleave', onLeave);
      });
    });

    document.querySelectorAll('[data-tilt]').forEach((card) => {
      const onMove = (event) => {
        const rect = card.getBoundingClientRect();
        const px = (event.clientX - rect.left) / Math.max(1, rect.width);
        const py = (event.clientY - rect.top) / Math.max(1, rect.height);
        card.style.setProperty('--rx', `${((0.5 - py) * 10).toFixed(2)}deg`);
        card.style.setProperty('--ry', `${((px - 0.5) * 12).toFixed(2)}deg`);
        card.style.setProperty('--gx', `${(px * 100).toFixed(1)}%`);
        card.style.setProperty('--gy', `${(py * 100).toFixed(1)}%`);
      };
      const onLeave = () => {
        card.style.setProperty('--rx', '0deg');
        card.style.setProperty('--ry', '0deg');
      };
      card.addEventListener('pointermove', onMove);
      card.addEventListener('pointerleave', onLeave);
      cleanups.push(() => {
        card.removeEventListener('pointermove', onMove);
        card.removeEventListener('pointerleave', onLeave);
      });
    });

    document.querySelectorAll('[data-shimmer]').forEach((card) => {
      const onMove = (event) => {
        const rect = card.getBoundingClientRect();
        card.style.setProperty('--sx', `${(event.clientX - rect.left).toFixed(1)}px`);
        card.style.setProperty('--sy', `${(event.clientY - rect.top).toFixed(1)}px`);
      };
      card.addEventListener('pointermove', onMove);
      cleanups.push(() => card.removeEventListener('pointermove', onMove));
    });

    return () => cleanups.forEach((fn) => fn());
  }, []);

  const loadDashboard = useCallback(
    async (overrides = {}) => {
      const targetMonth = overrides.month ?? activeMonth;
      const targetCat = overrides.category !== undefined ? overrides.category : activeCategory;
      const targetQuery = overrides.queryText !== undefined ? overrides.queryText : searchQuery;

      setLoading(true);
      setErrorMessage('');
      setPendingDeleteId(null);
      try {
        const [summaryData, budgetData, expensesData, categoryData, historyData] = await Promise.all([
          api.getSummary(targetMonth),
          api.getBudget(targetMonth),
          api.getExpenses({
            month: targetMonth,
            category: targetCat === 'ALL' ? '' : targetCat,
            queryText: targetQuery.trim(),
          }),
          api.getCategoryChart(targetMonth),
          api.getHistoryChart(6),
        ]);

        setSummary(summaryData);
        setBudgetAmount(String(budgetData.amount ?? 0));
        setExpenses(Array.isArray(expensesData.items) ? expensesData.items : []);
        setCategoryChart(categoryData || { labels: [], values: [] });
        setHistoryChart(historyData || { labels: [], totals: [], budgets: [] });
        setPulseMetrics(true);
        window.setTimeout(() => setPulseMetrics(false), 420);
      } catch (error) {
        showError(error.message || 'Unable to reach backend API.');
      } finally {
        setLoading(false);
      }
    },
    [activeMonth, activeCategory, searchQuery, showError],
  );

  useEffect(() => {
    loadDashboard();
  }, [activeMonth, activeCategory]);

  const budgetValue = Number(summary?.monthly_budget ?? 0);
  const totalSpent = Number(summary?.total_expenditure ?? 0);
  const remaining = Number(summary?.remaining_balance ?? 0);
  const utilization = Number(summary?.budget_utilization ?? 0);
  const savingsRate = budgetValue > 0 ? ((budgetValue - totalSpent) / budgetValue) * 100 : 0;
  const budgetState = summary?.warning_state ?? 'healthy';
  const progressWidth = Math.max(0, Math.min(100, utilization));
  const remainingDays = daysRemainingInMonth(activeMonth);
  const safeDaily = remaining > 0 ? remaining / remainingDays : 0;

  const topCategory = useMemo(() => {
    if (!categoryChart.labels?.length) return null;
    let maxIdx = 0;
    for (let i = 1; i < categoryChart.values.length; i += 1) {
      if (Number(categoryChart.values[i]) > Number(categoryChart.values[maxIdx])) {
        maxIdx = i;
      }
    }
    const val = Number(categoryChart.values[maxIdx] || 0);
    if (val <= 0) return null;
    return {
      label: categoryChart.labels[maxIdx],
      value: val,
      share: totalSpent > 0 ? (val / totalSpent) * 100 : 0,
    };
  }, [categoryChart, totalSpent]);

  const railCategories = useMemo(() => {
    const unique = new Set([...DEFAULT_CATEGORIES, ...(categoryChart.labels || [])]);
    return ['ALL', ...Array.from(unique)];
  }, [categoryChart.labels]);

  const visibleSubtotal = useMemo(
    () => expenses.reduce((sum, item) => sum + Number(item.amount || 0), 0),
    [expenses],
  );

  const ringCircumference = 289.02;
  const ringOffset = ringCircumference - (progressWidth / 100) * ringCircumference;

  const insightCopy = useMemo(() => {
    if (budgetValue <= 0) {
      return {
        title: 'Activate budget telemetry',
        body: 'Set a monthly rupee limit to compute live savings rate and daily runway.',
      };
    }
    if (remaining < 0) {
      return {
        title: 'Monthly cap exceeded',
        body: `You are ${formatter.format(Math.abs(remaining))} above target. Audit your top category.`,
      };
    }
    if (utilization >= 80) {
      return {
        title: 'Approaching monthly limit',
        body: `${formatter.format(remaining)} left across ${remainingDays} days — pace at ${formatter.format(safeDaily)}/day.`,
      };
    }
    return {
      title: 'Healthy monthly runway',
      body: `${formatter.format(remaining)} remaining across ${remainingDays} days — ${formatter.format(safeDaily)}/day safe spend.`,
    };
  }, [budgetValue, remaining, utilization, remainingDays, safeDaily]);

  const categoryChartData = useMemo(
    () => ({
      labels: categoryChart.labels,
      datasets: [
        {
          data: categoryChart.values,
          borderWidth: 1,
          borderColor: '#000000',
          backgroundColor: categoryChart.labels.map((label, idx) => categoryColor(label, idx)),
        },
      ],
    }),
    [categoryChart],
  );

  const historyChartData = useMemo(
    () => ({
      labels: historyChart.labels,
      datasets: [
        {
          label: 'Monthly Spending',
          data: historyChart.totals,
          borderColor: '#9945ff',
          backgroundColor: 'rgba(153, 69, 255, 0.16)',
          pointBackgroundColor: '#dfcdf5',
          pointBorderWidth: 0,
          fill: true,
          tension: 0.32,
        },
        {
          label: 'Monthly Budget',
          data: historyChart.budgets,
          borderColor: '#14f195',
          borderDash: [5, 5],
          pointBackgroundColor: '#14f195',
          pointBorderWidth: 0,
          fill: false,
          tension: 0.2,
        },
      ],
    }),
    [historyChart],
  );

  const isLight = theme === 'light';

  const chartLegendOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: 'bottom',
        labels: {
          color: isLight ? '#4b4859' : '#ababba',
          font: { family: '"IBM Plex Mono", monospace', size: 11 },
          boxWidth: 10,
          padding: 16,
        },
      },
    },
  };

  const lineChartOptions = {
    ...chartLegendOptions,
    scales: {
      x: {
        grid: { color: isLight ? 'rgba(13, 12, 17, 0.1)' : 'rgba(236, 228, 253, 0.08)' },
        ticks: { color: isLight ? '#5f5c6e' : '#8c8c8c', font: { family: '"IBM Plex Mono", monospace', size: 11 } },
      },
      y: {
        grid: { color: isLight ? 'rgba(13, 12, 17, 0.1)' : 'rgba(236, 228, 253, 0.08)' },
        ticks: { color: isLight ? '#5f5c6e' : '#8c8c8c', font: { family: '"IBM Plex Mono", monospace', size: 11 } },
      },
    },
  };

  async function handleSaveBudget(event) {
    event.preventDefault();
    const numeric = Number(budgetAmount);
    if (!Number.isFinite(numeric) || numeric < 0 || numeric > MAX_AMOUNT || hasMoreThanTwoDecimals(budgetAmount)) {
      showError('Enter a valid non-negative budget with up to 2 decimal places.');
      return;
    }
    try {
      await api.saveBudget(activeMonth, numeric);
      setBudgetModalOpen(false);
      showMessage('Monthly budget saved.');
      setComboTick((t) => t + 1);
      await loadDashboard();
    } catch (error) {
      showError(error.message);
    }
  }

  async function handleSaveExpense(event) {
    event.preventDefault();
    const numeric = Number(expenseForm.amount);
    if (!expenseForm.title.trim() || !expenseForm.category.trim()) {
      showError('Title and category are required.');
      return;
    }
    if (!Number.isFinite(numeric) || numeric <= 0 || numeric > MAX_AMOUNT || hasMoreThanTwoDecimals(expenseForm.amount)) {
      showError('Amount must be positive with at most 2 decimal places.');
      return;
    }

    const payload = {
      title: expenseForm.title.trim(),
      category: expenseForm.category.trim(),
      amount: numeric,
      expense_date: expenseForm.expense_date,
      notes: expenseForm.notes.trim(),
    };

    try {
      if (expenseForm.id) {
        await api.updateExpense(expenseForm.id, payload);
        showMessage('Expense updated.');
      } else {
        await api.createExpense(payload);
        showMessage('Expense recorded.');
      }

      const nextMonth = payload.expense_date.slice(0, 7);
      const nextCat = activeCategory !== 'ALL' && activeCategory !== payload.category ? 'ALL' : activeCategory;
      setActiveMonth(nextMonth);
      setActiveCategory(nextCat);
      setExpenseForm({ ...emptyExpenseForm, expense_date: todayDate() });
      setFormOpen(false);
      setComboTick((t) => t + 1);
      await loadDashboard({ month: nextMonth, category: nextCat });
    } catch (error) {
      showError(error.message);
    }
  }

  async function handleDeleteExpense(item) {
    if (String(pendingDeleteId) !== String(item.id)) {
      setPendingDeleteId(item.id);
      window.setTimeout(() => {
        setPendingDeleteId((prev) => (String(prev) === String(item.id) ? null : prev));
      }, 4000);
      return;
    }
    setPendingDeleteId(null);
    try {
      await api.deleteExpense(item.id);
      showMessage('Expense deleted.');
      setComboTick((t) => t + 1);
      await loadDashboard();
    } catch (error) {
      showError(error.message);
    }
  }

  function handleOpenNewExpense() {
    setExpenseForm({
      ...emptyExpenseForm,
      expense_date: activeMonth === todayMonth() ? todayDate() : `${activeMonth}-01`,
    });
    setFormOpen(true);
    setMobileMenuOpen(false);
    document.getElementById('terminal')?.scrollIntoView({ behavior: 'smooth' });
  }

  function handleEditExpense(expense) {
    setExpenseForm({
      id: expense.id,
      title: expense.title,
      category: expense.category,
      amount: String(expense.amount),
      expense_date: expense.expense_date,
      notes: expense.notes || '',
    });
    setFormOpen(true);
    document.getElementById('terminal')?.scrollIntoView({ behavior: 'smooth' });
  }

  const [plannerBudgetInput, setPlannerBudgetInput] = useState(String(AUTO_PLAN_DEFAULT_BUDGET));
  const [plannerTargetInput, setPlannerTargetInput] = useState('7500');
  const [plannerMode, setPlannerMode] = useState('replace');
  const plannerTargetTouchedRef = useRef(false);
  const freshEngineRef = useRef({ lastMerchants: new Set(), lastSignature: '', clickCount: 0 });

  useEffect(() => {
    const synced = budgetValue > 0 ? Math.round((budgetValue + Number.EPSILON) * 100) / 100 : AUTO_PLAN_DEFAULT_BUDGET;
    setPlannerBudgetInput(String(synced));
    if (!plannerTargetTouchedRef.current) {
      setPlannerTargetInput(String(Math.round(synced * 0.75)));
    }
  }, [budgetValue]);

  const plannerDelta = useMemo(() => {
    const bVal = Number(plannerBudgetInput || 0);
    const tVal = Number(plannerTargetInput || 0);
    if (!Number.isFinite(bVal) || bVal <= 0 || !Number.isFinite(tVal) || tVal <= 0) {
      return { tone: 'safe', text: 'Enter Budget & Target Spend' };
    }
    const diff = Math.round(((bVal - tVal) + Number.EPSILON) * 100) / 100;
    if (diff < 0) {
      return {
        tone: 'over',
        text: `⚠ ${formatWholeOrDecimalINR(Math.abs(diff))} Over Budget (${Math.round((tVal / bVal) * 100)}%)`,
      };
    }
    const savePct = Math.round((diff / bVal) * 100);
    return {
      tone: savePct < 20 ? 'warn' : 'safe',
      text: `${formatWholeOrDecimalINR(diff)} Saved (${savePct}%)`,
    };
  }, [plannerBudgetInput, plannerTargetInput]);

  const exampleExpenses = useMemo(
    () => expenses.filter(isExampleExpenseRecord),
    [expenses],
  );

  async function handleApplySmartPlan(customBudget = null, customTarget = null, lockedRatio = false) {
    const rawBudget = customBudget !== null ? Number(customBudget) : Number(plannerBudgetInput || budgetValue || AUTO_PLAN_DEFAULT_BUDGET);
    const totalBudget = Number.isFinite(rawBudget) && rawBudget > 0
      ? Math.round((rawBudget + Number.EPSILON) * 100) / 100
      : AUTO_PLAN_DEFAULT_BUDGET;

    const rawTarget = customTarget !== null ? Number(customTarget) : Number(plannerTargetInput || Math.round(totalBudget * 0.75));
    if (!Number.isFinite(rawTarget) || rawTarget <= 0 || rawTarget > MAX_AMOUNT) {
      showError('Enter a valid Target Monthly Spend above ₹0.');
      return;
    }

    const engineState = freshEngineRef.current;
    engineState.targetTouched = plannerTargetTouchedRef.current;
    const { items: generated, actualSum } = buildFreshSpendPlanReact(activeMonth, totalBudget, rawTarget, lockedRatio, engineState);
    const shouldReplace = plannerMode !== 'append';

    setPlannerBudgetInput(String(totalBudget));
    if (lockedRatio || !plannerTargetTouchedRef.current) {
      setPlannerTargetInput(String(actualSum));
    }

    try {
      await api.saveBudget(activeMonth, totalBudget);
      if (shouldReplace) {
        for (const existing of exampleExpenses) {
          await api.deleteExpense(existing.id);
        }
      }
      for (const item of generated) {
        await api.createExpense({
          title: item.title,
          category: item.category,
          amount: item.amount,
          expense_date: item.expense_date,
          notes: item.notes,
        });
      }
      setActiveCategory('ALL');
      setSearchQuery('');
      setComboTick((t) => t + 1);
      await loadDashboard({ month: activeMonth, category: 'ALL', queryText: '' });
    } catch (_apiErr) {
      const preserved = shouldReplace ? expenses.filter((item) => !isExampleExpenseRecord(item)) : [...expenses];
      let nextId = preserved.reduce((max, item) => Math.max(max, Number(item.id) || 0), 0) + 1;
      const stamped = generated.map((item) => ({ id: nextId++, ...item }));
      const nextList = [...preserved, ...stamped];
      const nextTotal = Math.round((nextList.reduce((s, item) => s + Number(item.amount || 0), 0) + Number.EPSILON) * 100) / 100;
      const catMap = new Map();
      nextList.forEach((item) => {
        catMap.set(item.category, (catMap.get(item.category) || 0) + Number(item.amount || 0));
      });
      const sortedCats = Array.from(catMap.entries()).sort((a, b) => b[1] - a[1]);

      try {
        window.localStorage.setItem(
          AUTO_PLAN_STORAGE_KEY,
          JSON.stringify({ nextId, budgets: { [activeMonth]: totalBudget }, expenses: nextList }),
        );
      } catch (_storageErr) {
        // Ignore storage quota errors
      }

      setBudgetAmount(String(totalBudget));
      setExpenses(nextList);
      setSummary({
        monthly_budget: totalBudget,
        total_expenditure: nextTotal,
        remaining_balance: Math.round(((totalBudget - nextTotal) + Number.EPSILON) * 100) / 100,
        budget_utilization: totalBudget > 0 ? (nextTotal / totalBudget) * 100 : 0,
        expense_count: nextList.length,
      });
      setCategoryChart({
        labels: sortedCats.map(([label]) => label),
        values: sortedCats.map(([, val]) => val),
      });
      setActiveCategory('ALL');
      setSearchQuery('');
      setComboTick((t) => t + 1);
    }

    const modeTag = shouldReplace ? 'fresh plan' : 'appended batch';
    showMessage(`🎲 Generated ${generated.length} ${modeTag} items (${formatWholeOrDecimalINR(actualSum)}).`);
  }

  async function handleClearAutoPlanExamples() {
    if (!exampleExpenses.length) return;
    const count = exampleExpenses.length;
    try {
      for (const existing of exampleExpenses) {
        await api.deleteExpense(existing.id);
      }
      setActiveCategory('ALL');
      setComboTick((t) => t + 1);
      await loadDashboard({ month: activeMonth, category: 'ALL' });
    } catch (_apiErr) {
      const nextList = expenses.filter((item) => !isExampleExpenseRecord(item));
      const nextTotal = Math.round((nextList.reduce((s, item) => s + Number(item.amount || 0), 0) + Number.EPSILON) * 100) / 100;
      const catMap = new Map();
      nextList.forEach((item) => {
        catMap.set(item.category, (catMap.get(item.category) || 0) + Number(item.amount || 0));
      });
      const sortedCats = Array.from(catMap.entries()).sort((a, b) => b[1] - a[1]);
      setExpenses(nextList);
      setSummary((prev) => ({
        ...(prev || {}),
        monthly_budget: budgetValue,
        total_expenditure: nextTotal,
        remaining_balance: Math.round(((budgetValue - nextTotal) + Number.EPSILON) * 100) / 100,
        budget_utilization: budgetValue > 0 ? (nextTotal / budgetValue) * 100 : 0,
        expense_count: nextList.length,
      }));
      setCategoryChart({
        labels: sortedCats.map(([label]) => label),
        values: sortedCats.map(([, val]) => val),
      });
      setComboTick((t) => t + 1);
    }
    showMessage(`Cleared ${count} [Example] budget split ${count === 1 ? 'entry' : 'entries'}.`);
  }

  function handleExportCsv() {
    if (!expenses.length) {
      showError('No transactions available to export.');
      return;
    }
    const header = ['Date', 'Title', 'Category', 'Amount (INR)', 'Notes'];
    const lines = [
      header.map(csvSafeCell).join(','),
      ...expenses.map((item) =>
        [item.expense_date, item.title, item.category, Number(item.amount).toFixed(2), item.notes || '']
          .map(csvSafeCell)
          .join(','),
      ),
    ];
    const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `spendbook-expenses-${activeMonth}.csv`;
    document.body.append(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showMessage(`Exported ${expenses.length} transactions to CSV.`);
  }

  return (
    <div id="top">
      <KineticIntroOverlay />
      {/* FIXED 60FPS SCROLL-REACTIVE LIQUID LIGHT BACKGROUND */}
      <div className="ambient-canvas" aria-hidden="true">
        <div ref={orbVioletRef} className="ambient-layer ambient-orb ambient-orb-violet" />
        <div ref={orbMintRef} className="ambient-layer ambient-orb ambient-orb-mint" />
        <div ref={orbLavenderRef} className="ambient-layer ambient-orb ambient-orb-lavender" />
        <svg
          ref={ambientRibbonRef}
          className="ambient-layer ambient-ribbon"
          viewBox="0 0 1600 900"
          preserveAspectRatio="xMidYMid slice"
          fill="none"
        >
          <defs>
            <linearGradient id="reactAmbientCore" x1="120" y1="860" x2="1520" y2="80" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#050409" stopOpacity="0" />
              <stop offset="30%" stopColor="#120d1f" stopOpacity="0.72" />
              <stop offset="72%" stopColor="#090812" stopOpacity="0.65" />
              <stop offset="100%" stopColor="#050508" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="reactAmbientViolet" x1="140" y1="820" x2="1560" y2="60" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#9945ff" stopOpacity="0" />
              <stop offset="32%" stopColor="#9945ff" stopOpacity="0.52" />
              <stop offset="68%" stopColor="#dfcdf5" stopOpacity="0.38" />
              <stop offset="100%" stopColor="#14f195" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="reactAmbientMint" x1="220" y1="880" x2="1580" y2="210" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#14f195" stopOpacity="0" />
              <stop offset="40%" stopColor="#14f195" stopOpacity="0.38" />
              <stop offset="76%" stopColor="#9945ff" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#14f195" stopOpacity="0" />
            </linearGradient>
            <filter id="reactAmbientBlur" x="-15%" y="-15%" width="130%" height="130%">
              <feGaussianBlur stdDeviation="20" />
            </filter>
          </defs>
          <path
            className="svg-blur-glow"
            d="M-80 860 C260 670, 490 540, 820 460 C1140 382, 1340 210, 1680 65"
            stroke="#9945ff"
            strokeOpacity="0.16"
            strokeWidth="120"
            strokeLinecap="round"
            filter="url(#reactAmbientBlur)"
          />
          <path
            d="M-90 865 C260 675, 495 545, 830 465 C1150 388, 1350 215, 1690 70"
            stroke="url(#reactAmbientCore)"
            strokeWidth="92"
            strokeLinecap="round"
          />
          <path
            d="M-80 822 C266 632, 502 502, 836 422 C1156 346, 1356 172, 1690 28"
            stroke="url(#reactAmbientViolet)"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <path
            d="M-50 908 C295 720, 530 590, 862 510 C1182 434, 1380 262, 1705 118"
            stroke="url(#reactAmbientMint)"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
        <div ref={ambientStreaksRef} className="ambient-layer ambient-streaks">
          {KINETIC_STREAKS.map((streak, i) => (
            <span
              key={i}
              className={`kinetic-streak ${streak.violet ? 'is-violet' : ''}`}
              style={{
                '--y': streak.y,
                '--w': streak.w,
                '--dur': streak.dur,
                '--delay': streak.delay,
                '--peak': streak.peak,
              }}
            />
          ))}
        </div>
        <div ref={ambientScanlinesRef} className="ambient-layer ambient-scanlines" />
        <div className="ambient-vignette" />
      </div>

      {/* STICKY 56PX BLURRED NAVBAR */}
      <header className="navbar">
        <div className="nav-container">
          <a className="brand" href="#top">
            <BrandGlyph />
            <span className="brand-name">Spendbook</span>
            <span className="brand-tag">EXPENSE LEDGER</span>
          </a>

          <nav className="nav-links" aria-label="Main navigation">
            <a className="nav-link" href="#metrics">Metrics</a>
            <a className="nav-link" href="#terminal">Ledger</a>
            <a className="nav-link" href="#analytics">Analytics</a>
            <a className="nav-link" href="#tools">Tools</a>
            <a className="nav-link" href="#team">Team</a>
          </nav>

          <div className="nav-controls">
            <label className="nav-month" htmlFor="activeMonth">
              <span className="nav-month-label">MONTH</span>
              <input
                id="activeMonth"
                type="month"
                value={activeMonth}
                onChange={(event) => setActiveMonth(event.target.value || todayMonth())}
              />
            </label>
            <span className={`sync-pill ${errorMessage ? 'error' : ''}`}>
              <span className="scan-dot" aria-hidden="true" />
              <span>{loading ? 'SYNCING' : errorMessage ? 'API OFFLINE' : 'API LIVE'}</span>
            </span>
            <button type="button" className="nav-cta" onClick={handleOpenNewExpense}>
              + Expense
            </button>
            <ThemeToggleSwitch theme={theme} onToggle={setTheme} />
            <button
              type="button"
              className="mobile-menu-btn"
              aria-label="Toggle menu"
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen((v) => !v)}
            >
              ☰
            </button>
          </div>
        </div>

        <div className="scroll-progress-track" aria-hidden="true">
          <div ref={progressBarRef} className="scroll-progress-bar" />
        </div>

        {mobileMenuOpen ? (
          <div className="mobile-drawer">
            <div className="mobile-drawer-inner">
              <a className="mobile-link" href="#metrics" onClick={() => setMobileMenuOpen(false)}>Metrics</a>
              <a className="mobile-link" href="#terminal" onClick={() => setMobileMenuOpen(false)}>Ledger</a>
              <a className="mobile-link" href="#analytics" onClick={() => setMobileMenuOpen(false)}>Analytics</a>
              <a className="mobile-link" href="#tools" onClick={() => setMobileMenuOpen(false)}>Tools</a>
              <a className="mobile-link" href="#team" onClick={() => setMobileMenuOpen(false)}>Core Team</a>
            </div>
          </div>
        ) : null}
      </header>

      <main className="page-main">
        {/* AUTO-PLAYING GSAP CONTINUOUS HORIZONTAL TICKER-TAPE TOP BANNER */}
        <HorizontalTickerMarquee />

        {/* HERO & LIQUID LIGHT STAGE */}
        <section className="hero-stage">
          <div className="liquid-stage" aria-hidden="true">
            <div ref={heroStreaksRef} className="liquid-streaks">
              <span className="streak streak-violet-1" />
              <span className="streak streak-violet-2" />
              <span className="streak streak-mint-1" />
              <span className="streak streak-mint-2" />
            </div>
            <div className="liquid-scanlines" />
            <svg
              ref={heroRibbonRef}
              className="liquid-ribbon"
              viewBox="0 0 1440 780"
              preserveAspectRatio="xMidYMax slice"
              fill="none"
            >
              <defs>
                <linearGradient id="reactRibbonBody" x1="280" y1="740" x2="1410" y2="110" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#050508" />
                  <stop offset="50%" stopColor="#110d1b" />
                  <stop offset="100%" stopColor="#040407" />
                </linearGradient>
                <linearGradient id="reactRibbonEdge" x1="360" y1="700" x2="1420" y2="120" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#9945ff" stopOpacity="0" />
                  <stop offset="30%" stopColor="#9945ff" stopOpacity="0.92" />
                  <stop offset="70%" stopColor="#dfcdf5" stopOpacity="0.86" />
                  <stop offset="100%" stopColor="#14f195" stopOpacity="0.72" />
                </linearGradient>
                <filter id="reactRibbonGlow" x="-15%" y="-15%" width="130%" height="130%">
                  <feGaussianBlur stdDeviation="16" />
                </filter>
              </defs>
              <path
                className="svg-blur-glow"
                d="M290 805 C510 680, 620 520, 860 445 C1095 372, 1210 210, 1510 92"
                stroke="#9945ff"
                strokeOpacity="0.34"
                strokeWidth="112"
                strokeLinecap="round"
                filter="url(#reactRibbonGlow)"
              />
              <path
                d="M250 820 C485 680, 610 505, 865 426 C1110 350, 1225 186, 1520 72"
                stroke="url(#reactRibbonBody)"
                strokeWidth="116"
                strokeLinecap="round"
              />
              <path
                d="M256 764 C490 624, 616 450, 870 370 C1114 294, 1230 130, 1518 18"
                stroke="url(#reactRibbonEdge)"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
              <path
                d="M298 866 C526 730, 646 562, 898 482 C1142 404, 1260 242, 1532 132"
                stroke="#14f195"
                strokeOpacity="0.45"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </svg>
            <div className="liquid-mask" />
          </div>

          <div className="container hero-content">
            <div className="opening-copy">
              <div className="hero-eyebrow hero-enter" style={{ '--i': 0 }}>
                <span className="scan-dot" aria-hidden="true" />
                <span>SPENDBOOK // CONNECTED API LEDGER</span>
              </div>

              <HeroScrambleTitle />

              <p className="hero-support hero-enter" style={{ '--i': 4 }}>
                Real-time expense telemetry, ruled ledger streaming, and server-verified budgets synced straight from your API.
              </p>

              <div className="hero-actions hero-enter" style={{ '--i': 5 }}>
                <button type="button" className="btn-primary btn-magnetic" data-magnetic="" onClick={handleOpenNewExpense}>
                  <span className="cta-glow" aria-hidden="true" />
                  <span className="cta-ring" aria-hidden="true" />
                  <span className="cta-ring cta-ring-delay" aria-hidden="true" />
                  <span>Record expense</span>
                  <span className="btn-circle" aria-hidden="true">→</span>
                </button>
                <button type="button" className="btn-secondary" onClick={() => setBudgetModalOpen(true)}>
                  Set monthly budget
                </button>
              </div>
            </div>

            <aside className="insight-pill-card hero-enter" style={{ '--i': 6 }} aria-label="Live budget insight">
              <div className="insight-artwork" aria-hidden="true">
                <svg className="insight-ring" viewBox="0 0 120 120" fill="none">
                  <circle cx="60" cy="60" r="46" stroke="rgba(236,228,253,0.16)" strokeWidth="6" />
                  <circle
                    cx="60"
                    cy="60"
                    r="46"
                    stroke="#14f195"
                    strokeWidth="6"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringOffset}
                    transform="rotate(-90 60 60)"
                  />
                </svg>
                <div className="insight-ring-center">
                  <strong>{budgetValue > 0 ? `${Math.round(utilization)}%` : '—'}</strong>
                  <span>USED</span>
                </div>
              </div>
              <div className="insight-body">
                <p className="insight-kicker">LIVE INSIGHT // {activeMonth}</p>
                <h2 className="insight-title">{insightCopy.title}</h2>
                <p className="insight-copy">{insightCopy.body}</p>
                <button type="button" className="insight-cta" onClick={() => setBudgetModalOpen(true)}>
                  Tune budget ↗
                </button>
              </div>
            </aside>
          </div>
        </section>

        <div className="container">
          {errorMessage ? (
            <div className="banner error" role="alert">
              <span>{errorMessage}</span>
              <button type="button" className="btn-ghost-mono" onClick={() => loadDashboard()}>
                RETRY
              </button>
            </div>
          ) : null}
          {message ? <div className="banner success" role="status">{message}</div> : null}
        </div>

        {/* 4-COLUMN RULED METRIC MATRIX */}
        <section id="metrics" className="section-block proof-section">
          <div className="speed-field" data-depth="0.12" aria-hidden="true">
            <svg viewBox="0 0 1440 280" preserveAspectRatio="none" fill="none">
              <defs>
                <filter id="reactSpeedBlur" x="-10%" y="-40%" width="120%" height="180%">
                  <feGaussianBlur stdDeviation="14" />
                </filter>
              </defs>
              <ellipse className="svg-blur-glow" cx="420" cy="190" rx="340" ry="18" fill="#14f195" fillOpacity="0.16" filter="url(#reactSpeedBlur)" />
              <ellipse className="svg-blur-glow" cx="1040" cy="215" rx="360" ry="20" fill="#14f195" fillOpacity="0.18" filter="url(#reactSpeedBlur)" />
              <ellipse className="svg-blur-glow" cx="760" cy="175" rx="280" ry="16" fill="#9945ff" fillOpacity="0.14" filter="url(#reactSpeedBlur)" />
            </svg>
          </div>

          <div className="container">
            <div className="section-head" data-reveal="">
              <h2 className="section-title">
                <span className="w-med">Live telemetry.</span>{' '}
                <span className="w-light">Every rupee accounted for.</span>
              </h2>
              <div className="section-head-actions">
                <span className="mono-pill">{activeMonth}</span>
                <button type="button" className="btn-secondary" onClick={() => loadDashboard()}>
                  Refresh
                </button>
              </div>
            </div>

            <div className="proof-enclosure">
              <div className="proof-grid">
                <article className="proof-cell" data-reveal="" data-reveal-delay="0" data-shimmer="">
                  <span className="shimmer-ring" aria-hidden="true" />
                  <div className="proof-cell-top">
                    <span className="proof-code">01 // BALANCE</span>
                  </div>
                  <div>
                    <p className={`proof-value roll-number ${pulseMetrics ? 'is-pulsing' : ''}`}>
                      {formatCompactCurrency(remaining)}
                    </p>
                    <p className="proof-label">Total Balance</p>
                    <p className="proof-sub">
                      {budgetValue > 0 ? `Safe runway: ${formatter.format(safeDaily)}/day` : 'Set a monthly budget'}
                    </p>
                  </div>
                </article>

                <article className="proof-cell" data-reveal="" data-reveal-delay="60" data-shimmer="">
                  <span className="shimmer-ring" aria-hidden="true" />
                  <div className="proof-cell-top">
                    <span className="proof-code">02 // OUTFLOW</span>
                  </div>
                  <div>
                    <p className={`proof-value roll-number ${pulseMetrics ? 'is-pulsing' : ''}`}>
                      {formatCompactCurrency(totalSpent)}
                    </p>
                    <p className="proof-label">Monthly Spend</p>
                    <p className="proof-sub">{summary?.expense_count ?? 0} transactions logged</p>
                  </div>
                </article>

                <article className="proof-cell" data-reveal="" data-reveal-delay="120" data-shimmer="">
                  <span className="shimmer-ring" aria-hidden="true" />
                  <div className="proof-cell-top">
                    <span className="proof-code">03 // RETENTION</span>
                    <span className="state-chip" data-state={budgetState}>
                      {budgetState === 'critical' ? 'OVER LIMIT' : budgetState === 'warning' ? 'ELEVATED' : 'HEALTHY'}
                    </span>
                  </div>
                  <div>
                    <p className={`proof-value roll-number ${pulseMetrics ? 'is-pulsing' : ''}`}>
                      {budgetValue > 0 ? `${savingsRate.toFixed(1)}%` : '—'}
                    </p>
                    <p className="proof-label">Savings Rate</p>
                    <p className="proof-sub">Budget cap: {formatter.format(budgetValue)}</p>
                  </div>
                </article>

                <article className="proof-cell" data-reveal="" data-reveal-delay="180" data-shimmer="">
                  <span className="shimmer-ring" aria-hidden="true" />
                  <div className="proof-cell-top">
                    <span className="proof-code">04 // DOMINANT</span>
                  </div>
                  <div>
                    <p className="proof-value proof-value-cat">{topCategory ? topCategory.label : '—'}</p>
                    <p className="proof-label">Top Category</p>
                    <p className="proof-sub">
                      {topCategory
                        ? `${formatter.format(topCategory.value)} · ${topCategory.share.toFixed(0)}% of spend`
                        : 'No spend logged yet'}
                    </p>
                  </div>
                </article>
              </div>

              <div className="runway-strip">
                <div className="runway-meta">
                  <span className="runway-label">
                    {budgetValue > 0
                      ? `${formatter.format(totalSpent)} spent of ${formatter.format(budgetValue)} monthly allocation`
                      : 'Configure a monthly budget in the planner to activate runway telemetry.'}
                  </span>
                  <span className="runway-readout">
                    <span>BUDGET {formatter.format(budgetValue)}</span>
                    <strong>{budgetValue > 0 ? `${utilization.toFixed(1)}%` : 'NO CAP'}</strong>
                  </span>
                </div>
                <div className="progress-track">
                  <div className={`progress-fill ${budgetState}`} style={{ width: `${progressWidth}%` }} />
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* INTERACTIVE EXPENSE TERMINAL PANEL */}
        <section id="terminal" className="section-block">
          <div className="container">
            <div className="section-head" data-reveal="">
              <h2 className="section-title">
                <span className="w-med">Ledger stream.</span>{' '}
                <span className="w-light">Log, filter, and audit in real time.</span>
              </h2>
              <div className="section-head-actions">
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => (formOpen ? setFormOpen(false) : handleOpenNewExpense())}
                >
                  <span>{formOpen ? 'Close form' : 'Add expense'}</span>
                  <span className="btn-circle" aria-hidden="true">{formOpen ? '×' : '+'}</span>
                </button>
              </div>
            </div>

            {/* Smart Monthly Spend Planner (Two-Input Auto-Split Bar) */}
            <div className="auto-plan-bar" id="auto-plan-bar" aria-label="Smart monthly spend planner">
              <div className="auto-plan-top">
                <div className="auto-plan-meta">
                  <span className="auto-plan-kicker">
                    <span className="scan-dot" aria-hidden="true" />
                    SMART MONTHLY SPEND PLANNER // AUTO-SPLIT
                  </span>
                  <span className="auto-plan-delta-badge" data-tone={plannerDelta.tone} aria-live="polite">
                    {plannerDelta.text}
                  </span>
                </div>

                <div className="auto-plan-quick-chips" aria-label="Quick planner ratios">
                  <button
                    type="button"
                    className="auto-plan-chip"
                    onClick={() => {
                      const b = Number(plannerBudgetInput || budgetValue || AUTO_PLAN_DEFAULT_BUDGET) || AUTO_PLAN_DEFAULT_BUDGET;
                      handleApplySmartPlan(b, Math.round(b * 0.8), true);
                    }}
                  >
                    ⚖️ 80% Balanced
                  </button>
                  <button
                    type="button"
                    className="auto-plan-chip auto-plan-chip-stress"
                    onClick={() => {
                      const b = Number(plannerBudgetInput || budgetValue || AUTO_PLAN_DEFAULT_BUDGET) || AUTO_PLAN_DEFAULT_BUDGET;
                      handleApplySmartPlan(b, Math.round(b * 1.15), true);
                    }}
                  >
                    🔥 115% Stress-Test
                  </button>
                </div>
              </div>

              <div className="auto-plan-controls">
                <label className="planner-input-field" htmlFor="planner-budget-input">
                  <span className="planner-field-label">TOTAL MONTHLY BUDGET (₹)</span>
                  <div className="planner-input-shell">
                    <span className="planner-rupee" aria-hidden="true">₹</span>
                    <input
                      id="planner-budget-input"
                      className="planner-number-input"
                      type="number"
                      min="1"
                      max={MAX_AMOUNT}
                      step="100"
                      inputMode="decimal"
                      placeholder="10000"
                      value={plannerBudgetInput}
                      onChange={(e) => {
                        const val = e.target.value;
                        setPlannerBudgetInput(val);
                        const num = Number(val);
                        if (!plannerTargetTouchedRef.current && Number.isFinite(num) && num > 0) {
                          setPlannerTargetInput(String(Math.round(num * 0.75)));
                        }
                      }}
                    />
                  </div>
                </label>

                <label className="planner-input-field" htmlFor="planner-target-input">
                  <span className="planner-field-label">HOW MUCH YOU PLAN TO SPEND (₹)</span>
                  <div className="planner-input-shell">
                    <span className="planner-rupee" aria-hidden="true">₹</span>
                    <input
                      id="planner-target-input"
                      className="planner-number-input"
                      type="number"
                      min="1"
                      max={MAX_AMOUNT}
                      step="100"
                      inputMode="decimal"
                      placeholder="7500"
                      value={plannerTargetInput}
                      onChange={(e) => {
                        plannerTargetTouchedRef.current = true;
                        setPlannerTargetInput(e.target.value);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleApplySmartPlan();
                        }
                      }}
                    />
                  </div>
                </label>

                <div className="auto-plan-actions">
                  <button
                    type="button"
                    className="auto-plan-pill auto-plan-pill-primary"
                    title="Generate a fresh randomized set of realistic expenses with live timestamps"
                    onClick={() => handleApplySmartPlan()}
                  >
                    <span>🎲 Generate Fresh Spend Plan</span>
                  </button>
                  <button
                    type="button"
                    className="auto-plan-pill auto-plan-pill-mode"
                    data-plan-mode={plannerMode}
                    aria-pressed={plannerMode === 'append'}
                    title="Toggle between replacing previous [Auto] items or appending new ones"
                    onClick={() => {
                      const next = plannerMode === 'replace' ? 'append' : 'replace';
                      setPlannerMode(next);
                      showMessage(next === 'append' ? 'Append mode: fresh plans stack onto ledger.' : 'Replace mode: fresh plans replace previous [Auto] items.');
                    }}
                  >
                    <span>{plannerMode === 'append' ? 'Mode: Append' : 'Replace Previous'}</span>
                  </button>
                  {exampleExpenses.length > 0 ? (
                    <button
                      type="button"
                      className="auto-plan-pill auto-plan-pill-clear"
                      title="Remove all [Auto] / [Example] demo entries from this month"
                      onClick={handleClearAutoPlanExamples}
                    >
                      <span>Clear Examples</span>
                      <span className="auto-plan-count">{exampleExpenses.length}</span>
                    </button>
                  ) : null}
                </div>
              </div>
            </div>

            {formOpen ? (
              <div className="editorial-form-panel">
                <div className="editorial-form-head">
                  <div>
                    <p className="mono-kicker">
                      {expenseForm.id ? 'ENTRY TERMINAL // EDIT RECORD' : 'ENTRY TERMINAL // NEW RECORD'}
                    </p>
                    <h3>{expenseForm.id ? `Edit "${expenseForm.title}"` : 'Record an expense'}</h3>
                  </div>
                  <button type="button" className="icon-close" onClick={() => setFormOpen(false)}>
                    ✕
                  </button>
                </div>

                <form onSubmit={handleSaveExpense}>
                  <div className="form-grid">
                    <div className="field field-span-2">
                      <label htmlFor="title">EXPENSE TITLE</label>
                      <input
                        id="title"
                        maxLength={120}
                        value={expenseForm.title}
                        onChange={(e) => setExpenseForm((prev) => ({ ...prev, title: e.target.value }))}
                        placeholder="e.g. Specialty coffee & groceries"
                        required
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="amount">AMOUNT (INR ₹)</label>
                      <input
                        id="amount"
                        type="number"
                        min="0.01"
                        max={MAX_AMOUNT}
                        step="0.01"
                        value={expenseForm.amount}
                        onChange={(e) => setExpenseForm((prev) => ({ ...prev, amount: e.target.value }))}
                        required
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="expenseDate">DATE</label>
                      <input
                        id="expenseDate"
                        type="date"
                        value={expenseForm.expense_date}
                        onChange={(e) => setExpenseForm((prev) => ({ ...prev, expense_date: e.target.value }))}
                        required
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="category">CATEGORY</label>
                      <input
                        id="category"
                        maxLength={60}
                        value={expenseForm.category}
                        onChange={(e) => setExpenseForm((prev) => ({ ...prev, category: e.target.value }))}
                        required
                      />
                    </div>
                    <div className="field field-span-3">
                      <label htmlFor="notes">NOTES (OPTIONAL)</label>
                      <input
                        id="notes"
                        maxLength={500}
                        value={expenseForm.notes}
                        onChange={(e) => setExpenseForm((prev) => ({ ...prev, notes: e.target.value }))}
                        placeholder="Merchant or split notes"
                      />
                    </div>
                  </div>

                  <div className="form-footer-bar">
                    <div className="quick-cats">
                      {DEFAULT_CATEGORIES.slice(0, 6).map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          className="quick-cat-chip"
                          onClick={() => setExpenseForm((prev) => ({ ...prev, category: cat }))}
                        >
                          {cat}
                        </button>
                      ))}
                    </div>
                    <div className="form-actions">
                      <button type="button" className="btn-secondary-sm" onClick={() => setFormOpen(false)}>
                        Cancel
                      </button>
                      <button type="submit" className="btn-primary btn-primary-sm">
                        <span>{expenseForm.id ? 'Update record' : 'Save record'}</span>
                        <span className="btn-circle btn-circle-sm" aria-hidden="true">→</span>
                      </button>
                    </div>
                  </div>
                </form>
              </div>
            ) : null}

            <div className="terminal-toolbar">
              <div className="terminal-search">
                <span>⌕</span>
                <input
                  type="search"
                  placeholder="Search title, category, or notes…"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') loadDashboard({ queryText: searchQuery });
                  }}
                />
              </div>
              <div className="terminal-toolbar-right">
                <button
                  type="button"
                  className="btn-ghost-mono"
                  onClick={() => loadDashboard({ queryText: searchQuery })}
                >
                  APPLY SEARCH
                </button>
                {(activeCategory !== 'ALL' || searchQuery) ? (
                  <button
                    type="button"
                    className="btn-ghost-mono"
                    onClick={() => {
                      setActiveCategory('ALL');
                      setSearchQuery('');
                      loadDashboard({ category: 'ALL', queryText: '' });
                    }}
                  >
                    RESET
                  </button>
                ) : null}
                <button type="button" className="btn-ghost-mono" onClick={handleExportCsv}>
                  EXPORT CSV
                </button>
              </div>
            </div>

            <div className="terminal-panel">
              <aside className="terminal-rail" aria-label="Category filters">
                <div>
                  <div className="rail-header">
                    <span className="scan-dot" aria-hidden="true" />
                    <span className="rail-title">LEDGER // FILTER</span>
                  </div>
                  <div className="rail-filters" role="tablist" aria-label="Filter by category">
                    {railCategories.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        role="tab"
                        aria-selected={activeCategory === cat}
                        className={`rail-filter-btn ${activeCategory === cat ? 'active' : ''}`}
                        onClick={() => setActiveCategory(cat)}
                      >
                        <span>{cat}</span>
                      </button>
                    ))}
                  </div>
                </div>
                <div className="rail-footer">
                  <div>
                    <span className="rail-stat-label">VISIBLE TOTAL</span>
                    <strong className="rail-stat-value">{formatter.format(visibleSubtotal)}</strong>
                  </div>
                  <div>
                    <span className="rail-stat-label">API ENDPOINT</span>
                    <span className="rail-engine">{API_BASE_URL}</span>
                  </div>
                </div>
              </aside>

              <div>
                <div className="terminal-stream-head" aria-hidden="true">
                  <span>IDX</span>
                  <span>TRANSACTION / TIMESTAMP</span>
                  <span className="col-amt">AMOUNT</span>
                  <span>CATEGORY</span>
                  <span className="col-act">OPS</span>
                </div>

                {expenses.length === 0 ? (
                  <div className="empty-state">
                    <strong>No transactions in current view</strong>
                    <p>Record an expense or clear active filters to inspect your ledger.</p>
                    <button type="button" className="btn-secondary-sm" onClick={handleOpenNewExpense}>
                      + Record expense
                    </button>
                  </div>
                ) : (
                  expenses.map((item, index) => {
                    const isConfirming = String(pendingDeleteId) === String(item.id);
                    return (
                      <article
                        className="expense-row"
                        key={item.id}
                        data-reveal=""
                        data-reveal-delay={Math.min(180, index * 30)}
                      >
                        <span className="row-idx">{String(index + 1).padStart(2, '0')}</span>
                        <div className="row-main">
                          <span className="row-title">{item.title}</span>
                          <span className="row-meta">
                            {item.timestamp_label || item.expense_date}
                            {item.notes ? ` · ${item.notes}` : ''}
                          </span>
                        </div>
                        <span className="row-amount">{formatter.format(item.amount)}</span>
                        <div className="row-category-cell">
                          <span className="cat-dot" style={{ background: categoryColor(item.category, index) }} />
                          <span className="row-category-tag">{item.category}</span>
                        </div>
                        <div className="row-actions">
                          <button type="button" className="row-action-btn" onClick={() => handleEditExpense(item)}>
                            Edit
                          </button>
                          <button
                            type="button"
                            className={`row-action-btn delete ${isConfirming ? 'confirming' : ''}`}
                            onClick={() => handleDeleteExpense(item)}
                          >
                            {isConfirming ? 'Sure?' : 'Del'}
                          </button>
                        </div>
                      </article>
                    );
                  })
                )}
              </div>
            </div>

            <div className="velocity-analytics-grid">
              <ComboExpenseChart
                expenses={expenses}
                budget={budgetValue}
                animationTick={comboTick}
                theme={theme}
              />
              <BehavioralFrequencyPanel
                expenses={expenses}
                budget={budgetValue}
                animationTick={comboTick}
                theme={theme}
              />
            </div>
          </div>
        </section>

        {/* ANALYTICS CHARTS */}
        <section id="analytics" className="section-block">
          <div className="container">
            <div className="section-head" data-reveal="">
              <h2 className="section-title">
                <span className="w-med">Capital allocation.</span>{' '}
                <span className="w-light">Category mix &amp; 6-month velocity.</span>
              </h2>
            </div>

            <div className="analytics-grid" data-reveal="">
              <article className="analytics-panel">
                <div>
                  <p className="mono-kicker">DISTRIBUTION // ACTIVE MONTH</p>
                  <h3>Category Breakdown</h3>
                </div>
                <div className="chart-canvas-wrap">
                  {categoryChart.values?.length ? (
                    <Doughnut data={categoryChartData} options={chartLegendOptions} />
                  ) : (
                    <p className="footer-tagline">Add expenses to view category breakdown.</p>
                  )}
                </div>
              </article>

              <article className="analytics-panel">
                <div>
                  <p className="mono-kicker">TRAJECTORY // 6 MONTHS</p>
                  <h3>Monthly Spend vs Budget</h3>
                </div>
                <div className="chart-canvas-wrap">
                  <Line data={historyChartData} options={lineChartOptions} />
                </div>
              </article>
            </div>
          </div>
        </section>

        {/* TRANSLUCENT ACTION TILES */}
        <section id="tools" className="section-block tools-section">
          <div className="container">
            <div className="tools-stage">
              <div className="tools-glow" data-depth="0.1" aria-hidden="true">
                <span className="tools-orb tools-orb-violet" />
                <span className="tools-orb tools-orb-mint" />
                <div className="tools-wireframe" />
              </div>

              <div className="tools-header" data-reveal="">
                <h2 className="section-title">
                  <span className="w-med">Precision tools.</span>{' '}
                  <span className="w-light">Built for daily financial clarity.</span>
                </h2>
                <p className="tools-support">
                  Adjust monthly caps, analyze category velocity, or export clean CSV ledgers straight from the browser.
                </p>
              </div>

              <div className="action-grid">
                <button
                  type="button"
                  className="action-tile"
                  data-reveal=""
                  data-reveal-delay="0"
                  data-shimmer=""
                  onClick={() => setBudgetModalOpen(true)}
                >
                  <span className="shimmer-ring" aria-hidden="true" />
                  <svg width="40" height="40" viewBox="0 0 40 40" fill="none" aria-hidden="true">
                    <rect x="6" y="8" width="28" height="24" rx="4" stroke="#ffffff" strokeWidth="1.6" />
                    <path d="M6 15H34" stroke="#ffffff" strokeWidth="1.6" />
                    <path d="M12 22H20M12 26H17" stroke="#14f195" strokeWidth="1.8" strokeLinecap="round" />
                  </svg>
                  <span className="action-tile-copy">
                    <strong>Budget Planner</strong>
                    <span>Set monthly spending limits and recalculate safe daily rupee runway.</span>
                  </span>
                  <span className="action-tile-meta">OPEN PLANNER ↗</span>
                </button>

                <a className="action-tile" href="#analytics" data-reveal="" data-reveal-delay="75" data-shimmer="">
                  <span className="shimmer-ring" aria-hidden="true" />
                  <svg width="40" height="40" viewBox="0 0 40 40" fill="none" aria-hidden="true">
                    <circle cx="20" cy="20" r="13" stroke="#ffffff" strokeWidth="1.6" />
                    <path d="M20 7V20L30 26" stroke="#9945ff" strokeWidth="1.8" strokeLinecap="round" />
                    <path d="M20 20L11 28" stroke="#14f195" strokeWidth="1.8" strokeLinecap="round" />
                  </svg>
                  <span className="action-tile-copy">
                    <strong>Category Breakdown</strong>
                    <span>Inspect category share and 6-month spending velocity charts.</span>
                  </span>
                  <span className="action-tile-meta">VIEW CHARTS ↓</span>
                </a>

                <button
                  type="button"
                  className="action-tile"
                  data-reveal=""
                  data-reveal-delay="150"
                  data-shimmer=""
                  onClick={handleExportCsv}
                >
                  <span className="shimmer-ring" aria-hidden="true" />
                  <svg width="40" height="40" viewBox="0 0 40 40" fill="none" aria-hidden="true">
                    <path
                      d="M20 7V24M20 24L13.5 17.5M20 24L26.5 17.5"
                      stroke="#14f195"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <path
                      d="M8 26V30C8 31.6569 9.34315 33 11 33H29C30.6569 33 32 31.6569 32 30V26"
                      stroke="#ffffff"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                    />
                  </svg>
                  <span className="action-tile-copy">
                    <strong>CSV Export</strong>
                    <span>Download a clean spreadsheet of your active month&apos;s transactions.</span>
                  </span>
                  <span className="action-tile-meta">EXPORT LEDGER ↓</span>
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* BUILT BY / CORE TEAM */}
        <section id="team" className="section-block team-section">
          <div className="team-glow" data-depth="0.14" aria-hidden="true">
            <span className="team-orb team-orb-violet" />
            <span className="team-orb team-orb-mint" />
          </div>

          <div className="container">
            <div className="section-head team-head" data-reveal="">
              <div>
                <p className="mono-kicker team-kicker">
                  <span className="scan-dot" aria-hidden="true" />
                  BUILT BY // CORE TEAM
                </p>
                <h2 className="section-title">
                  <span className="w-med">Three builders.</span>{' '}
                  <span className="w-light">One relentless ledger.</span>
                </h2>
              </div>
              <p className="team-support">
                Spendbook is designed, engineered, and shipped by a three-person core team building faster, more honest money tools.
              </p>
            </div>

            <div className="team-grid">
              {CORE_TEAM.map((member) => (
                <div
                  className={`team-card-wrap ${member.isCreator ? 'team-card-wrap-creator' : ''}`}
                  key={member.name}
                  data-reveal=""
                  data-reveal-delay={member.delay}
                >
                  {member.isCreator ? <span className="creator-halo" aria-hidden="true" /> : null}
                  {member.isCreator ? (
                    <article className="team-card team-card-creator" data-tilt="" data-shimmer="">
                      <div className="team-card-surface">
                        <span className="team-card-glow" aria-hidden="true" />
                        <div className="team-card-top">
                          <span className="team-index">{member.index}</span>
                          <span className="creator-badge">
                            <span className="status-pulse" aria-hidden="true" />
                            {member.badge}
                          </span>
                        </div>
                        <div className="team-avatar team-avatar-creator" aria-hidden="true">
                          <span className="team-avatar-ring" />
                          <span className="team-avatar-core">{member.initial}</span>
                        </div>
                        <div className="creator-identity">
                          <h3 className="team-name">{member.name}</h3>
                          <p className="creator-role">{member.role}</p>
                          <span className="creator-signature-line" aria-hidden="true" />
                        </div>
                        <p className="team-bio">{member.bio}</p>
                        <div className="team-meta creator-meta">
                          <span>SPENDBOOK // CREATOR</span>
                          <span aria-hidden="true">✦</span>
                        </div>
                      </div>
                    </article>
                  ) : (
                    <article className="team-card" data-tilt="" data-shimmer="">
                      <span className="team-card-glow" aria-hidden="true" />
                      <span className="shimmer-ring" aria-hidden="true" />
                      <div className="team-card-top">
                        <span className="team-index">{member.index}</span>
                        <span className="team-status">
                          <span className="status-pulse" aria-hidden="true" />
                          SHIPPING
                        </span>
                      </div>
                      <div className="team-avatar" aria-hidden="true">
                        <span className="team-avatar-ring" />
                        <span className="team-avatar-core">{member.initial}</span>
                      </div>
                      <h3 className="team-name">{member.name}</h3>
                      <span className="team-badge">{member.badge}</span>
                      <p className="team-bio">{member.bio}</p>
                      <div className="team-meta">
                        <span>SPENDBOOK // 2026</span>
                        <span aria-hidden="true">→</span>
                      </div>
                    </article>
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* MONUMENTAL CONTOUR FOOTER */}
      <footer className="site-footer">
        <div className="footer-container">
          <div className="footer-grid">
            <div className="footer-col">
              <a className="brand" href="#top">
                <BrandGlyph />
                <span className="brand-name">Spendbook</span>
              </a>
              <p className="footer-tagline">Luminous dark-mode expense ledger connected to your live API.</p>
            </div>
            <div className="footer-col">
              <h3 className="footer-label">WORKSPACE</h3>
              <a href="#metrics">Live Telemetry</a>
              <a href="#terminal">Ledger Terminal</a>
              <a href="#analytics">Analytics</a>
              <a href="#tools">Control Tools</a>
              <a href="#team">Core Team</a>
            </div>
            <div className="footer-col">
              <h3 className="footer-label">ACTIONS</h3>
              <button type="button" className="footer-link-btn" onClick={handleOpenNewExpense}>
                Record Expense
              </button>
              <button type="button" className="footer-link-btn" onClick={() => setBudgetModalOpen(true)}>
                Budget Planner
              </button>
              <button type="button" className="footer-link-btn" onClick={handleExportCsv}>
                Export CSV
              </button>
            </div>
            <div className="footer-col">
              <h3 className="footer-label">API STATUS</h3>
              <p className="footer-tagline">Connected endpoint: {API_BASE_URL}</p>
              <p className="footer-tagline">{loading ? 'Refreshing metrics…' : 'Ready for live writes.'}</p>
            </div>
          </div>

          <div className="footer-legal">
            <span>© 2026 Spendbook Expense Ledger</span>
            <span className="footer-mono-meta">LUMINOUS MARKET MACHINERY · REACT + VITE</span>
          </div>
        </div>

        <div className="contour-sculpture" aria-hidden="true">
          <div className="contour-fade" />
          <svg className="contour-svg" viewBox="0 0 1600 320" preserveAspectRatio="xMidYMin slice" fill="none">
            <g
              fontFamily="Inter, Helvetica, Arial, sans-serif"
              fontWeight="700"
              letterSpacing="-0.02em"
              textAnchor="middle"
            >
              {CONTOUR_OFFSETS.map((layer, index) => (
                <g
                  key={index}
                  transform={`translate(${layer.x}, ${layer.y})`}
                  stroke={layer.stroke}
                  strokeWidth={layer.width}
                >
                  <text x="800" y="236" fontSize="226">SPENDBOOK</text>
                </g>
              ))}
            </g>
          </svg>
        </div>
      </footer>

      {/* BUDGET PLANNER MODAL */}
      {budgetModalOpen ? (
        <div className="modal-backdrop" onClick={() => setBudgetModalOpen(false)}>
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <div className="editorial-form-head">
              <div>
                <p className="mono-kicker">BUDGET PLANNER // {activeMonth}</p>
                <h3>Set monthly budget</h3>
              </div>
              <button type="button" className="icon-close" onClick={() => setBudgetModalOpen(false)}>
                ✕
              </button>
            </div>
            <p className="modal-desc">
              Configure your monthly rupee allocation. Balance, utilization, and savings rate update immediately.
            </p>
            <form onSubmit={handleSaveBudget}>
              <div className="field">
                <label htmlFor="budgetAmount">MONTHLY BUDGET (INR ₹)</label>
                <input
                  id="budgetAmount"
                  type="number"
                  min="0"
                  max={MAX_AMOUNT}
                  step="0.01"
                  value={budgetAmount}
                  onChange={(e) => setBudgetAmount(e.target.value)}
                  required
                />
              </div>
              <div className="quick-cats" style={{ marginTop: '12px' }}>
                {[25000, 50000, 75000, 100000].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    className="quick-cat-chip"
                    onClick={() => setBudgetAmount(String(preset))}
                  >
                    ₹{preset.toLocaleString('en-IN')}
                  </button>
                ))}
              </div>
              <div className="modal-actions">
                <button type="button" className="btn-secondary-sm" onClick={() => setBudgetModalOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn-primary btn-primary-sm">
                  <span>Save budget</span>
                  <span className="btn-circle btn-circle-sm" aria-hidden="true">→</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default App;
