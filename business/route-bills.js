// ============================================================
// route-bills.js - rent & utility bills
//
//   GET    /api/bills/mine        (student)  my bills
//   GET    /api/bills             (landlord) all bills of my dorm
//   POST   /api/bills             (landlord) add a bill for a student
//   PATCH  /api/bills/:id/paid    (landlord) mark paid / unpaid
//   DELETE /api/bills/:id         (landlord) delete a bill
// ============================================================
const express = require('express');
const db = require('../data/db');
const { requireLogin, requireRole, asyncRouter } = require('./middleware-auth');
const { BILL_TYPES } = require('./constants');
const router = asyncRouter();
router.use(requireLogin);

// ---------- STUDENT ----------
router.get('/mine', requireRole('student'), async (req, res) => {
  const rows = await db
    .prepare(`SELECT id, rent, utilities, bill_type, due_date, paid, paid_at FROM bills
              WHERE student_id = ? ORDER BY due_date DESC`)
    .all(req.user.id);
  res.json(rows);
});

// ---------- LANDLORD ----------
router.get('/', requireRole('landlord'), async (req, res) => {
  // JOIN adds the student's name and room to every bill
  const rows = await db

        .prepare(`SELECT b.id, b.rent, b.utilities, b.bill_type, b.due_date, b.paid, b.paid_at,
                     u.full_name AS student_name, u.room_number
              FROM bills b JOIN users u ON u.id = b.student_id
              WHERE b.landlord_id = ? ORDER BY b.due_date DESC, b.id DESC`)
    .all(req.user.id);
  res.json(rows);
});

router.post('/', requireRole('landlord'), async (req, res) => {
  const { studentId, category, type, amount, dueDate } = req.body;

  // --- validation: ONE category, ONE type, ONE amount per bill ---
  if (!Object.hasOwn(BILL_TYPES, category)) return res.status(400).json({ error: 'Choose a category' });
  if (!BILL_TYPES[category].includes(type)) return res.status(400).json({ error: 'Choose an expense type' });
  if (!(Number(amount) > 0)) return res.status(400).json({ error: 'Amount must be greater than zero' });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dueDate || '')) return res.status(400).json({ error: 'Choose a due date' });

  // The student must belong to THIS landlord's dorm
  const student = await db
    .prepare("SELECT id FROM users WHERE id = ? AND role = 'student' AND landlord_id = ?")
    .get(studentId, req.user.id);
  if (!student) return res.status(400).json({ error: 'Select a student from your dorm' });

  // Category "Rent" is saved in the rent column, "Utilities Bill" in the utilities column
  const rent = category === 'Rent' ? Number(amount) : 0;
  const utilities = category === 'Utilities Bill' ? Number(amount) : 0;

  await db.prepare('INSERT INTO bills (landlord_id, student_id, rent, utilities, bill_type, due_date) VALUES (?, ?, ?, ?, ?, ?)')
    .run(req.user.id, student.id, rent, utilities, type, dueDate);
  res.json({ ok: true });
});

router.patch('/:id/paid', requireRole('landlord'), async (req, res) => {
  const paid = req.body.paid ? 1 : 0;
  const paidAt = paid ? new Date().toISOString() : null;
  const result = await db
    .prepare('UPDATE bills SET paid = ?, paid_at = ? WHERE id = ? AND landlord_id = ?')
    .run(paid, paidAt, req.params.id, req.user.id);
  if (result.changes === 0) return res.status(404).json({ error: 'Bill not found' });
  res.json({ ok: true });
});

router.delete('/:id', requireRole('landlord'), async (req, res) => {
  const result = await db.prepare('DELETE FROM bills WHERE id = ? AND landlord_id = ?').run(req.params.id, req.user.id);
  if (result.changes === 0) return res.status(404).json({ error: 'Bill not found' });
  res.json({ ok: true });
});

module.exports = router;
