// ============================================================
// route-schedule.js - payments a student puts on the Calendar
// REQUIREMENT: Express.js REST API (Create, Read, Update, Delete)
//
//   GET    /api/schedule            list my scheduled payments
//   POST   /api/schedule            add a payment schedule
//   PATCH  /api/schedule/:id/paid   mark paid / unpaid
//   DELETE /api/schedule/:id        delete a payment schedule
// ============================================================
const express = require('express');
const db = require('../data/db');
const { requireLogin, requireRole, asyncRouter } = require('./middleware-auth');
const { PAYMENT_TYPES } = require('./constants');

const router = asyncRouter();
router.use(requireLogin, requireRole('student')); // students-only

// READ
router.get('/', async (req, res) => {
  const rows = await db
    .prepare('SELECT id, name, amount, due_date, paid FROM payment_schedules WHERE student_id = ? ORDER BY due_date, id')
    .all(req.user.id);
  res.json(rows);
});

// CREATE
router.post('/', async (req, res) => {
  const { name, amount, dueDate } = req.body;
  if (!PAYMENT_TYPES.includes(name)) return res.status(400).json({ error: 'Choose a payment type' });
  if (!(Number(amount) > 0)) return res.status(400).json({ error: 'Amount must be greater than zero' });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dueDate || '')) return res.status(400).json({ error: 'Choose a due date' });

  await db.prepare('INSERT INTO payment_schedules (student_id, name, amount, due_date) VALUES (?, ?, ?, ?)')
    .run(req.user.id, name, Number(amount), dueDate);
  res.json({ ok: true });
});

// UPDATE: mark paid / unpaid (the "AND student_id = ?" keeps students to their own rows)
router.patch('/:id/paid', async (req, res) => {
  const paid = req.body.paid ? 1 : 0;
  const paidAt = paid ? new Date().toISOString() : null;
  const result = await db
    .prepare('UPDATE payment_schedules SET paid = ?, paid_at = ? WHERE id = ? AND student_id = ?')
    .run(paid, paidAt, req.params.id, req.user.id);
  if (result.changes === 0) return res.status(404).json({ error: 'Payment not found' });
  res.json({ ok: true });
});

// DELETE
router.delete('/:id', async (req, res) => {
  const result = await db.prepare('DELETE FROM payment_schedules WHERE id = ? AND student_id = ?').run(req.params.id, req.user.id);
  if (result.changes === 0) return res.status(404).json({ error: 'Payment not found' });
  res.json({ ok: true });
});

module.exports = router;