// ============================================================
// route-auth.js - sign up, log in, and "who am I"
// REQUIREMENT: Express.js REST API (authentication)
//
//   GET  /api/auth/dorms    list of dorms (for the sign-up dropdown)
//   POST /api/auth/signup   create a student or landlord account
//   POST /api/auth/login    log in and receive a token
//   GET  /api/auth/me       get the logged-in user's details
// ============================================================
const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../data/db');
const crypto = require('crypto');
const { sendEmail, esc } = require('./mailer');
const { makeToken, requireLogin, asyncRouter } = require('./middleware-auth');

const router = asyncRouter();

// Remove the password hash before sending a user to the browser
function publicUser(u) {
  return {
    id: u.id,
    role: u.role,
    full_name: u.full_name,
    email: u.email,
    dorm_name: u.dorm_name,
    landlord_id: u.landlord_id,
    room_number: u.room_number,
    monthly_allowance: u.monthly_allowance,
  };
}

// List all dorms so a new student can choose theirs
router.get('/dorms', async (req, res) => {
  const dorms = await db
    .prepare(`SELECT id, dorm_name, full_name AS landlord_name
          FROM users WHERE role = 'landlord' AND email NOT LIKE '%@demo.com'
          ORDER BY dorm_name`)
    .all();
  res.json(dorms);
});

// Create an account
router.post('/signup', async (req, res) => {
  const { role, fullName, email, password, dormName, landlordId, room } = req.body;

  // --- validation (check the input before saving) ---
  if (role !== 'student' && role !== 'landlord') return res.status(400).json({ error: 'Choose a role' });
  if (!fullName || !fullName.trim()) return res.status(400).json({ error: 'Please enter your full name' });
  if (!email || !/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({ error: 'Please enter a valid email' });
  if (!password || password.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters' });

  const cleanEmail = email.trim().toLowerCase();
  if (await db.prepare('SELECT id FROM users WHERE email = ?').get(cleanEmail)) {
    return res.status(400).json({ error: 'An account with this email already exists. Please sign in.' });
  }

  // Hash the password (one-way scramble) before saving it
  const hash = bcrypt.hashSync(password, 10);
  let userId;

  if (role === 'landlord') {
    if (!dormName || !dormName.trim()) return res.status(400).json({ error: 'Please enter your dorm name' });
    const result = await db
      .prepare(`INSERT INTO users (role, full_name, email, password_hash, dorm_name)
                VALUES ('landlord', ?, ?, ?, ?)`)
      .run(fullName.trim(), cleanEmail, hash, dormName.trim());
    userId = result.lastInsertRowid;
    // every landlord gets an empty contact card they can fill in later
    await db.prepare('INSERT INTO landlord_contacts (landlord_id) VALUES (?)').run(userId);
  } else {
    if (!landlordId) return res.status(400).json({ error: 'Please select your dorm' });
    if (!room || !room.trim()) return res.status(400).json({ error: 'Please enter your room number' });
    const landlord = await db.prepare("SELECT id FROM users WHERE id = ? AND role = 'landlord'").get(landlordId);
    if (!landlord) return res.status(400).json({ error: 'That dorm does not exist' });
    const result = await db
      .prepare(`INSERT INTO users (role, full_name, email, password_hash, landlord_id, room_number)
                VALUES ('student', ?, ?, ?, ?, ?)`)
      .run(fullName.trim(), cleanEmail, hash, landlord.id, room.trim());
    userId = result.lastInsertRowid;
  }

  const user = await db.prepare('SELECT * FROM users WHERE id = ?').get(userId);

  // EMAIL integration: welcome email (no "await", so signup does not wait for the email)
  const details = role === 'landlord'
    ? `Dorm: <b>${esc(user.dorm_name)}</b>`
    : `Room: <b>${esc(user.room_number)}</b>`;
  sendEmail(
    user.email,
    'Welcome to DormLedger',
    'Your account was created',
    [
      `Hi <b>${esc(user.full_name)}</b>,`,
      `Your DormLedger <b>${role}</b> account was created successfully. ${details}`,
      role === 'landlord'
        ? 'You can now add bills, post announcements, and track your tenants\u2019 payments.'
        : 'You can now set your allowance, record expenses, and see your bills from your landlord.',
      `Sign in here: <a href="${process.env.APP_BASE_URL || 'http://localhost:3000'}/login.html">${process.env.APP_BASE_URL || 'http://localhost:3000'}/login.html</a>`,
    ]
  );

  res.json({ token: makeToken(user.id), user: publicUser(user) });
});

// Log in
router.post('/login', async (req, res) => {
  const { email, password } = req.body;
  const user = await db.prepare('SELECT * FROM users WHERE email = ?').get((email || '').trim().toLowerCase());

  // Same message for "no such email" and "wrong password" (safer)
  if (!user || !bcrypt.compareSync(password || '', user.password_hash)) {
    return res.status(401).json({ error: 'Wrong email or password' });
  }
  res.json({ token: makeToken(user.id), user: publicUser(user) });
});
// ---------- FORGOT / RESET PASSWORD (email) ----------
const sha256 = (text) => crypto.createHash('sha256').update(text).digest('hex');

// Step 1: the user types their email. We ALWAYS answer the same way, so nobody can find out
// which emails have an account.
router.post('/forgot-password', async (req, res) => {
  const email = ((req.body.email) || '').trim().toLowerCase();
  const user = email ? await db.prepare('SELECT id, full_name, email FROM users WHERE email = ?').get(email) : null;

  if (user) {
    const token = crypto.randomBytes(32).toString('hex');              // random, one-time
    const expires = new Date(Date.now() + 30 * 60 * 1000).toISOString(); // valid for 30 minutes
    await db.prepare('DELETE FROM password_resets WHERE user_id = ?').run(user.id); // only the newest link works
    await db.prepare('INSERT INTO password_resets (user_id, token_hash, expires_at) VALUES (?, ?, ?)')
      .run(user.id, sha256(token), expires);

    const base = process.env.APP_BASE_URL || 'http://localhost:3000';
    const link = `${base}/reset-password.html?token=${token}`;
    sendEmail(
      user.email,
      'Reset your DormLedger password',
      'Reset your password',
      [
        `Hi <b>${esc(user.full_name)}</b>,`,
        'We received a request to reset your DormLedger password. Click the link below to choose a new one. The link works only once and expires in 30 minutes.',
        `<a href="${link}">${link}</a>`,
        'If you did not ask for this, you can ignore this email. Your password will not change.',
      ]
    );
  }
  res.json({ ok: true, message: 'If that email has an account, a reset link was sent.' });
});

// Step 2: the user opens the link and sends the new password
router.post('/reset-password', async (req, res) => {
  const { token, password } = req.body;
  if (!password || password.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters' });
  if (!token) return res.status(400).json({ error: 'This reset link is not valid' });

  const row = await db
    .prepare('SELECT id, user_id, expires_at, used FROM password_resets WHERE token_hash = ?')
    .get(sha256(String(token)));
  if (!row || row.used || new Date(row.expires_at) < new Date()) {
    return res.status(400).json({ error: 'This reset link is invalid or has expired. Please request a new one.' });
  }

  await db.batch([
    ['UPDATE users SET password_hash = ? WHERE id = ?', [bcrypt.hashSync(password, 10), row.user_id]],
    ['UPDATE password_resets SET used = 1 WHERE id = ?', [row.id]],
  ]);
  res.json({ ok: true });
});

// Who is logged in right now?
router.get('/me', requireLogin, async (req, res) => {
  res.json(publicUser(req.user));
});

module.exports = router;
