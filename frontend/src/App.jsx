import { useCallback, useEffect, useMemo, useState } from 'react';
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
  Transport: '#dfcdf5',
  Utilities: '#55e9ab',
  Shopping: '#ab66ff',
  Health: '#f48252',
  Other: '#8c8c8c',
};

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

function formatCompactCurrency(amount) {
  const numeric = Number(amount) || 0;
  const abs = Math.abs(numeric);
  if (abs >= 10000000) return `₹${(numeric / 10000000).toFixed(2)}Cr`;
  if (abs >= 1000000) return `₹${(numeric / 100000).toFixed(2)}L`;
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
  { x: -55, y: -44, stroke: 'rgba(153, 69, 255, 0.12)', width: 1.2 },
  { x: -45, y: -36, stroke: 'rgba(255, 255, 255, 0.08)', width: 1 },
  { x: -35, y: -28, stroke: 'rgba(255, 255, 255, 0.08)', width: 1 },
  { x: -25, y: -20, stroke: 'rgba(20, 241, 149, 0.10)', width: 1.1 },
  { x: -15, y: -12, stroke: 'rgba(255, 255, 255, 0.08)', width: 1 },
  { x: -5, y: -4, stroke: 'rgba(255, 255, 255, 0.09)', width: 1 },
  { x: 5, y: 4, stroke: 'rgba(153, 69, 255, 0.12)', width: 1.15 },
  { x: 15, y: 12, stroke: 'rgba(255, 255, 255, 0.08)', width: 1 },
  { x: 25, y: 20, stroke: 'rgba(255, 255, 255, 0.09)', width: 1 },
  { x: 35, y: 28, stroke: 'rgba(20, 241, 149, 0.12)', width: 1.15 },
  { x: 45, y: 36, stroke: 'rgba(255, 255, 255, 0.10)', width: 1 },
  { x: 55, y: 44, stroke: 'rgba(255, 255, 255, 0.12)', width: 1.2 },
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
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const showMessage = useCallback((text) => {
    setMessage(text);
    window.setTimeout(() => setMessage(''), 2800);
  }, []);

  const showError = useCallback((text) => {
    setErrorMessage(text);
    window.setTimeout(() => setErrorMessage(''), 4200);
  }, []);

  const loadDashboard = useCallback(
    async (overrides = {}) => {
      const targetMonth = overrides.month ?? activeMonth;
      const targetCat = overrides.category !== undefined ? overrides.category : activeCategory;
      const targetQuery = overrides.queryText !== undefined ? overrides.queryText : searchQuery;

      setLoading(true);
      setErrorMessage('');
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

  const chartLegendOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: 'bottom',
        labels: {
          color: '#ababba',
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
        grid: { color: 'rgba(236, 228, 253, 0.08)' },
        ticks: { color: '#8c8c8c', font: { family: '"IBM Plex Mono", monospace', size: 11 } },
      },
      y: {
        grid: { color: 'rgba(236, 228, 253, 0.08)' },
        ticks: { color: '#8c8c8c', font: { family: '"IBM Plex Mono", monospace', size: 11 } },
      },
    },
  };

  async function handleSaveBudget(event) {
    event.preventDefault();
    try {
      await api.saveBudget(activeMonth, Number(budgetAmount));
      setBudgetModalOpen(false);
      showMessage('Monthly budget saved.');
      await loadDashboard();
    } catch (error) {
      showError(error.message);
    }
  }

  async function handleSaveExpense(event) {
    event.preventDefault();
    const payload = {
      title: expenseForm.title.trim(),
      category: expenseForm.category.trim(),
      amount: Number(expenseForm.amount),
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
      setExpenseForm({ ...emptyExpenseForm, expense_date: todayDate() });
      setFormOpen(false);
      await loadDashboard();
    } catch (error) {
      showError(error.message);
    }
  }

  async function handleDeleteExpense(item) {
    if (!window.confirm(`Delete "${item.title}" (${formatter.format(item.amount)})?`)) return;
    try {
      await api.deleteExpense(item.id);
      showMessage('Expense deleted.');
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
    a.download = `stillbook-expenses-${activeMonth}.csv`;
    document.body.append(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showMessage(`Exported ${expenses.length} transactions to CSV.`);
  }

  return (
    <div id="top">
      {/* STICKY 56PX BLURRED NAVBAR */}
      <header className="navbar">
        <div className="nav-container">
          <a className="brand" href="#top">
            <BrandGlyph />
            <span className="brand-name">Stillbook</span>
            <span className="brand-tag">EXPENSE LEDGER</span>
          </a>

          <nav className="nav-links" aria-label="Main navigation">
            <a className="nav-link" href="#metrics">Metrics</a>
            <a className="nav-link" href="#terminal">Ledger</a>
            <a className="nav-link" href="#analytics">Analytics</a>
            <a className="nav-link" href="#tools">Tools</a>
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
            <button
              type="button"
              className="mobile-menu-btn"
              aria-label="Toggle menu"
              onClick={() => setMobileMenuOpen((v) => !v)}
            >
              ☰
            </button>
          </div>
        </div>

        {mobileMenuOpen ? (
          <div className="mobile-drawer">
            <div className="mobile-drawer-inner">
              <a className="mobile-link" href="#metrics" onClick={() => setMobileMenuOpen(false)}>Metrics</a>
              <a className="mobile-link" href="#terminal" onClick={() => setMobileMenuOpen(false)}>Ledger</a>
              <a className="mobile-link" href="#analytics" onClick={() => setMobileMenuOpen(false)}>Analytics</a>
              <a className="mobile-link" href="#tools" onClick={() => setMobileMenuOpen(false)}>Tools</a>
            </div>
          </div>
        ) : null}
      </header>

      <main>
        {/* HERO & LIQUID LIGHT STAGE */}
        <section className="hero-stage">
          <div className="liquid-stage" aria-hidden="true">
            <span className="streak streak-violet-1" />
            <span className="streak streak-violet-2" />
            <span className="streak streak-mint-1" />
            <span className="streak streak-mint-2" />
            <div className="liquid-scanlines" />
            <svg className="liquid-ribbon" viewBox="0 0 1440 780" preserveAspectRatio="xMidYMax slice" fill="none">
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
              <div className="hero-eyebrow">
                <span className="scan-dot" aria-hidden="true" />
                <span>STILLBOOK // CONNECTED API LEDGER</span>
              </div>

              <h1 className="display-title">
                <span className="w-med">Precision control</span>{' '}
                <span className="w-light">over every rupee you spend.</span>
              </h1>

              <p className="hero-support">
                Real-time expense telemetry, ruled ledger streaming, and server-verified budgets synced straight from your API.
              </p>

              <div className="hero-actions">
                <button type="button" className="btn-primary" onClick={handleOpenNewExpense}>
                  <span>Record expense</span>
                  <span className="btn-circle" aria-hidden="true">→</span>
                </button>
                <button type="button" className="btn-secondary" onClick={() => setBudgetModalOpen(true)}>
                  Set monthly budget
                </button>
              </div>
            </div>

            <aside className="insight-pill-card" aria-label="Live budget insight">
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
          <div className="speed-field" aria-hidden="true">
            <svg viewBox="0 0 1440 280" preserveAspectRatio="none" fill="none">
              <defs>
                <filter id="reactSpeedBlur" x="-10%" y="-40%" width="120%" height="180%">
                  <feGaussianBlur stdDeviation="14" />
                </filter>
              </defs>
              <ellipse cx="420" cy="190" rx="340" ry="18" fill="#14f195" fillOpacity="0.16" filter="url(#reactSpeedBlur)" />
              <ellipse cx="1040" cy="215" rx="360" ry="20" fill="#14f195" fillOpacity="0.18" filter="url(#reactSpeedBlur)" />
              <ellipse cx="760" cy="175" rx="280" ry="16" fill="#9945ff" fillOpacity="0.14" filter="url(#reactSpeedBlur)" />
            </svg>
          </div>

          <div className="container">
            <div className="section-head">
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
                <article className="proof-cell">
                  <div className="proof-cell-top">
                    <span className="proof-code">01 // BALANCE</span>
                  </div>
                  <div>
                    <p className="proof-value">{formatCompactCurrency(remaining)}</p>
                    <p className="proof-label">Total Balance</p>
                    <p className="proof-sub">
                      {budgetValue > 0 ? `Safe runway: ${formatter.format(safeDaily)}/day` : 'Set a monthly budget'}
                    </p>
                  </div>
                </article>

                <article className="proof-cell">
                  <div className="proof-cell-top">
                    <span className="proof-code">02 // OUTFLOW</span>
                  </div>
                  <div>
                    <p className="proof-value">{formatCompactCurrency(totalSpent)}</p>
                    <p className="proof-label">Monthly Spend</p>
                    <p className="proof-sub">{summary?.expense_count ?? 0} transactions logged</p>
                  </div>
                </article>

                <article className="proof-cell">
                  <div className="proof-cell-top">
                    <span className="proof-code">03 // RETENTION</span>
                    <span className="state-chip" data-state={budgetState}>
                      {budgetState === 'critical' ? 'OVER LIMIT' : budgetState === 'warning' ? 'ELEVATED' : 'HEALTHY'}
                    </span>
                  </div>
                  <div>
                    <p className="proof-value">{budgetValue > 0 ? `${savingsRate.toFixed(1)}%` : '—'}</p>
                    <p className="proof-label">Savings Rate</p>
                    <p className="proof-sub">Budget cap: {formatter.format(budgetValue)}</p>
                  </div>
                </article>

                <article className="proof-cell">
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
            <div className="section-head">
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
                        value={expenseForm.category}
                        onChange={(e) => setExpenseForm((prev) => ({ ...prev, category: e.target.value }))}
                        required
                      />
                    </div>
                    <div className="field field-span-2">
                      <label htmlFor="notes">NOTES (OPTIONAL)</label>
                      <input
                        id="notes"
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
                  <div className="rail-filters">
                    {railCategories.map((cat) => (
                      <button
                        key={cat}
                        type="button"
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
                  expenses.map((item, index) => (
                    <article className="expense-row" key={item.id}>
                      <span className="row-idx">{String(index + 1).padStart(2, '0')}</span>
                      <div className="row-main">
                        <span className="row-title">{item.title}</span>
                        <span className="row-meta">
                          {item.expense_date}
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
                          className="row-action-btn delete"
                          onClick={() => handleDeleteExpense(item)}
                        >
                          Del
                        </button>
                      </div>
                    </article>
                  ))
                )}
              </div>
            </div>
          </div>
        </section>

        {/* ANALYTICS CHARTS */}
        <section id="analytics" className="section-block">
          <div className="container">
            <div className="section-head">
              <h2 className="section-title">
                <span className="w-med">Capital allocation.</span>{' '}
                <span className="w-light">Category mix &amp; 6-month velocity.</span>
              </h2>
            </div>

            <div className="analytics-grid">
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
              <div className="tools-glow" aria-hidden="true">
                <span className="tools-orb tools-orb-violet" />
                <span className="tools-orb tools-orb-mint" />
                <div className="tools-wireframe" />
              </div>

              <div className="tools-header">
                <h2 className="section-title">
                  <span className="w-med">Precision tools.</span>{' '}
                  <span className="w-light">Built for daily financial clarity.</span>
                </h2>
                <p className="tools-support">
                  Adjust monthly caps, analyze category velocity, or export clean CSV ledgers straight from the browser.
                </p>
              </div>

              <div className="action-grid">
                <button type="button" className="action-tile" onClick={() => setBudgetModalOpen(true)}>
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

                <a className="action-tile" href="#analytics">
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

                <button type="button" className="action-tile" onClick={handleExportCsv}>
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
      </main>

      {/* MONUMENTAL CONTOUR FOOTER */}
      <footer className="site-footer">
        <div className="footer-container">
          <div className="footer-grid">
            <div className="footer-col">
              <a className="brand" href="#top">
                <BrandGlyph />
                <span className="brand-name">Stillbook</span>
              </a>
              <p className="footer-tagline">Luminous dark-mode expense ledger connected to your live API.</p>
            </div>
            <div className="footer-col">
              <h3 className="footer-label">WORKSPACE</h3>
              <a href="#metrics">Live Telemetry</a>
              <a href="#terminal">Ledger Terminal</a>
              <a href="#analytics">Analytics</a>
              <a href="#tools">Control Tools</a>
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
            <span>© 2026 Stillbook Expense Ledger</span>
            <span className="footer-mono-meta">LUMINOUS MARKET MACHINERY · REACT + VITE</span>
          </div>
        </div>

        <div className="contour-sculpture" aria-hidden="true">
          <div className="contour-fade" />
          <svg className="contour-svg" viewBox="0 0 1600 455" preserveAspectRatio="xMidYMin slice" fill="none">
            <g
              fontFamily="Inter, Helvetica, Arial, sans-serif"
              fontWeight="700"
              letterSpacing="0.02em"
              textAnchor="middle"
            >
              {CONTOUR_OFFSETS.map((layer, index) => (
                <g
                  key={index}
                  transform={`translate(${layer.x}, ${layer.y})`}
                  stroke={layer.stroke}
                  strokeWidth={layer.width}
                >
                  <text x="800" y="232" fontSize="258">EXPENSE</text>
                  <text x="800" y="446" fontSize="258">LEDGER</text>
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
