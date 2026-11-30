// ============================================================
// route-reports.js - analytics, reporting and forecasts
// REQUIREMENT: Modern web feature for the track (dashboards, analytics, reporting)
//
// The SERVER calculates the numbers. The browser (charts.js) only draws them.
//
//   GET /api/reports/student?today=YYYY-MM-DD    student KPIs + chart data
//   GET /api/reports/landlord                    landlord KPIs + monthly totals
// ============================================================
const express = require('express');
const db = require('../data/db');
const { requireLogin, requireRole, asyncRouter } = require('./middleware-auth');
const { EXPENSE_CATEGORIES, LEGACY_CATEGORIES } = require('./constants');

const router = asyncRouter();
router.use(requireLogin);

// ---------- STUDENT REPORT (current month) ----------
router.get('/student', requireRole('student'), async (req, res) => {
  // The browser sends its own date so "this month" matches the student's timezone
  const todayText = /^\d{4}-\d{2}-\d{2}$/.test(req.query.today || '') ? req.query.today : new Date().toISOString().slice(0, 10);
  const [year, month, day] = todayText.split('-').map(Number);
  const daysInMonth = new Date(year, month, 0).getDate();
  const monthPrefix = `${year}-${String(month).padStart(2, '0')}`; // e.g. "2026-11"

  const allowance = req.user.monthly_allowance;
  const expenses = await db
    .prepare('SELECT amount, category, expense_date FROM expenses WHERE student_id = ? AND expense_date LIKE ?')
    .all(req.user.id, monthPrefix + '%');

  // Total spent this month
  let spent = 0;
  expenses.forEach((e) => (spent += e.amount));

  // Spent per category (for the donut chart)
  const byCategory = {};
  EXPENSE_CATEGORIES.forEach((c) => (byCategory[c] = 0));
  expenses.forEach((e) => {
    const c = EXPENSE_CATEGORIES.includes(e.category) ? e.category : (LEGACY_CATEGORIES[e.category] || 'Needs');
    byCategory[c] += e.amount;
  });

  // Spent per day (for the trend chart)
  const trend = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const dateText = `${monthPrefix}-${String(d).padStart(2, '0')}`;
    let total = 0;
    expenses.forEach((e) => {
      if (e.expense_date === dateText) total += e.amount;
    });
    trend.push({ day: d, amount: total });
  }

  const remaining = allowance - spent;
  const dailyRate = spent / day;                  // average spent per day so far
  const forecast = dailyRate * daysInMonth;       // projected total by end of month
  const daysLeft = daysInMonth - day;
  const safeDaily = daysLeft > 0 ? Math.max(remaining, 0) / daysLeft : 0;
  const spentPct = allowance > 0 ? (spent / allowance) * 100 : 0;

  res.json({ allowance, spent, remaining, dailyRate, forecast, daysLeft, safeDaily, spentPct, byCategory, trend });
});

// ---------- LANDLORD REPORT ----------
router.get('/landlord', requireRole('landlord'), async (req, res) => {
  const bills = await db.prepare('SELECT rent, utilities, due_date, paid FROM bills WHERE landlord_id = ?').all(req.user.id);

  let collected = 0;
  let outstanding = 0;
  let paidCount = 0;
  let unpaidCount = 0;
  const months = {}; // "2026-11" -> { month, rent, utilities }

  bills.forEach((b) => {
    const total = b.rent + b.utilities;
    if (b.paid) { collected += total; paidCount++; }
    else { outstanding += total; unpaidCount++; }

    const key = b.due_date.slice(0, 7);
    if (!months[key]) months[key] = { month: key, rent: 0, utilities: 0 };
    months[key].rent += b.rent;
    months[key].utilities += b.utilities;
  });

  const monthly = Object.values(months).sort((a, b) => a.month.localeCompare(b.month));
  const receivables = collected + outstanding;
  const collectionRate = receivables > 0 ? (collected / receivables) * 100 : 0;

  // Peak and lowest month = highest / lowest (rent + utilities)
  const byTotal = [...monthly].sort((a, b) => b.rent + b.utilities - (a.rent + a.utilities));
  const peak = byTotal[0] || null;
  const lowest = byTotal[byTotal.length - 1] || null;

  const students = await db
    .prepare("SELECT moved_out FROM users WHERE role = 'student' AND landlord_id = ?")
    .all(req.user.id);
  const activeBoarders = students.filter((s) => !s.moved_out).length;

  res.json({
    collected, outstanding, receivables, paidCount, unpaidCount, collectionRate,
    peak, lowest, monthly,
    activeBoarders, movedOut: students.length - activeBoarders,
  });
});

module.exports = router;
