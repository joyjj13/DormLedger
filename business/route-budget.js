// ============================================================
// route-budget.js - monthly allowance and budget targets per category
//
//   GET /api/budget   get my allowance + targets
//   PUT /api/budget   save my allowance + targets
// ============================================================
const express = require('express');
const db = require('../data/db');
const { requireLogin, requireRole, asyncRouter } = require('./middleware-auth');
const { EXPENSE_CATEGORIES } = require('./constants');

const router = asyncRouter();
router.use(requireLogin, requireRole('student'));

router.get('/', async (req, res) => {
  const rows = await db.prepare('SELECT category, amount FROM budget_targets WHERE student_id = ?').all(req.user.id);
  const targets = {};
  EXPENSE_CATEGORIES.forEach((c) => (targets[c] = 0)); // start every category at 0
  rows.forEach((r) => { if (r.category in targets) targets[r.category] = r.amount; });
  res.json({ allowance: req.user.monthly_allowance, targets });
});

router.put('/', async (req, res) => {
  const allowance = Number(req.body.allowance);
  if (!(allowance >= 0)) return res.status(400).json({ error: 'Allowance must be zero or more' });

   // db.batch saves everything together, or nothing if something fails
  const upsert = `INSERT INTO budget_targets (student_id, category, amount) VALUES (?, ?, ?)
                  ON CONFLICT (student_id, category) DO UPDATE SET amount = excluded.amount`;
  const changes = [['UPDATE users SET monthly_allowance = ? WHERE id = ?', [allowance, req.user.id]]];
  EXPENSE_CATEGORIES.forEach((c) => {
    const amount = Math.max(Number((req.body.targets || {})[c]) || 0, 0);
    changes.push([upsert, [req.user.id, c, amount]]);
  });
  await db.batch(changes);
  
  res.json({ ok: true });
});

module.exports = router;
