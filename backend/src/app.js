const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');

const {
  round2,
  sanitizeMonth,
  toMonthFromDate,
  buildMonthLabels,
  toWarningState,
} = require('./calculations');

function parseExpensePayload(payload) {
  const title = String(payload?.title ?? '').trim();
  const category = String(payload?.category ?? '').trim();
  const notes = String(payload?.notes ?? '').trim();
  let expenseDate = String(payload?.expense_date ?? '').trim();

  if (!title) {
    return { error: 'Title is required' };
  }
  if (!category) {
    return { error: 'Category is required' };
  }

  const amountNum = Number(payload?.amount);
  if (!Number.isFinite(amountNum) || amountNum <= 0) {
    return { error: 'Amount must be greater than zero' };
  }

  if (!expenseDate) {
    expenseDate = new Date().toISOString().slice(0, 10);
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(expenseDate)) {
    return { error: 'Expense date must be in YYYY-MM-DD format' };
  }

  return {
    title,
    category,
    amount: round2(amountNum),
    expense_date: expenseDate,
    notes,
  };
}

function mapExpenseRow(row) {
  return {
    id: row.id,
    title: row.title,
    category: row.category,
    amount: round2(row.amount),
    expense_date: row.expense_date,
    notes: row.notes || '',
    created_at: row.created_at,
  };
}

async function getBudgetForMonth(db, month) {
  const row = await db.get('SELECT amount FROM budgets WHERE month = ?', month);
  return row ? round2(row.amount) : 0;
}

function createApp(db) {
  const app = express();

  app.use(helmet());
  app.use(cors());
  app.use(express.json());
  app.use(morgan('dev'));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.get('/api/expenses', async (req, res, next) => {
    try {
      const month = req.query.month ? sanitizeMonth(req.query.month) : null;
      const category = String(req.query.category ?? '').trim();
      const queryText = String(req.query.q ?? '').trim();

      const whereParts = [];
      const values = [];

      if (month) {
        whereParts.push('substr(expense_date, 1, 7) = ?');
        values.push(month);
      }
      if (category) {
        whereParts.push('category = ?');
        values.push(category);
      }
      if (queryText) {
        whereParts.push('(title LIKE ? OR notes LIKE ?)');
        const likeTerm = `%${queryText}%`;
        values.push(likeTerm, likeTerm);
      }

      const whereClause = whereParts.length > 0 ? `WHERE ${whereParts.join(' AND ')}` : '';
      const rows = await db.all(
        `SELECT id, title, category, amount, expense_date, notes, created_at
         FROM expenses
         ${whereClause}
         ORDER BY expense_date DESC, id DESC`,
        values,
      );

      const items = rows.map(mapExpenseRow);
      res.json({ items, count: items.length });
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/expenses', async (req, res, next) => {
    try {
      const parsed = parseExpensePayload(req.body);
      if (parsed.error) {
        res.status(400).json({ error: parsed.error });
        return;
      }

      const createdAt = new Date().toISOString();
      const result = await db.run(
        `INSERT INTO expenses (title, category, amount, expense_date, notes, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        parsed.title,
        parsed.category,
        parsed.amount,
        parsed.expense_date,
        parsed.notes,
        createdAt,
      );

      res.status(201).json({ id: result.lastID, message: 'Expense created' });
    } catch (error) {
      next(error);
    }
  });

  app.put('/api/expenses/:id', async (req, res, next) => {
    try {
      const parsed = parseExpensePayload(req.body);
      if (parsed.error) {
        res.status(400).json({ error: parsed.error });
        return;
      }

      const expenseId = Number(req.params.id);
      const result = await db.run(
        `UPDATE expenses
         SET title = ?, category = ?, amount = ?, expense_date = ?, notes = ?
         WHERE id = ?`,
        parsed.title,
        parsed.category,
        parsed.amount,
        parsed.expense_date,
        parsed.notes,
        expenseId,
      );

      if (result.changes === 0) {
        res.status(404).json({ error: 'Expense not found' });
        return;
      }

      res.json({ message: 'Expense updated' });
    } catch (error) {
      next(error);
    }
  });

  app.delete('/api/expenses/:id', async (req, res, next) => {
    try {
      const expenseId = Number(req.params.id);
      const result = await db.run('DELETE FROM expenses WHERE id = ?', expenseId);
      if (result.changes === 0) {
        res.status(404).json({ error: 'Expense not found' });
        return;
      }
      res.json({ message: 'Expense deleted' });
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/budget', async (req, res, next) => {
    try {
      const month = sanitizeMonth(req.query.month);
      const amount = await getBudgetForMonth(db, month);
      res.json({ month, amount });
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/budget', async (req, res, next) => {
    try {
      const month = sanitizeMonth(req.body?.month);
      const amount = Number(req.body?.amount);

      if (!Number.isFinite(amount) || amount < 0) {
        res.status(400).json({ error: 'Budget amount must be a non-negative number' });
        return;
      }

      const normalizedAmount = round2(amount);
      await db.run(
        `INSERT INTO budgets (month, amount, created_at)
         VALUES (?, ?, ?)
         ON CONFLICT(month) DO UPDATE SET amount = excluded.amount`,
        month,
        normalizedAmount,
        new Date().toISOString(),
      );

      res.json({ month, amount: normalizedAmount, message: 'Budget saved' });
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/summary', async (req, res, next) => {
    try {
      const month = sanitizeMonth(req.query.month);
      const aggregate = await db.get(
        `SELECT COALESCE(SUM(amount), 0) AS total_expenditure,
                COALESCE(MAX(amount), 0) AS highest_expense,
                COUNT(*) AS expense_count
         FROM expenses
         WHERE substr(expense_date, 1, 7) = ?`,
        month,
      );

      const budget = await getBudgetForMonth(db, month);
      const totalExpenditure = round2(aggregate.total_expenditure);
      const highestExpense = round2(aggregate.highest_expense);
      const expenseCount = Number(aggregate.expense_count);
      const averageExpense = expenseCount > 0 ? round2(totalExpenditure / expenseCount) : 0;
      const remainingBalance = round2(budget - totalExpenditure);
      const utilization = budget > 0 ? round2((totalExpenditure / budget) * 100) : 0;
      const warningState = toWarningState(utilization, budget);

      const recentRows = await db.all(
        `SELECT id, title, category, amount, expense_date, notes, created_at
         FROM expenses
         WHERE substr(expense_date, 1, 7) = ?
         ORDER BY expense_date DESC, id DESC
         LIMIT 5`,
        month,
      );

      res.json({
        month,
        monthly_budget: budget,
        total_expenditure: totalExpenditure,
        remaining_balance: remainingBalance,
        budget_utilization: utilization,
        highest_expense: highestExpense,
        average_expense: averageExpense,
        expense_count: expenseCount,
        warning_state: warningState,
        recent_expenses: recentRows.map(mapExpenseRow),
      });
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/charts/category', async (req, res, next) => {
    try {
      const month = sanitizeMonth(req.query.month);
      const rows = await db.all(
        `SELECT category, ROUND(SUM(amount), 2) AS total_amount
         FROM expenses
         WHERE substr(expense_date, 1, 7) = ?
         GROUP BY category
         ORDER BY total_amount DESC, category ASC`,
        month,
      );

      res.json({
        month,
        labels: rows.map((row) => row.category),
        values: rows.map((row) => round2(row.total_amount)),
      });
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/charts/monthly-history', async (req, res, next) => {
    try {
      const labels = buildMonthLabels(Number(req.query.months ?? 6));

      const totals = [];
      const budgets = [];

      for (const month of labels) {
        const aggregate = await db.get(
          'SELECT COALESCE(SUM(amount), 0) AS total FROM expenses WHERE substr(expense_date, 1, 7) = ?',
          month,
        );
        totals.push(round2(aggregate.total));
        budgets.push(await getBudgetForMonth(db, month));
      }

      res.json({ labels, totals, budgets });
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/categories', async (_req, res, next) => {
    try {
      const rows = await db.all(
        'SELECT category, COUNT(*) AS count FROM expenses GROUP BY category ORDER BY category ASC',
      );
      res.json({ items: rows });
    } catch (error) {
      next(error);
    }
  });

  app.use((error, _req, res, _next) => {
    console.error(error);
    res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}

module.exports = {
  createApp,
  sanitizeMonth,
  toMonthFromDate,
};
