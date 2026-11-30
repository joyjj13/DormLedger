# Final Project Checklist – IT 314 (Guidelines 2026)

Search for `REQUIREMENT:` inside the code to find the exact spots.

## Website functionality
| Guideline                                           | Where it is done |
|-----------------------------------------------------|------------------|
| Fully functional, front-end AND back-end            | front-end files (`*.html`, `style.css`, browser `*.js`) + back-end files (`server.js`, `route-*.js`) |
| HTML                                                | `*.html` (5 pages, semantic tags: header, nav, main, section, form) |
| CSS                                                 | `style.css` |
| JavaScript                                          | `api.js`, `frontend-auth.js`, `student.js`, `landlord.js`, `charts.js` (vanilla JS, `fetch`, DOM, events) |
| Backend with **Node.js and Express.js** (data + API)| `server.js` and `route-*.js` (REST API, 9 route files) |
| Responsive / multiple devices                       | `style.css` section 6 (media queries at 1000px, 800px, 520px) + `<meta name="viewport">` in every page |
| Modern features: dashboards, visualization, reporting, analytics | KPI cards + 4 Chart.js charts (`charts.js`), analytics calculated in `route-reports.js`, CSV export (`student.js`) |
| User experience / usability                         | Search, filters, pop-up forms, success/error messages, empty-state messages, health banner |

## Track relevance (Business Analytics / System Management)
- Spending analytics, budget target vs actual, month-end forecast, safe daily budget (student)
- Collection rate, outstanding receivables, peak/lowest billing month (landlord)

## Presentation (max 10 minutes, all 3 members speak)
| Part | Suggested time | What to show |
|------|----------------|--------------|
| 1. Group introduction | 1 min | Names and roles (e.g. Developer, Designer, Documentation/Tester) |
| 2. Project overview | 1.5 min | Purpose (allowance + rent tracking) and target users (dorm students, landlords) |
| 3. Website functionality | 4.5 min | Landing → sign up → student portal (log expense, charts) → landlord portal (add bill, mark paid, announcement) → open on phone size (F12 → device toolbar) to show responsiveness |
| 4. Development process | 3 min | HTML structure → CSS design + media queries → JS with fetch → Express API → SQLite database; show the folder guide in README |

Dress code: formal attire. Demonstrate the actual working system (run `npm start` beforehand).

## Submission (Google Sheet, deadline December 5, 2026)
- Section workbook
- Group number and members' names
- Topic approval date and submission date
- Project title: DormLedgerr – Student Allowance & Landlord Portal
- Links to project documentation (upload this folder, without `node_modules`, to Google Drive)
