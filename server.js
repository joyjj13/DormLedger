// ============================================================
// server.js - the main file. Run it with:  npm start
// REQUIREMENT: Back-end built with Node.js and Express.js
//
// It does 3 things:
//   1. Serves the web pages (HTML, CSS, JS) from the presentation folder
//   2. Provides the API under /api/... (the data)
//   3. Adds demo data on the very first run
// ============================================================
const express = require('express');
const path = require('path');
const { seedIfEmpty } = require('./data/seed');
const db = require('./data/db');
const app = express();

app.use(express.json());                                          // lets us read JSON sent by the browser

// ---------- Web pages (PRESENTATION layer) ----------
// Only the "presentation" folder is public (pages, design, pictures, browser scripts).
// The server code (business) and the database (data) stay private.
app.use(express.static(path.join(__dirname, 'presentation')));

// ---------- API routes (each file handles one topic) ----------
app.use('/api/auth', require('./business/route-auth'));
app.use('/api/expenses', require('./business/route-expenses'));
app.use('/api/budget', require('./business/route-budget'));
app.use('/api/bills', require('./business/route-bills'));
app.use('/api/students', require('./business/route-students'));
app.use('/api/announcements', require('./business/route-announcements'));
app.use('/api/contact', require('./business/route-contact'));
app.use('/api/feedback', require('./business/route-feedback'));
app.use('/api/schedule', require('./business/route-schedule'));
app.use('/api/reports', require('./business/route-reports'));

// Any other /api address does not exist
app.use('/api', async (req, res) => res.status(404).json({ error: 'API route not found' }));

// Any other address (for example /business/route-auth.js or /dormledge.db) is blocked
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