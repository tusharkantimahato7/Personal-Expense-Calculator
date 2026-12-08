function round2(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

function sanitizeMonth(rawMonth) {
  const nowMonth = new Date().toISOString().slice(0, 7);
  if (!rawMonth) {
    return nowMonth;
  }
  if (!/^\d{4}-\d{2}$/.test(rawMonth)) {
    return nowMonth;
  }
  return rawMonth;
}

function toMonthFromDate(value) {
  return String(value || '').slice(0, 7);
}

function buildMonthLabels(monthsBack) {
  const total = Number.isFinite(monthsBack) ? monthsBack : 6;
  const clamped = Math.max(1, Math.min(24, Math.trunc(total)));
  const labels = [];

  const cursor = new Date();
  cursor.setDate(1);

  for (let index = 0; index < clamped; index += 1) {
    labels.push(cursor.toISOString().slice(0, 7));
    cursor.setMonth(cursor.getMonth() - 1);
  }

  return labels.reverse();
}

function toWarningState(utilizationPercent, budgetAmount) {
  if (budgetAmount <= 0) {
    return 'healthy';
  }
  if (utilizationPercent >= 100) {
    return 'critical';
  }
  if (utilizationPercent >= 80) {
    return 'warning';
  }
  return 'healthy';
}

module.exports = {
  round2,
  sanitizeMonth,
  toMonthFromDate,
  buildMonthLabels,
  toWarningState,
};
