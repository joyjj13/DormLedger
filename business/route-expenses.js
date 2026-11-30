// ============================================================
// route-expenses.js - a student's expense ledger (CRUD)
// REQUIREMENT: Express.js REST API (Create, Read, Update, Delete)
//
//   GET    /api/expenses        list my expenses
//   POST   /api/expenses        add an expense
//   PUT    /api/expenses/:id    edit an expense
//   DELETE /api/expenses/:id    delete an expense
// ============================================================
const express = require('express');
const db = require('../data/db');
const { requireLogin, requireRole, asyncRouter } = require('./middleware-auth');
const { EXPENSE_CATEGORIES } = require('./constants');

const router = asyncRouter();
router.use(requireLogin, requireRole('student')); // every route below is students-only

// Check the form data. Returns an error message, or null if everything is OK.
function validate(body) {
  if (!body.name || !body.name.trim()) return 'Enter an expense name';
  if (!(Number(body.amount) > 0)) return 'Amount must be greater than zero';
  if (!EXPENSE_CATEGORIES.includes(body.category)) return 'Choose a valid category';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(body.date || '')) return 'Choose a valid date';
  return null;
}

// READ
router.get('/', async (req, res) => {
  const rows = await db
    .prepare(`SELECT id, name, amount, category, expense_date
              FROM expenses WHERE student_id = ?
              ORDER BY expense_date DESC, id DESC`)
    .all(req.user.id);
  res.json(rows);
});

// CREATE
router.post('/', async (req, res) => {
  const error = validate(req.body);
  if (error) return res.status(400).json({ error });
  await db.prepare(`INSERT INTO expenses (student_id, name, amount, category, expense_date)
              VALUES (?, ?, ?, ?, ?)`)
    .run(req.user.id, req.body.name.trim(), Number(req.body.amount), req.body.category, req.body.date);
  res.json({ ok: true });
});

// UPDATE (the "AND student_id = ?" makes sure students can only edit their own rows)
router.put('/:id', async (req, res) => {
  const error = validate(req.body);
  if (error) return res.status(400).json({ error });
  const result = await db
    .prepare(`UPDATE expenses SET name = ?, amount = ?, category = ?, expense_date = ?
              WHERE id = ? AND student_id = ?`)
    .run(req.body.name.trim(), Number(req.body.amount), req.body.category, req.body.date, req.params.id, req.user.id);
  if (result.changes === 0) return res.status(404).json({ error: 'Expense not found' });
  res.json({ ok: true });
});

// DELETE
router.delete('/:id', async (req, res) => {
  const result = await db.prepare('DELETE FROM expenses WHERE id = ? AND student_id = ?').run(req.params.id, req.user.id);
  if (result.changes === 0) return res.status(404).json({ error: 'Expense not found' });
  res.json({ ok: true });
});

module.exports = router;
