(() => {
  'use strict';

  const STORAGE_KEY = 'spendbook_luminous_vault_v1';
  const LEGACY_STORAGE_KEY = 'stillbook_luminous_vault_v1';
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
    'Housing': '#9945ff',
    'Food & drink': '#14f195',
    'Food': '#14f195',
    'Bills': '#f59e0b',
    'Travel': '#38bdf8',
    'Tech': '#9945ff',
    'Transport': '#dfcdf5',
    'Utilities': '#55e9ab',
    'Shopping': '#ab66ff',
    'Health': '#f48252',
    'Other': '#8c8c8c',
  };

  const FALLBACK_PALETTE = ['#14f195', '#9945ff', '#dfcdf5', '#55e9ab', '#ab66ff', '#f48252', '#ff754a'];

  const state = {
    mode: 'local', // 'api' | 'local'
    expenses: [],
    budget: 0,
    summary: null,
    categoryLabels: [],
    categoryValues: [],
    activeCategory: 'ALL',
    searchQuery: '',
    sortBy: 'date-desc',
    csrfToken: '',
    authEnabled: false,
    ready: false,
    pendingDeleteId: null,
    pendingClearMonth: false,
    pendingRestoreDemo: false,
  };

  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => Array.from(document.querySelectorAll(selector));

  const monthInput = $('#month');
  const budgetDialog = $('#budget-dialog');
  const inlineFormPanel = $('#inline-form-panel');
  const toggleInlineFormBtn = $('#toggle-inline-form');
  const expenseForm = $('#expense-form');
  const budgetForm = $('#budget-form');
  const searchInput = $('#expense-search');
  const sortSelect = $('#expense-sort');
  const clearFiltersBtn = $('#clear-filters-btn');
  const clearMonthBtn = $('#clear-month-btn');
  const resetDemoBtn = $('#reset-demo-btn');
  const mobileMenuToggle = $('#mobile-menu-toggle');
  const mobileDrawer = $('#mobile-drawer');

  let toastTimer = null;
  let deleteConfirmTimer = null;
  let clearConfirmTimer = null;
  let demoConfirmTimer = null;
  let revealObserver = null;

  const reducedMotionQuery = typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : { matches: false };

  /* ========================================================================
     UTILITIES & VALIDATION
     ======================================================================== */

  function todayDate() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function currentMonth() {
    return todayDate().slice(0, 7);
  }

  function round2(value) {
    return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
  }

  function hasMoreThanTwoDecimals(rawValue) {
    const str = String(rawValue ?? '').trim();
    const dotIndex = str.indexOf('.');
    if (dotIndex === -1) return false;
    const decimals = str.slice(dotIndex + 1).replace(/0+$/, '');
    return decimals.length > 2;
  }

  function formatCurrency(amount) {
    const numeric = Number(amount);
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(Number.isFinite(numeric) ? numeric : 0);
  }

  function formatCompactCurrency(amount) {
    const numeric = Number(amount);
    if (!Number.isFinite(numeric)) return formatCurrency(0);
    const sign = numeric < 0 ? '-' : '';
    const abs = Math.abs(numeric);
    if (abs >= 10000000) {
      return `${sign}₹${(abs / 10000000).toFixed(2)}Cr`;
    }
    if (abs >= 1000000) {
      return `${sign}₹${(abs / 100000).toFixed(2)}L`;
    }
    return formatCurrency(numeric);
  }

  function categoryColor(name, index = 0) {
    if (CATEGORY_COLORS[name]) {
      return CATEGORY_COLORS[name];
    }
    let hash = index;
    for (let i = 0; i < String(name).length; i += 1) {
      hash = (hash * 31 + String(name).charCodeAt(i)) % FALLBACK_PALETTE.length;
    }
    return FALLBACK_PALETTE[Math.abs(hash) % FALLBACK_PALETTE.length];
  }

  function daysRemainingInMonth(ym) {
    const [yearStr, monthStr] = String(ym || currentMonth()).split('-');
    const year = Number(yearStr);
    const month = Number(monthStr);
    if (!year || !month) return 1;

    const totalDays = new Date(year, month, 0).getDate();
    const now = new Date();
    const nowYm = currentMonth();

    if (ym === nowYm) {
      return Math.max(1, totalDays - now.getDate() + 1);
    }
    return totalDays;
  }

  function announce(message) {
    const toast = $('#announcement');
    if (!toast) return;
    toast.textContent = message;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.hidden = true;
    }, 3200);
  }

  function setSyncBadge(label, tone = 'ok') {
    const pill = $('#sync-status');
    const text = $('#sync-label');
    if (pill) pill.dataset.tone = tone;
    if (text) text.textContent = label;
  }

  function setWorkspaceError(message) {
    const box = $('#error-box');
    const msg = $('#workspace-error');
    if (!box || !msg) return;
    box.hidden = !message;
    msg.textContent = message || '';
  }

  function showFormError(elementId, message) {
    const el = $(elementId);
    if (!el) return;
    el.textContent = message || '';
    el.hidden = !message;
  }

  /* ========================================================================
     60FPS CROSS-PLATFORM SCROLL-REACTIVE LIGHT STAGE & PROGRESS BAR
     ======================================================================== */

  function setGpuTransform(el, value) {
    if (!el || !el.style) return;
    el.style.webkitTransform = value;
    el.style.transform = value;
  }

  function sweepVisibleReveals() {
    const vh = window.innerHeight || 900;
    $$('[data-reveal]:not(.is-revealed)').forEach((el) => {
      if (typeof el.getBoundingClientRect !== 'function') {
        el.classList.add('is-revealed');
        return;
      }
      const rect = el.getBoundingClientRect();
      // Reveal if in/near viewport OR already scrolled above viewport so no card ever sticks invisible
      if (rect.top <= vh + 24 || rect.bottom <= 0) {
        el.classList.add('is-revealed');
        if (revealObserver) {
          revealObserver.unobserve(el);
        }
      }
    });
  }

  function initScrollMotion() {
    const progressBar = $('#scroll-progress-bar');
    const orbViolet = $('[data-parallax="violet"]');
    const orbMint = $('[data-parallax="mint"]');
    const orbLavender = $('[data-parallax="lavender"]');
    const ambientRibbon = $('[data-parallax="ribbon"]');
    const ambientStreaks = $('[data-parallax="streaks"]');
    const ambientScanlines = $('[data-parallax="scanlines"]');
    const heroStreaks = $('[data-parallax="hero-streaks"]');
    const heroRibbon = $('[data-parallax="hero-ribbon"]');
    const depthLayers = $$('[data-depth]');

    let targetScroll = window.scrollY || 0;
    let currentScroll = targetScroll;
    let rafId = null;

    function getMaxScroll() {
      return Math.max(1, document.documentElement.scrollHeight - (window.innerHeight || 900));
    }

    function applyTransforms(scrollPos) {
      const maxScroll = getMaxScroll();
      const progress = Math.max(0, Math.min(1, scrollPos / maxScroll));
      const isCompact = (window.innerWidth || 1440) < 768;
      const damp = isCompact ? 0.55 : 1;

      if (progressBar) {
        setGpuTransform(progressBar, `scaleX(${progress.toFixed(4)})`);
      }

      sweepVisibleReveals();

      if (reducedMotionQuery.matches) {
        return;
      }

      // Smooth multi-layer GPU parallax transforms (pure translate3d + opacity)
      if (orbViolet) {
        const vx = -progress * 150 * damp;
        const vy = progress * 190 * damp;
        const vScale = 1 + Math.sin(progress * Math.PI) * 0.16 * damp;
        setGpuTransform(orbViolet, `translate3d(${vx.toFixed(2)}px, ${vy.toFixed(2)}px, 0) scale(${vScale.toFixed(3)})`);
        orbViolet.style.opacity = (0.92 - progress * 0.2).toFixed(3);
      }

      if (orbMint) {
        const mx = progress * 185 * damp;
        const my = -progress * 205 * damp;
        const mScale = 0.94 + Math.sin(progress * Math.PI * 1.15) * 0.2 * damp;
        setGpuTransform(orbMint, `translate3d(${mx.toFixed(2)}px, ${my.toFixed(2)}px, 0) scale(${mScale.toFixed(3)})`);
        orbMint.style.opacity = (0.68 + Math.sin(progress * Math.PI) * 0.32).toFixed(3);
      }

      if (orbLavender) {
        const lx = Math.sin(progress * Math.PI * 2) * 95 * damp;
        const ly = -progress * 120 * damp;
        setGpuTransform(orbLavender, `translate3d(${lx.toFixed(2)}px, ${ly.toFixed(2)}px, 0)`);
      }

      if (ambientRibbon) {
        const rx = -progress * 64 * damp;
        const ry = -progress * 124 * damp;
        const rot = (progress - 0.5) * 6.5 * damp;
        setGpuTransform(ambientRibbon, `translate3d(${rx.toFixed(2)}px, ${ry.toFixed(2)}px, 0) rotate(${rot.toFixed(2)}deg)`);
      }

      if (ambientStreaks) {
        setGpuTransform(ambientStreaks, `translate3d(0, ${(-progress * 90 * damp).toFixed(2)}px, 0)`);
      }

      if (ambientScanlines) {
        const sy = (scrollPos * 0.1) % 32;
        setGpuTransform(ambientScanlines, `translate3d(0, ${(-sy).toFixed(2)}px, 0)`);
      }

      // Section-level depth parallax glows
      const vh = window.innerHeight || 900;
      depthLayers.forEach((layer) => {
        const depth = Number(layer.dataset.depth || 0.1) * damp;
        const parent = layer.parentElement;
        if (!parent || typeof parent.getBoundingClientRect !== 'function') return;
        const rect = parent.getBoundingClientRect();
        if (rect.bottom < -120 || rect.top > vh + 120) return;
        const centerOffset = (rect.top + rect.height * 0.5) - vh * 0.5;
        const shiftY = -centerOffset * depth;
        setGpuTransform(layer, `translate3d(0, ${shiftY.toFixed(2)}px, 0)`);
      });

      // Energetic hero depth parallax while hero is near the viewport
      if (scrollPos < 1200) {
        if (heroStreaks) {
          setGpuTransform(heroStreaks, `translate3d(${(scrollPos * 0.08 * damp).toFixed(2)}px, ${(scrollPos * 0.22 * damp).toFixed(2)}px, 0)`);
        }
        if (heroRibbon) {
          setGpuTransform(heroRibbon, `translate3d(${(-scrollPos * 0.06 * damp).toFixed(2)}px, ${(scrollPos * 0.16 * damp).toFixed(2)}px, 0)`);
        }
      }
    }

    function tick() {
      rafId = null;
      if (document.hidden) return;

      const delta = targetScroll - currentScroll;
      if (Math.abs(delta) < 0.25 || reducedMotionQuery.matches) {
        currentScroll = targetScroll;
        applyTransforms(currentScroll);
        return;
      }

      currentScroll += delta * 0.14;
      applyTransforms(currentScroll);
      rafId = window.requestAnimationFrame(tick);
    }

    function scheduleTick() {
      targetScroll = window.scrollY || 0;
      if (!rafId) {
        rafId = window.requestAnimationFrame(tick);
      }
    }

    window.addEventListener('scroll', scheduleTick, { passive: true });
    window.addEventListener('resize', scheduleTick, { passive: true });
    window.addEventListener('orientationchange', scheduleTick, { passive: true });
    applyTransforms(targetScroll);
  }

  /* ========================================================================
     DUAL-ENGINE SCROLL REVEAL (INTERSECTION OBSERVER + SCROLL FALLBACK)
     ======================================================================== */

  function observeRevealElement(element, delayMs = 0) {
    if (!element) return;
    if (reducedMotionQuery.matches || !revealObserver) {
      element.classList.add('is-revealed');
      return;
    }
    const cappedDelay = Math.min(200, Math.max(0, Number(delayMs) || 0));
    element.style.transitionDelay = `${cappedDelay}ms`;
    revealObserver.observe(element);
  }

  function initRevealObserver() {
    if (reducedMotionQuery.matches || typeof window.IntersectionObserver !== 'function') {
      $$('[data-reveal]').forEach((el) => el.classList.add('is-revealed'));
      return;
    }

    document.documentElement.classList.add('motion-ready');
    revealObserver = new window.IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-revealed');
            revealObserver.unobserve(entry.target);
          }
        });
      },
      {
        threshold: 0.05,
        rootMargin: '0px 0px -15px 0px',
      },
    );

    $$('[data-reveal]').forEach((el) => {
      observeRevealElement(el, Number(el.dataset.revealDelay || 0));
    });

    // Safety sweep after layout settles so nothing can ever stay invisible on mobile browsers
    sweepVisibleReveals();
    setTimeout(sweepVisibleReveals, 550);
  }

  /* ========================================================================
     HYPE MICRO-INTERACTIONS (MAGNETIC CTA, 3D TILT, SHIMMER & ROLL-UP)
     ======================================================================== */

  const numberTrackers = new Map();
  const numberAnimFrames = new Map();

  function animateMetricValue(selector, targetValue, formatterFn, emptyText = null) {
    const el = $(selector);
    if (!el) return;

    if (numberAnimFrames.has(selector) && typeof window.cancelAnimationFrame === 'function') {
      window.cancelAnimationFrame(numberAnimFrames.get(selector));
      numberAnimFrames.delete(selector);
    }

    if (emptyText !== null) {
      numberTrackers.set(selector, 0);
      el.textContent = emptyText;
      el.classList.remove('is-pulsing');
      return;
    }

    const nextNum = Number(targetValue) || 0;
    const prevNum = numberTrackers.has(selector) ? numberTrackers.get(selector) : null;
    numberTrackers.set(selector, nextNum);

    const formattedFinal = formatterFn(nextNum);

    if (reducedMotionQuery.matches || typeof window.requestAnimationFrame !== 'function' || prevNum === null) {
      el.textContent = formattedFinal;
      return;
    }

    if (Math.abs(nextNum - prevNum) < 0.005) {
      el.textContent = formattedFinal;
      return;
    }

    el.classList.add('is-pulsing');
    const duration = 380;
    const getNow = () => (typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now());
    const startTime = getNow();

    const step = () => {
      const elapsed = getNow() - startTime;
      const t = Math.min(1, Math.max(0, elapsed / duration));
      const eased = 1 - ((1 - t) ** 3);
      const current = prevNum + (nextNum - prevNum) * eased;
      el.textContent = t >= 1 ? formattedFinal : formatterFn(current);
      if (t < 1) {
        numberAnimFrames.set(selector, window.requestAnimationFrame(step));
      } else {
        numberAnimFrames.delete(selector);
        setTimeout(() => el.classList.remove('is-pulsing'), 180);
      }
    };

    numberAnimFrames.set(selector, window.requestAnimationFrame(step));
  }

  function initHypeInteractions() {
    if (reducedMotionQuery.matches) return;

    // Touch-tap luminous parity for Android & iOS Safari
    $$('.team-card, .action-tile, .btn-primary').forEach((el) => {
      const addTap = () => el.classList.add('is-tapped');
      const removeTap = () => setTimeout(() => el.classList.remove('is-tapped'), 160);
      el.addEventListener('pointerdown', addTap, { passive: true });
      el.addEventListener('pointerup', removeTap, { passive: true });
      el.addEventListener('pointercancel', removeTap, { passive: true });
    });

    const finePointer = typeof window.matchMedia === 'function'
      ? window.matchMedia('(pointer: fine)').matches
      : true;
    if (!finePointer) return;

    // Magnetic pill CTAs
    $$('[data-magnetic]').forEach((btn) => {
      btn.addEventListener('pointermove', (event) => {
        if (typeof btn.getBoundingClientRect !== 'function') return;
        const rect = btn.getBoundingClientRect();
        const relX = ((event.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 16;
        const relY = ((event.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 12;
        btn.style.setProperty('--mx', `${relX.toFixed(1)}px`);
        btn.style.setProperty('--my', `${relY.toFixed(1)}px`);
      });
      btn.addEventListener('pointerleave', () => {
        btn.style.setProperty('--mx', '0px');
        btn.style.setProperty('--my', '0px');
      });
    });

    // Interactive 3D tilt + glowing mint/violet spotlight on Core Team cards
    $$('[data-tilt]').forEach((card) => {
      card.addEventListener('pointermove', (event) => {
        if (typeof card.getBoundingClientRect !== 'function') return;
        const rect = card.getBoundingClientRect();
        const px = (event.clientX - rect.left) / Math.max(1, rect.width);
        const py = (event.clientY - rect.top) / Math.max(1, rect.height);
        const rotY = (px - 0.5) * 12;
        const rotX = (0.5 - py) * 10;
        card.style.setProperty('--rx', `${rotX.toFixed(2)}deg`);
        card.style.setProperty('--ry', `${rotY.toFixed(2)}deg`);
        card.style.setProperty('--gx', `${(px * 100).toFixed(1)}%`);
        card.style.setProperty('--gy', `${(py * 100).toFixed(1)}%`);
      });
      card.addEventListener('pointerleave', () => {
        card.style.setProperty('--rx', '0deg');
        card.style.setProperty('--ry', '0deg');
      });
    });

    // Cursor-reactive shimmer hairline borders on metric, action, and team cards
    $$('[data-shimmer]').forEach((card) => {
      card.addEventListener('pointermove', (event) => {
        if (typeof card.getBoundingClientRect !== 'function') return;
        const rect = card.getBoundingClientRect();
        card.style.setProperty('--sx', `${(event.clientX - rect.left).toFixed(1)}px`);
        card.style.setProperty('--sy', `${(event.clientY - rect.top).toFixed(1)}px`);
      });
    });
  }

  /* ========================================================================
     LOCAL VAULT (localStorage) ENGINE FOR GITHUB PAGES
     ======================================================================== */

  function createMonthlySeedExpenses(ym, startId = 1) {
    const [y, m] = ym.split('-');
    const clampDay = (day) => {
      const maxD = new Date(Number(y), Number(m), 0).getDate();
      const todayD = ym === currentMonth() ? new Date().getDate() : maxD;
      const d = Math.min(day, Math.max(1, todayD));
      return `${ym}-${String(d).padStart(2, '0')}`;
    };

    const templates = [
      {
        title: 'Apartment rent & maintenance',
        category: 'Housing',
        amount: 21500,
        expense_date: clampDay(2),
        notes: 'Monthly lease autopay',
      },
      {
        title: 'Weekly grocery & produce haul',
        category: 'Food & drink',
        amount: 4680,
        expense_date: clampDay(4),
        notes: 'Fresh vegetables, coffee beans, dairy',
      },
      {
        title: 'Fiber broadband & electricity bill',
        category: 'Utilities',
        amount: 3290,
        expense_date: clampDay(5),
        notes: '300 Mbps fiber + utility statement',
      },
      {
        title: 'Metro pass & cab commutes',
        category: 'Transport',
        amount: 2140,
        expense_date: clampDay(6),
        notes: 'Smart card recharge + airport ride',
      },
      {
        title: 'Specialty coffee & team lunch',
        category: 'Food & drink',
        amount: 1640,
        expense_date: clampDay(7),
        notes: 'Roastery pour-over & bowls',
      },
      {
        title: 'Gym membership & physio check',
        category: 'Health',
        amount: 1950,
        expense_date: clampDay(8),
        notes: 'Strength studio monthly pass',
      },
      {
        title: 'USB-C hub & desk accessories',
        category: 'Shopping',
        amount: 1280,
        expense_date: clampDay(9),
        notes: 'Workspace cable management',
      },
    ];

    return templates.map((item, idx) => ({
      id: startId + idx,
      ...item,
    }));
  }

  function createSeedData(ym) {
    const expenses = createMonthlySeedExpenses(ym, 1);
    return {
      nextId: expenses.length + 1,
      budgets: {
        [ym]: 65000,
      },
      expenses,
    };
  }

  function readVault() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY) || window.localStorage.getItem(LEGACY_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.expenses) && parsed.budgets && typeof parsed.budgets === 'object') {
          if (!window.localStorage.getItem(STORAGE_KEY)) {
            writeVault(parsed);
          }
          return parsed;
        }
      }
    } catch (_error) {
      // Fallback gracefully if storage is restricted or malformed
    }
    const seed = createSeedData(monthInput.value || currentMonth());
    writeVault(seed);
    return seed;
  }

  function writeVault(vault) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(vault));
    } catch (_error) {
      // Ignore quota/private-mode errors gracefully
    }
  }

  function computeLocalDashboard(ym) {
    const vault = readVault();
    const monthlyExpenses = vault.expenses
      .filter((item) => String(item.expense_date || '').startsWith(ym))
      .sort((a, b) => String(b.expense_date).localeCompare(String(a.expense_date)) || Number(b.id) - Number(a.id));

    const budget = Number(vault.budgets[ym] ?? 0);
    const totalSpent = round2(monthlyExpenses.reduce((sum, item) => sum + Number(item.amount || 0), 0));
    const remaining = round2(budget - totalSpent);
    const utilization = budget > 0 ? round2((totalSpent / budget) * 100) : 0;
    const highest = monthlyExpenses.length
      ? round2(Math.max(...monthlyExpenses.map((e) => Number(e.amount || 0))))
      : 0;
    const average = monthlyExpenses.length ? round2(totalSpent / monthlyExpenses.length) : 0;

    let warningState = 'healthy';
    if (budget > 0 && utilization >= 100) {
      warningState = 'critical';
    } else if (budget > 0 && utilization >= 80) {
      warningState = 'warning';
    }

    const catMap = new Map();
    monthlyExpenses.forEach((item) => {
      const cat = item.category || 'Other';
      catMap.set(cat, round2((catMap.get(cat) || 0) + Number(item.amount || 0)));
    });

    const sortedCats = Array.from(catMap.entries()).sort((a, b) => b[1] - a[1]);

    return {
      summary: {
        month: ym,
        monthly_budget: budget,
        total_expenditure: totalSpent,
        remaining_balance: remaining,
        budget_utilization: utilization,
        highest_expense: highest,
        average_expense: average,
        expense_count: monthlyExpenses.length,
        warning_state: warningState,
      },
      budget,
      expenses: monthlyExpenses,
      categoryLabels: sortedCats.map(([label]) => label),
      categoryValues: sortedCats.map(([, val]) => val),
    };
  }

  /* ========================================================================
     FLASK API CLIENT (USED WHEN SERVED BY FLASK)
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
    let payload = null;
    if (contentType.includes('application/json')) {
      try {
        payload = await response.json();
      } catch (_error) {
        payload = null;
      }
    }

    if (!response.ok) {
      const err = new Error(payload?.error || `HTTP ${response.status}`);
      err.status = response.status;
      throw err;
    }

    return payload;
  }

  async function detectRuntimeMode() {
    const isStaticHost = window.location.protocol === 'file:'
      || window.location.hostname.endsWith('.github.io');

    if (!isStaticHost) {
      try {
        const sessionData = await apiRequest('/api/session');
        if (sessionData && typeof sessionData === 'object' && 'csrf_token' in sessionData) {
          state.mode = 'api';
          state.csrfToken = String(sessionData.csrf_token || '');
          state.authEnabled = Boolean(sessionData.auth_enabled);
          $$('.sign-out').forEach((btn) => {
            btn.hidden = !state.authEnabled;
          });
          if (resetDemoBtn) resetDemoBtn.hidden = true;
          if (clearMonthBtn) clearMonthBtn.hidden = true;
          return;
        }
      } catch (_error) {
        // Offline or static server -> seamlessly use localStorage vault
      }
    }

    state.mode = 'local';
    state.authEnabled = false;
    $$('.sign-out').forEach((btn) => {
      btn.hidden = true;
    });
    if (resetDemoBtn) resetDemoBtn.hidden = false;
    if (clearMonthBtn) clearMonthBtn.hidden = false;
  }

  /* ========================================================================
     DATA OPERATIONS (UNIFIED API + LOCALSTORAGE)
     ======================================================================== */

  async function loadDashboard() {
    const ym = monthInput.value || currentMonth();
    setWorkspaceError('');
    state.pendingDeleteId = null;

    if (state.mode === 'api') {
      setSyncBadge('SYNCING', 'idle');
      const [summary, budget, expenses, category] = await Promise.all([
        apiRequest(`/api/summary?month=${encodeURIComponent(ym)}`),
        apiRequest(`/api/budget?month=${encodeURIComponent(ym)}`),
        apiRequest(`/api/expenses?month=${encodeURIComponent(ym)}`),
        apiRequest(`/api/charts/category?month=${encodeURIComponent(ym)}`),
      ]);
      state.summary = summary;
      state.budget = Number(budget.amount || 0);
      state.expenses = Array.isArray(expenses.items) ? expenses.items : [];
      state.categoryLabels = Array.isArray(category.labels) ? category.labels : [];
      state.categoryValues = Array.isArray(category.values) ? category.values : [];
      setSyncBadge('FLASK API', 'ok');
    } else {
      const local = computeLocalDashboard(ym);
      state.summary = local.summary;
      state.budget = local.budget;
      state.expenses = local.expenses;
      state.categoryLabels = local.categoryLabels;
      state.categoryValues = local.categoryValues;
      setSyncBadge('LOCAL VAULT', 'ok');
    }

    const wasReady = state.ready;
    state.ready = true;
    renderAll(wasReady);
  }

  async function saveExpenseRecord(id, payload) {
    if (state.mode === 'api') {
      await apiRequest(id ? `/api/expenses/${id}` : '/api/expenses', {
        method: id ? 'PUT' : 'POST',
        body: JSON.stringify(payload),
      });
      return;
    }

    const vault = readVault();
    const numericAmount = round2(Number(payload.amount));
    if (id) {
      const idx = vault.expenses.findIndex((item) => String(item.id) === String(id));
      if (idx !== -1) {
        vault.expenses[idx] = {
          ...vault.expenses[idx],
          title: payload.title,
          category: payload.category,
          amount: numericAmount,
          expense_date: payload.expense_date,
          notes: payload.notes,
        };
      }
    } else {
      const maxExisting = vault.expenses.reduce((max, item) => Math.max(max, Number(item.id) || 0), 0);
      const nextId = Math.max(Number(vault.nextId || 1), maxExisting + 1);
      vault.nextId = nextId + 1;
      vault.expenses.push({
        id: nextId,
        title: payload.title,
        category: payload.category,
        amount: numericAmount,
        expense_date: payload.expense_date,
        notes: payload.notes,
      });
    }
    writeVault(vault);
  }

  async function deleteExpenseRecord(id) {
    if (state.mode === 'api') {
      await apiRequest(`/api/expenses/${id}`, { method: 'DELETE' });
      return;
    }

    const vault = readVault();
    vault.expenses = vault.expenses.filter((item) => String(item.id) !== String(id));
    writeVault(vault);
  }

  async function saveBudgetRecord(ym, amount) {
    if (state.mode === 'api') {
      await apiRequest('/api/budget', {
        method: 'POST',
        body: JSON.stringify({ month: ym, amount }),
      });
      return;
    }

    const vault = readVault();
    vault.budgets[ym] = round2(Number(amount));
    writeVault(vault);
  }

  /* ========================================================================
     FILTERING & SORTING
     ======================================================================== */

  function getFilteredExpenses() {
    const query = state.searchQuery.trim().toLowerCase();
    const activeCat = state.activeCategory;

    const filtered = state.expenses.filter((item) => {
      if (activeCat !== 'ALL' && item.category !== activeCat) {
        return false;
      }
      if (!query) return true;
      return [item.title, item.category, item.notes, item.expense_date]
        .some((field) => String(field || '').toLowerCase().includes(query));
    });

    return filtered.sort((a, b) => {
      switch (state.sortBy) {
        case 'amount-desc':
          return Number(b.amount) - Number(a.amount);
        case 'amount-asc':
          return Number(a.amount) - Number(b.amount);
        case 'title-asc':
          return String(a.title).localeCompare(String(b.title));
        case 'date-desc':
        default:
          return String(b.expense_date).localeCompare(String(a.expense_date)) || Number(b.id) - Number(a.id);
      }
    });
  }

  /* ========================================================================
     RENDERING
     ======================================================================== */

  function renderMetricsAndInsight() {
    const summary = state.summary || {
      monthly_budget: 0,
      total_expenditure: 0,
      remaining_balance: 0,
      budget_utilization: 0,
      highest_expense: 0,
      average_expense: 0,
      expense_count: 0,
      warning_state: 'healthy',
    };

    const budget = Number(summary.monthly_budget || 0);
    const spent = Number(summary.total_expenditure || 0);
    const remaining = Number(summary.remaining_balance || 0);
    const utilization = budget > 0 ? Number(summary.budget_utilization || ((spent / budget) * 100)) : 0;
    const savingsRate = budget > 0 ? ((budget - spent) / budget) * 100 : 0;
    const count = Number(summary.expense_count ?? state.expenses.length);
    const ym = monthInput.value || currentMonth();
    const remainingDays = daysRemainingInMonth(ym);
    const safeDaily = remaining > 0 ? remaining / remainingDays : 0;

    $('#active-month-badge').textContent = ym;
    $('#hero-mode-label').textContent = state.mode === 'api'
      ? 'SPENDBOOK // FLASK SQLITE LIVE SYNC'
      : 'SPENDBOOK // SELF-CONTAINED LOCAL VAULT';

    animateMetricValue('#remaining-total', remaining, formatCompactCurrency);
    $('#remaining-label').textContent = budget > 0
      ? (remaining < 0 ? 'Over monthly budget' : `Safe runway: ${formatCurrency(safeDaily)}/day`)
      : 'Set a monthly budget';

    animateMetricValue('#spent-total', spent, formatCompactCurrency);
    $('#expense-count').textContent = `${count} ${count === 1 ? 'transaction' : 'transactions'} logged`;

    animateMetricValue('#savings-rate', savingsRate, (v) => `${v.toFixed(1)}%`, budget > 0 ? null : '—');
    $('#budget-caption').textContent = `Budget cap: ${formatCurrency(budget)}`;

    const chip = $('#warning-state-chip');
    const warnState = summary.warning_state || 'healthy';
    chip.dataset.state = warnState;
    chip.textContent = warnState === 'critical' ? 'OVER LIMIT' : (warnState === 'warning' ? 'ELEVATED' : 'HEALTHY');

    const topNameEl = $('#top-category-name');
    const topSubEl = $('#top-category-sub');
    if (state.categoryLabels.length > 0 && state.categoryValues[0] > 0) {
      const topCat = state.categoryLabels[0];
      const topVal = Number(state.categoryValues[0] || 0);
      const topPct = spent > 0 ? (topVal / spent) * 100 : 0;
      topNameEl.textContent = topCat;
      topSubEl.textContent = `${formatCurrency(topVal)} · ${topPct.toFixed(0)}% of spend`;
    } else {
      topNameEl.textContent = '—';
      topSubEl.textContent = 'No spend logged yet';
    }

    const capped = Math.min(100, Math.max(0, utilization));
    const fill = $('#progress-fill');
    const track = $('.progress-track');
    fill.style.width = `${capped}%`;
    fill.classList.toggle('warning', utilization >= 80 && utilization < 100);
    fill.classList.toggle('over-budget', utilization >= 100);
    track.setAttribute('aria-valuenow', String(Math.round(capped)));
    $('#budget-total-inline').textContent = `BUDGET ${formatCurrency(budget)}`;
    $('#progress-percent').textContent = budget > 0 ? `${utilization.toFixed(1)}%` : 'NO CAP';
    $('#progress-description').textContent = budget > 0
      ? `${formatCurrency(spent)} spent of ${formatCurrency(budget)} monthly allocation`
      : 'Configure a monthly budget in the planner to activate runway telemetry.';

    const circumference = 289.02;
    const arc = $('#insight-ring-arc');
    if (arc) {
      const offset = circumference - (capped / 100) * circumference;
      arc.setAttribute('stroke-dashoffset', offset.toFixed(2));
    }
    animateMetricValue('#insight-percent', utilization, (v) => `${Math.round(v)}%`, budget > 0 ? null : '—');
    $('#insight-kicker').textContent = `LIVE INSIGHT // ${ym}`;

    if (budget <= 0) {
      $('#insight-title').textContent = 'Activate budget telemetry';
      $('#insight-copy').textContent = 'Set a monthly rupee cap to compute live savings rate and daily allowance.';
    } else if (remaining < 0) {
      $('#insight-title').textContent = 'Monthly cap exceeded';
      $('#insight-copy').textContent = `You are ${formatCurrency(Math.abs(remaining))} above target. Audit your top category to rebalance.`;
    } else if (utilization >= 80) {
      $('#insight-title').textContent = 'Approaching monthly limit';
      $('#insight-copy').textContent = `${formatCurrency(remaining)} left across ${remainingDays} days — pace at ${formatCurrency(safeDaily)}/day.`;
    } else {
      $('#insight-title').textContent = 'Healthy monthly runway';
      $('#insight-copy').textContent = `${formatCurrency(remaining)} remaining across ${remainingDays} days — ${formatCurrency(safeDaily)}/day safe spend.`;
    }

    const highest = summary.highest_expense ?? (state.expenses.length ? Math.max(...state.expenses.map((e) => Number(e.amount || 0))) : 0);
    const avg = summary.average_expense ?? (state.expenses.length ? spent / state.expenses.length : 0);
    $('#avg-expense').textContent = formatCurrency(avg);
    $('#max-expense').textContent = formatCurrency(highest);
    $('#daily-runway').textContent = budget > 0 ? `${formatCurrency(safeDaily)}/day` : '—';

    $('#storage-engine-badge').textContent = state.mode === 'api' ? 'SQLITE // FLASK' : 'LOCALSTORAGE';

    if (clearMonthBtn && state.mode === 'local') {
      clearMonthBtn.hidden = state.expenses.length === 0;
    }
  }

  function renderCategoryRail() {
    const rail = $('#category-rail-list');
    rail.replaceChildren();

    const counts = new Map();
    state.expenses.forEach((item) => {
      counts.set(item.category, (counts.get(item.category) || 0) + 1);
    });

    const dynamicCats = Array.from(new Set([...DEFAULT_CATEGORIES, ...Array.from(counts.keys())]))
      .filter((cat) => counts.has(cat) || DEFAULT_CATEGORIES.includes(cat));

    const entries = [['ALL', state.expenses.length], ...dynamicCats.map((cat) => [cat, counts.get(cat) || 0])];

    if (state.activeCategory !== 'ALL' && !dynamicCats.includes(state.activeCategory)) {
      state.activeCategory = 'ALL';
    }

    entries.forEach(([label, count]) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.setAttribute('role', 'tab');
      btn.className = 'rail-filter-btn';
      btn.setAttribute('aria-selected', String(state.activeCategory === label));
      if (state.activeCategory === label) {
        btn.classList.add('active');
      }

      const nameSpan = document.createElement('span');
      nameSpan.textContent = label;

      const countSpan = document.createElement('span');
      countSpan.className = 'rail-filter-count';
      countSpan.textContent = String(count).padStart(2, '0');

      btn.append(nameSpan, countSpan);
      btn.addEventListener('click', () => {
        state.activeCategory = label;
        state.pendingDeleteId = null;
        renderCategoryRail();
        renderExpenseList();
      });

      rail.append(btn);
    });
  }

  function renderExpenseList(skipCombo = false) {
    const container = $('#expense-list');
    container.replaceChildren();

    const filtered = getFilteredExpenses();
    const visibleTotal = filtered.reduce((sum, item) => sum + Number(item.amount || 0), 0);
    animateMetricValue('#filtered-subtotal', visibleTotal, formatCurrency);

    const hasActiveFilter = state.activeCategory !== 'ALL' || Boolean(state.searchQuery.trim());
    if (clearFiltersBtn) {
      clearFiltersBtn.hidden = !hasActiveFilter;
    }

    if (!filtered.length) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';

      const heading = document.createElement('strong');
      heading.textContent = hasActiveFilter ? 'No matching transactions' : 'Ledger is clear for this month';

      const desc = document.createElement('p');
      desc.textContent = hasActiveFilter
        ? 'Adjust your category filter or search query to inspect other entries.'
        : 'Record your first rupee expense to populate live telemetry and breakdown metrics.';

      const cta = document.createElement('button');
      cta.type = 'button';
      cta.className = 'btn-secondary-sm';
      cta.textContent = hasActiveFilter ? 'Reset filters' : '+ Record first expense';
      cta.addEventListener('click', () => {
        if (hasActiveFilter) {
          state.activeCategory = 'ALL';
          state.searchQuery = '';
          searchInput.value = '';
          renderCategoryRail();
          renderExpenseList();
        } else {
          openInlineExpenseForm();
        }
      });

      empty.append(heading, desc, cta);
      container.append(empty);
      if (!skipCombo) renderComboChart(false);
      return;
    }

    filtered.forEach((item, index) => {
      const row = document.createElement('article');
      row.className = 'expense-row';
      row.setAttribute('data-reveal', '');

      const idx = document.createElement('span');
      idx.className = 'row-idx';
      idx.textContent = String(index + 1).padStart(2, '0');

      const main = document.createElement('div');
      main.className = 'row-main';

      const title = document.createElement('span');
      title.className = 'row-title';
      title.textContent = item.title;

      const meta = document.createElement('span');
      meta.className = 'row-meta';
      const displayTime = item.timestamp_label || item.expense_date;
      meta.textContent = item.notes
        ? `${displayTime} · ${item.notes}`
        : `${displayTime}`;

      main.append(title, meta);

      const amt = document.createElement('span');
      amt.className = 'row-amount';
      amt.textContent = formatCurrency(item.amount);

      const catCell = document.createElement('div');
      catCell.className = 'row-category-cell';

      const dot = document.createElement('span');
      dot.className = 'cat-dot';
      dot.style.background = categoryColor(item.category, index);

      const catTag = document.createElement('span');
      catTag.className = 'row-category-tag';
      catTag.textContent = item.category;

      catCell.append(dot, catTag);

      const actions = document.createElement('div');
      actions.className = 'row-actions';

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'row-action-btn';
      editBtn.textContent = 'Edit';
      editBtn.setAttribute('aria-label', `Edit ${item.title}`);
      editBtn.addEventListener('click', () => openInlineExpenseForm(item));

      const isConfirming = String(state.pendingDeleteId) === String(item.id);
      const deleteBtn = document.createElement('button');
      deleteBtn.type = 'button';
      deleteBtn.className = `row-action-btn delete${isConfirming ? ' confirming' : ''}`;
      deleteBtn.textContent = isConfirming ? 'Sure?' : 'Del';
      deleteBtn.setAttribute('aria-label', isConfirming ? `Confirm delete ${item.title}` : `Delete ${item.title}`);
      deleteBtn.addEventListener('click', async () => {
        if (String(state.pendingDeleteId) !== String(item.id)) {
          state.pendingDeleteId = item.id;
          clearTimeout(deleteConfirmTimer);
          deleteConfirmTimer = setTimeout(() => {
            if (String(state.pendingDeleteId) === String(item.id)) {
              state.pendingDeleteId = null;
              renderExpenseList();
            }
          }, 4000);
          renderExpenseList();
          return;
        }

        clearTimeout(deleteConfirmTimer);
        state.pendingDeleteId = null;
        try {
          await deleteExpenseRecord(item.id);
          announce('Transaction removed from ledger.');
          await loadDashboard();
        } catch (error) {
          setWorkspaceError(error.message || 'Could not delete transaction.');
        }
      });

      actions.append(editBtn, deleteBtn);
      row.append(idx, main, amt, catCell, actions);
      container.append(row);
      observeRevealElement(row, Math.min(180, index * 30));
    });
    sweepVisibleReveals();
    if (!skipCombo) renderComboChart(false);
  }

  function renderBreakdown() {
    const donut = $('#donut');
    const donutTotal = $('#donut-total');
    const barsContainer = $('#category-bars');
    barsContainer.replaceChildren();

    const pairs = state.categoryLabels
      .map((label, idx) => ({
        label,
        value: Number(state.categoryValues[idx] || 0),
        color: categoryColor(label, idx),
      }))
      .filter((entry) => entry.value > 0)
      .sort((a, b) => b.value - a.value);

    const total = pairs.reduce((sum, entry) => sum + entry.value, 0);
    animateMetricValue('#donut-total', total, formatCompactCurrency);

    if (total <= 0) {
      donut.style.background = 'rgba(236, 228, 253, 0.08)';
      const empty = document.createElement('p');
      empty.className = 'editorial-note';
      empty.textContent = 'Add expenses for this month to visualize category share.';
      barsContainer.append(empty);
      return;
    }

    let cursor = 0;
    const stops = pairs.map((entry) => {
      const start = cursor;
      cursor += (entry.value / total) * 100;
      return `${entry.color} ${start.toFixed(2)}% ${cursor.toFixed(2)}%`;
    });

    donut.style.background = `conic-gradient(${stops.join(', ')})`;

    pairs.forEach((entry) => {
      const share = (entry.value / total) * 100;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cat-bar-item';
      btn.setAttribute('aria-label', `Filter ledger by ${entry.label}`);

      const top = document.createElement('div');
      top.className = 'cat-bar-top';

      const name = document.createElement('span');
      name.className = 'cat-bar-name';
      const dot = document.createElement('span');
      dot.className = 'cat-dot';
      dot.style.background = entry.color;
      name.append(dot, document.createTextNode(entry.label));

      const amt = document.createElement('span');
      amt.className = 'cat-bar-amt';
      amt.textContent = `${formatCurrency(entry.value)} · ${share.toFixed(1)}%`;

      top.append(name, amt);

      const track = document.createElement('div');
      track.className = 'cat-bar-track';

      const fill = document.createElement('div');
      fill.className = 'cat-bar-fill';
      fill.style.width = `${Math.max(2, share)}%`;
      fill.style.background = entry.color;
      track.append(fill);

      btn.append(top, track);
      btn.addEventListener('click', () => {
        state.activeCategory = state.activeCategory === entry.label ? 'ALL' : entry.label;
        renderCategoryRail();
        renderExpenseList();
        $('#terminal')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });

      barsContainer.append(btn);
    });
  }

  /* ========================================================================
     MOTION PROMPT #230: CANVAS 2D LIVE COMBO CHART (BAR + CUMULATIVE TREND)
     ======================================================================== */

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

  // CB = bar % heights from expenses, CL = cumulative/trend % heights
  function combo(k, w, h, u, CB, CL, meta = {}) {
    k.clearRect(0, 0, w, h);
    const light = isLightTheme();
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

    // Grid lines
    for (let i = 1; i <= 3; i += 1) {
      const y = lerp(floor, top, i / 3.4);
      seg(k, x0 + 4, y, x1 - 4, y, gridCol, 1.5);
    }

    // Left Y-axis, Right mint Y-axis, Bottom baseline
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

    // Subtle hovered column highlight
    if (activeIndex >= 0 && activeIndex < CB.length) {
      const colX = x0 + slot * activeIndex;
      k.fillStyle = colHighlight;
      k.fillRect(colX + 2, top, Math.max(0, slot - 4), floor - top);
    }

    // Translucent violet bars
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

    // Electric mint cumulative trend line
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

    // Mint ring dots with hollow cores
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

    // Bottom monospace slot labels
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

  const comboState = {
    mode: 'recent', // 'recent' | 'category'
    u: COMBO_DURATION,
    rafId: null,
    activeIndex: -1,
    lastSignature: '',
    hasEnteredView: false,
    hasUserMutation: false,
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

  function updateComboReadout() {
    const readout = $('#combo-hover-readout');
    if (!readout) return;
    const { series, activeIndex } = comboState;
    if (!series.CB.length) {
      readout.textContent = 'AWAITING TRANSACTIONS';
      return;
    }
    if (activeIndex >= 0 && activeIndex < series.CB.length) {
      const pct = series.totalAmount > 0 ? (series.rawCum[activeIndex] / series.totalAmount) * 100 : 0;
      readout.textContent = `${series.fullLabels[activeIndex].toUpperCase()} · ${formatCurrency(series.rawBars[activeIndex])}  |  CUMULATIVE ${formatCurrency(series.rawCum[activeIndex])} (${pct.toFixed(0)}%)`;
      return;
    }
    readout.textContent = `PEAK ${shortenSlotLabel(series.peakLabel, 20).toUpperCase()} · ${formatCurrency(series.peakAmount)}  |  HOVER OR TAP BARS`;
  }

  function paintComboFrame(uValue) {
    const canvas = $('#expense-combo-canvas');
    const stage = $('#combo-canvas-stage');
    if (!canvas || !stage) return;
    const ctx = typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
    if (!ctx) return;

    const padX = 28;
    const padY = 20;
    const w = Math.max(260, Math.round((stage.clientWidth || 760) - padX));
    const h = Math.max(190, Math.round((stage.clientHeight || 296) - padY));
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
      cancelAnimationFrame(comboState.rafId);
      comboState.rafId = null;
    }

    if (reducedMotionQuery.matches || !comboState.series.CB.length) {
      comboState.u = COMBO_DURATION;
      paintComboFrame(COMBO_DURATION);
      return;
    }

    comboState.u = 0;
    const startTs = performance.now();

    function step(now) {
      const elapsed = Math.min(COMBO_DURATION, Math.max(0, (now - startTs) / 1000));
      comboState.u = elapsed;
      paintComboFrame(elapsed);

      if (elapsed < COMBO_DURATION) {
        comboState.rafId = requestAnimationFrame(step);
      } else {
        comboState.rafId = null;
        comboState.u = COMBO_DURATION;
      }
    }

    comboState.rafId = requestAnimationFrame(step);
  }

  function renderComboChart(forceReplay = false) {
    const items = getFilteredExpenses();
    const series = buildComboSeries(items, comboState.mode, state.budget);
    const signature = [
      comboState.mode,
      round2(state.budget),
      series.rawBars.join(','),
      series.fullLabels.join('|'),
    ].join('::');

    const changed = signature !== comboState.lastSignature;
    comboState.series = series;
    comboState.lastSignature = signature;

    if (comboState.activeIndex >= series.CB.length) {
      comboState.activeIndex = -1;
    }

    const emptyOverlay = $('#combo-empty-overlay');
    if (emptyOverlay) {
      emptyOverlay.hidden = series.CB.length > 0;
    }

    const peakEl = $('#combo-peak-value');
    const totalEl = $('#combo-total-value');
    const slotsEl = $('#combo-slots-value');
    if (peakEl) peakEl.textContent = formatCompactCurrency(series.peakAmount);
    if (totalEl) totalEl.textContent = formatCompactCurrency(series.totalAmount);
    if (slotsEl) slotsEl.textContent = String(series.CB.length).padStart(2, '0');
    updateComboReadout();

    if (!series.CB.length) {
      if (comboState.rafId !== null) {
        cancelAnimationFrame(comboState.rafId);
        comboState.rafId = null;
      }
      comboState.u = COMBO_DURATION;
      paintComboFrame(COMBO_DURATION);
      return;
    }

    if (forceReplay || changed) {
      if (forceReplay) {
        comboState.hasUserMutation = true;
      }
      if (comboState.hasEnteredView || comboState.hasUserMutation || reducedMotionQuery.matches) {
        startComboAnimation();
      } else {
        comboState.u = 0;
        paintComboFrame(0);
      }
    } else {
      paintComboFrame(comboState.u);
    }
  }

  function initComboChart() {
    const panel = $('#spend-velocity');
    const canvas = $('#expense-combo-canvas');
    const stage = $('#combo-canvas-stage');
    if (!panel || !canvas || !stage) return;

    $$('[data-combo-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextMode = btn.dataset.comboMode === 'category' ? 'category' : 'recent';
        if (comboState.mode === nextMode) return;
        comboState.mode = nextMode;
        comboState.activeIndex = -1;
        $$('[data-combo-mode]').forEach((tab) => {
          const isActive = tab.dataset.comboMode === nextMode;
          tab.classList.toggle('active', isActive);
          tab.setAttribute('aria-selected', String(isActive));
        });
        renderComboChart(true);
      });
    });

    $('#combo-replay-btn')?.addEventListener('click', () => {
      comboState.hasEnteredView = true;
      startComboAnimation();
    });

    const handlePointer = (event) => {
      if (!comboState.series.CB.length) return;
      const rect = canvas.getBoundingClientRect();
      if (!rect.width) return;
      const px = event.clientX - rect.left;
      const isNarrow = rect.width < 520;
      const x0 = isNarrow ? 48 : 64;
      const x1 = rect.width - (isNarrow ? 48 : 64);
      const slot = (x1 - x0) / comboState.series.CB.length;
      if (px < x0 || px > x1 || slot <= 0) {
        if (comboState.activeIndex !== -1) {
          comboState.activeIndex = -1;
          updateComboReadout();
          paintComboFrame(comboState.u);
        }
        return;
      }
      const idx = clamp(Math.floor((px - x0) / slot), 0, comboState.series.CB.length - 1);
      if (idx !== comboState.activeIndex) {
        comboState.activeIndex = idx;
        updateComboReadout();
        paintComboFrame(comboState.u);
      }
    };

    canvas.addEventListener('pointermove', handlePointer, { passive: true });
    canvas.addEventListener('pointerdown', handlePointer, { passive: true });
    canvas.addEventListener('pointerleave', () => {
      if (comboState.activeIndex !== -1) {
        comboState.activeIndex = -1;
        updateComboReadout();
        paintComboFrame(comboState.u);
      }
    }, { passive: true });

    const triggerEnter = () => {
      if (comboState.hasEnteredView) return;
      comboState.hasEnteredView = true;
      if (comboState.series.CB.length) {
        startComboAnimation();
      }
    };

    const onScrollCheck = () => {
      if (comboState.hasEnteredView) {
        window.removeEventListener('scroll', onScrollCheck);
        return;
      }
      const rect = typeof panel.getBoundingClientRect === 'function' ? panel.getBoundingClientRect() : { top: 0 };
      if (rect.top <= (window.innerHeight || 900) + 40 || rect.bottom <= 0) {
        triggerEnter();
        window.removeEventListener('scroll', onScrollCheck);
      }
    };

    if ('IntersectionObserver' in window) {
      const obs = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              triggerEnter();
              obs.disconnect();
              window.removeEventListener('scroll', onScrollCheck);
            }
          });
        },
        { threshold: 0.12, rootMargin: '0px 0px -20px 0px' },
      );
      obs.observe(panel);
      window.addEventListener('scroll', onScrollCheck, { passive: true });
    } else {
      triggerEnter();
    }

    // Safety fallback so scrolled-past or non-IO environments never stay stuck at u=0
    setTimeout(onScrollCheck, 800);

    const redrawOnResize = () => paintComboFrame(comboState.u);
    if (typeof ResizeObserver === 'function') {
      const ro = new ResizeObserver(redrawOnResize);
      ro.observe(stage);
    }
    window.addEventListener('resize', redrawOnResize, { passive: true });
    window.addEventListener('orientationchange', redrawOnResize, { passive: true });
  }

  /* ========================================================================
     LIVE FREQUENCY LEVEL GRAPH & EXACT 8-EMOTION STICKMAN (SIDE PANEL)
     ======================================================================== */

  const EMOTIONS = {
    happy: {
      label: 'HAPPINESS',
      color: '#14f195',
      secondary: '#14f195',
      hz: '1.4 Hz · STEADY',
      insight: 'Rewards good habits and steady budget rhythm.',
      bodyCue: 'BODY CUE: Duchenne smile, relaxed forehead, open chest.',
      gestureCue: 'GESTURE: Open palms facing up, light nodding, relaxed hands.',
      freq: 1.4, amp: 14, jitter: 0.0, jagged: false, speed: 2.2,
    },
    surprise: {
      label: 'SURPRISE',
      color: '#14f195',
      secondary: '#dfcdf5',
      hz: '3.2 Hz · SPIKE BLIP',
      insight: 'Grabs attention when an unexpected expense hits.',
      bodyCue: 'BODY CUE: High curved brows, wide eyes, un-tensed jaw.',
      gestureCue: 'GESTURE: Hands to cheeks, palms flashing outward, step back.',
      freq: 2.8, amp: 24, jitter: 0.15, jagged: false, speed: 3.6,
    },
    anxiety: {
      label: 'ANXIETY',
      color: '#dfcdf5',
      secondary: '#9945ff',
      hz: '5.6 Hz · JITTER',
      insight: 'Pushes you to plan ahead and stay cautious.',
      bodyCue: 'BODY CUE: Rapid blinking, tight lips, shallow chest breath.',
      gestureCue: 'GESTURE: Rubbing neck, wringing hands, tapping feet.',
      freq: 5.2, amp: 16, jitter: 0.45, jagged: false, speed: 5.4,
    },
    anger: {
      label: 'ANGER',
      color: '#9945ff',
      secondary: '#ff4d6d',
      hz: '6.8 Hz · OVERSPEND',
      insight: 'Burst of energy to set strict spending boundaries.',
      bodyCue: 'BODY CUE: Brows pulled down, hard stare, tense jaw.',
      gestureCue: 'GESTURE: Pointing fingers, hands on hips, sharp gestures.',
      freq: 4.5, amp: 28, jitter: 0.3, jagged: true, speed: 6.2,
    },
    fear: {
      label: 'FEAR',
      color: '#ff4d6d',
      secondary: '#ff4d6d',
      hz: '8.4 Hz · CRITICAL',
      insight: 'High alert to freeze non-essential spending.',
      bodyCue: 'BODY CUE: Raised brows, lifted eyelids, horizontal lips.',
      gestureCue: 'GESTURE: Hands raised defensively at chest, stepping back.',
      freq: 7.4, amp: 22, jitter: 0.85, jagged: true, speed: 7.8,
    },
    disgust: {
      label: 'DISGUST',
      color: '#b892ff',
      secondary: '#14f195',
      hz: '2.9 Hz · RECOIL',
      insight: 'Pulls you away from wasteful impulse habits.',
      bodyCue: 'BODY CUE: Wrinkled nose, lifted cheeks, curled upper lip.',
      gestureCue: 'GESTURE: Waving hand in dismissal, angling torso away.',
      freq: 2.9, amp: 19, jitter: 0.4, jagged: false, speed: 3.0,
    },
    guilt: {
      label: 'GUILT & SHAME',
      color: '#8f7ab8',
      secondary: '#dfcdf5',
      hz: '1.1 Hz · DROOP',
      insight: 'Nudges you to reset and adjust habits.',
      bodyCue: 'BODY CUE: Downward gaze, tucked posture, tense neck.',
      gestureCue: 'GESTURE: Hand behind neck, self-soothing arm cross.',
      freq: 1.1, amp: 10, jitter: 0.05, jagged: false, speed: 1.4,
    },
    sad: {
      label: 'SADNESS',
      color: '#6b5b8c',
      secondary: '#4c4355',
      hz: '0.6 Hz · LOW DRAIN',
      insight: 'Slows you down to review and recover.',
      bodyCue: 'BODY CUE: Drooping eyelids, inner brows up, slumped torso.',
      gestureCue: 'GESTURE: Touching face, hugging oneself, slow heavy hands.',
      freq: 0.7, amp: 6, jitter: 0.02, jagged: false, speed: 0.9,
    },
  };

  const behavioralState = {
    selectedMode: 'auto',
    time: 0.8,
    isVisible: true,
    lastTs: 0,
    rafId: null,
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
    const effectiveBudget = state.budget > 0 ? state.budget : Math.max(30000, total * 1.45);
    const ratio = total / Math.max(1, effectiveBudget);
    const last = items[items.length - 1] || null;
    const avg = total / Math.max(1, items.length);
    return { items, total, effectiveBudget, ratio, last, avg };
  }

  function computeAutoEmotion() {
    const { items, ratio, last, avg } = getBehavioralMetrics();
    if (!items.length) return 'happy';
    if (ratio >= 1.25) return 'sad';
    if (ratio > 1.0) return 'fear';
    if (last && last.impulse && ratio > 0.65) return 'disgust';
    if (last && last.amount > avg * 1.9 && ratio > 0.75) return 'anger';
    if (last && last.amount > avg * 1.75) return 'surprise';
    if (ratio >= 0.9) return 'guilt';
    if (ratio >= 0.7) return 'anxiety';
    return 'happy';
  }

  function getActiveEmotionKey() {
    return behavioralState.selectedMode === 'auto'
      ? computeAutoEmotion()
      : behavioralState.selectedMode;
  }

  function resizeWaveCanvasDPR(canvas) {
    const stage = $('#frequency-canvas-stage');
    const rect = typeof canvas.getBoundingClientRect === 'function'
      ? canvas.getBoundingClientRect()
      : { width: 0, height: 0 };
    const cssW = Math.max(220, Math.round(rect.width || stage?.clientWidth || 360));
    const cssH = Math.max(190, Math.round(rect.height || stage?.clientHeight || 224));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.floor(cssW * dpr));
    const h = Math.max(1, Math.floor(cssH * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    return { width: cssW, height: cssH, dpr };
  }

  // Exact user-provided 8-emotion stickman animation logic
  function drawStickman(ctx, cx, baseY, emoKey, t, color) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.shadowColor = color;
    ctx.shadowBlur = 10;

    // Subtle pose offsets per emotion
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

    // Head
    ctx.beginPath();
    ctx.arc(headX, headY, 9.5, 0, Math.PI * 2);
    ctx.stroke();

    // Eyes / Expression
    ctx.save();
    ctx.shadowBlur = 0;
    ctx.lineWidth = 1.6;
    if (emoKey === 'happy') {
      ctx.beginPath();
      ctx.arc(headX, headY + 1, 4.5, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    } else if (emoKey === 'surprise') {
      ctx.beginPath();
      ctx.arc(headX - 3, headY - 1, 1.5, 0, Math.PI * 2);
      ctx.arc(headX + 3, headY - 1, 1.5, 0, Math.PI * 2);
      ctx.fill();
      // Floating ! spark
      ctx.font = '700 13px "IBM Plex Mono", monospace';
      ctx.fillText('!', headX + 15, headY - 10 + Math.sin(t * 8) * 2);
    } else if (emoKey === 'anger') {
      ctx.beginPath();
      ctx.moveTo(headX - 5, headY - 3); ctx.lineTo(headX - 1, headY - 1);
      ctx.moveTo(headX + 5, headY - 3); ctx.lineTo(headX + 1, headY - 1);
      ctx.stroke();
    } else if (emoKey === 'sad' || emoKey === 'guilt') {
      ctx.beginPath();
      ctx.arc(headX, headY + 5, 3.5, 1.15 * Math.PI, 1.85 * Math.PI);
      ctx.stroke();
    }
    ctx.restore();

    // Torso
    ctx.beginPath();
    ctx.moveTo(shoulderX, shoulderY);
    ctx.lineTo(hipX, hipY);
    ctx.stroke();

    // Arms
    ctx.beginPath();
    if (emoKey === 'happy') {
      const wave = Math.sin(t * 6) * 4;
      ctx.moveTo(shoulderX, shoulderY + 3);
      ctx.lineTo(shoulderX - 16, shoulderY - 14 + wave);
      ctx.moveTo(shoulderX, shoulderY + 3);
      ctx.lineTo(shoulderX + 16, shoulderY - 14 - wave);
    } else if (emoKey === 'surprise') {
      ctx.moveTo(shoulderX, shoulderY + 3);
      ctx.lineTo(shoulderX - 14, shoulderY - 8);
      ctx.moveTo(shoulderX, shoulderY + 3);
      ctx.lineTo(shoulderX + 14, shoulderY - 8);
    } else if (emoKey === 'anxiety') {
      // Hand on chin
      ctx.moveTo(shoulderX, shoulderY + 3);
      ctx.lineTo(shoulderX + 10, shoulderY + 6);
      ctx.lineTo(headX + 4, headY + 7);
      ctx.moveTo(shoulderX, shoulderY + 3);
      ctx.lineTo(shoulderX - 11, shoulderY + 18);
    } else if (emoKey === 'anger') {
      // Hands on hips
      ctx.moveTo(shoulderX, shoulderY + 3);
      ctx.lineTo(shoulderX - 13, shoulderY + 13);
      ctx.lineTo(hipX - 4, hipY);
      ctx.moveTo(shoulderX, shoulderY + 3);
      ctx.lineTo(shoulderX + 13, shoulderY + 13);
      ctx.lineTo(hipX + 4, hipY);
    } else if (emoKey === 'fear') {
      // Hands raised alert
      ctx.moveTo(shoulderX, shoulderY + 3);
      ctx.lineTo(shoulderX - 14, shoulderY - 10 + Math.sin(t * 24) * 2);
      ctx.moveTo(shoulderX, shoulderY + 3);
      ctx.lineTo(shoulderX + 14, shoulderY - 10 - Math.sin(t * 24) * 2);
    } else if (emoKey === 'disgust') {
      // Leaning back, hand pushing away
      ctx.moveTo(shoulderX, shoulderY + 3);
      ctx.lineTo(shoulderX + 16, shoulderY - 4);
      ctx.lineTo(shoulderX + 20, shoulderY - 10);
      ctx.moveTo(shoulderX, shoulderY + 3);
      ctx.lineTo(shoulderX - 10, shoulderY + 16);
    } else if (emoKey === 'guilt') {
      // Hand behind neck
      ctx.moveTo(shoulderX, shoulderY + 3);
      ctx.lineTo(shoulderX - 11, shoulderY - 4);
      ctx.lineTo(headX - 6, headY);
      ctx.moveTo(shoulderX, shoulderY + 3);
      ctx.lineTo(shoulderX + 9, shoulderY + 18);
    } else {
      // Sad slumped arms
      ctx.moveTo(shoulderX, shoulderY + 3);
      ctx.lineTo(shoulderX - 9, hipY + 4);
      ctx.moveTo(shoulderX, shoulderY + 3);
      ctx.lineTo(shoulderX + 9, hipY + 4);
    }
    ctx.stroke();

    // Legs
    ctx.beginPath();
    if (seated) {
      ctx.moveTo(hipX, hipY);
      ctx.lineTo(hipX + 12, hipY + 6);
      ctx.lineTo(hipX + 16, baseY);
      ctx.moveTo(hipX, hipY);
      ctx.lineTo(hipX - 10, hipY + 8);
      ctx.lineTo(hipX - 12, baseY);
    } else {
      const tap = emoKey === 'anxiety' ? Math.abs(Math.sin(t * 10)) * 4 : 0;
      const kneeShake = emoKey === 'fear' ? Math.sin(t * 30) * 3 : 0;
      ctx.moveTo(hipX, hipY);
      ctx.lineTo(hipX - 8 + kneeShake, hipY + 14);
      ctx.lineTo(hipX - 11, baseY);
      ctx.moveTo(hipX, hipY);
      ctx.lineTo(hipX + 8 - kneeShake, hipY + 14);
      ctx.lineTo(hipX + 11, baseY - tap);
    }
    ctx.stroke();

    ctx.restore();
  }

  const LIGHT_EMOTION_COLORS = {
    happy: { color: '#0bb874', secondary: '#089e62' },
    surprise: { color: '#0bb874', secondary: '#7c2ae8' },
    anxiety: { color: '#6b3cc9', secondary: '#7c2ae8' },
    anger: { color: '#7c2ae8', secondary: '#e0244e' },
    fear: { color: '#dc264d', secondary: '#b91c3c' },
    disgust: { color: '#7c2ae8', secondary: '#0bb874' },
    guilt: { color: '#5c4b8a', secondary: '#7c2ae8' },
    sad: { color: '#4c3f6b', secondary: '#6b5b8c' },
  };

  function getEmotionColors(emoKey, emo) {
    if (isLightTheme() && LIGHT_EMOTION_COLORS[emoKey]) {
      return LIGHT_EMOTION_COLORS[emoKey];
    }
    return { color: emo.color, secondary: emo.secondary };
  }

  function drawWaveformAndStickman() {
    const waveCanvas = $('#waveform-stickman-canvas');
    if (!waveCanvas) return;
    const ctx = typeof waveCanvas.getContext === 'function' ? waveCanvas.getContext('2d') : null;
    if (!ctx) return;

    const { width, height, dpr } = resizeWaveCanvasDPR(waveCanvas);
    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    const light = isLightTheme();
    const emoKey = getActiveEmotionKey();
    const emo = EMOTIONS[emoKey];
    const { color: emoColor, secondary: emoSecondary } = getEmotionColors(emoKey, emo);
    const mintBar = light ? '#0bb874' : '#14f195';
    const violetMid = light ? 'rgba(124, 42, 232, 0.72)' : 'rgba(153, 69, 255, 0.65)';
    const violetBase = light ? 'rgba(124, 42, 232, 0.16)' : 'rgba(153, 69, 255, 0.14)';
    const { ratio } = getBehavioralMetrics();
    const intensity = clamp(0.28 + ratio * 0.72, 0.28, 1.25);
    const t = behavioralState.time;

    // Baseline
    const baseY = height - 30;
    ctx.strokeStyle = light ? 'rgba(13, 12, 17, 0.14)' : 'rgba(236, 228, 253, 0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(16, baseY);
    ctx.lineTo(width - 16, baseY);
    ctx.stroke();

    // Live Frequency Level Visualizer (Multi-Bar Spectrum in mint & violet beside Stickman)
    const specStartX = Math.max(106, width * 0.34);
    const specEndX = width - 16;
    const specWidth = Math.max(60, specEndX - specStartX);
    const barCount = width < 340 ? 14 : 18;
    const barGap = 4;
    const barW = Math.max(3, (specWidth - barGap * (barCount - 1)) / barCount);
    const maxBarH = Math.max(54, baseY - 38);

    for (let i = 0; i < barCount; i += 1) {
      const pct = i / Math.max(1, barCount - 1);
      const envelope = 0.42 + 0.58 * Math.sin(pct * Math.PI);
      const waveA = 0.5 + 0.5 * Math.sin(pct * Math.PI * 2.2 * emo.freq - t * (emo.speed * 1.15));
      const waveB = 0.5 + 0.5 * Math.cos(pct * Math.PI * 4.1 + t * (emo.speed * 0.85));
      const jitterTerm = emo.jitter > 0 ? Math.abs(Math.sin(i * 11.7 + t * 18)) * 0.25 * emo.jitter : 0;
      const level = clamp((0.18 + (waveA * 0.52 + waveB * 0.3 + jitterTerm) * envelope) * intensity, 0.1, 1);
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

      // Crisp mint peak cap
      ctx.fillStyle = level > 0.75 ? emoColor : mintBar;
      ctx.fillRect(bx, by - 2.5, barW, 2);
    }

    // Multi-harmonic Frequency Wave (exact reference oscillation formula)
    const waveStartX = 16;
    const waveEndX = width - 16;
    const waveMidY = height * 0.58;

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

    ctx.lineWidth = 2.4;
    ctx.shadowColor = emoColor;
    ctx.shadowBlur = light ? 4 : ((window.innerWidth || 1440) < 768 ? 6 : 12);
    ctx.beginPath();

    const steps = 110;
    const dynamicAmp = emo.amp * clamp(0.75 + ratio * 0.45, 0.75, 1.35);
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

    // Draw Exact Luminous Stickman on the left-center stage
    drawStickman(ctx, Math.min(62, width * 0.2), baseY, emoKey, t, emoColor);

    ctx.restore();
  }

  function updateBehavioralUI(resetToAuto = false) {
    if (resetToAuto) {
      behavioralState.selectedMode = 'auto';
    }
    const emoKey = getActiveEmotionKey();
    const emo = EMOTIONS[emoKey];
    const { color: emoColor } = getEmotionColors(emoKey, emo);
    const { ratio } = getBehavioralMetrics();
    const pctLevel = Math.min(999, Math.round(ratio * 100));

    const statusPill = $('#emotion-status-pill');
    const statusDot = $('#emotion-dot');
    const statusText = $('#emotion-status-text');
    const waveHzLabel = $('#wave-hz-label');
    const levelBadge = $('#freq-level-badge');
    const insightEl = $('#emotion-insight');
    const bodyCueEl = $('#emotion-body-cue');
    const gestureCueEl = $('#emotion-gesture-cue');

    if (statusText) statusText.textContent = `STATE: ${emo.label}`;
    if (statusPill) {
      statusPill.style.borderColor = emoColor;
      statusPill.style.color = emoColor;
    }
    if (statusDot) statusDot.style.backgroundColor = emoColor;
    if (waveHzLabel) waveHzLabel.textContent = emo.hz;
    if (levelBadge) {
      levelBadge.textContent = `LVL ${pctLevel}%`;
      levelBadge.style.color = emoColor;
    }
    if (insightEl) insightEl.textContent = emo.insight;
    if (bodyCueEl) bodyCueEl.textContent = emo.bodyCue;
    if (gestureCueEl) gestureCueEl.textContent = emo.gestureCue;

    $$('.emotion-pill').forEach((btn) => {
      const isMatch = btn.dataset.emotion === behavioralState.selectedMode;
      btn.setAttribute('aria-pressed', isMatch ? 'true' : 'false');
      btn.classList.toggle('active', isMatch);
      btn.style.borderColor = isMatch ? emoColor : '';
      btn.style.color = isMatch ? emoColor : '';
    });

    if (reducedMotionQuery.matches) {
      drawWaveformAndStickman();
    }
  }

  function initBehavioralFrequency() {
    const waveCanvas = $('#waveform-stickman-canvas');
    const stage = $('#frequency-canvas-stage');
    if (!waveCanvas) return;

    $$('.emotion-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        behavioralState.selectedMode = btn.dataset.emotion || 'auto';
        updateBehavioralUI(false);
        drawWaveformAndStickman();
      });
    });

    if ('IntersectionObserver' in window) {
      const obs = new IntersectionObserver(
        (entries) => {
          behavioralState.isVisible = Boolean(entries[0]?.isIntersecting);
        },
        { threshold: 0.05 },
      );
      obs.observe(waveCanvas);
    }

    const redrawWave = () => drawWaveformAndStickman();
    if (stage && typeof ResizeObserver === 'function') {
      const ro = new ResizeObserver(redrawWave);
      ro.observe(stage);
    }
    window.addEventListener('resize', redrawWave, { passive: true });
    window.addEventListener('orientationchange', redrawWave, { passive: true });

    updateBehavioralUI(false);

    if (reducedMotionQuery.matches) {
      drawWaveformAndStickman();
      return;
    }

    function tick(ts) {
      behavioralState.rafId = requestAnimationFrame(tick);
      if (!behavioralState.isVisible || document.hidden) return;
      const dt = Math.min(0.05, (ts - behavioralState.lastTs) / 1000 || 0.016);
      behavioralState.lastTs = ts;
      behavioralState.time += dt;
      drawWaveformAndStickman();
    }

    behavioralState.rafId = requestAnimationFrame(tick);
  }

  function renderAll(forceComboReplay = false) {
    renderMetricsAndInsight();
    renderAutoPlanControls();
    renderCategoryRail();
    renderExpenseList(true);
    renderBreakdown();
    renderComboChart(forceComboReplay);
    updateBehavioralUI(forceComboReplay);
  }

  /* ========================================================================
     DYNAMIC 'FRESH EVERY CLICK' SMART SPEND PLANNER ENGINE
     ======================================================================== */

  const AUTO_PLAN_DEFAULT_BUDGET = 10000;
  const STARTER_SEED_TITLES = new Set([
    'Apartment rent & maintenance',
    'Weekly grocery & produce haul',
    'Fiber broadband & electricity bill',
    'Metro pass & cab commutes',
    'Specialty coffee & team lunch',
    'Gym membership & physio check',
    'USB-C hub & desk accessories',
  ]);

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

  let plannerLastSyncedBudget = null;
  let plannerTargetTouched = false;
  let plannerMode = 'replace'; // 'replace' | 'append'
  let lastFreshMerchants = new Set();
  let lastFreshSignature = '';
  let freshClickCount = 0;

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
      const hh = String(dateObj.getHours()).padStart(2, '0');
      const mm = String(dateObj.getMinutes()).padStart(2, '0');
      return `${todayDate()} ${hh}:${mm}`;
    }
  }

  function shuffleArray(list) {
    const arr = [...list];
    for (let i = arr.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function isExampleExpense(item) {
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

  function roundToCleanStep(value, step) {
    return Math.max(step, Math.round(value / step) * step);
  }

  function buildFreshSpendPlan(ym, totalBudget, targetSpend, lockedRatio = false) {
    const [y, m] = String(ym || currentMonth()).split('-').map(Number);
    const maxDay = (y && m) ? new Date(y, m, 0).getDate() : 28;
    const now = new Date();
    const isCurrMonth = ym === currentMonth();
    const baseDay = isCurrMonth ? now.getDate() : maxDay;
    const isoDate = `${ym}-${String(Math.max(1, Math.min(maxDay, baseDay))).padStart(2, '0')}`;

    const step = totalBudget >= 5000 ? 50 : 10;

    // Apply natural ±15% variance to target total when generating fresh plans (or locked ratio for quick chips)
    let effectiveTarget;
    if (lockedRatio) {
      effectiveTarget = roundToCleanStep(targetSpend, step);
    } else if (plannerTargetTouched && targetSpend > 0) {
      const varianceFactor = 0.85 + Math.random() * 0.30; // ±15% natural variance
      effectiveTarget = roundToCleanStep(targetSpend * varianceFactor, step);
    } else {
      const baseRatio = DYNAMIC_REGIME_RATIOS[freshClickCount % DYNAMIC_REGIME_RATIOS.length];
      const varianceFactor = 0.88 + Math.random() * 0.24;
      effectiveTarget = roundToCleanStep(totalBudget * baseRatio * varianceFactor, step);
    }

    const allCats = ['Bills', 'Food', 'Travel', 'Tech', 'Other'];
    const itemCount = freshClickCount % 2 === 0 ? 4 : 5;

    let chosenEntries = [];
    for (let attempt = 0; attempt < 6; attempt += 1) {
      const pickedCats = shuffleArray(allCats).slice(0, itemCount);
      const nextEntries = pickedCats.map((cat) => {
        const pool = FRESH_MERCHANT_POOLS[cat] || ['Everyday Spend'];
        const freshPool = pool.filter((name) => !lastFreshMerchants.has(name));
        const candidates = freshPool.length > 0 ? freshPool : pool;
        const merchant = candidates[Math.floor(Math.random() * candidates.length)];
        const baseW = CATEGORY_BASE_WEIGHTS[cat] || 0.2;
        const variedW = baseW * (0.85 + Math.random() * 0.30); // ±15% category weight variance
        return { cat, merchant, weight: variedW };
      });
      const sig = nextEntries.map((e) => `${e.cat}:${e.merchant}`).sort().join('|');
      chosenEntries = nextEntries;
      if (sig !== lastFreshSignature) {
        lastFreshSignature = sig;
        break;
      }
    }

    lastFreshMerchants = new Set(chosenEntries.map((e) => e.merchant));

    // Occasionally boost the last entry on higher variance runs so Surprise/Anger reactions appear naturally
    if (!lockedRatio && freshClickCount % 3 === 2 && chosenEntries.length > 1) {
      chosenEntries[chosenEntries.length - 1].weight *= 1.85;
    }

    const totalWeight = chosenEntries.reduce((sum, e) => sum + e.weight, 0) || 1;
    let allocated = 0;
    const rawAmounts = chosenEntries.map((entry, idx) => {
      if (idx === chosenEntries.length - 1) {
        const rem = effectiveTarget - allocated;
        return roundToCleanStep(Math.max(step, rem), step);
      }
      const amt = roundToCleanStep((entry.weight / totalWeight) * effectiveTarget, step);
      allocated += amt;
      return amt;
    });

    const actualSum = rawAmounts.reduce((s, v) => s + v, 0);
    const utilPct = totalBudget > 0 ? Math.round((actualSum / totalBudget) * 100) : 0;

    // Stagger real local timestamps by realistic minutes backwards from exact current time
    let minuteCursor = Math.floor(Math.random() * 3);
    const results = chosenEntries.map((entry, idx) => {
      if (idx > 0) {
        minuteCursor += 5 + Math.floor(Math.random() * 14);
      }
      const stampDate = new Date(now.getTime() - minuteCursor * 60 * 1000);
      const liveStamp = formatLiveTimestampIN(stampDate);
      return {
        title: `${entry.merchant} [Auto]`,
        category: entry.cat,
        amount: rawAmounts[idx],
        expense_date: isoDate,
        timestamp_label: liveStamp,
        notes: `[Auto] ${liveStamp} · ${utilPct}% runway batch`,
        isExample: true,
      };
    });

    freshClickCount += 1;
    return { items: results, actualSum, utilPct };
  }

  function updatePlannerDeltaBadge() {
    const budgetEl = $('#planner-budget-input');
    const targetEl = $('#planner-target-input');
    const badge = $('#planner-delta-badge');
    if (!badge) return;

    const bVal = Number(budgetEl?.value || (state.budget > 0 ? state.budget : AUTO_PLAN_DEFAULT_BUDGET));
    const tVal = Number(targetEl?.value || 0);
    if (!Number.isFinite(bVal) || bVal <= 0 || !Number.isFinite(tVal) || tVal <= 0) {
      badge.dataset.tone = 'safe';
      badge.textContent = 'Enter Budget & Target Spend';
      return;
    }

    const diff = round2(bVal - tVal);
    if (diff < 0) {
      const overPct = Math.round((tVal / bVal) * 100);
      badge.dataset.tone = 'over';
      badge.textContent = `⚠ ${formatWholeOrDecimalINR(Math.abs(diff))} Over Budget (${overPct}%)`;
    } else {
      const savePct = Math.round((diff / bVal) * 100);
      badge.dataset.tone = savePct < 20 ? 'warn' : 'safe';
      badge.textContent = `${formatWholeOrDecimalINR(diff)} Saved (${savePct}%)`;
    }
  }

  function renderAutoPlanControls() {
    const budgetEl = $('#planner-budget-input');
    const targetEl = $('#planner-target-input');
    const clearBtn = $('#clear-examples-btn');
    const clearCount = $('#clear-examples-count');
    const activeBudget = state.budget > 0 ? round2(state.budget) : AUTO_PLAN_DEFAULT_BUDGET;

    if (budgetEl && (plannerLastSyncedBudget !== activeBudget || !budgetEl.value)) {
      budgetEl.value = String(activeBudget);
      plannerLastSyncedBudget = activeBudget;
      if (targetEl && (!plannerTargetTouched || !targetEl.value)) {
        targetEl.value = String(Math.round(activeBudget * 0.75));
      }
    }

    updatePlannerDeltaBadge();

    const exampleCount = state.expenses.filter(isExampleExpense).length;
    if (clearBtn) {
      clearBtn.hidden = exampleCount === 0;
    }
    if (clearCount) {
      clearCount.textContent = String(exampleCount);
    }
  }

  async function applySmartSpendPlan(customBudget = null, customTarget = null, lockedRatio = false) {
    const ym = monthInput.value || currentMonth();
    const budgetEl = $('#planner-budget-input');
    const targetEl = $('#planner-target-input');

    const rawBudget = customBudget !== null ? Number(customBudget) : Number(budgetEl?.value || state.budget || AUTO_PLAN_DEFAULT_BUDGET);
    const totalBudget = Number.isFinite(rawBudget) && rawBudget > 0 ? round2(rawBudget) : AUTO_PLAN_DEFAULT_BUDGET;

    const rawTarget = customTarget !== null ? Number(customTarget) : Number(targetEl?.value || Math.round(totalBudget * 0.75));
    if (!Number.isFinite(rawTarget) || rawTarget <= 0 || rawTarget > MAX_AMOUNT) {
      announce('Enter a valid Target Monthly Spend above ₹0.');
      targetEl?.focus();
      return;
    }

    const { items: generated, actualSum } = buildFreshSpendPlan(ym, totalBudget, rawTarget, lockedRatio);
    const shouldReplace = plannerMode !== 'append';

    if (budgetEl) budgetEl.value = String(totalBudget);
    if (targetEl && (lockedRatio || !plannerTargetTouched)) {
      targetEl.value = String(actualSum);
    }
    plannerLastSyncedBudget = totalBudget;
    updatePlannerDeltaBadge();

    if (state.mode === 'api') {
      await saveBudgetRecord(ym, totalBudget);
      if (shouldReplace) {
        const existingExamples = state.expenses.filter(isExampleExpense);
        for (let i = 0; i < existingExamples.length; i += 1) {
          await deleteExpenseRecord(existingExamples[i].id);
        }
      }
      for (let i = 0; i < generated.length; i += 1) {
        const g = generated[i];
        await saveExpenseRecord(null, {
          title: g.title,
          category: g.category,
          amount: g.amount,
          expense_date: g.expense_date,
          notes: g.notes,
        });
      }
    } else {
      const vault = readVault();
      vault.budgets[ym] = totalBudget;

      if (shouldReplace) {
        const monthItems = vault.expenses.filter((item) => String(item.expense_date || '').startsWith(ym));
        const hasOnlySeedOrExamples = monthItems.length > 0 && monthItems.every(
          (item) => isExampleExpense(item) || STARTER_SEED_TITLES.has(String(item.title || '')),
        );

        vault.expenses = vault.expenses.filter((item) => {
          if (!String(item.expense_date || '').startsWith(ym)) return true;
          if (isExampleExpense(item)) return false;
          if (hasOnlySeedOrExamples && STARTER_SEED_TITLES.has(String(item.title || ''))) return false;
          return true;
        });
      }

      let nextId = Math.max(
        Number(vault.nextId || 1),
        vault.expenses.reduce((max, item) => Math.max(max, Number(item.id) || 0), 0) + 1,
      );
      generated.forEach((item) => {
        vault.expenses.push({ id: nextId, ...item });
        nextId += 1;
      });
      vault.nextId = nextId;
      writeVault(vault);
    }

    state.activeCategory = 'ALL';
    state.searchQuery = '';
    if (searchInput) searchInput.value = '';
    behavioralState.selectedMode = 'auto';

    await loadDashboard();
    renderComboChart(true);
    updateBehavioralUI(true);

    const activeEmo = EMOTIONS[getActiveEmotionKey()]?.label || 'LIVE';
    const modeTag = shouldReplace ? 'fresh plan' : 'appended batch';
    announce(`🎲 Generated ${generated.length} ${modeTag} items (${formatWholeOrDecimalINR(actualSum)}) · Mood: ${activeEmo}.`);
  }

  async function clearAutoPlanExamples() {
    const ym = monthInput.value || currentMonth();
    const existingExamples = state.expenses.filter(isExampleExpense);
    if (!existingExamples.length) return;

    if (state.mode === 'api') {
      for (let i = 0; i < existingExamples.length; i += 1) {
        await deleteExpenseRecord(existingExamples[i].id);
      }
    } else {
      const vault = readVault();
      vault.expenses = vault.expenses.filter((item) => {
        if (!String(item.expense_date || '').startsWith(ym)) return true;
        return !isExampleExpense(item);
      });
      writeVault(vault);
    }

    state.activeCategory = 'ALL';
    behavioralState.selectedMode = 'auto';
    await loadDashboard();
    renderComboChart(true);
    updateBehavioralUI(true);
    announce(`Cleared ${existingExamples.length} [Auto] / [Example] demo ${existingExamples.length === 1 ? 'entry' : 'entries'}.`);
  }

  function initAutoPlan() {
    const budgetEl = $('#planner-budget-input');
    const targetEl = $('#planner-target-input');
    const splitBtn = $('#planner-autosplit-btn');
    const modeToggleBtn = $('#planner-mode-toggle');
    const modeLabelEl = $('#planner-mode-label');
    const clearBtn = $('#clear-examples-btn');

    if (budgetEl) {
      budgetEl.addEventListener('input', () => {
        const bVal = Number(budgetEl.value || 0);
        if (!plannerTargetTouched && targetEl && Number.isFinite(bVal) && bVal > 0) {
          targetEl.value = String(Math.round(bVal * 0.75));
        }
        updatePlannerDeltaBadge();
      });
    }

    if (targetEl) {
      targetEl.addEventListener('input', () => {
        plannerTargetTouched = true;
        updatePlannerDeltaBadge();
      });
      targetEl.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          applySmartSpendPlan().catch((err) => setWorkspaceError(err?.message || 'Could not generate fresh spend plan.'));
        }
      });
    }

    if (splitBtn) {
      splitBtn.addEventListener('click', () => {
        applySmartSpendPlan().catch((err) => {
          setWorkspaceError(err?.message || 'Could not generate fresh spend plan.');
        });
      });
    }

    if (modeToggleBtn) {
      modeToggleBtn.addEventListener('click', () => {
        plannerMode = plannerMode === 'replace' ? 'append' : 'replace';
        modeToggleBtn.dataset.planMode = plannerMode;
        modeToggleBtn.setAttribute('aria-pressed', String(plannerMode === 'append'));
        if (modeLabelEl) {
          modeLabelEl.textContent = plannerMode === 'append' ? 'Mode: Append' : 'Replace Previous';
        }
        announce(plannerMode === 'append' ? 'Append mode: fresh plans will stack onto ledger.' : 'Replace mode: fresh plans replace previous [Auto] items.');
      });
    }

    $$('[data-auto-plan]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const curBudget = Number(budgetEl?.value || state.budget || AUTO_PLAN_DEFAULT_BUDGET);
        const safeBudget = Number.isFinite(curBudget) && curBudget > 0 ? round2(curBudget) : AUTO_PLAN_DEFAULT_BUDGET;
        const ratio = btn.dataset.autoPlan === 'overspend' ? 1.15 : 0.80;
        const computedTarget = Math.round(safeBudget * ratio);
        applySmartSpendPlan(safeBudget, computedTarget, true).catch((err) => {
          setWorkspaceError(err?.message || 'Could not apply scenario split.');
        });
      });
    });

    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        clearAutoPlanExamples().catch((err) => {
          setWorkspaceError(err?.message || 'Could not clear example entries.');
        });
      });
    }
  }

  /* ========================================================================
     FORMS, MODALS & CSV EXPORT
     ======================================================================== */

  function openInlineExpenseForm(expense = null) {
    expenseForm.reset();
    showFormError('#expense-form-error', '');

    const ym = monthInput.value || currentMonth();
    const defaultDate = ym === currentMonth() ? todayDate() : `${ym}-01`;

    $('#expense-id').value = expense ? String(expense.id) : '';
    $('#form-mode-kicker').textContent = expense ? 'ENTRY TERMINAL // EDIT RECORD' : 'ENTRY TERMINAL // NEW RECORD';
    $('#expense-form-heading').textContent = expense ? `Edit "${expense.title}"` : 'Record an expense';
    $('#submit-expense-label').textContent = expense ? 'Update record' : 'Save record';

    $('#expense-title').value = expense?.title || '';
    $('#expense-amount').value = expense ? Number(expense.amount).toFixed(2) : '';
    $('#expense-date').value = expense?.expense_date || defaultDate;
    $('#expense-category').value = expense?.category || 'Food & drink';
    $('#expense-notes').value = expense?.notes || '';

    inlineFormPanel.hidden = false;
    toggleInlineFormBtn.setAttribute('aria-expanded', 'true');
    inlineFormPanel.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => $('#expense-title')?.focus(), 140);
  }

  function closeInlineExpenseForm() {
    inlineFormPanel.hidden = true;
    toggleInlineFormBtn.setAttribute('aria-expanded', 'false');
    expenseForm.reset();
    $('#expense-id').value = '';
    showFormError('#expense-form-error', '');
  }

  function openBudgetDialog() {
    showFormError('#budget-form-error', '');
    $('#budget-input').value = Number(state.budget || 0).toFixed(2);
    if (typeof budgetDialog.showModal === 'function') {
      budgetDialog.showModal();
    } else {
      budgetDialog.setAttribute('open', '');
    }
    $('#budget-input')?.focus();
  }

  function csvSafeCell(value) {
    const raw = String(value ?? '');
    const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
    return `"${neutralized.replace(/"/g, '""')}"`;
  }

  function exportCsv() {
    const rows = getFilteredExpenses();
    if (!rows.length) {
      announce('No transactions available to export.');
      return;
    }

    const header = ['Date', 'Title', 'Category', 'Amount (INR)', 'Notes'];
    const lines = [
      header.map(csvSafeCell).join(','),
      ...rows.map((item) => [
        item.expense_date,
        item.title,
        item.category,
        Number(item.amount).toFixed(2),
        item.notes || '',
      ].map(csvSafeCell).join(',')),
    ];

    const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const ym = monthInput.value || currentMonth();
    const catSlug = state.activeCategory === 'ALL' ? 'all' : state.activeCategory.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    link.download = `spendbook-expenses-${ym}-${catSlug}.csv`;
    document.body.append(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    announce(`Exported ${rows.length} transactions to CSV.`);
  }

  function resetToolbarConfirmButtons() {
    state.pendingClearMonth = false;
    state.pendingRestoreDemo = false;
    clearTimeout(clearConfirmTimer);
    clearTimeout(demoConfirmTimer);
    if (clearMonthBtn) {
      clearMonthBtn.textContent = 'CLEAR MONTH';
      clearMonthBtn.classList.remove('confirming');
    }
    if (resetDemoBtn) {
      resetDemoBtn.textContent = 'RESTORE DEMO';
      resetDemoBtn.classList.remove('confirming');
    }
  }

  /* ========================================================================
     EVENT BINDINGS
     ======================================================================== */

  monthInput.value = currentMonth();
  monthInput.addEventListener('change', async () => {
    if (!monthInput.value) {
      monthInput.value = currentMonth();
    }
    state.activeCategory = 'ALL';
    resetToolbarConfirmButtons();
    try {
      await loadDashboard();
    } catch (error) {
      setWorkspaceError(error.message || 'Could not load selected month.');
    }
  });

  $$('.open-expense-trigger').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (mobileDrawer && !mobileDrawer.hidden) {
        mobileDrawer.hidden = true;
        mobileMenuToggle.setAttribute('aria-expanded', 'false');
      }
      openInlineExpenseForm();
    });
  });

  toggleInlineFormBtn.addEventListener('click', () => {
    if (inlineFormPanel.hidden) {
      openInlineExpenseForm();
    } else {
      closeInlineExpenseForm();
    }
  });

  $('#close-inline-form').addEventListener('click', closeInlineExpenseForm);
  $('#cancel-expense-btn').addEventListener('click', closeInlineExpenseForm);

  $$('.quick-cat-chip[data-cat]').forEach((chip) => {
    chip.addEventListener('click', () => {
      $('#expense-category').value = chip.dataset.cat;
    });
  });

  $$('.budget-preset').forEach((chip) => {
    chip.addEventListener('click', () => {
      $('#budget-input').value = Number(chip.dataset.amount).toFixed(2);
    });
  });

  $$('.open-budget-trigger').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (mobileDrawer && !mobileDrawer.hidden) {
        mobileDrawer.hidden = true;
        mobileMenuToggle.setAttribute('aria-expanded', 'false');
      }
      openBudgetDialog();
    });
  });

  $$('.export-csv-trigger').forEach((btn) => {
    btn.addEventListener('click', exportCsv);
  });

  $$('.close-dialog').forEach((btn) => {
    btn.addEventListener('click', () => {
      btn.closest('dialog')?.close();
    });
  });

  budgetDialog.addEventListener('click', (event) => {
    if (event.target === budgetDialog) {
      budgetDialog.close();
    }
  });

  searchInput.addEventListener('input', () => {
    state.searchQuery = searchInput.value;
    state.pendingDeleteId = null;
    renderExpenseList();
  });

  sortSelect.addEventListener('change', () => {
    state.sortBy = sortSelect.value;
    renderExpenseList();
  });

  clearFiltersBtn.addEventListener('click', () => {
    state.activeCategory = 'ALL';
    state.searchQuery = '';
    searchInput.value = '';
    state.pendingDeleteId = null;
    renderCategoryRail();
    renderExpenseList();
  });

  clearMonthBtn.addEventListener('click', async () => {
    if (state.mode !== 'local') return;
    if (!state.pendingClearMonth) {
      resetToolbarConfirmButtons();
      state.pendingClearMonth = true;
      clearMonthBtn.textContent = 'CONFIRM CLEAR?';
      clearMonthBtn.classList.add('confirming');
      clearConfirmTimer = setTimeout(resetToolbarConfirmButtons, 4000);
      return;
    }

    resetToolbarConfirmButtons();
    const ym = monthInput.value || currentMonth();
    const vault = readVault();
    vault.expenses = vault.expenses.filter((item) => !String(item.expense_date || '').startsWith(ym));
    writeVault(vault);
    state.activeCategory = 'ALL';
    state.searchQuery = '';
    searchInput.value = '';
    await loadDashboard();
    announce(`Cleared transactions for ${ym}.`);
  });

  resetDemoBtn.addEventListener('click', async () => {
    if (state.mode !== 'local') return;
    if (!state.pendingRestoreDemo) {
      resetToolbarConfirmButtons();
      state.pendingRestoreDemo = true;
      resetDemoBtn.textContent = 'CONFIRM DEMO?';
      resetDemoBtn.classList.add('confirming');
      demoConfirmTimer = setTimeout(resetToolbarConfirmButtons, 4000);
      return;
    }

    resetToolbarConfirmButtons();
    const ym = monthInput.value || currentMonth();
    const vault = readVault();
    const preserved = vault.expenses.filter((item) => !String(item.expense_date || '').startsWith(ym));
    const maxId = preserved.reduce((max, item) => Math.max(max, Number(item.id) || 0), 0);
    const seeded = createMonthlySeedExpenses(ym, maxId + 1);
    vault.expenses = [...preserved, ...seeded];
    vault.nextId = maxId + seeded.length + 1;
    vault.budgets[ym] = 65000;
    writeVault(vault);
    state.activeCategory = 'ALL';
    state.searchQuery = '';
    searchInput.value = '';
    await loadDashboard();
    announce(`Restored demo ledger for ${ym}.`);
  });

  expenseForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    showFormError('#expense-form-error', '');

    const id = $('#expense-id').value;
    const title = $('#expense-title').value.trim();
    const category = $('#expense-category').value.trim();
    const rawAmount = $('#expense-amount').value.trim();
    const amountNum = Number(rawAmount);
    const expenseDate = $('#expense-date').value;
    const notes = $('#expense-notes').value.trim();

    if (!title) {
      showFormError('#expense-form-error', 'Enter an expense title.');
      return;
    }
    if (!category) {
      showFormError('#expense-form-error', 'Choose or enter a category.');
      return;
    }
    if (!Number.isFinite(amountNum) || amountNum <= 0) {
      showFormError('#expense-form-error', 'Amount must be greater than zero.');
      return;
    }
    if (amountNum > MAX_AMOUNT) {
      showFormError('#expense-form-error', `Amount cannot exceed ${formatCurrency(MAX_AMOUNT)}.`);
      return;
    }
    if (hasMoreThanTwoDecimals(rawAmount)) {
      showFormError('#expense-form-error', 'Amount can have at most two decimal places.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(expenseDate)) {
      showFormError('#expense-form-error', 'Select a valid date.');
      return;
    }

    const payload = {
      title,
      category,
      amount: rawAmount,
      expense_date: expenseDate,
      notes,
    };

    try {
      await saveExpenseRecord(id, payload);
      monthInput.value = expenseDate.slice(0, 7);

      // Ensure the newly saved transaction is immediately visible in the ledger
      if (state.activeCategory !== 'ALL' && state.activeCategory !== category) {
        state.activeCategory = 'ALL';
      }
      if (state.searchQuery.trim()) {
        const q = state.searchQuery.trim().toLowerCase();
        const matchesNew = [title, category, notes, expenseDate].some((v) => String(v).toLowerCase().includes(q));
        if (!matchesNew) {
          state.searchQuery = '';
          searchInput.value = '';
        }
      }

      closeInlineExpenseForm();
      await loadDashboard();
      announce(id ? 'Transaction updated.' : 'Transaction logged to ledger.');
    } catch (error) {
      showFormError('#expense-form-error', error.message || 'Could not save transaction.');
    }
  });

  budgetForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    showFormError('#budget-form-error', '');

    const rawAmount = $('#budget-input').value.trim();
    const amountNum = Number(rawAmount);
    if (!Number.isFinite(amountNum) || amountNum < 0) {
      showFormError('#budget-form-error', 'Budget amount cannot be negative.');
      return;
    }
    if (amountNum > MAX_AMOUNT) {
      showFormError('#budget-form-error', `Budget cannot exceed ${formatCurrency(MAX_AMOUNT)}.`);
      return;
    }
    if (hasMoreThanTwoDecimals(rawAmount)) {
      showFormError('#budget-form-error', 'Budget can have at most two decimal places.');
      return;
    }

    try {
      await saveBudgetRecord(monthInput.value || currentMonth(), rawAmount);
      budgetDialog.close();
      await loadDashboard();
      announce('Monthly budget updated.');
    } catch (error) {
      showFormError('#budget-form-error', error.message || 'Could not save budget.');
    }
  });

  $$('.sign-out').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await apiRequest('/logout', { method: 'POST' });
        window.location.assign('/login');
      } catch (error) {
        setWorkspaceError(error.message || 'Sign out failed.');
      }
    });
  });

  $('#retry-sync').addEventListener('click', init);

  mobileMenuToggle.addEventListener('click', () => {
    const opening = mobileDrawer.hidden;
    mobileDrawer.hidden = !opening;
    mobileMenuToggle.setAttribute('aria-expanded', String(opening));
  });

  $$('.mobile-link').forEach((link) => {
    link.addEventListener('click', () => {
      mobileDrawer.hidden = true;
      mobileMenuToggle.setAttribute('aria-expanded', 'false');
    });
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      if (!inlineFormPanel.hidden) {
        closeInlineExpenseForm();
      }
      if (state.pendingDeleteId !== null) {
        state.pendingDeleteId = null;
        renderExpenseList();
      }
      resetToolbarConfirmButtons();
    }
  });

  /* ========================================================================
     PAGE-OPEN KINETIC INTRO OVERLAY (7.0s ORANGE AVENUE EDITORIAL SEQUENCE)
     ======================================================================== */

  function initKineticIntroOverlay() {
    const overlay = $('#kinetic-intro-overlay');
    if (!overlay) return;

    const skipBtn = $('#skip-intro-btn');
    const stage = overlay.querySelector ? overlay.querySelector('.kinetic-intro-stage') : $('.kinetic-intro-stage');
    const kicker = $('#kinetic-intro-kicker');
    const wave = $('#kinetic-intro-wave');
    const brandWord = $('#kinetic-brand-word');
    const shimmerSweep = $('#kinetic-shimmer-sweep');
    const bar = $('#kinetic-intro-bar');
    const frags = $$('#kinetic-intro-overlay .intro-frag');
    const brandChars = $$('#kinetic-brand-word .intro-frag-char');

    let dismissed = false;
    let activeTimeline = null;
    let safetyTimer = null;

    function dismissOverlay() {
      if (dismissed) return;
      dismissed = true;
      clearTimeout(safetyTimer);
      if (activeTimeline && typeof activeTimeline.kill === 'function') {
        activeTimeline.kill();
        activeTimeline = null;
      }
      document.removeEventListener('keydown', onIntroKeydown);
      document.body?.classList?.remove('intro-active');
      overlay.style.pointerEvents = 'none';
      overlay.style.display = 'none';
      overlay.hidden = true;
      overlay.classList.add('is-dismissed');
      if (typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
        window.dispatchEvent(new CustomEvent('spendbook:intro-done'));
      }
    }

    function skipIntro() {
      if (dismissed) return;
      if (activeTimeline && typeof activeTimeline.kill === 'function') {
        activeTimeline.kill();
        activeTimeline = null;
      }
      const gsapLib = window.gsap;
      if (gsapLib) {
        overlay.style.pointerEvents = 'none';
        gsapLib.to(overlay, {
          opacity: 0,
          yPercent: -4,
          duration: 0.3,
          ease: 'power2.out',
          force3D: true,
          onComplete: dismissOverlay,
        });
      } else {
        dismissOverlay();
      }
    }

    function onIntroKeydown(event) {
      if (event.key === 'Escape') {
        skipIntro();
      }
    }

    if (reducedMotionQuery.matches) {
      dismissOverlay();
      return;
    }

    document.body?.classList?.add('intro-active');
    if (skipBtn) {
      skipBtn.addEventListener('click', skipIntro);
    }
    document.addEventListener('keydown', onIntroKeydown);

    // Hard fail-safe watchdog guarantees overlay can never trap clicks
    safetyTimer = setTimeout(dismissOverlay, 8400);

    const gsapLib = window.gsap;
    if (!gsapLib || typeof gsapLib.timeline !== 'function') {
      overlay.classList.add('is-css-intro');
      if (brandWord) brandWord.classList.add('is-joined');
      if (bar) setGpuTransform(bar, 'scaleX(1)');
      setTimeout(() => {
        if (!dismissed) overlay.classList.add('is-leaving');
      }, 6100);
      setTimeout(dismissOverlay, 7000);
      return;
    }

    const vw = window.innerWidth || 1280;
    const isCompact = vw < 768;
    const spread = Math.max(0.36, Math.min(1, vw / 1180));
    const startBlur = isCompact ? 'blur(4px)' : 'blur(6px)';

    // Phase 1 Initial Setup (0.0s): Scattered, rotated, subtly blurred & reversed fragments
    const fragVectors = frags.map((frag) => {
      const fx = Number(frag.dataset?.fx || 0) * spread;
      const fy = Number(frag.dataset?.fy || 0) * spread;
      const fr = Number(frag.dataset?.fr || 0);
      const flip = frag.dataset?.flip === '1';
      gsapLib.set(frag, {
        x: fx,
        y: fy,
        rotation: fr,
        scaleX: flip ? -1 : 1,
        opacity: 0.25,
        filter: startBlur,
        force3D: true,
      });
      return { frag, fx, fy, fr };
    });

    if (wave) {
      gsapLib.set(wave, { opacity: 0.2, scaleX: -0.65, y: 24, force3D: true });
    }
    if (kicker) {
      gsapLib.set(kicker, { opacity: 0, y: -10, force3D: true });
    }
    if (bar) {
      gsapLib.set(bar, { scaleX: 0, force3D: true });
    }
    if (shimmerSweep) {
      gsapLib.set(shimmerSweep, { opacity: 0, xPercent: -80, force3D: true });
    }

    const tl = gsapLib.timeline({
      onComplete: dismissOverlay,
    });
    activeTimeline = tl;

    // Progress timeline runs smoothly across 0.0s -> 6.1s
    if (bar) {
      tl.to(bar, { scaleX: 1, duration: 6.1, ease: 'power1.inOut', force3D: true }, 0);
    }
    if (kicker) {
      tl.to(kicker, { opacity: 1, y: 0, duration: 0.85, ease: 'power2.out', force3D: true }, 0.2);
    }

    // Phase 1 (0.0s -> 1.2s): Slow atmospheric drift of scattered, reversed fragments
    fragVectors.forEach(({ frag, fx, fy, fr }) => {
      tl.to(
        frag,
        {
          x: fx * 0.86,
          y: fy * 0.86,
          rotation: fr * 0.82,
          opacity: 0.34,
          duration: 1.2,
          ease: 'sine.inOut',
          force3D: true,
        },
        0,
      );
    });

    // Phase 2 (1.2s -> 4.6s): Slow 3.4s magnetic convergence into unified Orange Avenue headline
    if (frags.length) {
      tl.to(
        frags,
        {
          x: 0,
          y: 0,
          rotation: 0,
          scaleX: 1,
          opacity: 1,
          filter: 'blur(0px)',
          duration: 2.85,
          stagger: { amount: 0.55, from: 'edges' },
          ease: 'power3.inOut',
          force3D: true,
        },
        1.2,
      );
    }

    if (wave) {
      tl.to(
        wave,
        {
          opacity: 1,
          scaleX: 1,
          y: 0,
          duration: 2.8,
          ease: 'power3.inOut',
          force3D: true,
        },
        1.4,
      );
    }

    if (brandWord) {
      tl.call(() => {
        brandWord.classList.add('is-joined');
      }, null, 4.45);
    }

    // Phase 3 (4.6s -> 6.1s): 1.5s hold & luminous mint-to-violet light sweep across Spendbook
    if (brandChars.length) {
      tl.to(
        brandChars,
        {
          backgroundPosition: '0% 50%',
          duration: 1.45,
          ease: 'power2.inOut',
        },
        4.6,
      );
    }

    if (shimmerSweep) {
      tl.to(shimmerSweep, { opacity: 0.85, duration: 0.45, ease: 'power2.out', force3D: true }, 4.6);
      tl.to(shimmerSweep, { xPercent: 180, duration: 1.4, ease: 'power2.inOut', force3D: true }, 4.6);
      tl.to(shimmerSweep, { opacity: 0, duration: 0.45, ease: 'power2.in', force3D: true }, 5.55);
    }

    // Phase 4 (6.1s -> 7.0s): Smooth curtain dissolve to reveal live Spendbook project
    if (stage) {
      tl.to(
        stage,
        {
          y: -22,
          opacity: 0,
          duration: 0.65,
          ease: 'power2.inOut',
          force3D: true,
        },
        6.1,
      );
    }

    tl.to(
      overlay,
      {
        opacity: 0,
        yPercent: -5,
        duration: 0.9,
        ease: 'power3.inOut',
        force3D: true,
      },
      6.1,
    );
  }

  /* ========================================================================
     AUTO-PLAYING GSAP CONTINUOUS HORIZONTAL TICKER-TAPE FLOW (ON PAGE LOAD)
     ======================================================================== */

  function initHorizontalMarquee() {
    const section = $('#spendbook-marquee');
    const track = $('#spendbook-marquee-track');
    if (!section || !track) return;

    if (reducedMotionQuery.matches) {
      section.classList.add('is-static-fallback');
      return;
    }

    const gsapLib = window.gsap;
    if (!gsapLib) {
      section.classList.add('is-css-fallback');
      return;
    }

    // Smooth entrance reveal immediately when the page opens
    gsapLib.fromTo(
      section,
      { opacity: 0, y: -10 },
      { opacity: 1, y: 0, duration: 0.7, ease: 'power3.out', force3D: true, clearProps: 'transform' },
    );

    // Endless, seamless 60fps horizontal ticker-tape loop
    const marqueeTween = gsapLib.to(track, {
      xPercent: -50,
      ease: 'none',
      repeat: -1,
      duration: 22,
      force3D: true,
    });

    const pauseMarquee = () => {
      gsapLib.to(marqueeTween, { timeScale: 0, duration: 0.35, ease: 'power2.out', overwrite: true });
    };

    const resumeMarquee = () => {
      if (!document.hidden) {
        gsapLib.to(marqueeTween, { timeScale: 1, duration: 0.45, ease: 'power2.inOut', overwrite: true });
      }
    };

    section.addEventListener('pointerenter', pauseMarquee, { passive: true });
    section.addEventListener('pointerleave', resumeMarquee, { passive: true });
    section.addEventListener('touchstart', pauseMarquee, { passive: true });
    section.addEventListener('touchend', resumeMarquee, { passive: true });
    section.addEventListener('touchcancel', resumeMarquee, { passive: true });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        if (typeof marqueeTween.pause === 'function') marqueeTween.pause();
      } else if (typeof marqueeTween.play === 'function') {
        marqueeTween.play();
      }
    });
  }

  /* === THEME TOGGLE BUTTON START === */
  /*
    From Uiverse.io by andrew-demchenk0 - https://uiverse.io/andrew-demchenk0/honest-stingray-90
    MIT License, Copyright (c) andrew-demchenk0 (A)
  */
  const THEME_STORAGE_KEY = 'spendbook_theme_v1';

  function isLightTheme() {
    return document.documentElement.getAttribute('data-theme') === 'light';
  }

  function applyTheme(nextTheme, persist = true) {
    const resolved = nextTheme === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', resolved);

    const metaTheme = $('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', resolved === 'light' ? '#ffffff' : '#000000');
    }

    const toggleInput = $('#theme-toggle-input');
    if (toggleInput) {
      toggleInput.checked = resolved === 'dark';
      toggleInput.setAttribute(
        'aria-label',
        resolved === 'dark' ? 'Switch to White Mode' : 'Switch to Black Mode',
      );
    }

    if (persist) {
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, resolved);
      } catch (_error) {
        // Ignore storage errors in private browsing modes
      }
    }

    updateBehavioralUI(false);
    paintComboFrame(comboState.u);
    drawWaveformAndStickman();
  }

  function initThemeToggle() {
    let initial = document.documentElement.getAttribute('data-theme');
    try {
      const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'light' || saved === 'dark') {
        initial = saved;
      }
    } catch (_error) {
      // Default to dark mode
    }
    applyTheme(initial === 'light' ? 'light' : 'dark', false);

    const toggleInput = $('#theme-toggle-input');
    if (toggleInput) {
      toggleInput.addEventListener('change', () => {
        const next = toggleInput.checked ? 'dark' : 'light';
        applyTheme(next, true);
        announce(next === 'light' ? 'Switched to White Mode.' : 'Switched to Black Mode.');
      });
    }
  }
  /* === THEME TOGGLE BUTTON END === */

  /* ========================================================================
     HERO HEADLINE 60FPS TEXT SCRAMBLE DECODE ANIMATION (1.2s)
     ======================================================================== */

  function initHeroScrambleHeadline() {
    const titleEl = $('#hero-title');
    const liveEl = $('#hero-scramble-live');
    if (!titleEl || !liveEl || typeof liveEl.appendChild !== 'function' || typeof liveEl.replaceChildren !== 'function') return;

    const GLYPHS = '₹0123456789#+*%';
    const DURATION_MS = 1200;
    const SEGMENTS = [
      { text: 'Precision control over', cls: 'hero-jakarta' },
      { text: 'every rupee', cls: 'hero-serif-accent' },
      { text: 'you spend.', cls: 'hero-jakarta' },
    ];

    const segEntries = [];
    const charNodes = [];
    liveEl.replaceChildren();

    SEGMENTS.forEach((seg, segIdx) => {
      if (segIdx > 0) {
        liveEl.appendChild(document.createTextNode(' '));
      }
      const segSpan = document.createElement('span');
      segSpan.className = seg.cls;
      segSpan.dataset.scrambleSeg = String(segIdx);
      segSpan.textContent = seg.text;

      const nodes = [];
      for (let i = 0; i < seg.text.length; i += 1) {
        const ch = seg.text[i];
        if (ch === ' ') {
          nodes.push(document.createTextNode(' '));
        } else {
          const chSpan = document.createElement('span');
          chSpan.className = 'scramble-char';
          chSpan.textContent = ch;
          nodes.push(chSpan);
          charNodes.push({ el: chSpan, target: ch });
        }
      }
      segEntries.push({ segSpan, text: seg.text, nodes });
      liveEl.appendChild(segSpan);
    });

    let rafId = null;
    let lastTriggerTs = 0;
    let mountedCharSpans = false;

    function mountCharSpans() {
      if (mountedCharSpans) return;
      mountedCharSpans = true;
      segEntries.forEach(({ segSpan, nodes }) => {
        segSpan.replaceChildren(...nodes);
      });
    }

    function lockFinalText() {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      for (let i = 0; i < charNodes.length; i += 1) {
        const item = charNodes[i];
        item.el.textContent = item.target;
        item.el.classList.remove('is-scrambling');
      }
      mountedCharSpans = false;
      segEntries.forEach(({ segSpan, text }) => {
        segSpan.textContent = text;
      });
    }

    function runScramble() {
      if (reducedMotionQuery.matches || typeof window.requestAnimationFrame !== 'function') {
        lockFinalText();
        return;
      }
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      mountCharSpans();

      const nowFn = () => (typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now());
      const startTs = nowFn();
      const total = charNodes.length;
      let frameCount = 0;

      function step() {
        const elapsed = nowFn() - startTs;
        const progress = clamp(elapsed / DURATION_MS, 0, 1);
        const lockedCount = Math.floor(progress * total);
        frameCount += 1;

        for (let i = 0; i < total; i += 1) {
          const item = charNodes[i];
          if (i < lockedCount || progress >= 1) {
            if (item.el.textContent !== item.target) {
              item.el.textContent = item.target;
            }
            item.el.classList.remove('is-scrambling');
          } else {
            item.el.classList.add('is-scrambling');
            if (frameCount % 2 === 1 || item.el.textContent === item.target) {
              const glyphIdx = (i * 7 + frameCount * 3 + Math.floor(Math.random() * GLYPHS.length)) % GLYPHS.length;
              item.el.textContent = GLYPHS[glyphIdx];
            }
          }
        }

        if (progress < 1) {
          rafId = window.requestAnimationFrame(step);
        } else {
          rafId = null;
          lockFinalText();
        }
      }

      rafId = window.requestAnimationFrame(step);
    }

    const triggerFromInteraction = (isPointerHover) => {
      const now = Date.now();
      if (now - lastTriggerTs < 260) return;
      if (isPointerHover && typeof window.matchMedia === 'function' && !window.matchMedia('(hover: hover)').matches) {
        return;
      }
      lastTriggerTs = now;
      runScramble();
    };

    titleEl.addEventListener('pointerenter', () => triggerFromInteraction(true), { passive: true });
    titleEl.addEventListener('click', () => triggerFromInteraction(false), { passive: true });

    // Trigger when hero appears: immediately after kinetic intro dismisses, or on initial view if no intro active
    const introOverlay = $('#kinetic-intro-overlay');
    const introActive = introOverlay && !introOverlay.hidden && !introOverlay.classList.contains('is-dismissed');
    if (introActive) {
      window.addEventListener('spendbook:intro-done', () => {
        setTimeout(runScramble, 60);
      }, { once: true });
    } else {
      setTimeout(runScramble, 120);
    }
  }

  /* ========================================================================
     BOOTSTRAP
     ======================================================================== */

  async function init() {
    setSyncBadge('CONNECTING', 'idle');
    await detectRuntimeMode();
    try {
      await loadDashboard();
    } catch (error) {
      setSyncBadge('OFFLINE', 'error');
      setWorkspaceError(error.message || 'Could not connect to backend.');
    }
  }

  initThemeToggle();
  initKineticIntroOverlay();
  initHeroScrambleHeadline();
  initAutoPlan();
  initScrollMotion();
  initHorizontalMarquee();
  initRevealObserver();
  initHypeInteractions();
  initComboChart();
  initBehavioralFrequency();
  init();
})();
