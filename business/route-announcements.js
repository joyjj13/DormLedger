// ============================================================
// route-announcements.js - landlord notices
//
//   GET    /api/announcements        landlord: my notices | student: my landlord's notices
//   POST   /api/announcements        (landlord) post a notice
//   DELETE /api/announcements/:id    (landlord) delete a notice
// ============================================================
const express = require('express');
const db = require('../data/db');
const { requireLogin, requireRole, asyncRouter } = require('./middleware-auth');
const { ANNOUNCEMENT_TAGS } = require('./constants');
const { sendEmail, esc } = require('./mailer');

const router = asyncRouter();
router.use(requireLogin);

router.get('/', async (req, res) => {
  // A landlord sees their own; a student sees the ones from their landlord
  const landlordId = req.user.role === 'landlord' ? req.user.id : req.user.landlord_id;
  const rows = await db
    .prepare('SELECT id, title, tag, content, created_at FROM announcements WHERE landlord_id = ? ORDER BY id DESC')
    .all(landlordId);
  res.json(rows);
});

router.post('/', requireRole('landlord'), async (req, res) => {
  const { title, tag, content } = req.body;
  if (!title || !title.trim() || !content || !content.trim()) return res.status(400).json({ error: 'Add a title and message' });
  if (!ANNOUNCEMENT_TAGS.includes(tag)) return res.status(400).json({ error: 'Choose a valid tag' });
   await db.prepare('INSERT INTO announcements (landlord_id, title, tag, content) VALUES (?, ?, ?, ?)')
    .run(req.user.id, title.trim(), tag, content.trim());

  // EMAIL integration: send the announcement to every student of this dorm who has not moved out.
  
  const landlord = await db.prepare('SELECT full_name, dorm_name FROM users WHERE id = ?').get(req.user.id);
  const students = await db
    .prepare("SELECT full_name, email FROM users WHERE role = 'student' AND landlord_id = ? AND moved_out = 0 AND email NOT LIKE '%@demo.com'")
    .all(req.user.id);
  (async () => {                       // runs in the background: the landlord does not wait for the emails
    for (const s of students) {
      await sendEmail(
        s.email,
        `[${tag}] ${title.trim()}`,
        title.trim(),
        [
          `Hi <b>${esc(s.full_name)}</b>,`,
          `A new announcement from <b>${esc(landlord.full_name)}</b> (${esc(landlord.dorm_name)}):`,
          esc(content.trim()).replace(/\n/g, '<br>'),
          `<i>Tag: ${esc(tag)}</i>`,
        ]
      );
    }
  })();

  res.json({ ok: true });
});

router.delete('/:id', requireRole('landlord'), async (req, res) => {
  const result = await db.prepare('DELETE FROM announcements WHERE id = ? AND landlord_id = ?').run(req.params.id, req.user.id);
  if (result.changes === 0) return res.status(404).json({ error: 'Announcement not found' });
  res.json({ ok: true });
});

module.exports = router;
