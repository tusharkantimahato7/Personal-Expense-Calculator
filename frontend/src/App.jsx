import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from './api';
import ComboExpenseChart from './ComboExpenseChart';
import BehavioralFrequencyPanel from './BehavioralFrequencyPanel';
import ThemeToggleSwitch from './ThemeToggleSwitch';

const STORAGE_KEY = 'spendbook_vault_v2';
const DEFAULT_MONTH = '2026-12';
const DEFAULT_BUDGET = 50000;
const MAX_AMOUNT = 100000000;
const CATEGORIES = ['Food', 'Bills', 'Travel', 'Tech', 'Other'];
const TABS = [
  ['overview', 'Overview'],
  ['metrics', 'Metrics'],
  ['ledger', 'Ledger'],
  ['breakdown', 'Breakdown'],
  ['tools', 'Tools'],
  ['team', 'Team'],
];
const MONTH_OPTIONS = [
  ['2026-12', 'December 2026'],
  ['2026-11', 'November 2026'],
  ['2026-10', 'October 2026'],
  ['all', 'All Months'],
];
const MONTH_LABELS = Object.fromEntries(MONTH_OPTIONS);

const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const round2 = (v) => Math.round((Number(v) + Number.EPSILON) * 100) / 100;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const easeOutExpo = (x) => (x >= 1 ? 1 : 1 - Math.pow(2, -10 * x));

function formatINR(amount) {
  const n = Number(amount);
  return Number.isFinite(n) ? inrFormatter.format(n) : inrFormatter.format(0);
}

function normalizeCategory(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (!s) return 'Other';
  if (s.includes('food') || s.includes('drink') || s.includes('coffee') || s.includes('grocer')) return 'Food';
  if (s.includes('bill') || s.includes('util') || s.includes('rent') || s.includes('hous')) return 'Bills';
  if (s.includes('travel') || s.includes('transp') || s.includes('metro') || s.includes('cab')) return 'Travel';
  if (s.includes('tech') || s.includes('dev') || s.includes('hardw') || s.includes('shop')) return 'Tech';
  if (CATEGORIES.includes(String(raw).trim())) return String(raw).trim();
  return 'Other';
}

function formatDateDisplay(isoDate) {
  const parts = String(isoDate || '').split('-');
  if (parts.length !== 3) return isoDate || '—';
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${parts[2]} ${months[Number(parts[1]) - 1] || parts[1]} ${parts[0]}`;
}

function getTodayISO(preferredMonth) {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const todayYm = `${y}-${m}`;
  if (preferredMonth && preferredMonth !== 'all' && preferredMonth !== todayYm) {
    const [py, pm] = preferredMonth.split('-').map(Number);
    const maxD = new Date(py, pm, 0).getDate();
    return `${preferredMonth}-${String(Math.min(Number(d), maxD)).padStart(2, '0')}`;
  }
  return `${y}-${m}-${d}`;
}

function getDaysRemaining(ym) {
  if (ym === 'all') return 30;
  const [y, m] = String(ym || DEFAULT_MONTH).split('-').map(Number);
  if (!y || !m) return 30;
  const totalDays = new Date(y, m, 0).getDate();
  const now = new Date();
  const todayYm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  return ym === todayYm ? Math.max(1, totalDays - now.getDate() + 1) : totalDays;
}

function csvSafeCell(value) {
  const raw = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

function createStarterVault() {
  return {
    version: 2,
    currency: 'INR',
    nextId: 400,
    budgets: {
      '2026-12': DEFAULT_BUDGET,
      '2026-11': DEFAULT_BUDGET,
      '2026-10': DEFAULT_BUDGET,
    },
    expenses: [
      { id: 101, title: 'Fiber Broadband & Power Bill', category: 'Bills', amount: 4250, expense_date: '2026-12-08', notes: '300 Mbps fiber + electricity utility' },
      { id: 102, title: 'Cloud Server & Dev Tools Suite', category: 'Tech', amount: 3400, expense_date: '2026-12-07', notes: 'Monthly compute & IDE licenses' },
      { id: 103, title: 'Weekly Fresh Market & Groceries', category: 'Food', amount: 2850, expense_date: '2026-12-06', notes: 'Organic produce, grains, dairy' },
      { id: 104, title: 'Metro Smart Card & Airport Cab', category: 'Travel', amount: 2150, expense_date: '2026-12-05', notes: 'Transit top-up + express drop' },
      { id: 105, title: 'Artisan Pour-Over & Team Lunch', category: 'Food', amount: 1250, expense_date: '2026-12-04', notes: 'Roastery sprint review lunch' },
      { id: 106, title: 'Mechanical Keycaps & USB-C Hub', category: 'Tech', amount: 1100, expense_date: '2026-12-03', notes: 'Desk dock upgrade' },
      { id: 107, title: 'Gym Pass & Pharmacy Essentials', category: 'Other', amount: 750, expense_date: '2026-12-02', notes: 'Wellness & recovery supplies' },
      { id: 201, title: 'Apartment Maintenance & Utilities', category: 'Bills', amount: 14800, expense_date: '2026-11-24', notes: 'Monthly society & energy bill' },
      { id: 202, title: '27-inch 4K Monitor Stand & SSD', category: 'Tech', amount: 9400, expense_date: '2026-11-19', notes: '2TB NVMe backup drive' },
      { id: 203, title: 'Intercity Flight & Cab Transfers', category: 'Travel', amount: 5600, expense_date: '2026-11-15', notes: 'Conference roundtrip fare' },
      { id: 204, title: 'Groceries & Pantry Restock', category: 'Food', amount: 3450, expense_date: '2026-11-11', notes: 'Bi-weekly market run' },
      { id: 205, title: 'Dinner with Co-Builders', category: 'Food', amount: 1950, expense_date: '2026-11-08', notes: 'Release celebration meal' },
      { id: 206, title: 'Annual Books & Stationery', category: 'Other', amount: 1200, expense_date: '2026-11-04', notes: 'Design systems monographs' },
      { id: 301, title: 'Broadband, Gas & Electricity', category: 'Bills', amount: 9800, expense_date: '2026-10-25', notes: 'Consolidated monthly utilities' },
      { id: 302, title: 'Supermarket & Fresh Produce', category: 'Food', amount: 5400, expense_date: '2026-10-20', notes: 'Monthly staples & fruits' },
      { id: 303, title: 'Audio Interface & Cables', category: 'Tech', amount: 4600, expense_date: '2026-10-14', notes: 'Studio mic desk setup' },
      { id: 304, title: 'Train Tickets & City Commute', category: 'Travel', amount: 3100, expense_date: '2026-10-09', notes: 'Weekend rail booking' },
      { id: 305, title: 'Health Checkup & Vitamins', category: 'Other', amount: 2000, expense_date: '2026-10-03', notes: 'Preventive diagnostics' },
    ],
  };
}

function readLocalVault() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.expenses) && parsed.budgets) return parsed;
    }
  } catch (_err) {
    // ignore
  }
  const starter = createStarterVault();
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(starter));
  } catch (_err) {
    // ignore
  }
  return starter;
}

function writeLocalVault(vault) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(vault));
  } catch (_err) {
    // ignore
  }
}

function useAnimatedNumber(target, formatterFn) {
  const [display, setDisplay] = useState(() => formatterFn(target));
  const prevRef = useRef(0);

  useEffect(() => {
    const next = Number.isFinite(Number(target)) ? Number(target) : 0;
    const startVal = prevRef.current;
    prevRef.current = next;

    const reduced = typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced || Math.abs(next - startVal) < 0.005) {
      setDisplay(formatterFn(next));
      return undefined;
    }

    let rafId = null;
    const startTs = performance.now();
    const tick = (now) => {
      const t = clamp((now - startTs) / 500, 0, 1);
      const val = startVal + (next - startVal) * easeOutExpo(t);
      setDisplay(t >= 1 ? formatterFn(next) : formatterFn(val));
      if (t < 1) rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [target, formatterFn]);

  return display;
}

export default function App() {
  const [vaultMode, setVaultMode] = useState('local');
  const [activeView, setActiveView] = useState('overview');
  const [activeMonth, setActiveMonth] = useState(DEFAULT_MONTH);
  const [vault, setVault] = useState(() => readLocalVault());
  const [apiExpenses, setApiExpenses] = useState(null);
  const [apiBudget, setApiBudget] = useState(null);

  const [activeCategory, setActiveCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('newest');
  const [animTick, setAnimTick] = useState(1);

  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [budgetModalOpen, setBudgetModalOpen] = useState(false);
  const [inlineBudgetOpen, setInlineBudgetOpen] = useState(false);
  const [inlineBudgetVal, setInlineBudgetVal] = useState(String(DEFAULT_BUDGET));

  const [formState, setFormState] = useState({
    id: '',
    title: '',
    amount: '',
    category: 'Food',
    expense_date: getTodayISO(DEFAULT_MONTH),
    notes: '',
  });
  const [formError, setFormError] = useState('');
  const [budgetInput, setBudgetInput] = useState(String(DEFAULT_BUDGET));
  const [budgetError, setBudgetError] = useState('');
  const [toasts, setToasts] = useState([]);

  /* === THEME TOGGLE BUTTON START === */
  const [theme, setTheme] = useState(() => {
    try {
      return window.localStorage.getItem('spendbook_theme_v1') === 'light' ? 'light' : 'dark';
    } catch (_err) {
      return 'dark';
    }
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'light' ? '#F8FAFC' : '#0E1117');
    try {
      window.localStorage.setItem('spendbook_theme_v1', theme);
    } catch (_err) {
      // ignore
    }
  }, [theme]);
  /* === THEME TOGGLE BUTTON END === */

  const desktopTabsRef = useRef(null);
  const desktopIndRef = useRef(null);
  const mobileTabsRef = useRef(null);
  const mobileIndRef = useRef(null);
  const progressBarRef = useRef(null);
  const importInputRef = useRef(null);

  const pushToast = useCallback((message, tone = 'mint', undoAction = null) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, tone, undoAction }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, undoAction ? 5200 : 3000);
  }, []);

  // Optional seamless Flask API sync if reachable; falls back quietly to Local Vault
  const refreshRemoteIfAvailable = useCallback(async (ym) => {
    if (ym === 'all') return;
    try {
      const [bRes, eRes] = await Promise.all([
        api.getBudget(ym),
        api.getExpenses({ month: ym }),
      ]);
      setVaultMode('api');
      setApiBudget(Number(bRes?.amount || DEFAULT_BUDGET));
      setApiExpenses(
        (Array.isArray(eRes?.items) ? eRes.items : []).map((item) => ({
          id: item.id,
          title: String(item.title || ''),
          category: normalizeCategory(item.category),
          amount: round2(Number(item.amount || 0)),
          expense_date: String(item.expense_date || ''),
          notes: String(item.notes || ''),
        })),
      );
    } catch (_err) {
      setVaultMode('local');
      setApiExpenses(null);
      setApiBudget(null);
    }
  }, []);

  useEffect(() => {
    refreshRemoteIfAvailable(activeMonth);
  }, [activeMonth, refreshRemoteIfAvailable]);

  const monthExpenses = useMemo(() => {
    if (vaultMode === 'api' && activeMonth !== 'all' && Array.isArray(apiExpenses)) {
      return apiExpenses;
    }
    if (activeMonth === 'all') return vault.expenses;
    return vault.expenses.filter((e) => String(e.expense_date || '').startsWith(activeMonth));
  }, [vaultMode, activeMonth, apiExpenses, vault.expenses]);

  const currentBudget = useMemo(() => {
    if (vaultMode === 'api' && activeMonth !== 'all' && apiBudget !== null) {
      return apiBudget;
    }
    if (activeMonth === 'all') {
      const sum = Object.values(vault.budgets || {}).reduce((acc, v) => acc + Number(v || 0), 0);
      return sum > 0 ? round2(sum) : DEFAULT_BUDGET * 3;
    }
    return Number(vault.budgets?.[activeMonth] ?? DEFAULT_BUDGET);
  }, [vaultMode, activeMonth, apiBudget, vault.budgets]);

  const metrics = useMemo(() => {
    const totalSpent = round2(monthExpenses.reduce((sum, e) => sum + Number(e.amount || 0), 0));
    const budget = round2(currentBudget > 0 ? currentBudget : DEFAULT_BUDGET);
    const remaining = round2(budget - totalSpent);
    const utilizedPct = budget > 0 ? round2((totalSpent / budget) * 100) : 0;
    const remainingPct = clamp(round2(100 - utilizedPct), 0, 100);
    const daysLeft = getDaysRemaining(activeMonth);
    const dailyAllowance = remaining > 0 ? round2(remaining / daysLeft) : 0;
    const avgTx = monthExpenses.length > 0 ? round2(totalSpent / monthExpenses.length) : 0;

    let stage = 'safe';
    let stageLabel = 'SAFE RUNWAY';
    let balanceBadge = 'HEALTHY';
    let balanceBadgeClass = 'kpi-badge-mint';
    if (utilizedPct >= 90) {
      stage = 'alert';
      stageLabel = 'BUDGET ALERT';
      balanceBadge = remaining < 0 ? 'OVER CAP' : 'CRITICAL';
      balanceBadgeClass = 'kpi-badge-coral';
    } else if (utilizedPct >= 65) {
      stage = 'caution';
      stageLabel = 'CAUTION THRESHOLD';
      balanceBadge = 'WATCH PACE';
      balanceBadgeClass = 'kpi-badge-amber';
    }

    const catTotals = new Map();
    monthExpenses.forEach((e) => {
      catTotals.set(e.category, round2((catTotals.get(e.category) || 0) + Number(e.amount || 0)));
    });
    const topEntry = Array.from(catTotals.entries()).sort((a, b) => b[1] - a[1])[0] || null;

    return {
      totalSpent, budget, remaining, utilizedPct, remainingPct,
      daysLeft, dailyAllowance, avgTx, stage, stageLabel,
      balanceBadge, balanceBadgeClass, topEntry,
    };
  }, [monthExpenses, currentBudget, activeMonth]);

  const categoryCounts = useMemo(() => {
    const counts = { All: monthExpenses.length };
    CATEGORIES.forEach((c) => { counts[c] = 0; });
    monthExpenses.forEach((e) => {
      const c = CATEGORIES.includes(e.category) ? e.category : 'Other';
      counts[c] = (counts[c] || 0) + 1;
    });
    return counts;
  }, [monthExpenses]);

  const filteredExpenses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = monthExpenses.filter((item) => {
      if (activeCategory !== 'All' && item.category !== activeCategory) return false;
      if (q && !`${item.title} ${item.notes || ''} ${item.category}`.toLowerCase().includes(q)) return false;
      return true;
    });
    if (sortBy === 'highest') {
      list.sort((a, b) => Number(b.amount) - Number(a.amount) || String(b.expense_date).localeCompare(String(a.expense_date)));
    } else if (sortBy === 'lowest') {
      list.sort((a, b) => Number(a.amount) - Number(b.amount) || String(b.expense_date).localeCompare(String(a.expense_date)));
    } else {
      list.sort((a, b) => String(b.expense_date).localeCompare(String(a.expense_date)) || Number(b.id) - Number(a.id));
    }
    return list;
  }, [monthExpenses, activeCategory, searchQuery, sortBy]);

  const filteredSum = useMemo(
    () => round2(filteredExpenses.reduce((sum, e) => sum + Number(e.amount || 0), 0)),
    [filteredExpenses],
  );

  // 500ms easeOutExpo animated counters
  const fmtPct = useCallback((v) => `${Number(v).toFixed(1)}%`, []);
  const animBudget = useAnimatedNumber(metrics.budget, formatINR);
  const animSpent = useAnimatedNumber(metrics.totalSpent, formatINR);
  const animRemaining = useAnimatedNumber(metrics.remaining, formatINR);
  const animDaily = useAnimatedNumber(metrics.dailyAllowance, formatINR);
  const animRunwayPct = useAnimatedNumber(metrics.remainingPct, fmtPct);

  // Sliding tab underline indicator
  const syncIndicators = useCallback(() => {
    const move = (track, ind, selector) => {
      if (!track || !ind) return;
      const btn = track.querySelector(selector);
      if (!btn) return;
      ind.style.width = `${btn.offsetWidth}px`;
      ind.style.transform = `translate3d(${btn.offsetLeft}px, 0, 0)`;
    };
    move(desktopTabsRef.current, desktopIndRef.current, `[data-view="${activeView}"]`);
    move(mobileTabsRef.current, mobileIndRef.current, `[data-view="${activeView}"]`);
  }, [activeView]);

  useEffect(() => {
    syncIndicators();
    window.addEventListener('resize', syncIndicators, { passive: true });
    return () => window.removeEventListener('resize', syncIndicators);
  }, [syncIndicators]);

  // 2px Scroll Progress Hairline
  useEffect(() => {
    let ticking = false;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(() => {
        ticking = false;
        if (!progressBarRef.current) return;
        const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
        progressBarRef.current.style.transform = `scaleX(${clamp(window.scrollY / maxScroll, 0, 1).toFixed(4)})`;
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const openExpenseModal = useCallback((existing = null) => {
    setFormError('');
    if (existing) {
      setFormState({
        id: String(existing.id),
        title: existing.title || '',
        amount: String(existing.amount || ''),
        category: normalizeCategory(existing.category),
        expense_date: existing.expense_date || getTodayISO(activeMonth),
        notes: existing.notes || '',
      });
    } else {
      setFormState({
        id: '',
        title: '',
        amount: '',
        category: 'Food',
        expense_date: getTodayISO(activeMonth === 'all' ? DEFAULT_MONTH : activeMonth),
        notes: '',
      });
    }
    setExpenseModalOpen(true);
  }, [activeMonth]);

  // Keyboard shortcuts: N = Record Expense, Escape = Close modals
  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        setExpenseModalOpen(false);
        setBudgetModalOpen(false);
        setInlineBudgetOpen(false);
        return;
      }
      if ((event.key === 'n' || event.key === 'N') && !event.ctrlKey && !event.metaKey && !event.altKey) {
        const tag = (document.activeElement?.tagName || '').toLowerCase();
        if (['input', 'textarea', 'select'].includes(tag)) return;
        if (!expenseModalOpen && !budgetModalOpen) {
          event.preventDefault();
          openExpenseModal(null);
        }
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [expenseModalOpen, budgetModalOpen, openExpenseModal]);

  const persistExpense = useCallback(async (id, payload) => {
    const clean = {
      title: String(payload.title || '').trim(),
      category: normalizeCategory(payload.category),
      amount: round2(Number(payload.amount || 0)),
      expense_date: String(payload.expense_date || getTodayISO(activeMonth)),
      notes: String(payload.notes || '').trim(),
    };

    if (vaultMode === 'api') {
      if (id) await api.updateExpense(id, clean);
      else await api.createExpense(clean);
      await refreshRemoteIfAvailable(activeMonth);
    } else {
      setVault((prev) => {
        const next = {
          ...prev,
          budgets: { ...prev.budgets },
          expenses: [...prev.expenses],
        };
        if (id) {
          next.expenses = next.expenses.map((item) => (String(item.id) === String(id) ? { ...item, ...clean } : item));
        } else {
          const nextId = Number(next.nextId || 400);
          next.nextId = nextId + 1;
          next.expenses.unshift({ id: nextId, ...clean });
        }
        const ym = clean.expense_date.slice(0, 7);
        if (ym && next.budgets[ym] == null) next.budgets[ym] = DEFAULT_BUDGET;
        writeLocalVault(next);
        return next;
      });
    }
    setAnimTick((t) => t + 1);
  }, [vaultMode, activeMonth, refreshRemoteIfAvailable]);

  const handleDeleteExpense = useCallback(async (item) => {
    if (vaultMode === 'api') {
      await api.deleteExpense(item.id);
      await refreshRemoteIfAvailable(activeMonth);
    } else {
      setVault((prev) => {
        const next = { ...prev, expenses: prev.expenses.filter((e) => String(e.id) !== String(item.id)) };
        writeLocalVault(next);
        return next;
      });
    }
    setAnimTick((t) => t + 1);
    pushToast(`Deleted "${item.title.slice(0, 26)}"`, 'coral', () => {
      persistExpense(null, item);
      pushToast('Transaction restored', 'mint');
    });
  }, [vaultMode, activeMonth, refreshRemoteIfAvailable, pushToast, persistExpense]);

  const persistBudget = useCallback(async (amountRaw) => {
    const clean = round2(Number(amountRaw));
    if (!Number.isFinite(clean) || clean < 100 || clean > MAX_AMOUNT) {
      throw new Error('Enter a valid monthly budget between ₹100 and ₹10Cr.');
    }
    const targetMonth = activeMonth === 'all' ? DEFAULT_MONTH : activeMonth;
    if (vaultMode === 'api') {
      await api.saveBudget(targetMonth, clean);
      await refreshRemoteIfAvailable(activeMonth);
    } else {
      setVault((prev) => {
        const budgets = { ...prev.budgets };
        if (activeMonth === 'all') {
          const perMonth = round2(clean / 3);
          ['2026-12', '2026-11', '2026-10'].forEach((m) => { budgets[m] = perMonth; });
        } else {
          budgets[targetMonth] = clean;
        }
        const next = { ...prev, budgets };
        writeLocalVault(next);
        return next;
      });
    }
    setAnimTick((t) => t + 1);
    return clean;
  }, [vaultMode, activeMonth, refreshRemoteIfAvailable]);

  const handleQuickPreset = async (title, category, amount, notes) => {
    await persistExpense(null, {
      title,
      category,
      amount,
      expense_date: getTodayISO(activeMonth === 'all' ? DEFAULT_MONTH : activeMonth),
      notes,
    });
    pushToast(`Recorded ${formatINR(amount)} · ${title}`, 'mint');
  };

  const handleExpenseSubmit = async (event) => {
    event.preventDefault();
    const title = formState.title.trim();
    const amount = Number(formState.amount);
    if (!title) { setFormError('Please enter a description or merchant name.'); return; }
    if (!Number.isFinite(amount) || amount <= 0 || amount > MAX_AMOUNT) { setFormError('Please enter a valid rupee amount above ₹0.'); return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(formState.expense_date)) { setFormError('Please select a valid transaction date.'); return; }
    await persistExpense(formState.id || null, formState);
    setExpenseModalOpen(false);
    pushToast(formState.id ? `Updated "${title.slice(0, 24)}"` : `Expense recorded · ${formatINR(amount)}`, 'mint');
  };

  const handleBudgetSubmit = async (event) => {
    event.preventDefault();
    try {
      const saved = await persistBudget(budgetInput);
      setBudgetModalOpen(false);
      pushToast(`Monthly budget set to ${formatINR(saved)}`, 'mint');
    } catch (err) {
      setBudgetError(err.message || 'Enter a valid budget cap.');
    }
  };

  const downloadBlob = (filename, content, mimeType) => {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleExportCsv = () => {
    const items = [...monthExpenses].sort((a, b) => String(b.expense_date).localeCompare(String(a.expense_date)));
    const lines = items.map((item) => [
      csvSafeCell(item.expense_date),
      csvSafeCell(item.title),
      csvSafeCell(item.category),
      Number(item.amount || 0).toFixed(2),
    ].join(','));
    downloadBlob(`spendbook-ledger-${activeMonth}.csv`, ['Date,Title,Category,Amount_INR', ...lines].join('\r\n'), 'text/csv;charset=utf-8');
    pushToast(`Exported ${items.length} rows to CSV`, 'mint');
  };

  const handleExportJson = () => {
    const snapshot = {
      version: 2,
      app: 'Spendbook — Expense Ledger',
      currency: 'INR',
      budget: currentBudget,
      budgets: vault.budgets,
      expenses: vault.expenses,
      exportedAt: new Date().toISOString(),
    };
    downloadBlob(`spendbook-vault-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(snapshot, null, 2), 'application/json');
    pushToast('JSON Vault backup downloaded', 'violet');
  };

  const handleImportJson = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      if (text.length > 2 * 1024 * 1024) throw new Error('Backup file exceeds 2MB limit.');
      const parsed = JSON.parse(text);
      if (!parsed || !Array.isArray(parsed.expenses)) throw new Error('Invalid Spendbook backup: missing expenses array.');
      let nextId = 500;
      const sanitized = parsed.expenses
        .filter((e) => e && typeof e === 'object')
        .map((e) => {
          const amt = round2(Number(e.amount || 0));
          if (!Number.isFinite(amt) || amt <= 0 || amt > MAX_AMOUNT) return null;
          nextId += 1;
          return {
            id: Number.isFinite(Number(e.id)) && Number(e.id) > 0 ? Number(e.id) : nextId,
            title: String(e.title || 'Imported Entry').trim().slice(0, 120),
            category: normalizeCategory(e.category),
            amount: amt,
            expense_date: /^\d{4}-\d{2}-\d{2}$/.test(String(e.expense_date || '')) ? String(e.expense_date) : getTodayISO(DEFAULT_MONTH),
            notes: String(e.notes || '').trim().slice(0, 180),
          };
        })
        .filter(Boolean);
      const budgets = { '2026-12': DEFAULT_BUDGET, '2026-11': DEFAULT_BUDGET, '2026-10': DEFAULT_BUDGET };
      if (parsed.budgets && typeof parsed.budgets === 'object') {
        Object.entries(parsed.budgets).forEach(([k, v]) => {
          const num = round2(Number(v));
          if (/^\d{4}-\d{2}$/.test(k) && Number.isFinite(num) && num >= 100) budgets[k] = num;
        });
      }
      const restored = { version: 2, currency: 'INR', nextId: nextId + 10, budgets, expenses: sanitized };
      writeLocalVault(restored);
      setVault(restored);
      setAnimTick((t) => t + 1);
      pushToast(`Restored ${sanitized.length} transactions from backup`, 'mint');
    } catch (err) {
      pushToast(err.message || 'Could not import JSON backup', 'coral');
    }
  };

  const handleResetDemo = () => {
    const fresh = createStarterVault();
    writeLocalVault(fresh);
    setVault(fresh);
    setActiveMonth(DEFAULT_MONTH);
    setActiveCategory('All');
    setSearchQuery('');
    setAnimTick((t) => t + 1);
    pushToast('Starter INR demo vault restored', 'violet');
  };

  const isOverview = activeView === 'overview';
  const showSection = (name) => isOverview || activeView === name;

  return (
    <>
      <div className="ambient-stage" aria-hidden="true">
        <div className="ambient-mesh ambient-mesh-violet" />
        <div className="ambient-mesh ambient-mesh-mint" />
        <div className="ambient-grid" />
      </div>

      {/* A. Sticky Top Navigation Bar */}
      <header className="top-nav">
        <div className="nav-inner">
          <div className="nav-brand-group">
            <a
              href="#hero"
              className="nav-brand"
              onClick={(e) => { e.preventDefault(); setActiveView('overview'); }}
              aria-label="Spendbook Expense Ledger home"
            >
              <span className="vault-mark" aria-hidden="true">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                  <rect x="2.5" y="2.5" width="19" height="19" rx="5.5" stroke="url(#vaultStrokeReact)" strokeWidth="1.8" />
                  <path d="M7.5 12H16.5M12 7.5V16.5" stroke="rgba(243,244,246,0.22)" strokeWidth="1.2" strokeLinecap="round" />
                  <circle cx="12" cy="12" r="3.4" fill="#10B981" />
                  <circle cx="12" cy="12" r="1.4" fill="#0E1117" />
                  <defs>
                    <linearGradient id="vaultStrokeReact" x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
                      <stop stopColor="#8B5CF6" />
                      <stop offset="1" stopColor="#10B981" />
                    </linearGradient>
                  </defs>
                </svg>
              </span>
              <span className="brand-wordmark">Spendbook</span>
            </a>
            <span className="brand-pill">EXPENSE LEDGER</span>
          </div>

          <nav className="nav-tabs" aria-label="Workspace views">
            <div ref={desktopTabsRef} className="nav-tabs-track" role="tablist">
              {TABS.map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  data-view={key}
                  aria-selected={activeView === key}
                  className={`nav-tab ${activeView === key ? 'is-active' : ''}`}
                  onClick={() => setActiveView(key)}
                >
                  {label}
                </button>
              ))}
              <span ref={desktopIndRef} className="nav-tab-indicator" aria-hidden="true" />
            </div>
          </nav>

          <div className="nav-controls">
            <label className="month-select-wrap" htmlFor="month-select">
              <span className="sr-only">Select active month</span>
              <select
                id="month-select"
                className="month-select"
                value={activeMonth}
                onChange={(e) => {
                  setActiveMonth(e.target.value);
                  setActiveCategory('All');
                  setAnimTick((t) => t + 1);
                  pushToast(`Viewing ${MONTH_LABELS[e.target.value] || e.target.value}`, 'violet');
                }}
              >
                {MONTH_OPTIONS.map(([val, label]) => (
                  <option key={val} value={val}>{label}</option>
                ))}
              </select>
              <svg className="select-chevron" width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <path d="M4 6L8 10L12 6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </label>

            <div className="vault-status-pill" title="Data stored privately in your local vault">
              <span className="status-pulse-dot" aria-hidden="true" />
              <span>{vaultMode === 'api' ? 'FLASK API' : 'LOCAL VAULT'}</span>
            </div>

            <ThemeToggleSwitch
              theme={theme}
              onToggle={(next) => {
                setTheme(next);
                pushToast(next === 'dark' ? 'Black Mode activated' : 'White Mode activated', 'violet');
              }}
            />
          </div>
        </div>

        <div className="mobile-tabs-strip" aria-label="Mobile workspace views">
          <div ref={mobileTabsRef} className="mobile-tabs-track" role="tablist">
            {TABS.map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                data-view={key}
                aria-selected={activeView === key}
                className={`mobile-tab ${activeView === key ? 'is-active' : ''}`}
                onClick={() => setActiveView(key)}
              >
                {label}
              </button>
            ))}
            <span ref={mobileIndRef} className="mobile-tab-indicator" aria-hidden="true" />
          </div>
        </div>

        <div className="scroll-progress-track" aria-hidden="true">
          <div ref={progressBarRef} className="scroll-progress-bar" />
        </div>
      </header>

      <main className="app-shell">
        {/* B. Hero Section */}
        {isOverview ? (
          <section className="hero-section" id="hero">
            <div className="hero-content">
              <p className="hero-eyebrow hero-stagger" style={{ '--stagger': 0 }}>
                <span className="eyebrow-dot" aria-hidden="true" />
                SPENDBOOK // SELF-CONTAINED LOCAL VAULT
              </p>
              <h1 className="hero-headline hero-stagger" style={{ '--stagger': 1 }}>
                Precision control over every rupee you spend.
              </h1>
              <p className="hero-subheadline hero-stagger" style={{ '--stagger': 2 }}>
                Track monthly cash flow, monitor budget runway, and audit every transaction inside a high-contrast dark ledger built for daily clarity.
              </p>
              <div className="hero-cta-row hero-stagger" style={{ '--stagger': 3 }}>
                <button type="button" className="btn-primary-pill" onClick={() => openExpenseModal(null)}>
                  <span>Record expense</span>
                  <span className="btn-arrow" aria-hidden="true">→</span>
                </button>
                <button
                  type="button"
                  className="btn-glass-pill"
                  onClick={() => {
                    setBudgetError('');
                    setBudgetInput(String(metrics.budget));
                    setBudgetModalOpen(true);
                  }}
                >
                  <span>Set monthly budget</span>
                </button>
                <span className="shortcut-hint" aria-hidden="true">
                  Press <kbd>N</kbd> to quick-log
                </span>
              </div>
              <div className="preset-strip hero-stagger" style={{ '--stagger': 4 }} aria-label="One-tap demo expense presets">
                <span className="preset-label">QUICK TEST:</span>
                <button type="button" className="preset-pill" onClick={() => handleQuickPreset('Specialty Coffee & Croissant', 'Food', 150, 'Quick café stop')}>
                  <span className="preset-plus">+₹150</span> Coffee
                </button>
                <button type="button" className="preset-pill" onClick={() => handleQuickPreset('Monthly Utility & Gas Bill', 'Bills', 1400, 'Recurring bill autopay')}>
                  <span className="preset-plus">+₹1,400</span> Bills
                </button>
                <button type="button" className="preset-pill preset-pill-spike" onClick={() => handleQuickPreset('Hardware Upgrade Spike', 'Tech', 9500, 'High-ticket equipment spike')}>
                  <span className="preset-plus">+₹9,500</span> Spike
                </button>
              </div>
            </div>
          </section>
        ) : null}

        {/* C. Metrics & Budget Runway Section */}
        {showSection('metrics') ? (
          <section className="workspace-section" id="metrics-section" aria-labelledby="metrics-heading">
            <div className="section-header is-visible" data-reveal="">
              <div>
                <p className="section-eyebrow">01 // RUNWAY TELEMETRY</p>
                <h2 className="section-title" id="metrics-heading">Metrics &amp; Budget Runway</h2>
              </div>
              <span className="period-chip mono-num">{(MONTH_LABELS[activeMonth] || activeMonth).toUpperCase()}</span>
            </div>

            <article className="glass-card runway-card is-visible" data-stage={metrics.stage} data-reveal="">
              <div className="runway-card-top">
                <div className="runway-title-group">
                  <span className="card-kicker">BUDGET RUNWAY MONITOR</span>
                  <div className="runway-heading-row">
                    <h3 className="card-heading">Monthly Utilization</h3>
                    <span className="runway-stage-badge">{metrics.stageLabel}</span>
                  </div>
                </div>

                <div className="inline-budget-wrap">
                  <span className="inline-budget-label">MONTHLY LIMIT</span>
                  {!inlineBudgetOpen ? (
                    <button
                      type="button"
                      className="inline-budget-btn mono-num"
                      title="Click to edit monthly budget inline"
                      onClick={() => {
                        setInlineBudgetVal(String(metrics.budget));
                        setInlineBudgetOpen(true);
                      }}
                    >
                      <span>{formatINR(metrics.budget)}</span>
                      <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                        <path d="M11.3 2.7a1.5 1.5 0 0 1 2.1 2.1L5.8 12.4 2.5 13.5l1.1-3.3 7.7-7.5Z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
                      </svg>
                    </button>
                  ) : (
                    <form
                      className="inline-budget-form"
                      onSubmit={async (e) => {
                        e.preventDefault();
                        try {
                          const saved = await persistBudget(inlineBudgetVal);
                          setInlineBudgetOpen(false);
                          pushToast(`Budget limit updated to ${formatINR(saved)}`, 'mint');
                        } catch (err) {
                          pushToast(err.message || 'Invalid budget amount', 'coral');
                        }
                      }}
                    >
                      <span className="inline-rupee">₹</span>
                      <input
                        type="number"
                        value={inlineBudgetVal}
                        min="100"
                        max="100000000"
                        step="100"
                        aria-label="Edit monthly budget limit in rupees"
                        onChange={(e) => setInlineBudgetVal(e.target.value)}
                      />
                      <button type="submit" className="inline-save-btn">Save</button>
                      <button type="button" className="inline-cancel-btn" onClick={() => setInlineBudgetOpen(false)} aria-label="Cancel">✕</button>
                    </form>
                  )}
                </div>
              </div>

              <div className="runway-stats-grid">
                <div className="runway-stat">
                  <span className="stat-label">Monthly Budget Limit</span>
                  <strong className="stat-value mono-num">{animBudget}</strong>
                </div>
                <div className="runway-stat">
                  <span className="stat-label">Total Spent</span>
                  <strong className="stat-value mono-num">{animSpent}</strong>
                </div>
                <div className="runway-stat">
                  <span className="stat-label">Remaining Runway</span>
                  <strong className={`stat-value mono-num ${metrics.remaining < 0 ? 'stat-accent-coral' : metrics.stage === 'safe' ? 'stat-accent-mint' : ''}`}>
                    {animRemaining}
                  </strong>
                </div>
                <div className="runway-stat">
                  <span className="stat-label">Daily Safe-Spend Allowance</span>
                  <strong className="stat-value mono-num stat-accent-mint">{animDaily}</strong>
                  <span className="stat-sub mono-num">
                    {activeMonth === 'all' ? '30-day rolling pace' : `${metrics.daysLeft} ${metrics.daysLeft === 1 ? 'day' : 'days'} remaining`}
                  </span>
                </div>
              </div>

              <div className="runway-bar-block">
                <div className="runway-bar-meta">
                  <span className="mono-num">{metrics.utilizedPct.toFixed(1)}% UTILIZED</span>
                  <span className="mono-num runway-threshold-note">&lt;65% Safe · 65–89% Caution · ≥90% Alert</span>
                </div>
                <div className="runway-track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(clamp(metrics.utilizedPct, 0, 100))}>
                  <div className="runway-fill" style={{ width: `${clamp(metrics.utilizedPct, 0, 100).toFixed(2)}%` }} />
                  <span className="runway-tick" style={{ left: '65%' }} aria-hidden="true" />
                  <span className="runway-tick" style={{ left: '90%' }} aria-hidden="true" />
                </div>
              </div>
            </article>

            <div className="kpi-grid">
              <article className="glass-card kpi-card is-visible" data-reveal="">
                <div className="kpi-top">
                  <span className="kpi-label">Total Balance</span>
                  <span className={`kpi-badge mono-num ${metrics.balanceBadgeClass}`}>{metrics.balanceBadge}</span>
                </div>
                <p className={`kpi-value mono-num ${metrics.remaining < 0 ? 'stat-accent-coral' : ''}`}>{animRemaining}</p>
                <p className="kpi-foot">Monthly Budget minus Total Spend</p>
              </article>

              <article className="glass-card kpi-card is-visible" data-reveal="">
                <div className="kpi-top">
                  <span className="kpi-label">Monthly Spend</span>
                  <span className="kpi-badge kpi-badge-violet mono-num">
                    {String(monthExpenses.length).padStart(2, '0')} {monthExpenses.length === 1 ? 'TXN' : 'TXNS'}
                  </span>
                </div>
                <p className="kpi-value mono-num">{animSpent}</p>
                <p className="kpi-foot">Avg {formatINR(metrics.avgTx)} per transaction</p>
              </article>

              <article className="glass-card kpi-card is-visible" data-reveal="">
                <div className="kpi-top">
                  <span className="kpi-label">Remaining Runway</span>
                  <span className="kpi-badge kpi-badge-neutral mono-num">
                    TOP: {metrics.topEntry ? metrics.topEntry[0].toUpperCase() : '—'}
                  </span>
                </div>
                <p className="kpi-value mono-num">{animRunwayPct}</p>
                <p className="kpi-foot">
                  {metrics.topEntry && metrics.totalSpent > 0
                    ? `${metrics.topEntry[0]} leads at ${formatINR(metrics.topEntry[1])} (${((metrics.topEntry[1] / metrics.totalSpent) * 100).toFixed(0)}% of spend)`
                    : 'No transactions recorded yet'}
                </p>
              </article>
            </div>
          </section>
        ) : null}

        {/* D. Transaction Ledger Section */}
        {showSection('ledger') ? (
          <section className="workspace-section" id="ledger-section" aria-labelledby="ledger-heading">
            <div className="section-header is-visible" data-reveal="">
              <div>
                <p className="section-eyebrow">02 // AUDITABLE STREAM</p>
                <h2 className="section-title" id="ledger-heading">Transaction Ledger</h2>
              </div>
              <button type="button" className="btn-inline-add" onClick={() => openExpenseModal(null)}>+ Record expense</button>
            </div>

            <div className="glass-card ledger-card is-visible" data-reveal="">
              <div className="ledger-toolbar">
                <div className="search-box">
                  <svg className="search-icon" width="16" height="16" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                    <circle cx="9" cy="9" r="6" stroke="currentColor" strokeWidth="1.7" />
                    <path d="M13.5 13.5L17.5 17.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
                  </svg>
                  <input
                    type="search"
                    className="search-input"
                    value={searchQuery}
                    placeholder="Search merchant, title, or note…"
                    aria-label="Search transactions by keyword"
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                </div>
                <label className="sort-wrap" htmlFor="ledger-sort-select">
                  <span className="sort-label">SORT</span>
                  <select id="ledger-sort-select" className="sort-select" value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
                    <option value="newest">Newest First</option>
                    <option value="highest">Highest Amount</option>
                    <option value="lowest">Lowest Amount</option>
                  </select>
                </label>
              </div>

              <div className="category-pills-bar" role="group" aria-label="Filter ledger by category">
                {['All', ...CATEGORIES].map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    className={`cat-filter-pill ${activeCategory === cat ? 'is-active' : ''}`}
                    aria-pressed={activeCategory === cat}
                    onClick={() => setActiveCategory(cat)}
                  >
                    <span>{cat}</span>
                    <span className="cat-filter-count">{categoryCounts[cat] || 0}</span>
                  </button>
                ))}
              </div>

              {filteredExpenses.length > 0 ? (
                <div className="ledger-table-wrap">
                  <table className="ledger-table" aria-label="Expense transactions">
                    <thead>
                      <tr>
                        <th scope="col">Date</th>
                        <th scope="col">Description / Merchant</th>
                        <th scope="col">Category</th>
                        <th scope="col" className="col-amount">Amount (₹)</th>
                        <th scope="col" className="col-actions"><span className="sr-only">Actions</span></th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredExpenses.map((item) => (
                        <tr key={item.id} className="ledger-row">
                          <td className="cell-date">{formatDateDisplay(item.expense_date)}</td>
                          <td className="cell-merchant">
                            <span className="cell-merchant-title">{item.title}</span>
                            {item.notes ? <span className="cell-merchant-note">{item.notes}</span> : null}
                          </td>
                          <td className="cell-category">
                            <span className="cat-pill" data-cat={item.category}>{item.category}</span>
                          </td>
                          <td className="col-amount cell-amount">{formatINR(item.amount)}</td>
                          <td className="col-actions">
                            <div className="row-actions">
                              <button type="button" className="row-action-btn" title={`Edit ${item.title}`} aria-label={`Edit ${item.title}`} onClick={() => openExpenseModal(item)}>
                                <svg width="15" height="15" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                                  <path d="M13.8 3.2a1.8 1.8 0 0 1 2.5 2.5L7.1 14.9 3.5 16l1.1-3.6 9.2-9.2Z" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                                </svg>
                              </button>
                              <button type="button" className="row-action-btn btn-delete" title={`Delete ${item.title}`} aria-label={`Delete ${item.title}`} onClick={() => handleDeleteExpense(item)}>
                                <svg width="15" height="15" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                                  <path d="M4.5 6h11M8 6V4.5a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1V6m-6 0v9.5a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1V6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                                </svg>
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="ledger-empty">
                  <div className="empty-vault-art" aria-hidden="true">
                    <svg width="56" height="56" viewBox="0 0 56 56" fill="none">
                      <rect x="7" y="10" width="42" height="36" rx="10" stroke="currentColor" strokeWidth="1.6" strokeDasharray="4 3" />
                      <circle cx="28" cy="28" r="9" stroke="#8B5CF6" strokeWidth="1.8" />
                      <circle cx="28" cy="28" r="3" fill="#10B981" />
                    </svg>
                  </div>
                  <h3 className="empty-title">No transactions match this filter</h3>
                  <p className="empty-copy">Adjust your keyword or category filter, or log a new expense into your local vault.</p>
                  <div className="empty-actions">
                    <button type="button" className="btn-primary-pill btn-sm" onClick={() => openExpenseModal(null)}>Record first expense →</button>
                    {(activeCategory !== 'All' || searchQuery.trim() !== '') ? (
                      <button type="button" className="btn-glass-pill btn-sm" onClick={() => { setActiveCategory('All'); setSearchQuery(''); }}>Clear filters</button>
                    ) : null}
                  </div>
                </div>
              )}

              <footer className="ledger-footer">
                <span className="mono-num">Showing {filteredExpenses.length} of {monthExpenses.length} transactions</span>
                <span className="mono-num">Filtered Sum: {formatINR(filteredSum)}</span>
              </footer>
            </div>
          </section>
        ) : null}

        {/* E. Visual Analytics Section */}
        {showSection('breakdown') ? (
          <section className="workspace-section" id="breakdown-section" aria-labelledby="breakdown-heading">
            <div className="section-header is-visible" data-reveal="">
              <div>
                <p className="section-eyebrow">03 // VISUAL ANALYTICS</p>
                <h2 className="section-title" id="breakdown-heading">Spend Breakdown &amp; Behavioral Telemetry</h2>
              </div>
            </div>

            <div className="analytics-dual-grid">
              <ComboExpenseChart expenses={filteredExpenses} budget={metrics.budget} animationTick={animTick} theme={theme} />
              <BehavioralFrequencyPanel expenses={monthExpenses} budget={metrics.budget} animationTick={animTick} theme={theme} />
            </div>
          </section>
        ) : null}

        {/* F. Data Vault Tools Section */}
        {showSection('tools') ? (
          <section className="workspace-section" id="tools-section" aria-labelledby="tools-heading">
            <div className="section-header is-visible" data-reveal="">
              <div>
                <p className="section-eyebrow">04 // DATA PORTABILITY</p>
                <h2 className="section-title" id="tools-heading">Data Vault Tools</h2>
              </div>
              <span className="period-chip mono-num">ZERO-CLOUD · LOCAL ONLY</span>
            </div>

            <div className="tools-grid">
              <button type="button" className="glass-card tool-card is-visible" onClick={handleExportCsv}>
                <span className="tool-icon tool-icon-mint" aria-hidden="true">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none"><path d="M12 3v12m0 0l-4-4m4 4l4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
                </span>
                <span className="tool-meta mono-num">SPREADSHEET</span>
                <strong className="tool-title">Export CSV</strong>
                <span className="tool-desc">Download a clean CSV ledger (Date, Title, Category, Amount_INR) ready for Excel or Sheets.</span>
              </button>

              <button type="button" className="glass-card tool-card is-visible" onClick={handleExportJson}>
                <span className="tool-icon tool-icon-violet" aria-hidden="true">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none"><path d="M8 4H6a2 2 0 0 0-2 2v4a2 2 0 0 1-2 2 2 2 0 0 1 2 2v4a2 2 0 0 0 2 2h2M16 4h2a2 2 0 0 1 2 2v4a2 2 0 0 0 2 2 2 2 0 0 0-2 2v4a2 2 0 0 1-2 2h-2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
                </span>
                <span className="tool-meta mono-num">SNAPSHOT</span>
                <strong className="tool-title">Export JSON Backup</strong>
                <span className="tool-desc">Save a full encrypted-ready JSON snapshot of your budgets, currency, and expense vault.</span>
              </button>

              <button type="button" className="glass-card tool-card is-visible" onClick={() => importInputRef.current?.click()}>
                <span className="tool-icon tool-icon-sky" aria-hidden="true">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none"><path d="M12 15V3m0 0l-4 4m4-4l4 4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
                </span>
                <span className="tool-meta mono-num">RESTORE</span>
                <strong className="tool-title">Import JSON Backup</strong>
                <span className="tool-desc">Validate and restore a previously exported Spendbook .json backup into localStorage.</span>
              </button>
              <input ref={importInputRef} type="file" accept=".json,application/json" hidden onChange={handleImportJson} />

              <button type="button" className="glass-card tool-card is-visible" onClick={handleResetDemo}>
                <span className="tool-icon tool-icon-amber" aria-hidden="true">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none"><path d="M3 12a9 9 0 1 0 3-6.7L3 8m0-5v5h5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
                </span>
                <span className="tool-meta mono-num">STARTER SEED</span>
                <strong className="tool-title">Reset Demo Data</strong>
                <span className="tool-desc">Restore curated Indian Rupee (₹) starter transactions across Oct–Dec 2026 in one click.</span>
              </button>
            </div>
          </section>
        ) : null}

        {/* G. Core Team Showcase */}
        {showSection('team') ? (
          <section className="workspace-section team-section" id="team-section" aria-labelledby="team-heading">
            <div className="section-header is-visible" data-reveal="">
              <div>
                <p className="section-eyebrow">05 // CORE ARCHITECTS</p>
                <h2 className="section-title" id="team-heading">Core Team</h2>
              </div>
              <span className="period-chip mono-num">BUILT WITH PRECISION</span>
            </div>

            <div className="team-grid">
              <article className="glass-card team-card is-visible">
                <div className="team-card-top">
                  <span className="team-index mono-num">01 // CORE</span>
                  <span className="team-badge mono-num">CORE CONTRIBUTOR</span>
                </div>
                <div className="team-avatar" aria-hidden="true">S</div>
                <h3 className="team-name">Suvadeep</h3>
                <p className="team-role">Co-Builder &amp; Core Contributor</p>
                <p className="team-bio">Co-architect of Spendbook, refining transaction workflows, category filtering, and everyday ledger ergonomics.</p>
              </article>

              <article className="team-card team-card-creator is-visible">
                <div className="creator-conic-border" aria-hidden="true" />
                <div className="creator-ambient-glow" aria-hidden="true" />
                <div className="creator-card-inner">
                  <div className="team-card-top">
                    <span className="team-index mono-num">02 // CREATOR</span>
                    <span className="creator-badge mono-num">
                      <span className="creator-badge-dot" aria-hidden="true" />
                      PROJECT CREATOR
                    </span>
                  </div>
                  <div className="team-avatar team-avatar-creator" aria-hidden="true">T</div>
                  <h3 className="team-name team-name-creator">Tushar</h3>
                  <div className="creator-accent-line" aria-hidden="true" />
                  <p className="team-role team-role-creator">Project Creator &amp; Lead Architect</p>
                  <p className="team-bio">Creator of Spendbook, engineering the precision paise engine, dual-canvas telemetry suite, and luminous Local Vault interface.</p>
                </div>
              </article>

              <article className="glass-card team-card is-visible">
                <div className="team-card-top">
                  <span className="team-index mono-num">03 // CORE</span>
                  <span className="team-badge mono-num">CORE CONTRIBUTOR</span>
                </div>
                <div className="team-avatar" aria-hidden="true">U</div>
                <h3 className="team-name">Utsab</h3>
                <p className="team-role">Co-Builder &amp; Core Contributor</p>
                <p className="team-bio">Co-architect of Spendbook, driving visual craft, analytics clarity, and cross-device performance across releases.</p>
              </article>
            </div>
          </section>
        ) : null}
      </main>

      <footer className="site-footer">
        <div className="footer-inner">
          <div className="notice-banner" role="note">
            <span className="notice-dot" aria-hidden="true" />
            <span>
              <strong>Self-Contained Local Vault:</strong>{' '}
              {vaultMode === 'api'
                ? 'Synced live with your local Flask API backend.'
                : 'Running privately in browser localStorage when the backend API is not running.'}
            </span>
          </div>
          <div className="footer-meta">
            <span className="mono-num">SPENDBOOK // EXPENSE LEDGER · INR (₹)</span>
            <span className="mono-num">ZERO TRACKERS · 60FPS HARDWARE ACCELERATED</span>
          </div>
        </div>
      </footer>

      {/* H. Quick-Entry Expense Modal */}
      {expenseModalOpen ? (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="expense-modal-title" onClick={(e) => { if (e.target === e.currentTarget) setExpenseModalOpen(false); }}>
          <div className="modal-panel">
            <header className="modal-header">
              <div>
                <p className="card-kicker">{formState.id ? 'EDIT ENTRY // LOCAL VAULT' : 'NEW ENTRY // LOCAL VAULT'}</p>
                <h2 className="modal-title" id="expense-modal-title">{formState.id ? 'Edit Expense' : 'Record Expense'}</h2>
              </div>
              <button type="button" className="modal-close" aria-label="Close modal" onClick={() => setExpenseModalOpen(false)}>✕</button>
            </header>

            <form className="modal-form" onSubmit={handleExpenseSubmit} noValidate>
              <div className="field-group">
                <label htmlFor="react-exp-title" className="field-label">Description / Merchant</label>
                <input
                  id="react-exp-title"
                  type="text"
                  className="field-input"
                  placeholder="e.g., Fiber Broadband, Specialty Coffee, Metro Pass"
                  maxLength={120}
                  value={formState.title}
                  onChange={(e) => setFormState((s) => ({ ...s, title: e.target.value }))}
                  required
                />
              </div>

              <div className="field-row-2">
                <div className="field-group">
                  <label htmlFor="react-exp-amount" className="field-label">Amount (₹)</label>
                  <div className="amount-input-wrap">
                    <span className="amount-prefix mono-num">₹</span>
                    <input
                      id="react-exp-amount"
                      type="number"
                      className="field-input mono-num"
                      placeholder="0.00"
                      min="0.01"
                      max="100000000"
                      step="0.01"
                      inputMode="decimal"
                      value={formState.amount}
                      onChange={(e) => setFormState((s) => ({ ...s, amount: e.target.value }))}
                      required
                    />
                  </div>
                </div>
                <div className="field-group">
                  <label htmlFor="react-exp-date" className="field-label">Date</label>
                  <input
                    id="react-exp-date"
                    type="date"
                    className="field-input mono-num"
                    value={formState.expense_date}
                    onChange={(e) => setFormState((s) => ({ ...s, expense_date: e.target.value }))}
                    required
                  />
                </div>
              </div>

              <div className="field-group">
                <span className="field-label">Category</span>
                <div className="modal-cat-pills" role="radiogroup" aria-label="Expense category">
                  {CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      role="radio"
                      aria-checked={formState.category === cat}
                      className={`modal-cat-pill ${formState.category === cat ? 'is-selected' : ''}`}
                      onClick={() => setFormState((s) => ({ ...s, category: cat }))}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              <div className="field-group">
                <label htmlFor="react-exp-notes" className="field-label">Notes <span className="field-opt">(optional)</span></label>
                <input
                  id="react-exp-notes"
                  type="text"
                  className="field-input"
                  placeholder="Reference, split info, or tag"
                  maxLength={180}
                  value={formState.notes}
                  onChange={(e) => setFormState((s) => ({ ...s, notes: e.target.value }))}
                />
              </div>

              {formError ? <p className="form-error" role="alert">{formError}</p> : null}

              <footer className="modal-actions">
                <button type="button" className="btn-glass-pill" onClick={() => setExpenseModalOpen(false)}>Cancel</button>
                <button type="submit" className="btn-primary-pill">{formState.id ? 'Update Entry' : 'Save to Local Vault'}</button>
              </footer>
            </form>
          </div>
        </div>
      ) : null}

      {/* Budget Modal */}
      {budgetModalOpen ? (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="budget-modal-title" onClick={(e) => { if (e.target === e.currentTarget) setBudgetModalOpen(false); }}>
          <div className="modal-panel modal-panel-sm">
            <header className="modal-header">
              <div>
                <p className="card-kicker">RUNWAY CAP // INR</p>
                <h2 className="modal-title" id="budget-modal-title">Set Monthly Budget</h2>
              </div>
              <button type="button" className="modal-close" aria-label="Close modal" onClick={() => setBudgetModalOpen(false)}>✕</button>
            </header>

            <form className="modal-form" onSubmit={handleBudgetSubmit} noValidate>
              <div className="field-group">
                <label htmlFor="react-budget-input" className="field-label">
                  Monthly Limit (₹) for <span className="mono-num">{MONTH_LABELS[activeMonth] || activeMonth}</span>
                </label>
                <div className="amount-input-wrap">
                  <span className="amount-prefix mono-num">₹</span>
                  <input
                    id="react-budget-input"
                    type="number"
                    className="field-input mono-num"
                    min="100"
                    max="100000000"
                    step="100"
                    inputMode="decimal"
                    value={budgetInput}
                    onChange={(e) => setBudgetInput(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="budget-presets" aria-label="Quick budget presets">
                {[30000, 50000, 75000, 100000].map((val) => (
                  <button key={val} type="button" className="budget-chip mono-num" onClick={() => setBudgetInput(String(val))}>
                    ₹{val.toLocaleString('en-IN')}
                  </button>
                ))}
              </div>

              {budgetError ? <p className="form-error" role="alert">{budgetError}</p> : null}

              <footer className="modal-actions">
                <button type="button" className="btn-glass-pill" onClick={() => setBudgetModalOpen(false)}>Cancel</button>
                <button type="submit" className="btn-primary-pill">Update Budget Cap</button>
              </footer>
            </form>
          </div>
        </div>
      ) : null}

      {/* Blurred Glass Toasts */}
      <div className="toast-region" aria-live="polite" aria-atomic="true">
        {toasts.map((t) => (
          <div key={t.id} className="toast-pill" data-tone={t.tone}>
            <span className="toast-msg">
              <span className="toast-dot" />
              <span>{t.message}</span>
            </span>
            {t.undoAction ? (
              <button
                type="button"
                className="toast-undo-btn"
                onClick={() => {
                  setToasts((prev) => prev.filter((item) => item.id !== t.id));
                  t.undoAction();
                }}
              >
                Undo
              </button>
            ) : null}
          </div>
        ))}
      </div>
    </>
  );
}
