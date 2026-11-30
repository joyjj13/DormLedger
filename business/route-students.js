// ============================================================
// route-students.js - landlord manages the students of their dorm
//
//   GET    /api/students                 list my students
//   PATCH  /api/students/:id/moved-out   mark moved out / restore
//   DELETE /api/students/:id             delete a moved-out student's account
// ============================================================
const express = require('express');
const db = require('../data/db');
const { requireLogin, requireRole, asyncRouter } = require('./middleware-auth');

const router = asyncRouter();
router.use(requireLogin, requireRole('landlord'));

router.get('/', async (req, res) => {
  const rows = await db
    .prepare(`SELECT id, full_name, email, room_number, moved_out FROM users
              WHERE role = 'student' AND landlord_id = ? ORDER BY room_number`)
    .all(req.user.id);
  res.json(rows);
});

router.patch('/:id/moved-out', async (req, res) => {
  const result = await db
    .prepare("UPDATE users SET moved_out = ? WHERE id = ? AND role = 'student' AND landlord_id = ?")
    .run(req.body.movedOut ? 1 : 0, req.params.id, req.user.id);
  if (result.changes === 0) return res.status(404).json({ error: 'Student not found in your dorm' });
  res.json({ ok: true });
});

router.delete('/:id', async (req, res) => {
  const student = await db
    .prepare("SELECT id, moved_out FROM users WHERE id = ? AND role = 'student' AND landlord_id = ?")
    .get(req.params.id, req.user.id);
  if (!student) return res.status(404).json({ error: 'Student not found in your dorm' });
  if (!student.moved_out) return res.status(400).json({ error: 'Mark the student as moved out first' });

  // ON DELETE CASCADE in schema.sql also removes their expenses, bills and feedback
  await db.prepare('DELETE FROM users WHERE id = ?').run(student.id);
  res.json({ ok: true });
});

module.exports = router;
