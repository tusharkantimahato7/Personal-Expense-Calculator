import { useMemo, useState, useEffect } from 'react';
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

const formatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
});

const emptyExpenseForm = {
  id: '',
  title: '',
  category: '',
  amount: '',
  expense_date: new Date().toISOString().slice(0, 10),
  notes: '',
};

function todayMonth() {
  return new Date().toISOString().slice(0, 7);
}

function App() {
  const [activeMonth, setActiveMonth] = useState(todayMonth());
  const [summary, setSummary] = useState(null);
  const [expenses, setExpenses] = useState([]);
  const [budgetAmount, setBudgetAmount] = useState('0');
  const [expenseForm, setExpenseForm] = useState(emptyExpenseForm);
  const [filters, setFilters] = useState({ category: '', queryText: '' });
  const [categoryChart, setCategoryChart] = useState({ labels: [], values: [] });
  const [historyChart, setHistoryChart] = useState({ labels: [], totals: [], budgets: [] });
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [mobileSidebar, setMobileSidebar] = useState(false);

  const budgetState = useMemo(() => {
    if (!summary) {
      return 'healthy';
    }
    return summary.warning_state;
  }, [summary]);

  const progressWidth = Math.max(0, Math.min(100, summary?.budget_utilization ?? 0));

  const categoryChartData = {
    labels: categoryChart.labels,
    datasets: [
      {
        data: categoryChart.values,
        borderWidth: 0,
        backgroundColor: ['#2f4ba8', '#4064d0', '#6e84d9', '#1f8a5b', '#c17a00', '#be2f2f'],
      },
    ],
  };

  const historyChartData = {
    labels: historyChart.labels,
    datasets: [
      {
        label: 'Monthly Spending',
        data: historyChart.totals,
        borderColor: '#2f4ba8',
        backgroundColor: 'rgba(47, 75, 168, 0.14)',
        fill: true,
        tension: 0.28,
      },
      {
        label: 'Monthly Budget',
        data: historyChart.budgets,
        borderColor: '#1f8a5b',
        borderDash: [4, 4],
        fill: false,
        tension: 0.2,
      },
    ],
  };

  function showMessage(text) {
    setMessage(text);
    setTimeout(() => setMessage(''), 2400);
  }

  function showError(text) {
    setErrorMessage(text);
    setTimeout(() => setErrorMessage(''), 3000);
  }

  async function loadDashboard() {
    setLoading(true);
    setErrorMessage('');
    try {
      const [summaryData, budgetData, expensesData, categoryData, historyData] = await Promise.all([
        api.getSummary(activeMonth),
        api.getBudget(activeMonth),
        api.getExpenses({
          month: activeMonth,
          category: filters.category,
          queryText: filters.queryText,
        }),
        api.getCategoryChart(activeMonth),
        api.getHistoryChart(6),
      ]);

      setSummary(summaryData);
      setBudgetAmount(String(budgetData.amount));
      setExpenses(expensesData.items);
      setCategoryChart(categoryData);
      setHistoryChart(historyData);
    } catch (error) {
      showError(error.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDashboard();
  }, [activeMonth]);

  async function handleSaveBudget(event) {
    event.preventDefault();
    try {
      await api.saveBudget(activeMonth, Number(budgetAmount));
      showMessage('Budget saved');
      await loadDashboard();
    } catch (error) {
      showError(error.message);
    }
  }

  async function handleSaveExpense(event) {
    event.preventDefault();
    const payload = {
      title: expenseForm.title,
      category: expenseForm.category,
      amount: Number(expenseForm.amount),
      expense_date: expenseForm.expense_date,
      notes: expenseForm.notes,
    };

    try {
      if (expenseForm.id) {
        await api.updateExpense(expenseForm.id, payload);
        showMessage('Expense updated');
      } else {
        await api.createExpense(payload);
        showMessage('Expense added');
      }
      setExpenseForm({ ...emptyExpenseForm, expense_date: new Date().toISOString().slice(0, 10) });
      await loadDashboard();
    } catch (error) {
      showError(error.message);
    }
  }

  async function handleDeleteExpense(id) {
    try {
      await api.deleteExpense(id);
      showMessage('Expense deleted');
      await loadDashboard();
    } catch (error) {
      showError(error.message);
    }
  }

  function handleEditExpense(expense) {
    setExpenseForm({
      id: expense.id,
      title: expense.title,
      category: expense.category,
      amount: String(expense.amount),
      expense_date: expense.expense_date,
      notes: expense.notes,
    });
    setMobileSidebar(false);
  }

  async function handleApplyFilters() {
    await loadDashboard();
  }

  async function handleClearFilters() {
    setFilters({ category: '', queryText: '' });
    setTimeout(() => {
      loadDashboard();
    }, 0);
  }

  return (
    <div className={`app-shell ${mobileSidebar ? 'sidebar-open' : ''}`}>
      <aside className="sidebar">
        <button type="button" className="sidebar-close" onClick={() => setMobileSidebar(false)}>
          ✕
        </button>
        <div className="brand-block">
          <div className="brand-mark">₹</div>
          <div>
            <p className="brand-kicker">Personal Finance</p>
            <h1 className="brand-title">Expense Dashboard</h1>
          </div>
        </div>
        <nav className="sidebar-nav">
          <a href="#overview">Overview</a>
          <a href="#budget">Budget & Expense</a>
          <a href="#expenses">View & Filter</a>
          <a href="#analytics">Analytics</a>
        </nav>
      </aside>

      <div className="main-panel">
        <header className="topbar">
          <button type="button" className="menu-toggle" onClick={() => setMobileSidebar((value) => !value)}>
            ☰
          </button>
          <div className="topbar-controls">
            <label htmlFor="activeMonth">Active Month</label>
            <input id="activeMonth" type="month" value={activeMonth} onChange={(event) => setActiveMonth(event.target.value)} />
            <button type="button" className="btn btn-secondary" onClick={loadDashboard}>
              Refresh
            </button>
          </div>
          <p className="api-endpoint">API: {API_BASE_URL}</p>
        </header>

        <main className="content-layout">
          {errorMessage ? <div className="banner error">{errorMessage}</div> : null}
          {message ? <div className="banner success">{message}</div> : null}

          <section id="overview" className="section-panel">
            <div className="section-header">
              <h2>Monthly Summary</h2>
              <p>Every metric below is calculated on the server.</p>
            </div>

            <div className="cards-grid">
              <article className="metric-card"><h3>Monthly Budget</h3><p>{formatter.format(summary?.monthly_budget ?? 0)}</p></article>
              <article className="metric-card"><h3>Total Expenditure</h3><p>{formatter.format(summary?.total_expenditure ?? 0)}</p></article>
              <article className="metric-card"><h3>Remaining Balance</h3><p>{formatter.format(summary?.remaining_balance ?? 0)}</p></article>
              <article className="metric-card"><h3>Budget Utilization</h3><p>{(summary?.budget_utilization ?? 0).toFixed(2)}%</p></article>
              <article className="metric-card"><h3>Highest Expense</h3><p>{formatter.format(summary?.highest_expense ?? 0)}</p></article>
              <article className="metric-card"><h3>Average Expense</h3><p>{formatter.format(summary?.average_expense ?? 0)}</p></article>
            </div>

            <div className="progress-card">
              <div className="progress-head">
                <h3>Budget Progress</h3>
                <span className={`state-badge state-${budgetState}`}>{budgetState}</span>
              </div>
              <div className="progress-track">
                <div className={`progress-fill state-${budgetState}`} style={{ width: `${progressWidth}%` }} />
              </div>
              <p className="progress-meta">{summary?.expense_count ?? 0} expense(s) recorded this month.</p>
            </div>
          </section>

          <section id="budget" className="section-panel split-grid">
            <div>
              <div className="section-header">
                <h2>Monthly Budget</h2>
                <p>Set budget month-wise for accurate utilization tracking.</p>
              </div>
              <form className="form-card" onSubmit={handleSaveBudget}>
                <label htmlFor="budgetAmount">Budget Amount</label>
                <input
                  id="budgetAmount"
                  type="number"
                  min="0"
                  step="0.01"
                  value={budgetAmount}
                  onChange={(event) => setBudgetAmount(event.target.value)}
                  required
                />
                <button className="btn btn-primary" type="submit">Save Budget</button>
              </form>
            </div>

            <div>
              <div className="section-header">
                <h2>Add / Edit Expense</h2>
                <p>Create, update, and maintain your expense records.</p>
              </div>
              <form className="form-card" onSubmit={handleSaveExpense}>
                <label htmlFor="title">Title</label>
                <input id="title" value={expenseForm.title} onChange={(event) => setExpenseForm((prev) => ({ ...prev, title: event.target.value }))} required />

                <label htmlFor="category">Category</label>
                <input id="category" value={expenseForm.category} onChange={(event) => setExpenseForm((prev) => ({ ...prev, category: event.target.value }))} required />

                <label htmlFor="amount">Amount</label>
                <input id="amount" type="number" min="0.01" step="0.01" value={expenseForm.amount} onChange={(event) => setExpenseForm((prev) => ({ ...prev, amount: event.target.value }))} required />

                <label htmlFor="expenseDate">Date</label>
                <input id="expenseDate" type="date" value={expenseForm.expense_date} onChange={(event) => setExpenseForm((prev) => ({ ...prev, expense_date: event.target.value }))} required />

                <label htmlFor="notes">Notes</label>
                <textarea id="notes" rows="3" value={expenseForm.notes} onChange={(event) => setExpenseForm((prev) => ({ ...prev, notes: event.target.value }))} />

                <div className="form-actions">
                  <button className="btn btn-primary" type="submit">
                    {expenseForm.id ? 'Update Expense' : 'Save Expense'}
                  </button>
                  <button
                    className="btn btn-secondary"
                    type="button"
                    onClick={() => setExpenseForm({ ...emptyExpenseForm, expense_date: new Date().toISOString().slice(0, 10) })}
                  >
                    Reset
                  </button>
                </div>
              </form>
            </div>
          </section>

          <section id="expenses" className="section-panel">
            <div className="section-header">
              <h2>View & Filter Expenses</h2>
              <p>Filter by category and search by title/notes.</p>
            </div>
            <div className="filters-row">
              <input
                placeholder="Filter category"
                value={filters.category}
                onChange={(event) => setFilters((prev) => ({ ...prev, category: event.target.value }))}
              />
              <input
                placeholder="Search title or notes"
                value={filters.queryText}
                onChange={(event) => setFilters((prev) => ({ ...prev, queryText: event.target.value }))}
              />
              <button type="button" className="btn btn-secondary" onClick={handleApplyFilters}>Apply</button>
              <button type="button" className="btn btn-secondary" onClick={handleClearFilters}>Clear</button>
            </div>

            <div className="table-card">
              <table>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Title</th>
                    <th>Category</th>
                    <th>Amount</th>
                    <th>Notes</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {expenses.length === 0 ? (
                    <tr>
                      <td colSpan="6" className="muted-cell">No expenses found.</td>
                    </tr>
                  ) : (
                    expenses.map((item) => (
                      <tr key={item.id}>
                        <td>{item.expense_date}</td>
                        <td>{item.title}</td>
                        <td>{item.category}</td>
                        <td>{formatter.format(item.amount)}</td>
                        <td>{item.notes || '-'}</td>
                        <td>
                          <div className="table-actions">
                            <button type="button" onClick={() => handleEditExpense(item)}>Edit</button>
                            <button type="button" className="danger" onClick={() => handleDeleteExpense(item.id)}>Delete</button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section id="analytics" className="section-panel">
            <div className="section-header">
              <h2>Analytics</h2>
              <p>Category-wise and month-wise analysis from server responses.</p>
            </div>
            <div className="charts-grid">
              <article className="chart-card">
                <h3>Category-wise Expense Chart</h3>
                <Doughnut data={categoryChartData} />
              </article>
              <article className="chart-card">
                <h3>Monthly Expense History</h3>
                <Line data={historyChartData} options={{ responsive: true, maintainAspectRatio: false }} />
              </article>
            </div>
          </section>

          <footer className="footer-note">
            {loading ? 'Refreshing dashboard data…' : 'Dashboard synced with backend APIs.'}
          </footer>
        </main>
      </div>
    </div>
  );
}

export default App;
