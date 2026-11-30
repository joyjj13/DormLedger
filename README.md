# DormLedgerr – Student Allowance & Landlord Portal
IT 314 Web Systems and Technologies – Final Project 2026

DormLedgerr is a website for dorm students and landlords.
- **Students** log daily expenses, set a monthly allowance and budget targets, and see charts, forecasts, bills, announcements and the landlord's contact info. They can also send feedback with ratings.
- **Landlords** create rent/utility bills, mark them paid, see collection rate and peak months, manage boarders, post announcements and read feedback.

## How to run it (3 steps)

1. Install **Node.js** (version 22.13 or newer, including 24) from https://nodejs.org
2. Open a terminal inside this folder and run:
   ```
   npm install
   ```
3. Start the website:
   ```
   npm start
   ```
   Then open **http://localhost:3000** in your browser.

On the first run the database is created and filled with demo data automatically.

### Demo accounts (password for all: `password123`)
| Role     | Email              |
|----------|--------------------|
| Landlord | landlord@demo.com  |
| Student  | maria@demo.com     |
| Student  | juan@demo.com      |

To reset the demo data any time: `npm run seed`

## Technologies used
| Part       | Technology                                                  |
|------------|-------------------------------------------------------------|
| Front-end  | HTML5, CSS3 (responsive), vanilla JavaScript (`fetch`)      |
| Charts     | Chart.js (`chart.umd.js`, included offline)           |
| Back-end   | Node.js + Express.js (REST API)                             |
| Database   | SQLite (built into Node.js) – one file, no setup           |
| Security   | bcrypt password hashing, JWT login tokens, role checks      |

## Folder guide
Everything is in ONE folder (no subfolders). File name prefixes tell you what each file is for.
```
BACK-END (Node.js + Express)
  server.js              Starts Express, serves the pages, connects the API routes
  db.js                  Opens the SQLite database and creates the tables
  schema.sql             The database tables
  seed.js                Demo data
  constants.js           Fixed lists (categories, tags)
  middleware-auth.js     Login check + role check (student / landlord)
  route-auth.js          sign up, log in, who am I
  route-expenses.js      student expense CRUD
  route-budget.js        allowance + budget targets
  route-bills.js         rent & utility bills
  route-students.js      landlord manages students (moved out / delete)
  route-announcements.js, route-contact.js, route-feedback.js
  route-reports.js       analytics for the dashboards

FRONT-END (HTML, CSS, vanilla JavaScript)
  index.html, login.html, signup.html, student.html, landlord.html
  style.css              All styling + responsive rules
  api.js                 Shared helpers (fetch wrapper, peso format, toast, ...)
  frontend-auth.js       Login + sign-up pages
  student.js             Student portal
  landlord.js            Landlord portal
  charts.js              Chart.js charts
  chart.umd.js           Chart.js library (included, works offline)
```
Note: `server.js` only lets the browser download the HTML/CSS/JS files listed in `PUBLIC_FILES`,
so the database and server code are never exposed.

## How the pieces talk to each other
```
Browser (HTML/CSS/JS)  --fetch('/api/...')-->  Express routes  -->  SQLite database
        ^                                           |
        +---------------- JSON response ------------+
```

## Putting it online (optional)
Express needs a Node host (for example Render.com or Railway):
build command `npm install`, start command `npm start`, and set an environment variable `JWT_SECRET` to any long random text.
Note: free hosts may reset the database file when they restart; the demo data is added again automatically.

## Troubleshooting
- **"No such file" / `package.json` not found**: open the terminal inside the folder that contains `package.json` (use `cd DormLedgerr-final` if needed).
- **"node:sqlite" not found**: your Node.js is too old. Install Node 22.13 or newer (check with `node -v`).
- A warning that says "SQLite is an experimental feature" is normal and can be ignored.
- **Port already in use**: run `PORT=3001 npm start` (Mac/Linux) or `set PORT=3001 && npm start` (Windows).
