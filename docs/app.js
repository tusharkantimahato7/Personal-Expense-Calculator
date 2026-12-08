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
  };

  const select = (selector) => document.querySelector(selector);
  const monthInput = select('#month');
  const expenseDialog = select('#expense-dialog');
  const budgetDialog = select('#budget-dialog');
  const workspaceError = select('#workspace-error');
  const syncStatus = select('#sync-status');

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
    if (node) {
      node.textContent = message;
    }
  };

  const setSyncStatus = (message, tone = 'idle') => {
    if (!syncStatus) {
      return;
    }
    syncStatus.textContent = message;
    syncStatus.dataset.tone = tone;
  };

  const setWorkspaceError = (message) => {
    if (!workspaceError) {
      return;
    }
    if (!message) {
      workspaceError.hidden = true;
      workspaceError.textContent = '';
      return;
    }
    workspaceError.hidden = false;
    workspaceError.textContent = message;
  };

  const setLoading = (loading) => {
    state.loading = loading;
    const controls = document.querySelectorAll('button, input, select');
    controls.forEach((element) => {
      if (element.id === 'month' || element.classList.contains('close-dialog')) {
        return;
      }
      if (loading) {
        element.setAttribute('aria-busy', 'true');
      } else {
        element.removeAttribute('aria-busy');
      }
    });
    setSyncStatus(loading ? 'Syncing…' : 'Synced', loading ? 'loading' : 'ok');
  };

  const getApiBaseUrl = () => {
    if (window.location.protocol === 'http:' || window.location.protocol === 'https:') {
      return '';
    }
    return 'http://127.0.0.1:5000';
  };

  async function request(path, options = {}) {
    const headers = {
      'Content-Type': 'application/json',
      ...options.headers,
    };

    if (state.csrfToken && ['POST', 'PUT', 'DELETE', 'PATCH'].includes((options.method || 'GET').toUpperCase())) {
      headers['X-CSRF-Token'] = state.csrfToken;
    }

    const response = await fetch(`${getApiBaseUrl()}${path}`, {
      credentials: 'same-origin',
      ...options,
      headers,
    });

    let payload = null;
    try {
      payload = await response.json();
    } catch (error) {
      payload = null;
    }

    if (!response.ok) {
      const message = payload?.error || `Request failed with status ${response.status}`;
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
  }

  function renderExpenseList() {
    const list = select('#expense-list');
    list.replaceChildren();

    if (!state.expenses.length) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';

      const icon = document.createElement('span');
      icon.className = 'empty-icon';
      icon.textContent = '✳';

      const title = document.createElement('strong');
      title.textContent = 'A fresh page awaits';

      const copy = document.createElement('span');
      copy.textContent = 'Add your first expense to see it here.';

      empty.append(icon, title, copy);
      list.append(empty);
      return;
    }

    state.expenses.forEach((item) => {
      const row = document.createElement('div');
      row.className = 'expense-row';

      const categoryIndex = Math.max(0, categories.indexOf(item.category));
      const categoryIcon = document.createElement('span');
      categoryIcon.className = 'expense-category-icon';
      categoryIcon.textContent = icons[categoryIndex] || icons[icons.length - 1];

      const info = document.createElement('div');
      info.className = 'expense-info';
      const title = document.createElement('strong');
      title.textContent = item.title;
      const details = document.createElement('small');
      details.textContent = `${item.category} · ${item.expense_date}`;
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
          setWorkspaceError(error.message);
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

    const valuesByCategory = categories.map((name) => {
      const index = state.categoryLabels.findIndex((value) => value === name);
      return index >= 0 ? Number(state.categoryValues[index] || 0) : 0;
    });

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
      return `${colors[index]} ${start}% ${position}%`;
    });

    donut.style.background = `conic-gradient(${stops.join(',')})`;

    valuesByCategory.forEach((amount, index) => {
      if (!amount) {
        return;
      }

      const item = document.createElement('span');
      item.textContent = categories[index];
      item.style.setProperty('--legend-color', colors[index]);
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

    select('#expense-id').value = expense?.id || '';
    select('#expense-dialog-title').textContent = expense ? 'Edit expense' : 'Add an expense';
    select('#expense-title').value = expense?.title || '';
    select('#expense-amount').value = expense ? Number(expense.amount).toFixed(2) : '';
    select('#expense-date').value = expense?.expense_date || todayDate();
    select('#expense-category').value = expense?.category || categories[0];

    expenseDialog.showModal();
    select('#expense-title').focus();
  }

  async function loadSession() {
    try {
      const data = await request('/api/session');
      state.csrfToken = String(data?.csrf_token || '');
      state.authEnabled = Boolean(data?.auth_enabled);
    } catch (error) {
      state.csrfToken = '';
      state.authEnabled = false;
      if (window.location.protocol === 'file:') {
        setWorkspaceError('Stillbook is running as a static file. Start Flask and open the Stillbook Flask route to connect the backend.');
      }
    }
  }

  async function loadDashboard() {
    const month = monthInput.value;
    if (!month) {
      return;
    }

    setWorkspaceError('');

    const [summary, budget, expenses, category] = await Promise.all([
      request(`/api/summary?month=${encodeURIComponent(month)}`),
      request(`/api/budget?month=${encodeURIComponent(month)}`),
      request(`/api/expenses?month=${encodeURIComponent(month)}`),
      request(`/api/charts/category?month=${encodeURIComponent(month)}`),
    ]);

    state.summary = summary;
    state.budget = Number(budget.amount || 0);
    state.expenses = Array.isArray(expenses.items) ? expenses.items : [];
    state.categoryLabels = Array.isArray(category.labels) ? category.labels : [];
    state.categoryValues = Array.isArray(category.values) ? category.values : [];

    renderAll();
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

  monthInput.value = todayDate().slice(0, 7);
  monthInput.addEventListener('change', async () => {
    if (!monthInput.value) {
      monthInput.value = todayDate().slice(0, 7);
    }
    try {
      setLoading(true);
      await loadDashboard();
    } catch (error) {
      setWorkspaceError(error.message);
    } finally {
      setLoading(false);
    }
  });

  select('#budget-open').addEventListener('click', () => {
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
          amount: Number(select('#budget-input').value),
        }),
      });

      budgetDialog.close();
      announce('Budget saved.');
      await loadDashboard();
    } catch (error) {
      setWorkspaceError(error.message);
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
      amount: Number(select('#expense-amount').value),
      expense_date: select('#expense-date').value,
      notes: '',
    };

    try {
      setLoading(true);
      await request(id ? `/api/expenses/${id}` : '/api/expenses', {
        method: id ? 'PUT' : 'POST',
        body: JSON.stringify(payload),
      });

      expenseDialog.close();
      announce(id ? 'Expense updated.' : 'Expense added.');
      await loadDashboard();
    } catch (error) {
      setWorkspaceError(error.message);
    } finally {
      setLoading(false);
    }
  });

  (async () => {
    try {
      setLoading(true);
      await loadSession();
      await loadDashboard();
      setSyncStatus('Synced with Flask API', 'ok');
    } catch (error) {
      if (error.status === 401) {
        setWorkspaceError('Authentication is required. Please log in at /login and reopen /stillbook.');
      } else {
        setWorkspaceError(error.message);
      }
      setSyncStatus('Sync failed', 'error');
    } finally {
      setLoading(false);
    }
  })();
})();
