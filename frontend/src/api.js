const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://127.0.0.1:4000';

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  const payload = await response.json();
  if (!response.ok) {
    throw new Error(payload.error || 'Request failed');
  }
  return payload;
}

export const api = {
  getSummary(month) {
    return request(`/api/summary?month=${encodeURIComponent(month)}`);
  },
  getBudget(month) {
    return request(`/api/budget?month=${encodeURIComponent(month)}`);
  },
  saveBudget(month, amount) {
    return request('/api/budget', {
      method: 'POST',
      body: JSON.stringify({ month, amount }),
    });
  },
  getExpenses({ month, category, queryText }) {
    const params = new URLSearchParams({ month });
    if (category) {
      params.set('category', category);
    }
    if (queryText) {
      params.set('q', queryText);
    }
    return request(`/api/expenses?${params.toString()}`);
  },
  createExpense(payload) {
    return request('/api/expenses', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  updateExpense(id, payload) {
    return request(`/api/expenses/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },
  deleteExpense(id) {
    return request(`/api/expenses/${id}`, {
      method: 'DELETE',
    });
  },
  getCategoryChart(month) {
    return request(`/api/charts/category?month=${encodeURIComponent(month)}`);
  },
  getHistoryChart(months = 6) {
    return request(`/api/charts/monthly-history?months=${months}`);
  },
};

export { API_BASE_URL };
