// ============================================================
// server.js - the main file. Run it with:  npm start
// REQUIREMENT: Back-end built with Node.js and Express.js
//
// It does 3 things:
//   1. Serves the web pages (HTML, CSS, JS) that sit in this same folder
//   2. Provides the API under /api/... (the data)
//   3. Adds demo data on the very first run
// ============================================================
const express = require('express');
const path = require('path');
const { seedIfEmpty } = require('./seed');

const app = express();

app.use(express.json());                                          // lets us read JSON sent by the browser

// ---------- Web pages ----------
// Everything lives in ONE folder, so we must NOT serve the whole folder
// (that would expose the database and the server code).
// Instead we list the exact files the browser is allowed to download.
const PUBLIC_FILES = [
  'index.html', 'login.html', 'signup.html', 'student.html', 'landlord.html', // pages
  'style.css',                                                               // design
  'api.js', 'frontend-auth.js', 'charts.js', 'student.js', 'landlord.js',    // browser JavaScript
  'chart.umd.js',                                                            // Chart.js library (works offline)
];
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'index.html')));
app.get('/:file', (req, res, next) => {
  if (!PUBLIC_FILES.includes(req.params.file)) return next(); // not allowed -> falls through to 404
  res.sendFile(path.join(__dirname, req.params.file));
});

// ---------- API routes (each file handles one topic) ----------
app.use('/api/auth', require('./route-auth'));
app.use('/api/expenses', require('./route-expenses'));
app.use('/api/budget', require('./route-budget'));
app.use('/api/bills', require('./route-bills'));
app.use('/api/students', require('./route-students'));
app.use('/api/announcements', require('./route-announcements'));
app.use('/api/contact', require('./route-contact'));
app.use('/api/feedback', require('./route-feedback'));
app.use('/api/reports', require('./route-reports'));

// Any other /api address does not exist
app.use('/api', (req, res) => res.status(404).json({ error: 'API route not found' }));

// Any other address (for example /db.js or /dormledge.db) is blocked
app.use((req, res) => res.status(404).send('Page not found'));

// If something crashes, send a clean message instead of the whole error
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Something went wrong on the server' });
});

seedIfEmpty();

// If port 3000 is already busy (for example an old "npm start" is still open),
// try 3001, 3002, ... automatically instead of crashing.
const START_PORT = Number(process.env.PORT) || 3000;

function startServer(port) {
  const server = app.listen(port, () => {
    console.log(`DormLedge is running!  Open http://localhost:${port}`);
  });
  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE' && port < START_PORT + 10) {
      console.log(`Port ${port} is busy. Trying port ${port + 1}...`);
      startServer(port + 1);
    } else {
      throw err;
    }
  });
}
startServer(START_PORT);