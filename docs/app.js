/* ==========================================================================
   SPENDBOOK — EXPENSE LEDGER (Self-Contained Local Vault Edition)
   Zero-dependency runtime: Local Vault + Dual-Theme + 60fps Canvas Telemetry
   ========================================================================== */
(() => {
  'use strict';

  const STORAGE_KEY = 'spendbook_vault_v2';
  const LEGACY_KEYS = ['spendbook_vault_v1', 'stillbook_vault_v1'];
  const DEFAULT_MONTH = '2026-12';
  const DEFAULT_BUDGET = 50000;
  const MAX_AMOUNT = 100000000;
  const CATEGORIES = ['Food', 'Bills', 'Travel', 'Tech', 'Other'];
  const MONTH_LABELS = {
    '2026-12': 'December 2026',
    '2026-11': 'November 2026',
    '2026-10': 'October 2026',
    all: 'All Months',
  };

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const lerp = (a, b, x) => a + (b - a) * x;
  const P = (t, a, b) => clamp((t - a) / (b - a));
  const easeOut = (x) => 1 - Math.pow(1 - x, 3);
  const easeOutExpo = (x) => (x >= 1 ? 1 : 1 - Math.pow(2, -10 * x));
  const easeOutBack = (x) => {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
  };

  const round2 = (v) => Math.round((Number(v) + Number.EPSILON) * 100) / 100;

  const inrFormatter = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  function formatINR(amount) {
    const n = Number(amount);
    if (!Number.isFinite(n)) return inrFormatter.format(0);
    return inrFormatter.format(n);
  }

  function formatCompactINR(amount) {
    const n = Number(amount);
    if (!Number.isFinite(n)) return formatINR(0);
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
    const mIdx = Number(parts[1]) - 1;
    const mName = months[mIdx] || parts[1];
    return `${parts[2]} ${mName} ${parts[0]}`;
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
      const clampedDay = String(Math.min(Number(d), maxD)).padStart(2, '0');
      return `${preferredMonth}-${clampedDay}`;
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
    if (ym === todayYm) {
      return Math.max(1, totalDays - now.getDate() + 1);
    }
    return totalDays;
  }

  function csvSafeCell(value) {
    const raw = String(value ?? '');
    const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
    return `"${safe.replace(/"/g, '""')}"`;
  }

  function shortenLabel(text, maxLen = 9) {
    const clean = String(text || '').trim();
    if (!clean) return '—';
    if (clean.length <= maxLen) return clean;
    return `${clean.slice(0, Math.max(1, maxLen - 1))}…`;
  }

  const reducedMotionQuery = typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : { matches: false };

  /* ========================================================================
     === THEME TOGGLE BUTTON START ===
     From Uiverse.io by andrew-demchenk0 - https://uiverse.io/andrew-demchenk0/honest-stingray-90
     MIT License, Copyright (c) andrew-demchenk0 (A)
     ======================================================================== */
  const THEME_STORAGE_KEY = 'spendbook_theme_v1';

  function isLightTheme() {
    return document.documentElement.getAttribute('data-theme') === 'light';
  }

  function applyTheme(nextTheme, persist = true) {
    const resolved = nextTheme === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', resolved);

    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', resolved === 'light' ? '#F8FAFC' : '#0E1117');
    }

    const input = $('#theme-toggle-input');
    if (input) {
      const isDark = resolved === 'dark';
      input.checked = isDark;
      const labelText = isDark ? 'Switch to White Mode' : 'Switch to Black Mode';
      input.setAttribute('aria-label', labelText);
      const wrapLabel = input.closest('label');
      if (wrapLabel) wrapLabel.setAttribute('title', labelText);
    }

    if (persist) {
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, resolved);
      } catch (_err) {
        // Ignore private browsing quota errors
      }
    }

    if (state.ready) {
      paintComboFrame(comboState.u);
      updateBehavioralUI();
      drawWaveformAndStickman();
    }
  }

  function initThemeToggle() {
    let initial = 'dark';
    try {
      const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'light' || saved === 'dark') {
        initial = saved;
      }
    } catch (_err) {
      initial = 'dark';
    }

    applyTheme(initial, false);

    const input = $('#theme-toggle-input');
    if (input) {
      input.addEventListener('change', () => {
        applyTheme(input.checked ? 'dark' : 'light', true);
        showToast(input.checked ? 'Black Mode activated' : 'White Mode activated', 'violet');
      });
    }
  }
  /* === THEME TOGGLE BUTTON END === */

  /* ========================================================================
     APPLICATION STATE & CURATED MULTI-MONTH STARTER VAULT
     ======================================================================== */
  const state = {
    mode: 'local',
    csrfToken: '',
    activeView: 'overview',
    activeMonth: DEFAULT_MONTH,
    activeCategory: 'All',
    searchQuery: '',
    sortBy: 'newest',
    budget: DEFAULT_BUDGET,
    expenses: [],
    allExpenses: [],
    lastDeleted: null,
    ready: false,
  };

  function createStarterVault() {
    const expenses = [
      // December 2026 — Total ₹15,750.00 out of ₹50,000.00 (₹34,250.00 balance · 68.5% remaining)
      { id: 101, title: 'Fiber Broadband & Power Bill', category: 'Bills', amount: 4250, expense_date: '2026-12-08', notes: '300 Mbps fiber + electricity utility' },
      { id: 102, title: 'Cloud Server & Dev Tools Suite', category: 'Tech', amount: 3400, expense_date: '2026-12-07', notes: 'Monthly compute & IDE licenses' },
      { id: 103, title: 'Weekly Fresh Market & Groceries', category: 'Food', amount: 2850, expense_date: '2026-12-06', notes: 'Organic produce, grains, dairy' },
      { id: 104, title: 'Metro Smart Card & Airport Cab', category: 'Travel', amount: 2150, expense_date: '2026-12-05', notes: 'Transit top-up + express drop' },
      { id: 105, title: 'Artisan Pour-Over & Team Lunch', category: 'Food', amount: 1250, expense_date: '2026-12-04', notes: 'Roastery sprint review lunch' },
      { id: 106, title: 'Mechanical Keycaps & USB-C Hub', category: 'Tech', amount: 1100, expense_date: '2026-12-03', notes: 'Desk dock upgrade' },
      { id: 107, title: 'Gym Pass & Pharmacy Essentials', category: 'Other', amount: 750, expense_date: '2026-12-02', notes: 'Wellness & recovery supplies' },

      // November 2026 — Total ₹36,400.00 out of ₹50,000.00 (72.8% -> Caution Threshold)
      { id: 201, title: 'Apartment Maintenance & Utilities', category: 'Bills', amount: 14800, expense_date: '2026-11-24', notes: 'Monthly society & energy bill' },
      { id: 202, title: '27-inch 4K Monitor Stand & SSD', category: 'Tech', amount: 9400, expense_date: '2026-11-19', notes: '2TB NVMe backup drive' },
      { id: 203, title: 'Intercity Flight & Cab Transfers', category: 'Travel', amount: 5600, expense_date: '2026-11-15', notes: 'Conference roundtrip fare' },
      { id: 204, title: 'Groceries & Pantry Restock', category: 'Food', amount: 3450, expense_date: '2026-11-11', notes: 'Bi-weekly market run' },
      { id: 205, title: 'Dinner with Co-Builders', category: 'Food', amount: 1950, expense_date: '2026-11-08', notes: 'Release celebration meal' },
      { id: 206, title: 'Annual Books & Stationery', category: 'Other', amount: 1200, expense_date: '2026-11-04', notes: 'Design systems monographs' },

      // October 2026 — Total ₹24,900.00 out of ₹50,000.00 (49.8% -> Safe Runway)
      { id: 301, title: 'Broadband, Gas & Electricity', category: 'Bills', amount: 9800, expense_date: '2026-10-25', notes: 'Consolidated monthly utilities' },
      { id: 302, title: 'Supermarket & Fresh Produce', category: 'Food', amount: 5400, expense_date: '2026-10-20', notes: 'Monthly staples & fruits' },
      { id: 303, title: 'Audio Interface & Cables', category: 'Tech', amount: 4600, expense_date: '2026-10-14', notes: 'Studio mic desk setup' },
      { id: 304, title: 'Train Tickets & City Commute', category: 'Travel', amount: 3100, expense_date: '2026-10-09', notes: 'Weekend rail booking' },
      { id: 305, title: 'Health Checkup & Vitamins', category: 'Other', amount: 2000, expense_date: '2026-10-03', notes: 'Preventive diagnostics' },
    ];

    return {
      version: 2,
      currency: 'INR',
      nextId: 400,
      budgets: {
        '2026-12': DEFAULT_BUDGET,
        '2026-11': DEFAULT_BUDGET,
        '2026-10': DEFAULT_BUDGET,
      },
      expenses,
    };
  }

  function writeVault(vault) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(vault));
    } catch (_err) {
      // Gracefully ignore restricted storage
    }
  }

  function readVault() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.expenses) && parsed.budgets && typeof parsed.budgets === 'object') {
          return parsed;
        }
      }
      // Optional migration check from legacy Spendbook v1 if user had entries
      for (let i = 0; i < LEGACY_KEYS.length; i += 1) {
        const legacyRaw = window.localStorage.getItem(LEGACY_KEYS[i]);
        if (legacyRaw) {
          const parsed = JSON.parse(legacyRaw);
          if (parsed && Array.isArray(parsed.expenses) && parsed.expenses.length > 0) {
            const migrated = createStarterVault();
            const existingIds = new Set(migrated.expenses.map((e) => e.id));
            let nextId = migrated.nextId;
            parsed.expenses.forEach((item) => {
              const amount = round2(Number(item.amount || 0));
              if (!Number.isFinite(amount) || amount <= 0) return;
              const ym = String(item.expense_date || '').slice(0, 7);
              if (ym === '2026-12' || ym === '2026-11' || ym === '2026-10') {
                // Keep starter intact unless user already had custom data in this month
                return;
              }
              const id = existingIds.has(Number(item.id)) ? (nextId += 1) : Number(item.id || (nextId += 1));
              migrated.expenses.push({
                id,
                title: String(item.title || 'Expense').trim(),
                category: normalizeCategory(item.category),
                amount,
                expense_date: String(item.expense_date || getTodayISO(DEFAULT_MONTH)),
                notes: String(item.notes || '').trim(),
              });
            });
            migrated.nextId = nextId + 1;
            writeVault(migrated);
            return migrated;
          }
        }
      }
    } catch (_err) {
      // Fall back to fresh curated starter vault
    }

    const starter = createStarterVault();
    writeVault(starter);
    return starter;
  }

  /* ========================================================================
     SEAMLESS FLASK API DETECTION (ONLY WHEN SERVED BY LIVE FLASK BACKEND)
     ======================================================================== */
  async function apiRequest(path, options = {}) {
    const headers = {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    };
    const method = (options.method || 'GET').toUpperCase();
    if (state.csrfToken && ['POST', 'PUT', 'DELETE', 'PATCH'].includes(method)) {
      headers['X-CSRF-Token'] = state.csrfToken;
    }
    const response = await fetch(path, {
      credentials: 'same-origin',
      ...options,
      headers,
    });
    const contentType = response.headers.get('content-type') || '';
    const payload = contentType.includes('application/json') ? await response.json().catch(() => null) : null;
    if (!response.ok) {
      const err = new Error(payload?.error || `HTTP ${response.status}`);
      err.status = response.status;
      throw err;
    }
    return payload;
  }

  async function detectRuntimeMode() {
    const isStatic = window.location.protocol === 'file:'
      || window.location.hostname.endsWith('.github.io');

    if (!isStatic && typeof window.fetch === 'function') {
      try {
        const session = await apiRequest('/api/session');
        if (session && typeof session === 'object' && 'csrf_token' in session) {
          state.mode = 'api';
          state.csrfToken = String(session.csrf_token || '');
          const statusText = $('#vault-status-text');
          if (statusText) statusText.textContent = 'FLASK API';
          return;
        }
      } catch (_err) {
        // Offline or static preview -> seamlessly run Self-Contained Local Vault
      }
    }

    state.mode = 'local';
    const statusText = $('#vault-status-text');
    if (statusText) statusText.textContent = 'LOCAL VAULT';
  }

  /* ========================================================================
     DATA QUERIES & MUTATIONS
     ======================================================================== */
  async function loadDashboard(triggerChartReplay = false) {
    const ym = state.activeMonth;

    if (state.mode === 'api' && ym !== 'all') {
      try {
        const [budgetRes, expensesRes] = await Promise.all([
          apiRequest(`/api/budget?month=${encodeURIComponent(ym)}`),
          apiRequest(`/api/expenses?month=${encodeURIComponent(ym)}`),
        ]);
        state.budget = Number(budgetRes?.amount || DEFAULT_BUDGET);
        state.expenses = (Array.isArray(expensesRes?.items) ? expensesRes.items : []).map((e) => ({
          id: e.id,
          title: String(e.title || ''),
          category: normalizeCategory(e.category),
          amount: round2(Number(e.amount || 0)),
          expense_date: String(e.expense_date || ''),
          notes: String(e.notes || ''),
        }));
        state.allExpenses = [...state.expenses];
      } catch (_err) {
        state.mode = 'local';
        const statusText = $('#vault-status-text');
        if (statusText) statusText.textContent = 'LOCAL VAULT';
      }
    }

    if (state.mode === 'local' || ym === 'all') {
      const vault = readVault();
      state.allExpenses = [...vault.expenses];
      if (ym === 'all') {
        const monthKeys = Object.keys(vault.budgets || {});
        const sumBudgets = monthKeys.reduce((acc, k) => acc + Number(vault.budgets[k] || 0), 0);
        state.budget = sumBudgets > 0 ? round2(sumBudgets) : DEFAULT_BUDGET * 3;
        state.expenses = [...vault.expenses];
      } else {
        state.budget = Number(vault.budgets[ym] ?? DEFAULT_BUDGET);
        state.expenses = vault.expenses.filter((item) => String(item.expense_date || '').startsWith(ym));
      }
    }

    state.ready = true;
    renderAll(triggerChartReplay);
  }

  async function saveExpense(id, payload) {
    const cleanPayload = {
      title: String(payload.title || '').trim(),
      category: normalizeCategory(payload.category),
      amount: round2(Number(payload.amount || 0)),
      expense_date: String(payload.expense_date || getTodayISO(state.activeMonth)),
      notes: String(payload.notes || '').trim(),
    };

    if (state.mode === 'api') {
      await apiRequest(id ? `/api/expenses/${id}` : '/api/expenses', {
        method: id ? 'PUT' : 'POST',
        body: JSON.stringify(cleanPayload),
      });
    } else {
      const vault = readVault();
      if (id) {
        const idx = vault.expenses.findIndex((item) => String(item.id) === String(id));
        if (idx !== -1) {
          vault.expenses[idx] = { ...vault.expenses[idx], ...cleanPayload };
        }
      } else {
        const nextId = Number(vault.nextId || 400);
        vault.nextId = nextId + 1;
        vault.expenses.unshift({ id: nextId, ...cleanPayload });
      }
      const txMonth = cleanPayload.expense_date.slice(0, 7);
      if (txMonth && vault.budgets[txMonth] == null) {
        vault.budgets[txMonth] = DEFAULT_BUDGET;
      }
      writeVault(vault);
    }

    // Ensure the active month shows the newly logged transaction if user logged into another tracked month
    const txYm = cleanPayload.expense_date.slice(0, 7);
    if (state.activeMonth !== 'all' && txYm && txYm !== state.activeMonth && MONTH_LABELS[txYm]) {
      state.activeMonth = txYm;
      const monthSel = $('#month-select');
      if (monthSel) monthSel.value = txYm;
    }

    behavioralState.selectedMode = 'auto';
    await loadDashboard(true);
  }

  async function deleteExpense(id) {
    const target = state.expenses.find((item) => String(item.id) === String(id));
    if (!target) return;

    if (state.mode === 'api') {
      await apiRequest(`/api/expenses/${id}`, { method: 'DELETE' });
    } else {
      const vault = readVault();
      vault.expenses = vault.expenses.filter((item) => String(item.id) !== String(id));
      writeVault(vault);
    }

    state.lastDeleted = { ...target };
    behavioralState.selectedMode = 'auto';
    await loadDashboard(true);

    showToast(`Deleted "${shortenLabel(target.title, 26)}"`, 'coral', {
      undoLabel: 'Undo',
      onUndo: async () => {
        if (!state.lastDeleted) return;
        const restoreItem = { ...state.lastDeleted };
        state.lastDeleted = null;
        await saveExpense(null, restoreItem);
        showToast('Transaction restored', 'mint');
      },
    });
  }

  async function saveBudgetCap(amount) {
    const clean = round2(Number(amount));
    if (!Number.isFinite(clean) || clean < 100 || clean > MAX_AMOUNT) {
      throw new Error('Enter a valid monthly budget between ₹100 and ₹10Cr.');
    }

    const targetMonth = state.activeMonth === 'all' ? DEFAULT_MONTH : state.activeMonth;
    if (state.mode === 'api') {
      await apiRequest('/api/budget', {
        method: 'POST',
        body: JSON.stringify({ month: targetMonth, amount: clean }),
      });
    } else {
      const vault = readVault();
      if (state.activeMonth === 'all') {
        const perMonth = round2(clean / 3);
        ['2026-12', '2026-11', '2026-10'].forEach((m) => {
          vault.budgets[m] = perMonth;
        });
      } else {
        vault.budgets[targetMonth] = clean;
      }
      writeVault(vault);
    }

    await loadDashboard(true);
  }

  /* ========================================================================
     500ms EASEOUTEXPO ANIMATED NUMBER COUNTERS
     ======================================================================== */
  const counterFrames = new Map();
  const counterValues = new Map();

  function animateCounter(selector, targetNumber, formatterFn) {
    const el = $(selector);
    if (!el) return;

    const nextNum = Number.isFinite(Number(targetNumber)) ? Number(targetNumber) : 0;
    const prevNum = counterValues.has(selector) ? counterValues.get(selector) : 0;
    counterValues.set(selector, nextNum);

    if (counterFrames.has(selector)) {
      window.cancelAnimationFrame(counterFrames.get(selector));
      counterFrames.delete(selector);
    }

    const finalText = formatterFn(nextNum);
    if (reducedMotionQuery.matches || typeof window.requestAnimationFrame !== 'function' || Math.abs(nextNum - prevNum) < 0.005) {
      el.textContent = finalText;
      return;
    }

    const duration = 500;
    const nowFn = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
    const startTs = nowFn();

    const step = () => {
      const elapsed = nowFn() - startTs;
      const t = clamp(elapsed / duration, 0, 1);
      const val = lerp(prevNum, nextNum, easeOutExpo(t));
      el.textContent = t >= 1 ? finalText : formatterFn(val);
      if (t < 1) {
        counterFrames.set(selector, window.requestAnimationFrame(step));
      } else {
        counterFrames.delete(selector);
      }
    };

    counterFrames.set(selector, window.requestAnimationFrame(step));
  }

  /* ========================================================================
     RENDER: METRICS, RUNWAY & KPI CARDS
     ======================================================================== */
  function renderMetrics() {
    const totalSpent = round2(state.expenses.reduce((sum, e) => sum + Number(e.amount || 0), 0));
    const budget = round2(state.budget > 0 ? state.budget : DEFAULT_BUDGET);
    const remaining = round2(budget - totalSpent);
    const utilizedPct = budget > 0 ? round2((totalSpent / budget) * 100) : 0;
    const remainingPct = clamp(round2(100 - utilizedPct), 0, 100);
    const daysLeft = getDaysRemaining(state.activeMonth);
    const dailyAllowance = remaining > 0 ? round2(remaining / daysLeft) : 0;
    const avgTx = state.expenses.length > 0 ? round2(totalSpent / state.expenses.length) : 0;

    // Determine multi-stage runway color tier
    let stage = 'safe';
    let stageLabel = 'SAFE RUNWAY';
    let balanceBadgeText = 'HEALTHY';
    let balanceBadgeClass = 'kpi-badge-mint';
    if (utilizedPct >= 90) {
      stage = 'alert';
      stageLabel = 'BUDGET ALERT';
      balanceBadgeText = remaining < 0 ? 'OVER CAP' : 'CRITICAL';
      balanceBadgeClass = 'kpi-badge-coral';
    } else if (utilizedPct >= 65) {
      stage = 'caution';
      stageLabel = 'CAUTION THRESHOLD';
      balanceBadgeText = 'WATCH PACE';
      balanceBadgeClass = 'kpi-badge-amber';
    }

    const runwayCard = $('#runway-card');
    if (runwayCard) runwayCard.setAttribute('data-stage', stage);

    const stageBadge = $('#runway-stage-badge');
    if (stageBadge) stageBadge.textContent = stageLabel;

    const periodChip = $('#metrics-period-chip');
    if (periodChip) {
      periodChip.textContent = (MONTH_LABELS[state.activeMonth] || state.activeMonth).toUpperCase();
    }

    const inlineLimit = $('#runway-limit-value');
    if (inlineLimit) inlineLimit.textContent = formatINR(budget);

    // Roll-up animated counters (500ms easeOutExpo)
    animateCounter('#stat-budget-limit', budget, formatINR);
    animateCounter('#stat-total-spent', totalSpent, formatINR);
    animateCounter('#stat-remaining-runway', remaining, formatINR);
    animateCounter('#stat-daily-allowance', dailyAllowance, formatINR);
    animateCounter('#kpi-total-balance', remaining, formatINR);
    animateCounter('#kpi-monthly-spend', totalSpent, formatINR);
    animateCounter('#kpi-runway-pct', remainingPct, (v) => `${v.toFixed(1)}%`);

    const remEl = $('#stat-remaining-runway');
    if (remEl) {
      remEl.classList.toggle('stat-accent-coral', remaining < 0);
      remEl.classList.toggle('stat-accent-mint', remaining >= 0 && stage === 'safe');
    }

    const balEl = $('#kpi-total-balance');
    if (balEl) {
      balEl.classList.toggle('stat-accent-coral', remaining < 0);
    }

    const daysEl = $('#stat-days-left');
    if (daysEl) {
      daysEl.textContent = state.activeMonth === 'all'
        ? '30-day rolling pace'
        : `${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} remaining`;
    }

    const pctLabel = $('#runway-pct-label');
    if (pctLabel) pctLabel.textContent = `${utilizedPct.toFixed(1)}% UTILIZED`;

    const barFill = $('#runway-fill');
    const barTrack = $('#runway-progressbar');
    const barWidth = clamp(utilizedPct, 0, 100);
    if (barFill) barFill.style.width = `${barWidth.toFixed(2)}%`;
    if (barTrack) barTrack.setAttribute('aria-valuenow', String(Math.round(barWidth)));

    // KPI badges & sublines
    const balBadge = $('#kpi-balance-badge');
    if (balBadge) {
      balBadge.textContent = balanceBadgeText;
      balBadge.className = `kpi-badge mono-num ${balanceBadgeClass}`;
    }

    const txBadge = $('#kpi-tx-count');
    if (txBadge) {
      const n = state.expenses.length;
      txBadge.textContent = `${String(n).padStart(2, '0')} ${n === 1 ? 'TXN' : 'TXNS'}`;
    }

    const spendSub = $('#kpi-spend-sub');
    if (spendSub) spendSub.textContent = `Avg ${formatINR(avgTx)} per transaction`;

    // Highest spending category
    const catTotals = new Map();
    state.expenses.forEach((e) => {
      catTotals.set(e.category, round2((catTotals.get(e.category) || 0) + Number(e.amount || 0)));
    });
    const topEntry = Array.from(catTotals.entries()).sort((a, b) => b[1] - a[1])[0];
    const topCatBadge = $('#kpi-top-cat');
    const runwaySub = $('#kpi-runway-sub');
    if (topEntry && totalSpent > 0) {
      const share = ((topEntry[1] / totalSpent) * 100).toFixed(0);
      if (topCatBadge) topCatBadge.textContent = `TOP: ${topEntry[0].toUpperCase()}`;
      if (runwaySub) runwaySub.textContent = `${topEntry[0]} leads at ${formatINR(topEntry[1])} (${share}% of spend)`;
    } else {
      if (topCatBadge) topCatBadge.textContent = 'TOP: —';
      if (runwaySub) runwaySub.textContent = 'No transactions recorded yet';
    }
  }

  /* ========================================================================
     RENDER: FILTERABLE & SORTABLE TRANSACTION LEDGER
     ======================================================================== */
  function getFilteredExpenses() {
    const q = state.searchQuery.trim().toLowerCase();
    const list = state.expenses.filter((item) => {
      if (state.activeCategory !== 'All' && item.category !== state.activeCategory) return false;
      if (q) {
        const hay = `${item.title} ${item.notes || ''} ${item.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (state.sortBy === 'highest') {
      list.sort((a, b) => Number(b.amount) - Number(a.amount) || String(b.expense_date).localeCompare(String(a.expense_date)));
    } else if (state.sortBy === 'lowest') {
      list.sort((a, b) => Number(a.amount) - Number(b.amount) || String(b.expense_date).localeCompare(String(a.expense_date)));
    } else {
      list.sort((a, b) => String(b.expense_date).localeCompare(String(a.expense_date)) || Number(b.id) - Number(a.id));
    }

    return list;
  }

  function renderCategoryFilterPills() {
    const bar = $('#category-pills-bar');
    if (!bar) return;

    const counts = { All: state.expenses.length };
    CATEGORIES.forEach((cat) => { counts[cat] = 0; });
    state.expenses.forEach((item) => {
      const c = CATEGORIES.includes(item.category) ? item.category : 'Other';
      counts[c] = (counts[c] || 0) + 1;
    });

    bar.replaceChildren();
    ['All', ...CATEGORIES].forEach((cat) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `cat-filter-pill${state.activeCategory === cat ? ' is-active' : ''}`;
      btn.dataset.filterCat = cat;
      btn.setAttribute('aria-pressed', String(state.activeCategory === cat));

      const nameSpan = document.createElement('span');
      nameSpan.textContent = cat;
      const countSpan = document.createElement('span');
      countSpan.className = 'cat-filter-count';
      countSpan.textContent = String(counts[cat] || 0);

      btn.append(nameSpan, countSpan);
      btn.addEventListener('click', () => {
        state.activeCategory = cat;
        renderLedger();
        renderComboChart(true);
      });
      bar.appendChild(btn);
    });
  }

  function createIconSvg(kind) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('width', '15');
    svg.setAttribute('height', '15');
    svg.setAttribute('viewBox', '0 0 20 20');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('aria-hidden', 'true');

    const path = document.createElementNS(ns, 'path');
    path.setAttribute('stroke', 'currentColor');
    path.setAttribute('stroke-width', '1.6');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('stroke-linejoin', 'round');

    if (kind === 'edit') {
      path.setAttribute('d', 'M13.8 3.2a1.8 1.8 0 0 1 2.5 2.5L7.1 14.9 3.5 16l1.1-3.6 9.2-9.2Z');
    } else {
      path.setAttribute('d', 'M4.5 6h11M8 6V4.5a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1V6m-6 0v9.5a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1V6');
    }
    svg.appendChild(path);
    return svg;
  }

  function renderLedger() {
    renderCategoryFilterPills();

    const rows = getFilteredExpenses();
    const tbody = $('#ledger-tbody');
    const tableWrap = $('#ledger-table-wrap');
    const emptyEl = $('#ledger-empty');
    const clearFiltersBtn = $('#empty-clear-filters-btn');
    const showingCount = $('#ledger-showing-count');
    const filteredTotal = $('#ledger-filtered-total');

    const filteredSum = round2(rows.reduce((sum, e) => sum + Number(e.amount || 0), 0));
    if (showingCount) {
      showingCount.textContent = `Showing ${rows.length} of ${state.expenses.length} transactions`;
    }
    if (filteredTotal) {
      filteredTotal.textContent = `Filtered Sum: ${formatINR(filteredSum)}`;
    }

    if (!tbody) return;
    tbody.replaceChildren();

    const hasActiveFilter = state.activeCategory !== 'All' || state.searchQuery.trim() !== '';
    if (clearFiltersBtn) clearFiltersBtn.hidden = !hasActiveFilter;

    if (rows.length === 0) {
      if (tableWrap) tableWrap.hidden = true;
      if (emptyEl) emptyEl.hidden = false;
      return;
    }

    if (tableWrap) tableWrap.hidden = false;
    if (emptyEl) emptyEl.hidden = true;

    rows.forEach((item, index) => {
      const tr = document.createElement('tr');
      tr.className = 'ledger-row';
      tr.style.animationDelay = `${Math.min(index * 28, 220)}ms`;

      // Date cell
      const tdDate = document.createElement('td');
      tdDate.className = 'cell-date';
      tdDate.textContent = formatDateDisplay(item.expense_date);

      // Description / Merchant cell
      const tdMerchant = document.createElement('td');
      tdMerchant.className = 'cell-merchant';
      const titleSpan = document.createElement('span');
      titleSpan.className = 'cell-merchant-title';
      titleSpan.textContent = item.title;
      tdMerchant.appendChild(titleSpan);
      if (item.notes) {
        const noteSpan = document.createElement('span');
        noteSpan.className = 'cell-merchant-note';
        noteSpan.textContent = item.notes;
        tdMerchant.appendChild(noteSpan);
      }

      // Category cell
      const tdCat = document.createElement('td');
      tdCat.className = 'cell-category';
      const pill = document.createElement('span');
      pill.className = 'cat-pill';
      pill.dataset.cat = item.category;
      pill.textContent = item.category;
      tdCat.appendChild(pill);

      // Amount cell
      const tdAmount = document.createElement('td');
      tdAmount.className = 'col-amount cell-amount';
      tdAmount.textContent = formatINR(item.amount);

      // Actions cell
      const tdActions = document.createElement('td');
      tdActions.className = 'col-actions';
      const actWrap = document.createElement('div');
      actWrap.className = 'row-actions';

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'row-action-btn';
      editBtn.title = `Edit ${item.title}`;
      editBtn.setAttribute('aria-label', `Edit ${item.title}`);
      editBtn.appendChild(createIconSvg('edit'));
      editBtn.addEventListener('click', () => openExpenseModal(item));

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'row-action-btn btn-delete';
      delBtn.title = `Delete ${item.title}`;
      delBtn.setAttribute('aria-label', `Delete ${item.title}`);
      delBtn.appendChild(createIconSvg('delete'));
      delBtn.addEventListener('click', () => deleteExpense(item.id));

      actWrap.append(editBtn, delBtn);
      tdActions.appendChild(actWrap);

      tr.append(tdDate, tdMerchant, tdCat, tdAmount, tdActions);
      tbody.appendChild(tr);
    });
  }

  /* ========================================================================
     E1. INTERACTIVE COMBO EXPENSE CHART (CANVAS 2D, RETINA DPR, LEFT ~62%)
     Electric Violet Gradient Bars (#8B5CF6) + Glowing Emerald Mint Spline (#10B981)
     ======================================================================== */
  const COMBO_DURATION = 2.2;
  const comboState = {
    mode: 'category',
    u: COMBO_DURATION,
    rafId: null,
    activeIndex: -1,
    hasEnteredView: false,
    lastSignature: '',
    series: {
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
    },
  };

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

  function buildComboSeries(items, mode, budget) {
    const valid = (Array.isArray(items) ? items : [])
      .map((item) => ({
        id: Number(item.id || 0),
        title: String(item.title || 'Expense').trim() || 'Expense',
        category: normalizeCategory(item.category),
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
          fullLabel: `${item.title} (${formatDateDisplay(item.expense_date)})`,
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
          fullLabel: `${formatDateDisplay(dayKey)} (${info.count} txns)`,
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
    const light = isLightTheme();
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

    // Subtle horizontal grid lines
    for (let i = 1; i <= 3; i += 1) {
      const y = lerp(floor, top, i / 3.4);
      seg(k, x0 + 2, y, x1 - 2, y, gridCol, 1);
    }

    // Left (bar) & right (cumulative mint) axes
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

    // Vertical Electric Violet Gradient Bars
    CB.forEach((v, i) => {
      const t0 = 0.14 + i * barStep;
      const p = easeOut(P(u, t0, t0 + 0.38));
      if (p <= 0) return;
      const hh = Math.max(4, v * sc * p);
      const bx = x0 + slot * (i + 0.5) - bw / 2;
      const by = floor - hh;
      const isHovered = i === activeIndex;

      if (typeof k.createLinearGradient === 'function') {
        const grad = k.createLinearGradient(0, by, 0, floor);
        grad.addColorStop(0, isHovered ? violetHoverTop : violetTop);
        grad.addColorStop(1, violetBot);
        k.fillStyle = grad;
      } else {
        k.fillStyle = violetTop;
      }

      rr(k, bx, by, bw, hh, 5);
      k.fill();

      k.strokeStyle = isHovered ? labelActive : 'rgba(139, 92, 246, 0.58)';
      k.lineWidth = isHovered ? 1.5 : 1;
      k.stroke();
    });

    // Glowing Emerald Mint Cumulative Trend Spline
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

    // Luminous Spline Nodes
    pts.forEach(([x, y], i) => {
      const s = easeOutBack(P(u, 0.75 + i * dotStep, 0.96 + i * dotStep));
      if (s > 0) {
        const isHovered = i === activeIndex;
        if (isHovered) {
          dot(k, x, y, 10.5 * s, mintGlow);
        }
        dot(k, x, y, (isHovered ? 6.8 : 5.5) * s, mintCol);
        dot(k, x, y, (isHovered ? 2.8 : 2.3) * s, dotCore);
      }
    });

    // Bottom Category / Slot Labels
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

  function updateComboTooltipAndReadout(pointerX = null, pointerY = null) {
    const readout = $('#combo-hover-readout');
    const tooltip = $('#combo-tooltip');
    const stage = $('#combo-canvas-stage');
    const { series, activeIndex } = comboState;

    if (!series.CB.length) {
      if (readout) readout.textContent = 'AWAITING TRANSACTIONS';
      if (tooltip) tooltip.hidden = true;
      return;
    }

    if (activeIndex >= 0 && activeIndex < series.CB.length) {
      const pct = series.totalAmount > 0 ? (series.rawBars[activeIndex] / series.totalAmount) * 100 : 0;
      const barVal = formatINR(series.rawBars[activeIndex]);
      const cumVal = formatINR(series.rawCum[activeIndex]);
      if (readout) {
        readout.textContent = `${series.fullLabels[activeIndex].toUpperCase()} · ${barVal} (${pct.toFixed(0)}%) | CUM ${cumVal}`;
      }
      if (tooltip && stage) {
        tooltip.replaceChildren();
        const line1 = document.createElement('div');
        line1.textContent = `${series.fullLabels[activeIndex]} · ${pct.toFixed(1)}%`;
        line1.style.fontWeight = '600';
        const line2 = document.createElement('div');
        line2.textContent = `Bar: ${barVal}  ·  Cum: ${cumVal}`;
        line2.style.color = '#10B981';
        tooltip.append(line1, line2);
        tooltip.hidden = false;

        const sw = stage.clientWidth || 500;
        const tw = tooltip.offsetWidth || 190;
        const xBase = pointerX !== null ? pointerX + 12 : (sw / 2 - tw / 2);
        const clampedX = clamp(xBase, 10, Math.max(10, sw - tw - 10));
        const clampedY = pointerY !== null ? clamp(pointerY - 54, 10, 190) : 12;
        tooltip.style.left = `${Math.round(clampedX)}px`;
        tooltip.style.top = `${Math.round(clampedY)}px`;
      }
      return;
    }

    if (tooltip) tooltip.hidden = true;
    if (readout) {
      readout.textContent = `PEAK ${shortenLabel(series.peakLabel, 18).toUpperCase()} · ${formatINR(series.peakAmount)}  |  HOVER OR TAP BARS`;
    }
  }

  function paintComboFrame(uValue) {
    const canvas = $('#expense-combo-canvas');
    const stage = $('#combo-canvas-stage');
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

    if (typeof ctx.setTransform === 'function') {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    combo(ctx, w, h, uValue, comboState.series.CB, comboState.series.CL, {
      labels: comboState.series.labels,
      barCeiling: comboState.series.barCeiling,
      cumCeiling: comboState.series.cumCeiling,
      activeIndex: comboState.activeIndex,
    });
  }

  function startComboAnimation() {
    if (comboState.rafId !== null) {
      window.cancelAnimationFrame(comboState.rafId);
      comboState.rafId = null;
    }

    if (reducedMotionQuery.matches || !comboState.series.CB.length || typeof window.requestAnimationFrame !== 'function') {
      comboState.u = COMBO_DURATION;
      paintComboFrame(COMBO_DURATION);
      return;
    }

    comboState.u = 0;
    const startTs = performance.now();

    const step = (now) => {
      const elapsed = Math.min(COMBO_DURATION, Math.max(0, (now - startTs) / 1000));
      comboState.u = elapsed;
      paintComboFrame(elapsed);
      if (elapsed < COMBO_DURATION) {
        comboState.rafId = window.requestAnimationFrame(step);
      } else {
        comboState.rafId = null;
        comboState.u = COMBO_DURATION;
      }
    };

    comboState.rafId = window.requestAnimationFrame(step);
  }

  function renderComboChart(forceReplay = false) {
    const items = getFilteredExpenses();
    const series = buildComboSeries(items, comboState.mode, state.budget);
    const sig = [comboState.mode, round2(state.budget), series.rawBars.join(','), series.labels.join('|')].join('::');
    const changed = sig !== comboState.lastSignature;

    comboState.series = series;
    comboState.lastSignature = sig;
    if (comboState.activeIndex >= series.CB.length) comboState.activeIndex = -1;

    const emptyOverlay = $('#combo-empty-overlay');
    if (emptyOverlay) emptyOverlay.hidden = series.CB.length > 0;

    const peakEl = $('#combo-peak-value');
    const totalEl = $('#combo-total-value');
    const slotsEl = $('#combo-slots-value');
    if (peakEl) peakEl.textContent = formatCompactINR(series.peakAmount);
    if (totalEl) totalEl.textContent = formatCompactINR(series.totalAmount);
    if (slotsEl) slotsEl.textContent = String(series.CB.length).padStart(2, '0');
    updateComboTooltipAndReadout();

    if (!series.CB.length) {
      comboState.u = COMBO_DURATION;
      paintComboFrame(COMBO_DURATION);
      return;
    }

    if (forceReplay || changed) {
      comboState.hasEnteredView = true;
      startComboAnimation();
    } else {
      paintComboFrame(comboState.u);
    }
  }

  function initComboChart() {
    const canvas = $('#expense-combo-canvas');
    const stage = $('#combo-canvas-stage');
    if (!canvas || !stage) return;

    $$('[data-combo-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextMode = btn.dataset.comboMode === 'recent' ? 'recent' : 'category';
        if (comboState.mode === nextMode) return;
        comboState.mode = nextMode;
        comboState.activeIndex = -1;
        $$('[data-combo-mode]').forEach((tab) => {
          const active = tab.dataset.comboMode === nextMode;
          tab.classList.toggle('is-active', active);
          tab.setAttribute('aria-selected', String(active));
        });
        renderComboChart(true);
      });
    });

    $('#combo-replay-btn')?.addEventListener('click', () => {
      comboState.hasEnteredView = true;
      startComboAnimation();
    });

    const onPointer = (event) => {
      if (!comboState.series.CB.length) return;
      const rect = canvas.getBoundingClientRect();
      if (!rect.width) return;
      const px = event.clientX - rect.left;
      const py = event.clientY - rect.top;
      const isNarrow = rect.width < 480;
      const x0 = isNarrow ? 46 : 60;
      const x1 = rect.width - (isNarrow ? 46 : 60);
      const slot = (x1 - x0) / comboState.series.CB.length;
      if (px < x0 || px > x1 || slot <= 0) {
        if (comboState.activeIndex !== -1) {
          comboState.activeIndex = -1;
          updateComboTooltipAndReadout();
          paintComboFrame(comboState.u);
        }
        return;
      }
      const idx = clamp(Math.floor((px - x0) / slot), 0, comboState.series.CB.length - 1);
      comboState.activeIndex = idx;
      updateComboTooltipAndReadout(px, py);
      paintComboFrame(comboState.u);
    };

    canvas.addEventListener('pointermove', onPointer, { passive: true });
    canvas.addEventListener('pointerdown', onPointer, { passive: true });
    canvas.addEventListener('pointerleave', () => {
      if (comboState.activeIndex !== -1) {
        comboState.activeIndex = -1;
        updateComboTooltipAndReadout();
        paintComboFrame(comboState.u);
      }
    }, { passive: true });

    const redraw = () => paintComboFrame(comboState.u);
    if (typeof ResizeObserver === 'function') {
      const ro = new ResizeObserver(redraw);
      ro.observe(stage);
    }
    window.addEventListener('resize', redraw, { passive: true });
  }

  /* ========================================================================
     E2. LIVE FREQUENCY LEVEL GRAPH & 8-EMOTION STICKMAN (RIGHT ~38%)
     Calibrated 1px Circular Radar Reticle + Smooth Lerp Joint Interpolation
     ======================================================================== */
  const EMOTIONS = {
    happy: {
      label: 'HAPPINESS',
      color: '#10B981',
      secondary: '#10B981',
      hz: '1.4 Hz · STEADY',
      insight: 'Rewards good habits and steady budget rhythm.',
      bodyCue: 'BODY CUE: Duchenne smile, relaxed forehead, open chest.',
      gestureCue: 'GESTURE: Open palms facing up, light nodding, relaxed hands.',
      freq: 1.4, amp: 13, jitter: 0.0, jagged: false, speed: 2.2,
    },
    surprise: {
      label: 'SURPRISE',
      color: '#10B981',
      secondary: '#C4B5FD',
      hz: '3.2 Hz · SPIKE BLIP',
      insight: 'Grabs attention when an unexpected expense hits.',
      bodyCue: 'BODY CUE: High curved brows, wide eyes, un-tensed jaw.',
      gestureCue: 'GESTURE: Hands to cheeks, palms flashing outward, step back.',
      freq: 2.8, amp: 22, jitter: 0.15, jagged: false, speed: 3.6,
    },
    anxiety: {
      label: 'ANXIETY',
      color: '#F59E0B',
      secondary: '#8B5CF6',
      hz: '5.6 Hz · JITTER',
      insight: 'Pushes you to plan ahead and stay cautious.',
      bodyCue: 'BODY CUE: Rapid blinking, tight lips, shallow chest breath.',
      gestureCue: 'GESTURE: Rubbing neck, wringing hands, tapping feet.',
      freq: 5.2, amp: 15, jitter: 0.45, jagged: false, speed: 5.4,
    },
    anger: {
      label: 'ANGER',
      color: '#8B5CF6',
      secondary: '#EF4444',
      hz: '6.8 Hz · OVERSPEND',
      insight: 'Burst of energy to set strict spending boundaries.',
      bodyCue: 'BODY CUE: Brows pulled down, hard stare, tense jaw.',
      gestureCue: 'GESTURE: Pointing fingers, hands on hips, sharp gestures.',
      freq: 4.5, amp: 24, jitter: 0.3, jagged: true, speed: 6.2,
    },
    fear: {
      label: 'FEAR',
      color: '#EF4444',
      secondary: '#EF4444',
      hz: '8.4 Hz · CRITICAL',
      insight: 'High alert to freeze non-essential spending.',
      bodyCue: 'BODY CUE: Raised brows, lifted eyelids, horizontal lips.',
      gestureCue: 'GESTURE: Hands raised defensively at chest, stepping back.',
      freq: 7.4, amp: 20, jitter: 0.85, jagged: true, speed: 7.8,
    },
    disgust: {
      label: 'DISGUST',
      color: '#A78BFA',
      secondary: '#10B981',
      hz: '2.9 Hz · RECOIL',
      insight: 'Pulls you away from wasteful impulse habits.',
      bodyCue: 'BODY CUE: Wrinkled nose, lifted cheeks, curled upper lip.',
      gestureCue: 'GESTURE: Waving hand in dismissal, angling torso away.',
      freq: 2.9, amp: 17, jitter: 0.4, jagged: false, speed: 3.0,
    },
    guilt: {
      label: 'GUILT & SHAME',
      color: '#9CA3AF',
      secondary: '#8B5CF6',
      hz: '1.1 Hz · DROOP',
      insight: 'Nudges you to reset and adjust habits.',
      bodyCue: 'BODY CUE: Downward gaze, tucked posture, tense neck.',
      gestureCue: 'GESTURE: Hand behind neck, self-soothing arm cross.',
      freq: 1.1, amp: 9, jitter: 0.05, jagged: false, speed: 1.4,
    },
    sad: {
      label: 'SADNESS',
      color: '#64748B',
      secondary: '#8B5CF6',
      hz: '0.6 Hz · LOW DRAIN',
      insight: 'Slows you down to review and recover.',
      bodyCue: 'BODY CUE: Drooping eyelids, inner brows up, slumped torso.',
      gestureCue: 'GESTURE: Touching face, hugging oneself, slow heavy hands.',
      freq: 0.7, amp: 6, jitter: 0.02, jagged: false, speed: 0.9,
    },
  };

  const LIGHT_EMOTION_COLORS = {
    happy: { color: '#059669', secondary: '#059669' },
    surprise: { color: '#059669', secondary: '#7C3AED' },
    anxiety: { color: '#D97706', secondary: '#7C3AED' },
    anger: { color: '#7C3AED', secondary: '#DC2626' },
    fear: { color: '#DC2626', secondary: '#B91C1C' },
    disgust: { color: '#7C3AED', secondary: '#059669' },
    guilt: { color: '#475569', secondary: '#7C3AED' },
    sad: { color: '#475569', secondary: '#64748B' },
  };

  const behavioralState = {
    selectedMode: 'auto',
    time: 0.8,
    isVisible: true,
    lastTs: 0,
    rafId: null,
    pose: null, // Smoothed lerped joints across all 8 emotions
  };

  function getBehavioralMetrics() {
    const items = [...state.expenses]
      .map((e) => ({
        id: Number(e.id || 0),
        amount: Number(e.amount || 0),
        date: String(e.expense_date || ''),
        impulse: /coffee|delivery|impulse|snack|fee|late/i.test(`${e.title || ''} ${e.notes || ''}`),
      }))
      .filter((e) => Number.isFinite(e.amount) && e.amount > 0)
      .sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);

    const total = items.reduce((s, e) => s + e.amount, 0);
    const effectiveBudget = state.budget > 0 ? state.budget : Math.max(DEFAULT_BUDGET, total * 1.4);
    const ratio = total / Math.max(1, effectiveBudget);
    const last = items[items.length - 1] || null;
    const avg = total / Math.max(1, items.length);
    return { items, total, effectiveBudget, ratio, last, avg };
  }

  function computeAutoEmotion() {
    const { items, ratio, last, avg } = getBehavioralMetrics();
    if (!items.length) return 'happy';
    if (ratio >= 1.2) return 'sad';
    if (ratio >= 0.95) return 'fear';
    if (last && last.impulse && ratio >= 0.65) return 'disgust';
    if (last && last.amount > avg * 1.85 && ratio >= 0.7) return 'anger';
    if (last && last.amount > avg * 1.75) return 'surprise';
    if (ratio >= 0.85) return 'guilt';
    if (ratio >= 0.65) return 'anxiety';
    return 'happy';
  }

  function getActiveEmotionKey() {
    return behavioralState.selectedMode === 'auto'
      ? computeAutoEmotion()
      : behavioralState.selectedMode;
  }

  function getEmotionColors(emoKey, emo) {
    if (isLightTheme() && LIGHT_EMOTION_COLORS[emoKey]) {
      return LIGHT_EMOTION_COLORS[emoKey];
    }
    return { color: emo.color, secondary: emo.secondary };
  }

  // Exact 8-emotion stickman target joint solver (preserves all 8 poses, smoothly interpolated via lerp)
  function computeStickmanTargetPose(cx, baseY, emoKey, t) {
    let bounceY = 0;
    let leanX = 0;
    let headTilt = 0;
    let shakeX = 0;
    let seated = false;

    if (emoKey === 'happy') {
      bounceY = -Math.abs(Math.sin(t * 4.2)) * 8;
    } else if (emoKey === 'surprise') {
      leanX = -6;
      bounceY = -4;
    } else if (emoKey === 'anxiety') {
      shakeX = Math.sin(t * 14) * 1.6;
    } else if (emoKey === 'anger') {
      bounceY = Math.sin(t * 9) * 1.5;
      leanX = 3;
    } else if (emoKey === 'fear') {
      shakeX = Math.sin(t * 28) * 2.8;
      bounceY = Math.abs(Math.sin(t * 18)) * 2;
    } else if (emoKey === 'disgust') {
      leanX = -8;
    } else if (emoKey === 'guilt') {
      headTilt = 5;
    } else if (emoKey === 'sad') {
      seated = true;
      bounceY = 18;
    }

    const hipX = cx + leanX * 0.4 + shakeX;
    const hipY = baseY - 26 + bounceY;
    const shoulderX = cx + leanX + shakeX;
    const shoulderY = hipY - 26;
    const headX = shoulderX + (emoKey === 'guilt' ? 4 : 0);
    const headY = shoulderY - 14 + headTilt;

    let lElbowX = shoulderX - 6;
    let lElbowY = shoulderY + 12;
    let lHandX = shoulderX - 9;
    let lHandY = hipY + 4;
    let rElbowX = shoulderX + 6;
    let rElbowY = shoulderY + 12;
    let rHandX = shoulderX + 9;
    let rHandY = hipY + 4;

    if (emoKey === 'happy') {
      const wave = Math.sin(t * 6) * 4;
      lElbowX = shoulderX - 8;
      lElbowY = shoulderY - 5 + wave * 0.5;
      lHandX = shoulderX - 16;
      lHandY = shoulderY - 14 + wave;
      rElbowX = shoulderX + 8;
      rElbowY = shoulderY - 5 - wave * 0.5;
      rHandX = shoulderX + 16;
      rHandY = shoulderY - 14 - wave;
    } else if (emoKey === 'surprise') {
      lElbowX = shoulderX - 8;
      lElbowY = shoulderY - 2;
      lHandX = shoulderX - 14;
      lHandY = shoulderY - 8;
      rElbowX = shoulderX + 8;
      rElbowY = shoulderY - 2;
      rHandX = shoulderX + 14;
      rHandY = shoulderY - 8;
    } else if (emoKey === 'anxiety') {
      rElbowX = shoulderX + 10;
      rElbowY = shoulderY + 6;
      rHandX = headX + 4;
      rHandY = headY + 7;
      lElbowX = shoulderX - 6;
      lElbowY = shoulderY + 10;
      lHandX = shoulderX - 11;
      lHandY = shoulderY + 18;
    } else if (emoKey === 'anger') {
      lElbowX = shoulderX - 13;
      lElbowY = shoulderY + 13;
      lHandX = hipX - 4;
      lHandY = hipY;
      rElbowX = shoulderX + 13;
      rElbowY = shoulderY + 13;
      rHandX = hipX + 4;
      rHandY = hipY;
    } else if (emoKey === 'fear') {
      const vib = Math.sin(t * 24) * 2;
      lElbowX = shoulderX - 9;
      lElbowY = shoulderY - 3 + vib;
      lHandX = shoulderX - 14;
      lHandY = shoulderY - 10 + vib;
      rElbowX = shoulderX + 9;
      rElbowY = shoulderY - 3 - vib;
      rHandX = shoulderX + 14;
      rHandY = shoulderY - 10 - vib;
    } else if (emoKey === 'disgust') {
      rElbowX = shoulderX + 16;
      rElbowY = shoulderY - 4;
      rHandX = shoulderX + 20;
      rHandY = shoulderY - 10;
      lElbowX = shoulderX - 5;
      lElbowY = shoulderY + 10;
      lHandX = shoulderX - 10;
      lHandY = shoulderY + 16;
    } else if (emoKey === 'guilt') {
      lElbowX = shoulderX - 11;
      lElbowY = shoulderY - 4;
      lHandX = headX - 6;
      lHandY = headY;
      rElbowX = shoulderX + 5;
      rElbowY = shoulderY + 11;
      rHandX = shoulderX + 9;
      rHandY = shoulderY + 18;
    }

    let lKneeX;
    let lKneeY;
    let lFootX;
    let lFootY;
    let rKneeX;
    let rKneeY;
    let rFootX;
    let rFootY;

    if (seated) {
      rKneeX = hipX + 12;
      rKneeY = hipY + 6;
      rFootX = hipX + 16;
      rFootY = baseY;
      lKneeX = hipX - 10;
      lKneeY = hipY + 8;
      lFootX = hipX - 12;
      lFootY = baseY;
    } else {
      const tap = emoKey === 'anxiety' ? Math.abs(Math.sin(t * 10)) * 4 : 0;
      const kneeShake = emoKey === 'fear' ? Math.sin(t * 30) * 3 : 0;
      lKneeX = hipX - 8 + kneeShake;
      lKneeY = hipY + 14;
      lFootX = hipX - 11;
      lFootY = baseY;
      rKneeX = hipX + 8 - kneeShake;
      rKneeY = hipY + 14;
      rFootX = hipX + 11;
      rFootY = baseY - tap;
    }

    return {
      headX, headY, shoulderX, shoulderY, hipX, hipY,
      lElbowX, lElbowY, lHandX, lHandY,
      rElbowX, rElbowY, rHandX, rHandY,
      lKneeX, lKneeY, lFootX, lFootY,
      rKneeX, rKneeY, rFootX, rFootY,
    };
  }

  function drawRadarReticle(ctx, cx, cy, radius, t, light, accentColor) {
    ctx.save();
    const ringCol = light ? 'rgba(15, 23, 42, 0.11)' : 'rgba(255, 255, 255, 0.09)';
    const tickCol = light ? 'rgba(124, 58, 237, 0.28)' : 'rgba(139, 92, 246, 0.34)';

    // Outer calibrated 1px circular radar reticle + concentric guide rings
    [radius, radius * 0.68, radius * 0.38].forEach((r, idx) => {
      ctx.beginPath();
      ctx.strokeStyle = idx === 0 ? tickCol : ringCol;
      ctx.lineWidth = 1;
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    });

    // Subtle crosshair hairlines
    ctx.strokeStyle = ringCol;
    ctx.beginPath();
    ctx.moveTo(cx - radius - 6, cy);
    ctx.lineTo(cx + radius + 6, cy);
    ctx.moveTo(cx, cy - radius - 6);
    ctx.lineTo(cx, cy + radius + 6);
    ctx.stroke();

    // 12 calibration degree ticks around outer perimeter
    ctx.strokeStyle = tickCol;
    for (let i = 0; i < 12; i += 1) {
      const angle = (i / 12) * Math.PI * 2;
      const inner = i % 3 === 0 ? radius - 5 : radius - 3;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner);
      ctx.lineTo(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius);
      ctx.stroke();
    }

    // Gentle calibrated sweep arc
    const sweep = (t * 0.85) % (Math.PI * 2);
    ctx.beginPath();
    ctx.strokeStyle = accentColor;
    ctx.globalAlpha = light ? 0.35 : 0.45;
    ctx.lineWidth = 1.5;
    ctx.arc(cx, cy, radius, sweep, sweep + 0.65);
    ctx.stroke();

    ctx.restore();
  }

  function drawStickmanLerped(ctx, cx, baseY, emoKey, t, dt, color) {
    const target = computeStickmanTargetPose(cx, baseY, emoKey, t);
    if (!behavioralState.pose || reducedMotionQuery.matches) {
      behavioralState.pose = { ...target };
    } else {
      const alpha = clamp(1 - Math.exp(-11 * Math.max(0.016, dt)), 0.14, 0.6);
      Object.keys(target).forEach((key) => {
        behavioralState.pose[key] = lerp(behavioralState.pose[key], target[key], alpha);
      });
    }

    const p = behavioralState.pose;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.shadowColor = color;
    ctx.shadowBlur = isLightTheme() ? 4 : 10;

    // Head
    ctx.beginPath();
    ctx.arc(p.headX, p.headY, 9.2, 0, Math.PI * 2);
    ctx.stroke();

    // Facial Expression
    ctx.save();
    ctx.shadowBlur = 0;
    ctx.lineWidth = 1.6;
    if (emoKey === 'happy') {
      ctx.beginPath();
      ctx.arc(p.headX, p.headY + 1, 4.3, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    } else if (emoKey === 'surprise') {
      ctx.beginPath();
      ctx.arc(p.headX - 3, p.headY - 1, 1.4, 0, Math.PI * 2);
      ctx.arc(p.headX + 3, p.headY - 1, 1.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = '700 13px "JetBrains Mono", monospace';
      ctx.fillText('!', p.headX + 14, p.headY - 9 + Math.sin(t * 8) * 2);
    } else if (emoKey === 'anger') {
      ctx.beginPath();
      ctx.moveTo(p.headX - 5, p.headY - 3); ctx.lineTo(p.headX - 1, p.headY - 1);
      ctx.moveTo(p.headX + 5, p.headY - 3); ctx.lineTo(p.headX + 1, p.headY - 1);
      ctx.stroke();
    } else if (emoKey === 'sad' || emoKey === 'guilt') {
      ctx.beginPath();
      ctx.arc(p.headX, p.headY + 5, 3.4, 1.15 * Math.PI, 1.85 * Math.PI);
      ctx.stroke();
    }
    ctx.restore();

    // Torso
    ctx.beginPath();
    ctx.moveTo(p.shoulderX, p.shoulderY);
    ctx.lineTo(p.hipX, p.hipY);
    ctx.stroke();

    // Arms (smoothly lerped shoulder -> elbow -> hand)
    ctx.beginPath();
    ctx.moveTo(p.shoulderX, p.shoulderY + 3);
    ctx.lineTo(p.lElbowX, p.lElbowY);
    ctx.lineTo(p.lHandX, p.lHandY);
    ctx.moveTo(p.shoulderX, p.shoulderY + 3);
    ctx.lineTo(p.rElbowX, p.rElbowY);
    ctx.lineTo(p.rHandX, p.rHandY);
    ctx.stroke();

    // Legs (smoothly lerped hip -> knee -> foot)
    ctx.beginPath();
    ctx.moveTo(p.hipX, p.hipY);
    ctx.lineTo(p.lKneeX, p.lKneeY);
    ctx.lineTo(p.lFootX, p.lFootY);
    ctx.moveTo(p.hipX, p.hipY);
    ctx.lineTo(p.rKneeX, p.rKneeY);
    ctx.lineTo(p.rFootX, p.rFootY);
    ctx.stroke();

    ctx.restore();
  }

  function drawWaveformAndStickman(dt = 0.016) {
    const waveCanvas = $('#waveform-stickman-canvas');
    const stage = $('#frequency-canvas-stage');
    if (!waveCanvas || !stage) return;
    const ctx = typeof waveCanvas.getContext === 'function' ? waveCanvas.getContext('2d') : null;
    if (!ctx) return;

    const width = Math.max(240, Math.round(stage.clientWidth || 360));
    const height = Math.max(196, Math.round(stage.clientHeight || 236));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.floor(width * dpr);
    const targetH = Math.floor(height * dpr);
    if (waveCanvas.width !== targetW || waveCanvas.height !== targetH) {
      waveCanvas.width = targetW;
      waveCanvas.height = targetH;
    }

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    const light = isLightTheme();
    const emoKey = getActiveEmotionKey();
    const emo = EMOTIONS[emoKey] || EMOTIONS.happy;
    const { color: emoColor, secondary: emoSecondary } = getEmotionColors(emoKey, emo);
    const mintBar = light ? '#059669' : '#10B981';
    const violetMid = light ? 'rgba(124, 58, 237, 0.72)' : 'rgba(139, 92, 246, 0.68)';
    const violetBase = light ? 'rgba(124, 58, 237, 0.14)' : 'rgba(139, 92, 246, 0.16)';
    const { ratio } = getBehavioralMetrics();
    const intensity = clamp(0.32 + ratio * 0.7, 0.32, 1.25);
    const t = behavioralState.time;

    const baseY = height - 26;
    const reticleCx = Math.max(70, Math.min(92, width * 0.24));
    const reticleCy = baseY - 38;
    const reticleRadius = Math.min(54, height * 0.28);

    // Calibrated 1px Circular Radar Reticle framing the stickman
    drawRadarReticle(ctx, reticleCx, reticleCy, reticleRadius, t, light, emoColor);

    // Ground baseline
    ctx.strokeStyle = light ? 'rgba(15, 23, 42, 0.12)' : 'rgba(255, 255, 255, 0.10)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(14, baseY);
    ctx.lineTo(width - 14, baseY);
    ctx.stroke();

    // Live Oscillating Frequency Level Bars
    const specStartX = reticleCx + reticleRadius + 16;
    const specEndX = width - 14;
    const specWidth = Math.max(70, specEndX - specStartX);
    const barCount = width < 340 ? 12 : 16;
    const barGap = 4;
    const barW = Math.max(3, (specWidth - barGap * (barCount - 1)) / barCount);
    const maxBarH = Math.max(58, baseY - 46);

    for (let i = 0; i < barCount; i += 1) {
      const pct = i / Math.max(1, barCount - 1);
      const envelope = 0.4 + 0.6 * Math.sin(pct * Math.PI);
      const waveA = 0.5 + 0.5 * Math.sin(pct * Math.PI * 2.2 * emo.freq - t * (emo.speed * 1.15));
      const waveB = 0.5 + 0.5 * Math.cos(pct * Math.PI * 4.1 + t * (emo.speed * 0.85));
      const jitterTerm = emo.jitter > 0 ? Math.abs(Math.sin(i * 11.7 + t * 18)) * 0.25 * emo.jitter : 0;
      const level = clamp((0.18 + (waveA * 0.52 + waveB * 0.3 + jitterTerm) * envelope) * intensity, 0.12, 1);
      const bh = Math.max(6, level * maxBarH);
      const bx = specStartX + i * (barW + barGap);
      const by = baseY - bh;

      if (typeof ctx.createLinearGradient === 'function') {
        const barGrad = ctx.createLinearGradient(0, by, 0, baseY);
        barGrad.addColorStop(0, level > 0.72 ? emoColor : mintBar);
        barGrad.addColorStop(0.58, violetMid);
        barGrad.addColorStop(1, violetBase);
        ctx.fillStyle = barGrad;
      } else {
        ctx.fillStyle = violetMid;
      }

      rr(ctx, bx, by, barW, bh, 2.5);
      ctx.fill();

      ctx.fillStyle = level > 0.75 ? emoColor : mintBar;
      ctx.fillRect(bx, by - 2.5, barW, 2);
    }

    // Multi-harmonic Frequency Wave sweeping across spectrum
    const waveStartX = specStartX;
    const waveEndX = specEndX;
    const waveMidY = baseY - maxBarH * 0.44;
    ctx.save();
    if (typeof ctx.createLinearGradient === 'function') {
      const grad = ctx.createLinearGradient(waveStartX, 0, waveEndX, 0);
      grad.addColorStop(0, emoColor);
      grad.addColorStop(0.55, emoSecondary);
      grad.addColorStop(1, emoColor);
      ctx.strokeStyle = grad;
    } else {
      ctx.strokeStyle = emoColor;
    }
    ctx.lineWidth = 2.1;
    ctx.shadowColor = emoColor;
    ctx.shadowBlur = light ? 3 : 9;
    ctx.beginPath();

    const steps = 84;
    const dynamicAmp = emo.amp * clamp(0.75 + ratio * 0.45, 0.75, 1.3);
    for (let i = 0; i <= steps; i += 1) {
      const pct = i / steps;
      const x = waveStartX + (waveEndX - waveStartX) * pct;
      const env = Math.sin(pct * Math.PI);
      let yOff =
        Math.sin(pct * Math.PI * 2 * emo.freq - t * emo.speed) * dynamicAmp
        + Math.sin(pct * Math.PI * 4 * emo.freq + t * emo.speed * 1.4) * (dynamicAmp * 0.35);

      if (emo.jagged) {
        yOff = Math.sign(yOff) * Math.pow(Math.abs(yOff / Math.max(1, dynamicAmp)), 0.65) * dynamicAmp;
      }
      if (emo.jitter > 0) {
        yOff += Math.sin(i * 19.3 + t * 25) * dynamicAmp * 0.25 * emo.jitter;
      }

      const y = waveMidY + yOff * env;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();

    // Smoothly Lerped 8-Emotion Stickman centered inside the radar reticle
    drawStickmanLerped(ctx, reticleCx, baseY, emoKey, t, dt, emoColor);
    ctx.restore();
  }

  function updateBehavioralUI() {
    const emoKey = getActiveEmotionKey();
    const emo = EMOTIONS[emoKey] || EMOTIONS.happy;
    const { color: emoColor } = getEmotionColors(emoKey, emo);
    const { ratio } = getBehavioralMetrics();
    const pctLevel = Math.min(999, Math.round(ratio * 100));

    const pill = $('#emotion-status-pill');
    const dotEl = $('#emotion-dot');
    const labelEl = $('#emotion-status-label');
    const hzEl = $('#frequency-hz-badge');
    const lvlEl = $('#frequency-level-badge');
    const insightEl = $('#frequency-insight');
    const bodyEl = $('#frequency-body-cue');
    const gestureEl = $('#frequency-gesture-cue');

    if (pill) {
      pill.style.borderColor = emoColor;
      pill.style.color = emoColor;
    }
    if (dotEl) dotEl.style.backgroundColor = emoColor;
    if (labelEl) labelEl.textContent = `STATE: ${emo.label}`;
    if (hzEl) hzEl.textContent = emo.hz;
    if (lvlEl) {
      lvlEl.textContent = `LVL ${pctLevel}%`;
      lvlEl.style.color = emoColor;
    }
    if (insightEl) insightEl.textContent = emo.insight;
    if (bodyEl) bodyEl.textContent = emo.bodyCue;
    if (gestureEl) gestureEl.textContent = emo.gestureCue;

    $$('#frequency-pills .emotion-pill').forEach((btn) => {
      const active = btn.dataset.emotion === behavioralState.selectedMode;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
      btn.style.borderColor = active ? emoColor : '';
      btn.style.color = active ? emoColor : '';
    });
  }

  function initBehavioralPanel() {
    const canvas = $('#waveform-stickman-canvas');
    const stage = $('#frequency-canvas-stage');
    if (!canvas || !stage) return;

    $$('#frequency-pills .emotion-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        behavioralState.selectedMode = btn.dataset.emotion || 'auto';
        updateBehavioralUI();
        drawWaveformAndStickman(0.05);
      });
    });

    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver(
        (entries) => {
          behavioralState.isVisible = Boolean(entries[0]?.isIntersecting);
        },
        { threshold: 0.05 },
      );
      io.observe(canvas);
    }

    if (typeof ResizeObserver === 'function') {
      const ro = new ResizeObserver(() => drawWaveformAndStickman(0.016));
      ro.observe(stage);
    }

    updateBehavioralUI();
    drawWaveformAndStickman(0.016);

    if (reducedMotionQuery.matches || typeof window.requestAnimationFrame !== 'function') return;

    const tick = (ts) => {
      behavioralState.rafId = window.requestAnimationFrame(tick);
      if (!behavioralState.isVisible || document.hidden) return;
      const dt = Math.min(0.05, (ts - behavioralState.lastTs) / 1000 || 0.016);
      behavioralState.lastTs = ts;
      behavioralState.time += dt;
      drawWaveformAndStickman(dt);
    };
    behavioralState.rafId = window.requestAnimationFrame(tick);
  }

  /* ========================================================================
     NAVIGATION TABS WITH SLIDING UNDERLINE INDICATOR & SCROLL PROGRESS
     ======================================================================== */
  function positionTabIndicator(trackEl, indicatorEl, activeBtn) {
    if (!trackEl || !indicatorEl || !activeBtn) return;
    indicatorEl.style.width = `${activeBtn.offsetWidth}px`;
    indicatorEl.style.transform = `translate3d(${activeBtn.offsetLeft}px, 0, 0)`;
  }

  function syncTabIndicators() {
    const desktopTrack = $('#nav-tabs-track');
    const desktopInd = $('#nav-tab-indicator');
    const activeDesktop = desktopTrack?.querySelector(`.nav-tab[data-view="${state.activeView}"]`);
    positionTabIndicator(desktopTrack, desktopInd, activeDesktop);

    const mobileTrack = $('#mobile-tabs-track');
    const mobileInd = $('#mobile-tab-indicator');
    const activeMobile = mobileTrack?.querySelector(`.mobile-tab[data-view="${state.activeView}"]`);
    positionTabIndicator(mobileTrack, mobileInd, activeMobile);
  }

  function setActiveView(viewName) {
    const valid = ['overview', 'metrics', 'ledger', 'breakdown', 'tools', 'team'];
    state.activeView = valid.includes(viewName) ? viewName : 'overview';

    $$('.nav-tab, .mobile-tab').forEach((btn) => {
      const active = btn.dataset.view === state.activeView;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    });

    const isOverview = state.activeView === 'overview';
    const hero = $('#hero');
    if (hero) hero.hidden = !isOverview;

    $$('[data-section]').forEach((sec) => {
      const key = sec.dataset.section;
      if (key === 'overview') return;
      sec.hidden = !isOverview && key !== state.activeView;
      if (!sec.hidden) {
        sec.querySelectorAll('[data-reveal]').forEach((el) => el.classList.add('is-visible'));
      }
    });

    syncTabIndicators();
    window.scrollTo({ top: 0, behavior: reducedMotionQuery.matches ? 'auto' : 'smooth' });

    // Re-measure canvases when switching into Breakdown or Overview
    if (isOverview || state.activeView === 'breakdown') {
      setTimeout(() => {
        paintComboFrame(comboState.u);
        drawWaveformAndStickman(0.016);
      }, 40);
    }
  }

  function initNavigationAndScroll() {
    $$('.nav-tab, .mobile-tab').forEach((btn) => {
      btn.addEventListener('click', () => setActiveView(btn.dataset.view));
    });

    $('[data-nav-view="overview"]')?.addEventListener('click', (event) => {
      event.preventDefault();
      setActiveView('overview');
    });

    window.addEventListener('resize', syncTabIndicators, { passive: true });
    setTimeout(syncTabIndicators, 60);

    // 2px Luminous Scroll Progress Hairline
    const progressBar = $('#scroll-progress-bar');
    if (progressBar) {
      let ticking = false;
      const updateScroll = () => {
        ticking = false;
        const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
        const ratio = clamp(window.scrollY / maxScroll, 0, 1);
        progressBar.style.transform = `scaleX(${ratio.toFixed(4)})`;
      };
      window.addEventListener('scroll', () => {
        if (!ticking) {
          ticking = true;
          window.requestAnimationFrame(updateScroll);
        }
      }, { passive: true });
      updateScroll();
    }

    // Cross-platform IntersectionObserver reveals (threshold: 0.05)
    const revealEls = $$('[data-reveal]');
    if ('IntersectionObserver' in window && !reducedMotionQuery.matches) {
      const observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add('is-visible');
              observer.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.05 },
      );
      revealEls.forEach((el) => observer.observe(el));
      // Guarantee above-the-fold and mobile elements never remain hidden
      setTimeout(() => {
        revealEls.forEach((el) => {
          const rect = typeof el.getBoundingClientRect === 'function' ? el.getBoundingClientRect() : { top: 0 };
          if (rect.top < (window.innerHeight || 900) * 1.15) {
            el.classList.add('is-visible');
          }
        });
      }, 350);
    } else {
      revealEls.forEach((el) => el.classList.add('is-visible'));
    }
  }

  /* ========================================================================
     MODALS, INLINE BUDGET EDIT, PRESETS, TOOLS & GLASS TOASTS
     ======================================================================== */
  function showToast(message, tone = 'mint', options = {}) {
    const region = $('#toast-region');
    if (!region) return;

    const pill = document.createElement('div');
    pill.className = 'toast-pill';
    pill.dataset.tone = tone;

    const msgWrap = document.createElement('span');
    msgWrap.className = 'toast-msg';
    const dotEl = document.createElement('span');
    dotEl.className = 'toast-dot';
    const textSpan = document.createElement('span');
    textSpan.textContent = message;
    msgWrap.append(dotEl, textSpan);
    pill.appendChild(msgWrap);

    if (options.undoLabel && typeof options.onUndo === 'function') {
      const undoBtn = document.createElement('button');
      undoBtn.type = 'button';
      undoBtn.className = 'toast-undo-btn';
      undoBtn.textContent = options.undoLabel;
      undoBtn.addEventListener('click', () => {
        pill.remove();
        options.onUndo();
      });
      pill.appendChild(undoBtn);
    }

    region.appendChild(pill);
    const ttl = options.undoLabel ? 5200 : 3000;
    setTimeout(() => {
      pill.classList.add('is-leaving');
      setTimeout(() => pill.remove(), 220);
    }, ttl);
  }

  function openModal(id) {
    const el = $(`#${id}`);
    if (el) el.hidden = false;
  }

  function closeModal(id) {
    const el = $(`#${id}`);
    if (el) el.hidden = true;
  }

  function setModalCategory(cat) {
    const clean = CATEGORIES.includes(cat) ? cat : 'Food';
    const hiddenInput = $('#expense-category-input');
    if (hiddenInput) hiddenInput.value = clean;
    $$('#modal-cat-pills .modal-cat-pill').forEach((btn) => {
      const sel = btn.dataset.cat === clean;
      btn.classList.toggle('is-selected', sel);
      btn.setAttribute('aria-checked', String(sel));
    });
  }

  function openExpenseModal(existing = null) {
    const errEl = $('#expense-form-error');
    if (errEl) {
      errEl.hidden = true;
      errEl.textContent = '';
    }

    const idInput = $('#expense-id-input');
    const titleInput = $('#expense-title-input');
    const amountInput = $('#expense-amount-input');
    const dateInput = $('#expense-date-input');
    const notesInput = $('#expense-notes-input');
    const kicker = $('#expense-modal-kicker');
    const modalTitle = $('#expense-modal-title');
    const submitBtn = $('#expense-submit-btn');

    if (existing) {
      if (idInput) idInput.value = String(existing.id);
      if (titleInput) titleInput.value = existing.title || '';
      if (amountInput) amountInput.value = String(existing.amount || '');
      if (dateInput) dateInput.value = existing.expense_date || getTodayISO(state.activeMonth);
      if (notesInput) notesInput.value = existing.notes || '';
      setModalCategory(existing.category);
      if (kicker) kicker.textContent = 'EDIT ENTRY // LOCAL VAULT';
      if (modalTitle) modalTitle.textContent = 'Edit Expense';
      if (submitBtn) submitBtn.textContent = 'Update Entry';
    } else {
      if (idInput) idInput.value = '';
      if (titleInput) titleInput.value = '';
      if (amountInput) amountInput.value = '';
      if (dateInput) dateInput.value = getTodayISO(state.activeMonth);
      if (notesInput) notesInput.value = '';
      setModalCategory('Food');
      if (kicker) kicker.textContent = 'NEW ENTRY // LOCAL VAULT';
      if (modalTitle) modalTitle.textContent = 'Record Expense';
      if (submitBtn) submitBtn.textContent = 'Save to Local Vault';
    }

    openModal('expense-modal');
    setTimeout(() => titleInput?.focus(), 40);
  }

  function openBudgetModal() {
    const errEl = $('#budget-form-error');
    if (errEl) {
      errEl.hidden = true;
      errEl.textContent = '';
    }
    const label = $('#budget-month-label');
    if (label) label.textContent = MONTH_LABELS[state.activeMonth] || state.activeMonth;
    const input = $('#budget-amount-input');
    if (input) input.value = String(round2(state.budget));
    openModal('budget-modal');
    setTimeout(() => input?.focus(), 40);
  }

  function downloadBlob(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function initInteractions() {
    // Month Selector Dropdown
    $('#month-select')?.addEventListener('change', (event) => {
      state.activeMonth = event.target.value || DEFAULT_MONTH;
      state.activeCategory = 'All';
      loadDashboard(true);
      showToast(`Viewing ${MONTH_LABELS[state.activeMonth] || state.activeMonth}`, 'violet');
    });

    // Primary & Secondary CTAs
    $('#open-expense-btn')?.addEventListener('click', () => openExpenseModal(null));
    $('#ledger-add-btn')?.addEventListener('click', () => openExpenseModal(null));
    $('#empty-record-btn')?.addEventListener('click', () => openExpenseModal(null));
    $('#open-budget-btn')?.addEventListener('click', openBudgetModal);

    // One-Tap Demo Presets
    $$('.preset-pill').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const title = btn.dataset.presetTitle || 'Quick Expense';
        const category = btn.dataset.presetCategory || 'Other';
        const amount = Number(btn.dataset.presetAmount || 0);
        const notes = btn.dataset.presetNotes || 'One-tap preset';
        if (amount <= 0) return;
        await saveExpense(null, {
          title,
          category,
          amount,
          expense_date: getTodayISO(state.activeMonth === 'all' ? DEFAULT_MONTH : state.activeMonth),
          notes,
        });
        showToast(`Recorded ${formatINR(amount)} · ${title}`, 'mint');
      });
    });

    // Inline Budget Editor on Runway Card
    const displayWrap = $('#inline-budget-display');
    const inlineForm = $('#inline-budget-form');
    const inlineInput = $('#inline-budget-input');

    const closeInlineBudget = () => {
      if (inlineForm) inlineForm.hidden = true;
      if (displayWrap) displayWrap.hidden = false;
    };

    $('#inline-budget-trigger')?.addEventListener('click', () => {
      if (displayWrap) displayWrap.hidden = true;
      if (inlineForm) inlineForm.hidden = false;
      if (inlineInput) {
        inlineInput.value = String(round2(state.budget));
        inlineInput.focus();
        inlineInput.select();
      }
    });

    $('#inline-budget-cancel')?.addEventListener('click', closeInlineBudget);

    inlineForm?.addEventListener('submit', async (event) => {
      event.preventDefault();
      try {
        await saveBudgetCap(inlineInput?.value);
        closeInlineBudget();
        showToast(`Budget limit updated to ${formatINR(state.budget)}`, 'mint');
      } catch (err) {
        showToast(err.message || 'Invalid budget amount', 'coral');
      }
    });

    // Search & Sort Controls
    $('#ledger-search-input')?.addEventListener('input', (event) => {
      state.searchQuery = event.target.value || '';
      renderLedger();
      renderComboChart(false);
    });

    $('#ledger-sort-select')?.addEventListener('change', (event) => {
      state.sortBy = event.target.value || 'newest';
      renderLedger();
    });

    $('#empty-clear-filters-btn')?.addEventListener('click', () => {
      state.activeCategory = 'All';
      state.searchQuery = '';
      const searchEl = $('#ledger-search-input');
      if (searchEl) searchEl.value = '';
      renderLedger();
      renderComboChart(true);
    });

    // Modal Category Selector Pills
    $$('#modal-cat-pills .modal-cat-pill').forEach((btn) => {
      btn.addEventListener('click', () => setModalCategory(btn.dataset.cat));
    });

    // Modal Budget Quick Chips
    $$('[data-budget-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const input = $('#budget-amount-input');
        if (input) input.value = btn.dataset.budgetPreset;
      });
    });

    // Close Modals via Button or Backdrop
    $$('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
    });
    $$('.modal-backdrop').forEach((backdrop) => {
      backdrop.addEventListener('click', (event) => {
        if (event.target === backdrop) closeModal(backdrop.id);
      });
    });

    // Record / Edit Expense Form Submit
    $('#expense-form')?.addEventListener('submit', async (event) => {
      event.preventDefault();
      const errEl = $('#expense-form-error');
      const id = $('#expense-id-input')?.value || '';
      const title = ($('#expense-title-input')?.value || '').trim();
      const amount = Number($('#expense-amount-input')?.value || 0);
      const expenseDate = $('#expense-date-input')?.value || '';
      const category = $('#expense-category-input')?.value || 'Food';
      const notes = ($('#expense-notes-input')?.value || '').trim();

      if (!title) {
        if (errEl) {
          errEl.textContent = 'Please enter a description or merchant name.';
          errEl.hidden = false;
        }
        return;
      }
      if (!Number.isFinite(amount) || amount <= 0 || amount > MAX_AMOUNT) {
        if (errEl) {
          errEl.textContent = 'Please enter a valid rupee amount above ₹0.';
          errEl.hidden = false;
        }
        return;
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(expenseDate)) {
        if (errEl) {
          errEl.textContent = 'Please select a valid transaction date.';
          errEl.hidden = false;
        }
        return;
      }

      await saveExpense(id || null, {
        title,
        category,
        amount,
        expense_date: expenseDate,
        notes,
      });
      closeModal('expense-modal');
      showToast(id ? `Updated "${shortenLabel(title, 24)}"` : `Expense recorded · ${formatINR(amount)}`, 'mint');
    });

    // Budget Modal Form Submit
    $('#budget-form')?.addEventListener('submit', async (event) => {
      event.preventDefault();
      const errEl = $('#budget-form-error');
      const val = $('#budget-amount-input')?.value;
      try {
        await saveBudgetCap(val);
        closeModal('budget-modal');
        showToast(`Monthly budget set to ${formatINR(state.budget)}`, 'mint');
      } catch (err) {
        if (errEl) {
          errEl.textContent = err.message || 'Enter a valid budget cap.';
          errEl.hidden = false;
        }
      }
    });

    // Data Vault Tools: Export CSV
    $('#tool-export-csv')?.addEventListener('click', () => {
      const items = [...state.expenses].sort((a, b) => String(b.expense_date).localeCompare(String(a.expense_date)));
      const header = 'Date,Title,Category,Amount_INR';
      const lines = items.map((item) => [
        csvSafeCell(item.expense_date),
        csvSafeCell(item.title),
        csvSafeCell(item.category),
        Number(item.amount || 0).toFixed(2),
      ].join(','));
      const csv = [header, ...lines].join('\r\n');
      downloadBlob(`spendbook-ledger-${state.activeMonth}.csv`, csv, 'text/csv;charset=utf-8');
      showToast(`Exported ${items.length} rows to CSV`, 'mint');
    });

    // Data Vault Tools: Export JSON Backup
    $('#tool-export-json')?.addEventListener('click', () => {
      const vault = readVault();
      const snapshot = {
        version: 2,
        app: 'Spendbook — Expense Ledger',
        currency: 'INR',
        budget: state.budget,
        budgets: vault.budgets,
        expenses: vault.expenses,
        exportedAt: new Date().toISOString(),
      };
      const stamp = new Date().toISOString().slice(0, 10);
      downloadBlob(`spendbook-vault-backup-${stamp}.json`, JSON.stringify(snapshot, null, 2), 'application/json');
      showToast('JSON Vault backup downloaded', 'violet');
    });

    // Data Vault Tools: Import JSON Backup
    const importInput = $('#json-import-file');
    $('#tool-import-json')?.addEventListener('click', () => importInput?.click());
    importInput?.addEventListener('change', async (event) => {
      const file = event.target.files?.[0];
      event.target.value = '';
      if (!file) return;
      try {
        const text = await file.text();
        if (text.length > 2 * 1024 * 1024) {
          throw new Error('Backup file exceeds 2MB limit.');
        }
        const parsed = JSON.parse(text);
        if (!parsed || !Array.isArray(parsed.expenses)) {
          throw new Error('Invalid Spendbook backup: missing expenses array.');
        }

        let nextId = 500;
        const sanitizedExpenses = parsed.expenses
          .filter((item) => item && typeof item === 'object')
          .map((item) => {
            const amt = round2(Number(item.amount || 0));
            if (!Number.isFinite(amt) || amt <= 0 || amt > MAX_AMOUNT) return null;
            const dateStr = /^\d{4}-\d{2}-\d{2}$/.test(String(item.expense_date || ''))
              ? String(item.expense_date)
              : getTodayISO(DEFAULT_MONTH);
            nextId += 1;
            return {
              id: Number.isFinite(Number(item.id)) && Number(item.id) > 0 ? Number(item.id) : nextId,
              title: String(item.title || 'Imported Entry').trim().slice(0, 120),
              category: normalizeCategory(item.category),
              amount: amt,
              expense_date: dateStr,
              notes: String(item.notes || '').trim().slice(0, 180),
            };
          })
          .filter(Boolean);

        const budgets = {
          '2026-12': DEFAULT_BUDGET,
          '2026-11': DEFAULT_BUDGET,
          '2026-10': DEFAULT_BUDGET,
        };
        if (parsed.budgets && typeof parsed.budgets === 'object') {
          Object.entries(parsed.budgets).forEach(([k, v]) => {
            const num = round2(Number(v));
            if (/^\d{4}-\d{2}$/.test(k) && Number.isFinite(num) && num >= 100) {
              budgets[k] = num;
            }
          });
        } else if (Number.isFinite(Number(parsed.budget)) && Number(parsed.budget) >= 100) {
          budgets[DEFAULT_MONTH] = round2(Number(parsed.budget));
        }

        writeVault({
          version: 2,
          currency: 'INR',
          nextId: nextId + 10,
          budgets,
          expenses: sanitizedExpenses,
        });

        await loadDashboard(true);
        showToast(`Restored ${sanitizedExpenses.length} transactions from backup`, 'mint');
      } catch (err) {
        showToast(err.message || 'Could not import JSON backup', 'coral');
      }
    });

    // Data Vault Tools: Reset Demo Data
    $('#tool-reset-demo')?.addEventListener('click', async () => {
      const fresh = createStarterVault();
      writeVault(fresh);
      state.activeMonth = DEFAULT_MONTH;
      state.activeCategory = 'All';
      state.searchQuery = '';
      const monthSel = $('#month-select');
      if (monthSel) monthSel.value = DEFAULT_MONTH;
      const searchEl = $('#ledger-search-input');
      if (searchEl) searchEl.value = '';
      behavioralState.selectedMode = 'auto';
      await loadDashboard(true);
      showToast('Starter INR demo vault restored', 'violet');
    });

    // Keyboard Shortcuts: N = Record Expense, Escape = Close Modal / Inline Edit
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        closeModal('expense-modal');
        closeModal('budget-modal');
        closeInlineBudget();
        return;
      }
      if ((event.key === 'n' || event.key === 'N') && !event.ctrlKey && !event.metaKey && !event.altKey) {
        const tag = (document.activeElement?.tagName || '').toLowerCase();
        if (['input', 'textarea', 'select'].includes(tag)) return;
        const expOpen = !$('#expense-modal')?.hidden;
        const budOpen = !$('#budget-modal')?.hidden;
        if (!expOpen && !budOpen) {
          event.preventDefault();
          openExpenseModal(null);
        }
      }
    });
  }

  /* ========================================================================
     UNIFIED RENDER & BOOTSTRAP
     ======================================================================== */
  function renderAll(triggerChartReplay = false) {
    renderMetrics();
    renderLedger();
    renderComboChart(triggerChartReplay);
    updateBehavioralUI();
    drawWaveformAndStickman(0.016);
  }

  async function bootstrap() {
    initThemeToggle();
    initNavigationAndScroll();
    initComboChart();
    initBehavioralPanel();
    initInteractions();
    await detectRuntimeMode();
    await loadDashboard(true);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap);
  } else {
    bootstrap();
  }
})();
