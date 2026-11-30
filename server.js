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
const db = require('./db');
const app = express();

app.use(express.json());                                          // lets us read JSON sent by the browser

// ---------- Web pages ----------
// Everything lives in ONE folder, so we must NOT serve the whole folder
// (that would expose the database and the server code).
// Instead we only allow the files the browser needs (pages, design, pictures, browser scripts).
// Browser JavaScript files (we list them one by one, because the server's own .js files must stay private)
const BROWSER_SCRIPTS = ['api.js', 'frontend-auth.js', 'charts.js', 'student.js', 'landlord.js', 'chart.umd.js'];
// Pages, designs and pictures are allowed by file type, so your logo/brand images and
// extra .css files work without editing this list.
const PUBLIC_TYPES = ['.html', '.css', '.png', '.jpg', '.jpeg', '.gif', '.svg', '.webp', '.ico', '.woff', '.woff2'];

app.get('/', async (req, res) => res.sendFile(path.join(__dirname, 'index.html')));
app.get('/:file', (req, res, next) => {
  const file = req.params.file;
  if (file !== path.basename(file)) return next();                       // no sneaky "../" paths
  const allowed = BROWSER_SCRIPTS.includes(file) || PUBLIC_TYPES.includes(path.extname(file).toLowerCase());
  if (!allowed) return next();                                           // not allowed -> falls through to 404
  res.sendFile(path.join(__dirname, file), (err) => { if (err) next(); }); // missing file -> 404 page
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
app.use('/api/schedule', require('./route-schedule'));
app.use('/api/reports', require('./route-reports'));

// Any other /api address does not exist
app.use('/api', async (req, res) => res.status(404).json({ error: 'API route not found' }));

// Any other address (for example /db.js or /dormledge.db) is blocked
app.use(async (req, res) => res.status(404).send('Page not found'));

// If something crashes, send a clean message instead of the whole error
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Something went wrong on the server' });
});


// If port 3000 is already busy (for example an old "npm start" is still open),
// try 3001, 3002, ... automatically instead of crashing.
const START_PORT = Number(process.env.PORT) || 3000;

function startServer(port) {
  const server = app.listen(port, () => {
    console.log(`DormLedger is running!  Open http://localhost:${port}`);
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
// Kumonekta muna sa database, saka simulan ang website
async function main() {
  try {
    await db.ready;                 // hintayin ang koneksyon at paggawa ng tables
  } catch (err) {
    console.error('\nCould not connect to the database:');
    console.error(err.message);
    process.exit(1);                // huwag ituloy kung hindi nakakonekta
  }
  console.log('Database connected');
  await seedIfEmpty();              // demo data kung walang laman ang database
  startServer(START_PORT);
}
main();