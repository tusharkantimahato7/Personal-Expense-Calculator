const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os');
const path = require('node:path');
const fs = require('node:fs/promises');
const request = require('supertest');

const { initDb } = require('../src/db');
const { createApp } = require('../src/app');

const TEST_MONTH = '2026-12';

test('expense API supports CRUD, summary calculations, and persistent SQLite storage', async () => {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'spendbook-backend-test-'));
  const tempDbPath = path.join(tempDir, 'expenses.db');
  const db = await initDb(tempDbPath);

  try {
    const app = createApp(db);

    const health = await request(app).get('/api/health');
    assert.equal(health.status, 200);
    assert.equal(health.body.status, 'ok');

    const budgetRes = await request(app)
      .post('/api/budget')
      .send({ month: TEST_MONTH, amount: 10000 });
    assert.equal(budgetRes.status, 200);

    const expensePayloads = [
      { title: 'Groceries', category: 'Food', amount: 2500, expense_date: '2026-12-01', notes: 'Weekly essentials' },
      { title: 'Power Bill', category: 'Utilities', amount: 1800, expense_date: '2026-12-02', notes: 'Electricity payment' },
      { title: 'Metro Recharge', category: 'Transport', amount: 1200, expense_date: '2026-12-03', notes: 'Travel pass' },
    ];

    const ids = [];
    for (const payload of expensePayloads) {
      const res = await request(app).post('/api/expenses').send(payload);
      assert.equal(res.status, 201);
      ids.push(res.body.id);
    }

    const updateRes = await request(app)
      .put(`/api/expenses/${ids[0]}`)
      .send({ title: 'Groceries Updated', category: 'Food', amount: 3000, expense_date: '2026-12-01', notes: 'Adjusted amount' });
    assert.equal(updateRes.status, 200);

    const summaryRes = await request(app).get(`/api/summary?month=${TEST_MONTH}`);
    assert.equal(summaryRes.status, 200);
    assert.equal(summaryRes.body.total_expenditure, 6000);
    assert.equal(summaryRes.body.highest_expense, 3000);
    assert.equal(summaryRes.body.average_expense, 2000);
    assert.equal(summaryRes.body.remaining_balance, 4000);
    assert.equal(summaryRes.body.budget_utilization, 60);

    const chartRes = await request(app).get(`/api/charts/category?month=${TEST_MONTH}`);
    assert.equal(chartRes.status, 200);
    assert.equal(chartRes.body.values.reduce((acc, value) => acc + value, 0), 6000);

    const deleteRes = await request(app).delete(`/api/expenses/${ids[2]}`);
    assert.equal(deleteRes.status, 200);

    const listRes = await request(app).get(`/api/expenses?month=${TEST_MONTH}`);
    assert.equal(listRes.status, 200);
    assert.equal(listRes.body.count, 2);

    await fs.access(tempDbPath);
  } finally {
    await db.close();
    await fs.rm(tempDir, { recursive: true, force: true });
  }
});
