const currencyFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
});

const monthInput = document.getElementById("activeMonth");
const budgetForm = document.getElementById("budgetForm");
const expenseForm = document.getElementById("expenseForm");
const expenseIdInput = document.getElementById("expenseId");
const expenseSubmitBtn = document.getElementById("expenseSubmitBtn");
const expenseResetBtn = document.getElementById("expenseResetBtn");
const tableBody = document.getElementById("expenseTableBody");

const filterCategoryInput = document.getElementById("filterCategory");
const filterQueryInput = document.getElementById("filterQuery");

const summaryBudget = document.getElementById("summaryBudget");
const summarySpent = document.getElementById("summarySpent");
const summaryRemaining = document.getElementById("summaryRemaining");
const summaryUtilization = document.getElementById("summaryUtilization");
const summaryHighest = document.getElementById("summaryHighest");
const summaryAverage = document.getElementById("summaryAverage");
const budgetProgress = document.getElementById("budgetProgress");
const progressMeta = document.getElementById("progressMeta");
const warningBadge = document.getElementById("warningBadge");
const budgetAmountInput = document.getElementById("budgetAmount");
const toast = document.getElementById("toast");

const appShell = document.getElementById("appShell");
const menuToggle = document.getElementById("menuToggle");
const sidebarClose = document.getElementById("sidebarClose");

let categoryChartInstance;
let historyChartInstance;
let expensesById = new Map();

function currentMonth() {
  return new Date().toISOString().slice(0, 7);
}

function currentDate() {
  return new Date().toISOString().slice(0, 10);
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");
  window.setTimeout(() => toast.classList.remove("show"), 2200);
}

function getCsrfToken() {
  const meta = document.querySelector('meta[name="csrf-token"]');
  return meta ? meta.getAttribute("content") || "" : "";
}

async function apiRequest(path, options = {}) {
  const method = (options.method || "GET").toUpperCase();
  const csrfToken = getCsrfToken();
  const csrfHeaders =
    csrfToken && ["POST", "PUT", "DELETE", "PATCH"].includes(method)
      ? { "X-CSRF-Token": csrfToken }
      : {};

  const response = await fetch(path, {
    credentials: "same-origin",
    headers: {
      "Content-Type": "application/json",
      ...csrfHeaders,
      ...(options.headers || {}),
    },
    ...options,
  });

  if (response.status === 401) {
    window.location.assign("/login");
    throw new Error("Authentication required");
  }

  let payload = {};
  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    payload = await response.json();
  }

  if (!response.ok) {
    throw new Error(payload.error || "Request failed");
  }
  return payload;
}

function resetExpenseForm() {
  expenseIdInput.value = "";
  expenseForm.reset();
  document.getElementById("expenseDate").value = currentDate();
  expenseSubmitBtn.textContent = "Save Expense";
}

function applyWarningState(state) {
  warningBadge.classList.remove("state-healthy", "state-warning", "state-critical");

  if (state === "critical") {
    warningBadge.classList.add("state-critical");
    warningBadge.textContent = "Critical";
    budgetProgress.style.background = "var(--critical)";
  } else if (state === "warning") {
    warningBadge.classList.add("state-warning");
    warningBadge.textContent = "Warning";
    budgetProgress.style.background = "var(--warning)";
  } else {
    warningBadge.classList.add("state-healthy");
    warningBadge.textContent = "Healthy";
    budgetProgress.style.background = "var(--success)";
  }
}

async function loadSummary() {
  const month = monthInput.value;
  const data = await apiRequest(`/api/summary?month=${encodeURIComponent(month)}`);

  summaryBudget.textContent = currencyFormatter.format(data.monthly_budget);
  summarySpent.textContent = currencyFormatter.format(data.total_expenditure);
  summaryRemaining.textContent = currencyFormatter.format(data.remaining_balance);
  summaryUtilization.textContent = `${data.budget_utilization.toFixed(2)}%`;
  summaryHighest.textContent = currencyFormatter.format(data.highest_expense);
  summaryAverage.textContent = currencyFormatter.format(data.average_expense);

  const progressValue = Math.max(0, Math.min(100, data.budget_utilization));
  budgetProgress.style.width = `${progressValue}%`;
  progressMeta.textContent = `${data.expense_count} expense(s) recorded this month.`;
  applyWarningState(data.warning_state);
}

async function loadBudget() {
  const month = monthInput.value;
  const data = await apiRequest(`/api/budget?month=${encodeURIComponent(month)}`);
  budgetAmountInput.value = data.amount;
}

function createEmptyRow() {
  const tr = document.createElement("tr");
  const td = document.createElement("td");
  td.colSpan = 6;
  td.className = "muted-cell";
  td.textContent = "No expenses found.";
  tr.appendChild(td);
  return tr;
}

function createExpenseRow(item) {
  const tr = document.createElement("tr");

  const dateTd = document.createElement("td");
  dateTd.textContent = String(item.expense_date ?? "");

  const titleTd = document.createElement("td");
  titleTd.textContent = String(item.title ?? "");

  const categoryTd = document.createElement("td");
  categoryTd.textContent = String(item.category ?? "");

  const amountTd = document.createElement("td");
  amountTd.textContent = currencyFormatter.format(item.amount);

  const notesTd = document.createElement("td");
  notesTd.textContent = item.notes ? String(item.notes) : "-";

  const actionsTd = document.createElement("td");
  const actionsWrap = document.createElement("div");
  actionsWrap.className = "table-actions";

  const editBtn = document.createElement("button");
  editBtn.type = "button";
  editBtn.dataset.action = "edit";
  editBtn.dataset.id = String(item.id);
  editBtn.textContent = "Edit";

  const deleteBtn = document.createElement("button");
  deleteBtn.type = "button";
  deleteBtn.className = "danger";
  deleteBtn.dataset.action = "delete";
  deleteBtn.dataset.id = String(item.id);
  deleteBtn.textContent = "Delete";

  actionsWrap.append(editBtn, deleteBtn);
  actionsTd.appendChild(actionsWrap);
  tr.append(dateTd, titleTd, categoryTd, amountTd, notesTd, actionsTd);
  return tr;
}

async function loadExpenses() {
  const month = monthInput.value;
  const category = filterCategoryInput.value.trim();
  const query = filterQueryInput.value.trim();

  const params = new URLSearchParams({ month });
  if (category) {
    params.set("category", category);
  }
  if (query) {
    params.set("q", query);
  }

  const data = await apiRequest(`/api/expenses?${params.toString()}`);
  expensesById = new Map(data.items.map((item) => [String(item.id), item]));

  if (data.items.length === 0) {
    tableBody.replaceChildren(createEmptyRow());
    return;
  }

  const rows = data.items.map((item) => createExpenseRow(item));
  tableBody.replaceChildren(...rows);
}

function loadCategoryChart(data) {
  const ctx = document.getElementById("categoryChart");
  if (categoryChartInstance) {
    categoryChartInstance.destroy();
  }

  categoryChartInstance = new Chart(ctx, {
    type: "doughnut",
    data: {
      labels: data.labels,
      datasets: [
        {
          data: data.values,
          backgroundColor: ["#2f4ba8", "#4064d0", "#6e84d9", "#95a8ea", "#1f8a5b", "#c17a00"],
          borderWidth: 0,
        },
      ],
    },
    options: {
      plugins: {
        legend: {
          position: "bottom",
        },
      },
    },
  });
}

function loadHistoryChart(data) {
  const ctx = document.getElementById("historyChart");
  if (historyChartInstance) {
    historyChartInstance.destroy();
  }

  historyChartInstance = new Chart(ctx, {
    type: "line",
    data: {
      labels: data.labels,
      datasets: [
        {
          label: "Monthly Spending",
          data: data.totals,
          borderColor: "#2f4ba8",
          backgroundColor: "rgba(47, 75, 168, 0.15)",
          tension: 0.25,
          fill: true,
        },
        {
          label: "Monthly Budget",
          data: data.budgets,
          borderColor: "#1f8a5b",
          borderDash: [4, 4],
          pointRadius: 2,
          tension: 0.15,
          fill: false,
        },
      ],
    },
    options: {
      scales: {
        y: {
          beginAtZero: true,
        },
      },
    },
  });
}

async function refreshCharts() {
  const month = monthInput.value;
  const categoryData = await apiRequest(`/api/charts/category?month=${encodeURIComponent(month)}`);
  loadCategoryChart(categoryData);

  const historyData = await apiRequest("/api/charts/monthly-history?months=6");
  loadHistoryChart(historyData);
}

async function refreshAll() {
  await Promise.all([loadSummary(), loadBudget(), loadExpenses(), refreshCharts()]);
}

budgetForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const payload = {
    month: monthInput.value,
    amount: budgetAmountInput.value,
  };

  try {
    await apiRequest("/api/budget", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    await refreshAll();
    showToast("Budget saved");
  } catch (error) {
    showToast(error.message);
  }
});

expenseForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const payload = {
    title: document.getElementById("expenseTitle").value,
    category: document.getElementById("expenseCategory").value,
    amount: document.getElementById("expenseAmount").value,
    expense_date: document.getElementById("expenseDate").value,
    notes: document.getElementById("expenseNotes").value,
  };

  const expenseId = expenseIdInput.value;
  const method = expenseId ? "PUT" : "POST";
  const endpoint = expenseId ? `/api/expenses/${expenseId}` : "/api/expenses";

  try {
    await apiRequest(endpoint, {
      method,
      body: JSON.stringify(payload),
    });
    resetExpenseForm();
    await refreshAll();
    showToast(expenseId ? "Expense updated" : "Expense added");
  } catch (error) {
    showToast(error.message);
  }
});

expenseResetBtn.addEventListener("click", resetExpenseForm);

tableBody.addEventListener("click", async (event) => {
  const target = event.target;
  if (!(target instanceof HTMLButtonElement)) {
    return;
  }

  const action = target.dataset.action;
  const id = target.dataset.id;
  if (!action || !id) {
    return;
  }

  if (action === "delete") {
    try {
      await apiRequest(`/api/expenses/${id}`, { method: "DELETE" });
      await refreshAll();
      showToast("Expense deleted");
    } catch (error) {
      showToast(error.message);
    }
    return;
  }

  if (action === "edit") {
    const cached = expensesById.get(String(id));
    if (cached) {
      expenseIdInput.value = String(cached.id);
      document.getElementById("expenseDate").value = String(cached.expense_date ?? "");
      document.getElementById("expenseTitle").value = String(cached.title ?? "");
      document.getElementById("expenseCategory").value = String(cached.category ?? "");
      document.getElementById("expenseAmount").value = String(cached.amount ?? "");
      document.getElementById("expenseNotes").value = String(cached.notes ?? "");
      expenseSubmitBtn.textContent = "Update Expense";
      showToast("Editing selected expense");
      return;
    }

    const row = target.closest("tr");
    if (!row) {
      return;
    }

    const [dateCell, titleCell, categoryCell, amountCell, notesCell] = row.querySelectorAll("td");
    expenseIdInput.value = id;
    document.getElementById("expenseDate").value = dateCell.textContent.trim();
    document.getElementById("expenseTitle").value = titleCell.textContent.trim();
    document.getElementById("expenseCategory").value = categoryCell.textContent.trim();
    document.getElementById("expenseAmount").value = amountCell.textContent.replace(/[₹,]/g, "").trim();
    document.getElementById("expenseNotes").value = notesCell.textContent.trim() === "-" ? "" : notesCell.textContent.trim();
    expenseSubmitBtn.textContent = "Update Expense";
    showToast("Editing selected expense");
  }
});

document.getElementById("applyFilters").addEventListener("click", async () => {
  try {
    await loadExpenses();
    showToast("Filters applied");
  } catch (error) {
    showToast(error.message);
  }
});

document.getElementById("clearFilters").addEventListener("click", async () => {
  filterCategoryInput.value = "";
  filterQueryInput.value = "";
  await loadExpenses();
});

document.getElementById("refreshDashboard").addEventListener("click", async () => {
  try {
    await refreshAll();
    showToast("Dashboard refreshed");
  } catch (error) {
    showToast(error.message);
  }
});

monthInput.addEventListener("change", async () => {
  await refreshAll();
});

menuToggle.addEventListener("click", () => {
  appShell.classList.toggle("sidebar-open");
});

sidebarClose.addEventListener("click", () => {
  appShell.classList.remove("sidebar-open");
});

document.querySelectorAll(".nav-link").forEach((link) => {
  link.addEventListener("click", () => {
    appShell.classList.remove("sidebar-open");
  });
});

async function init() {
  monthInput.value = currentMonth();
  document.getElementById("expenseDate").value = currentDate();

  try {
    await refreshAll();
  } catch (error) {
    showToast(error.message);
  }
}

init();
