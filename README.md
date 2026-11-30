# DormLedger 🏠
**DormLedger – Student Allowance & Landlord Portal**

A full-stack web application where dorm students track their allowance and expenses, and landlords manage rent and utility bills, boarders, and announcements in one place.

Built with HTML, CSS, vanilla JavaScript, Node.js, Express.js, SQLite (libSQL), and Chart.js.

---

## 📌 Project Overview

Many dorm students struggle to see where their monthly allowance goes, while landlords still track rent and utility payments by hand. Parents also ask students to account for their allowance.

DormLedger connects both sides. Students record expenses and see charts, forecasts, and bills. Landlords issue bills, mark them paid, and see collection analytics. Receipts and expense statements can be printed or saved as PDF.

---

## ✨ Key Features

### Student Portal
- **Dashboard and Budget vs Actual:** spending summary, budget targets, month-end forecast, and safe daily budget, with Chart.js charts.
- **Expenses:** add, edit, delete, search, and filter daily expenses by category.
- **Monthly Expense Statement:** a printable copy for parents with the allowance, total spent, remaining amount, biggest spending category, and an optional expense list grouped by date. Includes signature lines for student and parent/guardian.
- **My Bills:** rent and utility bills with Paid, Upcoming, and Overdue status.
- **Receipt (all paid):** one printable receipt listing every paid bill, with a total and a PAID stamp.
- **Calendar:** due dates and payment schedules.
- **Announcements, Landlord Contact, and Feedback Wall** (with ratings).

### Landlord Portal
- **Dashboard and Monthly Analytics:** collection rate, outstanding receivables, and peak and lowest billing months.
- **Add Bill and Tenant Bills:** create rent and utility bills, mark them paid or unpaid, and delete them.
- **Printable Monthly Report** of earnings.
- **Students:** mark boarders as moved out or remove them.
- **Announcements, Contact Info, and Feedback.**

### Authentication and Access Control
- Sign up and log in (students choose their dorm when signing up).
- JWT login tokens (expire after 7 days) and bcrypt password hashing.
- Role-based access control: **Student** and **Landlord**. Landlord-only routes are blocked for students on the server.

---

## 👥 User Roles

| Role | Access |
|------|--------|
| **Student** | Own expenses, budget, bills, receipts, statements, calendar, announcements, landlord contact, feedback |
| **Landlord** | Bills, boarders, analytics, reports, announcements, contact info, and feedback for their own dorm |

---

## 🛠️ Technology Stack

| Part | Technology |
|------|------------|
| Frontend | HTML5, CSS3 (responsive), vanilla JavaScript (`fetch`) |
| Charts | Chart.js (`chart.umd.js`, included offline) |
| Backend | Node.js, Express.js (REST API) |
| Database | SQLite through `@libsql/client` (local file `dormledge.db`, or Turso when `.env` is set) |
| Security | bcryptjs, jsonwebtoken (JWT) |
| Version control | Git and GitHub |

---

## 🏛️ Architecture Overview

DormLedger follows a **3-Layer Architecture**. Each layer has its own folder.

```
DormLedger/
├── server.js              (starts the Express server and connects the layers)
├── package.json
├── presentation/          LAYER 1: Presentation
│   ├── *.html, *.css, *.png
│   └── api.js, frontend-auth.js, student.js, landlord.js, charts.js, chart.umd.js
├── business/              LAYER 2: Business Logic
│   ├── route-*.js         (REST API routes and business rules)
│   ├── middleware-auth.js (login and role checks)
│   └── constants.js       (categories, bill types)
└── data/                  LAYER 3: Data Access
    ├── db.js              (database connection)
    ├── schema.sql         (tables)
    └── seed.js            (demo data)
```

| Layer | Folder | Responsibility |
|-------|--------|----------------|
| **1. Presentation** | `presentation/` | Pages, design, and the browser JavaScript that shows data, handles clicks and forms, draws charts, and builds receipts and statements. It talks to the server only through `fetch('/api/...')`. |
| **2. Business Logic** | `business/` | REST API routes, authentication (JWT), role-based access, validation, and rules (for example: a bill must belong to a student of the landlord's dorm). |
| **3. Data Access** | `data/` | Database connection, table definitions, and demo data. |

```
Browser (presentation/) --fetch /api--> Express routes (business/) --queries--> Database (data/)
        ^                                                                           |
        +--------------------------- JSON response <-------------------------------+
```

`server.js` serves only the `presentation/` folder to the browser. The `business/` and `data/` folders (server code and database) are never exposed.

---

## 🔄 System Integration

All modules share the same database, so one action updates every related view.

**When a landlord marks a bill as paid:**
1. The bill record is updated in the database.
2. The student's bill status changes to Paid.
3. The bill appears in the student's **Receipt (all paid)**.
4. The landlord's earnings, collection rate, and monthly report include it.

**When a student records an expense:**
1. The expense is saved with its category and date.
2. The dashboard, budget vs actual, and forecast charts update.
3. The expense appears in the **Monthly Expense Statement** for its month.

---

## 🗄️ Database

Tables (defined in `schema.sql`, created automatically on first run):

`users`, `landlord_contacts`, `expenses`, `budget_targets`, `bills`, `announcements`, `feedback`, `payment_schedules`

On the first run, the database is created and filled with demo data automatically.

---

## ⚙️ Installation and Setup

**Prerequisites:** Node.js 22.13 or newer, npm, Git.

1. Clone the repository:
   ```
   git clone <your-repository-link>
   cd <project-folder>
   ```
2. Install dependencies:
   ```
   npm install
   ```
   On Windows PowerShell, if scripts are restricted, use `npm.cmd install`.
3. *(Optional)* Create a `.env` file for online hosting:
   ```
   JWT_SECRET=any_long_random_text
   TURSO_DATABASE_URL=your_turso_database_url
   TURSO_AUTH_TOKEN=your_turso_token
   ```
   Without `.env`, the app uses a local file database and a development secret.

> **Important:** Never upload `.env` or your database file to GitHub. Both are already in `.gitignore`.

## 🚀 Running the Application

```
npm start
```
Open **http://localhost:3000**. If port 3000 is busy, the server tries 3001, 3002, and so on.

For automatic restarts while developing: `npm run dev`

To reset the demo data: `npm run seed`

### Demo accounts (password for all: `password123`)

| Role | Email |
|------|-------|
| Landlord | landlord@demo.com |
| Student | maria@demo.com |
| Student | juan@demo.com |

---

## 🔗 API Endpoints

Base URL: `http://localhost:3000/api`. All routes need login except `GET /auth/dorms`, `POST /auth/signup`, and `POST /auth/login`.

| Group | Endpoints |
|-------|-----------|
| **Auth** `/auth` | `GET /dorms`, `POST /signup`, `POST /login`, `GET /me` |
| **Expenses** `/expenses` | `GET /`, `POST /`, `PUT /:id`, `DELETE /:id` |
| **Budget** `/budget` | `GET /`, `PUT /` |
| **Bills** `/bills` | `GET /mine` (student), `GET /`, `POST /`, `PATCH /:id/paid`, `DELETE /:id` (landlord) |
| **Students** `/students` | `GET /`, `PATCH /:id/moved-out`, `DELETE /:id` |
| **Announcements** `/announcements` | `GET /`, `POST /`, `DELETE /:id` |
| **Contact** `/contact` | `GET /`, `PUT /` |
| **Feedback** `/feedback` | `GET /`, `POST /` |
| **Schedule** `/schedule` | `GET /`, `POST /`, `PATCH /:id/paid`, `DELETE /:id` |
| **Reports** `/reports` | `GET /student`, `GET /landlord` |

---

## 🔐 Security and Access Control

- Passwords are hashed with bcrypt.
- JWT tokens are verified on every protected route, and role checks run on the server.
- The server blocks direct access to server files and the database.

**Known limitations:**
- If `JWT_SECRET` is not set, a development secret is used. Always set it when deploying online.
- Free hosts may reset the database file when they restart. The demo data is added again automatically.

---

## 🧰 Troubleshooting

- **`package.json` not found:** open the terminal inside the folder that contains `package.json`.
- **Node version error:** install Node 22.13 or newer (check with `node -v`).
- **Port already in use:** the server tries the next port automatically. Read the address in the terminal message.
- **Browser shows old design or behavior:** press Ctrl + Shift + R.

---

## 👥 Project Information

- **Project:** DormLedger – Student Allowance & Landlord Portal
- **Course:** IT 314 – Web Systems and Technologies (Final Project 2026)
- **Members:** _(De Villa, Rhizel Kristine L.
Flores, Riana Gabrielle M. 
Gutierrez, Jouanna Joy J. )
- **Repository:** _(https://github.com/joyjj13/DormLedger)_

## 📄 License

Developed for academic purposes as part of the IT 314 coursework.
