(() => {
  'use strict';

  const categories = ['Food & drink', 'Shopping', 'Transport', 'Home', 'Health', 'Other'];
  const colors = ['#b9a2d0', '#a8beb3', '#d2ad97', '#aaa8c4', '#b9b99a', '#8e8a91'];
  const icons = ['✳', '◇', '↗', '⌂', '✚', '·'];

  const state = {
    expenses: [],
    budget: 0,
    summary: null,
    categoryLabels: [],
    categoryValues: [],
    csrfToken: '',
    authEnabled: false,
    loading: false,
    ready: false,
  };

  const select = (selector) => document.querySelector(selector);
  const monthInput = select('#month');
  const expenseDialog = select('#expense-dialog');
  const budgetDialog = select('#budget-dialog');
  const workspaceError = select('#workspace-error');
  const syncStatus = select('#sync-status');
  let toastTimer;

  const todayDate = () => {
    const value = new Date();
    const year = value.getFullYear();
    const month = String(value.getMonth() + 1).padStart(2, '0');
    const day = String(value.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(Number(amount) || 0);
  };

  const announce = (message) => {
    const node = select('#announcement');
    node.textContent = message;
    node.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { node.hidden = true; }, 3500);
  };

  const setSyncStatus = (message, tone = 'idle') => {
    if (!syncStatus) {
      return;
    }
    syncStatus.textContent = message;
    syncStatus.dataset.tone = tone;
  };

  const setWorkspaceError = (message) => {
    select('#error-box').hidden = !message;
    workspaceError.textContent = message || '';
  };

  const showError = (error, form = null) => {
    const message = error.status === 401
      ? 'Your session has expired. Sign in again to continue.'
      : (error.message || 'Could not connect. Please try again.');
    if (form) {
      const target = form.querySelector('.form-error');
      target.textContent = message;
      target.hidden = false;
    } else {
      setWorkspaceError(message);
    }
    setSyncStatus('Not synced', 'error');
  };

  const setLoading = (loading) => {
    state.loading = loading;
    const controls = document.querySelectorAll('.workspace button, .workspace input, dialog button[type="submit"]');
    controls.forEach((element) => {
      element.disabled = loading || (!state.ready && element.id !== 'retry-sync' && element.id !== 'month');
    });
    if (loading) setSyncStatus('Syncing…', 'loading');
  };

  async function request(path, options = {}) {
    const headers = {
      'Content-Type': 'application/json',
      ...options.headers,
    };

    if (state.csrfToken && ['POST', 'PUT', 'DELETE', 'PATCH'].includes((options.method || 'GET').toUpperCase())) {
      headers['X-CSRF-Token'] = state.csrfToken;
    }

    let response;
    try {
      response = await fetch(path, { credentials: 'same-origin', ...options, headers });
    } catch (error) {
      throw new Error('Can’t reach Stillbook. Check your connection and try again.');
    }

    let payload = null;
    try {
      payload = await response.json();
    } catch (error) {
      payload = null;
    }

    if (!response.ok) {
      const message = payload?.error || (response.status === 404 ? 'The Stillbook backend is unavailable. Open the app through Flask.' : `Request failed with status ${response.status}`);
      const details = new Error(message);
      details.status = response.status;
      throw details;
    }

    return payload;
  }

  function renderOverview() {
    const summary = state.summary || {
      monthly_budget: state.budget,
      total_expenditure: 0,
      remaining_balance: state.budget,
      expense_count: 0,
      warning_state: 'healthy',
    };

    select('#budget-total').textContent = formatCurrency(summary.monthly_budget);
    select('#spent-total').textContent = formatCurrency(summary.total_expenditure);
    select('#remaining-total').textContent = formatCurrency(summary.remaining_balance);

    const expenseCount = Number(summary.expense_count || state.expenses.length || 0);
    select('#expense-count').textContent = `${expenseCount} ${expenseCount === 1 ? 'expense' : 'expenses'} recorded`;

    const remainingLabel = summary.monthly_budget > 0
      ? (summary.remaining_balance < 0 ? 'Over your monthly budget' : 'From your monthly budget')
      : 'Set a budget to get started';

    select('#remaining-label').textContent = remainingLabel;
    select('#donut-total').textContent = formatCurrency(summary.total_expenditure);
    const utilization = Number(summary.budget_utilization) || 0;
    const progress = select('.progress-track');
    const capped = Math.min(100, Math.max(0, utilization));
    progress.setAttribute('aria-valuenow', String(capped));
    progress.setAttribute('aria-valuetext', summary.monthly_budget > 0 ? `${utilization}% of budget used` : 'No budget set');
    select('#progress-fill').style.width = `${capped}%`;
    select('#progress-fill').classList.toggle('over-budget', utilization >= 100);
    select('#progress-percent').textContent = summary.monthly_budget > 0 ? `${utilization.toFixed(0)}%` : '—';
    select('#progress-description').textContent = summary.monthly_budget > 0
      ? `${formatCurrency(summary.total_expenditure)} of ${formatCurrency(summary.monthly_budget)} spent`
      : 'Set a monthly budget to see your progress.';
  }

  function renderExpenseList() {
    const list = select('#expense-list');
    list.replaceChildren();

    const query = select('#expense-search').value.trim().toLocaleLowerCase();
    const filtered = state.expenses.filter((item) => [item.title, item.category, item.notes].some((value) => String(value || '').toLocaleLowerCase().includes(query)));
    if (!filtered.length) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';

      const icon = document.createElement('span');
      icon.className = 'empty-icon';
      icon.textContent = '✳';

      const title = document.createElement('strong');
      title.textContent = query ? 'No matching transactions' : 'A fresh page awaits';

      const copy = document.createElement('span');
      copy.textContent = query ? 'Try another search.' : 'Add your first expense to see it here.';

      empty.append(icon, title, copy);
      list.append(empty);
      return;
    }

    filtered.forEach((item) => {
      const row = document.createElement('div');
      row.className = 'expense-row';

      const categoryIndex = categories.indexOf(item.category);
      const categoryIcon = document.createElement('span');
      categoryIcon.className = 'expense-category-icon';
      categoryIcon.textContent = icons[categoryIndex] || icons[icons.length - 1];

      const info = document.createElement('div');
      info.className = 'expense-info';
      const title = document.createElement('strong');
      title.textContent = item.title;
      const details = document.createElement('small');
      details.textContent = `${item.category} · ${item.expense_date}${item.notes ? ` · ${item.notes}` : ''}`;
      info.append(title, details);

      const value = document.createElement('span');
      value.className = 'expense-value';
      value.textContent = formatCurrency(item.amount);

      const actions = document.createElement('div');
      actions.className = 'row-actions';

      const edit = document.createElement('button');
      edit.type = 'button';
      edit.textContent = 'Edit';
      edit.setAttribute('aria-label', `Edit ${item.title}`);
      edit.addEventListener('click', () => openExpenseDialog(item));

      const remove = document.createElement('button');
      remove.type = 'button';
      remove.textContent = 'Delete';
      remove.setAttribute('aria-label', `Delete ${item.title}`);
      remove.addEventListener('click', async () => {
        if (!confirm(`Delete “${item.title}”?`)) {
          return;
        }

        try {
          setLoading(true);
          await request(`/api/expenses/${item.id}`, { method: 'DELETE' });
          announce('Expense deleted.');
          await loadDashboard();
        } catch (error) {
          showError(error);
        } finally {
          setLoading(false);
        }
      });

      actions.append(edit, remove);
      row.append(categoryIcon, info, value, actions);
      list.append(row);
    });
  }

  function renderCategoryChart() {
    const donut = select('#donut');
    const legend = select('#legend');
    legend.replaceChildren();

    const valuesByCategory = state.categoryValues.map((value) => Number(value) || 0);

    const total = valuesByCategory.reduce((sum, value) => sum + value, 0);

    if (total <= 0) {
      donut.style.background = '#343137';
      const hint = document.createElement('span');
      hint.textContent = 'Your categories will appear here';
      legend.append(hint);
      return;
    }

    let position = 0;
    const stops = valuesByCategory.map((amount, index) => {
      const start = position;
      position += (amount / total) * 100;
      return `${colors[index % colors.length]} ${start}% ${position}%`;
    });

    donut.style.background = `conic-gradient(${stops.join(',')})`;

    valuesByCategory.forEach((amount, index) => {
      if (!amount) {
        return;
      }

      const item = document.createElement('span');
      item.textContent = `${state.categoryLabels[index]} · ${formatCurrency(amount)}`;
      item.style.setProperty('--legend-color', colors[index % colors.length]);
      legend.append(item);
    });
  }

  function renderAll() {
    renderOverview();
    renderExpenseList();
    renderCategoryChart();
  }

  function openExpenseDialog(expense = null) {
    const form = select('#expense-form');
    form.reset();
    form.querySelector('.form-error').hidden = true;

    select('#expense-id').value = expense?.id || '';
    select('#expense-dialog-title').textContent = expense ? 'Edit expense' : 'Add an expense';
    select('#expense-title').value = expense?.title || '';
    select('#expense-amount').value = expense ? Number(expense.amount).toFixed(2) : '';
    select('#expense-date').value = expense?.expense_date || (monthInput.value === todayDate().slice(0, 7) ? todayDate() : `${monthInput.value}-01`);
    select('#expense-category').value = expense?.category || categories[0];
    select('#expense-notes').value = expense?.notes || '';

    expenseDialog.showModal();
    select('#expense-title').focus();
  }

  async function loadSession() {
    const data = await request('/api/session');
    state.csrfToken = String(data?.csrf_token || '');
    state.authEnabled = Boolean(data?.auth_enabled);
    document.querySelectorAll('.sign-out').forEach((button) => { button.hidden = !state.authEnabled; });
  }

  async function loadDashboard() {
    const month = monthInput.value;
    if (!month) {
      return;
    }

    setWorkspaceError('');

    state.ready = false;
    let summary, budget, expenses, category;
    try {
      [summary, budget, expenses, category] = await Promise.all([
        request(`/api/summary?month=${encodeURIComponent(month)}`),
        request(`/api/budget?month=${encodeURIComponent(month)}`),
        request(`/api/expenses?month=${encodeURIComponent(month)}`),
        request(`/api/charts/category?month=${encodeURIComponent(month)}`),
      ]);
    } catch (error) {
      state.expenses = [];
      ['#budget-total', '#spent-total', '#remaining-total', '#donut-total', '#progress-percent'].forEach((selector) => { select(selector).textContent = '—'; });
      select('#expense-count').textContent = 'Data unavailable';
      select('#remaining-label').textContent = 'Reconnect to view your balance';
      select('#progress-description').textContent = 'Reconnect to view your budget.';
      select('#progress-fill').style.width = '0%';
      select('.progress-track').setAttribute('aria-valuenow', '0');
      select('.progress-track').setAttribute('aria-valuetext', 'Data unavailable');
      select('#expense-list').replaceChildren();
      select('#legend').replaceChildren();
      select('#donut').style.background = '#343137';
      throw error;
    }

    state.summary = summary;
    state.budget = Number(budget.amount || 0);
    state.expenses = Array.isArray(expenses.items) ? expenses.items : [];
    state.categoryLabels = Array.isArray(category.labels) ? category.labels : [];
    state.categoryValues = Array.isArray(category.values) ? category.values : [];
    state.ready = true;

    renderAll();
    setSyncStatus('Up to date', 'ok');
  }

  document.querySelectorAll('.add-expense').forEach((button) => {
    button.addEventListener('click', () => openExpenseDialog());
  });

  document.querySelectorAll('.close-dialog').forEach((button) => {
    button.addEventListener('click', () => {
      const dialog = button.closest('dialog');
      if (dialog) {
        dialog.close();
      }
    });
  });

  document.querySelectorAll('dialog').forEach((dialog) => {
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) {
        dialog.close();
      }
    });
  });
  document.querySelectorAll('.mobile-nav a').forEach((link) => {
    link.addEventListener('click', () => { select('.mobile-nav').open = false; });
  });
  select('#expense-search').addEventListener('input', renderExpenseList);
  document.querySelectorAll('.sign-out').forEach((button) => {
    button.addEventListener('click', async () => {
      try {
        await request('/logout', { method: 'POST' });
        window.location.assign('/login');
      } catch (error) {
        showError(error);
      }
    });
  });

  monthInput.value = todayDate().slice(0, 7);
  monthInput.addEventListener('change', async () => {
    if (!monthInput.value) {
      monthInput.value = todayDate().slice(0, 7);
    }
    try {
      setLoading(true);
      await loadDashboard();
    } catch (error) {
      showError(error);
    } finally {
      setLoading(false);
    }
  });

  select('#budget-open').addEventListener('click', () => {
    select('#budget-form .form-error').hidden = true;
    select('#budget-input').value = Number(state.budget || 0).toFixed(2);
    budgetDialog.showModal();
    select('#budget-input').focus();
  });

  select('#budget-form').addEventListener('submit', async (event) => {
    event.preventDefault();

    try {
      setLoading(true);
      await request('/api/budget', {
        method: 'POST',
        body: JSON.stringify({
          month: monthInput.value,
          amount: select('#budget-input').value,
        }),
      });

      budgetDialog.close();
      announce('Budget saved.');
      await loadDashboard();
    } catch (error) {
      showError(error, budgetDialog.open ? select('#budget-form') : null);
    } finally {
      setLoading(false);
    }
  });

  select('#expense-form').addEventListener('submit', async (event) => {
    event.preventDefault();

    const id = select('#expense-id').value;
    const payload = {
      title: select('#expense-title').value.trim(),
      category: select('#expense-category').value,
      amount: select('#expense-amount').value,
      expense_date: select('#expense-date').value,
      notes: select('#expense-notes').value.trim(),
    };

    try {
      setLoading(true);
      await request(id ? `/api/expenses/${id}` : '/api/expenses', {
        method: id ? 'PUT' : 'POST',
        body: JSON.stringify(payload),
      });

      expenseDialog.close();
      monthInput.value = payload.expense_date.slice(0, 7);
      announce(id ? 'Expense updated.' : 'Expense added.');
      await loadDashboard();
    } catch (error) {
      showError(error, expenseDialog.open ? select('#expense-form') : null);
    } finally {
      setLoading(false);
    }
  });

  async function connect() {
    try {
      setLoading(true);
      await loadSession();
      await loadDashboard();
    } catch (error) {
      showError(error);
    } finally {
      setLoading(false);
    }
  }
  select('#retry-sync').addEventListener('click', connect);
  connect();
})();
