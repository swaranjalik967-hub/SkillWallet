# SaveIQ — AI Savings Goal Tracker

**SaveIQ** is an AI-powered personal finance management system built with **Google Apps Script**, **Google Sheets**, **Gmail**, **HTML5/Tailwind CSS**, and **Groq AI** (`llama-3.3-70b-versatile`). It helps users define savings goals, track financial progress on a real-time analytics dashboard, receive personalized AI financial coaching, and get automated daily email reminders for approaching or overdue deadlines.

---

## Core Scenarios Implemented

### 1. Savings Goal Creation (`SheetService.gs`, `Index.html`)
- Users create goals (e.g., *Emergency Fund*, *Laptop Purchase*, *Vacation Plan*) with **Goal Name**, **Category**, **Target Amount**, **Initial Savings**, **Deadline**, **Email Alerts toggle + recipient**, and **Purpose**.
- Persisted in Google Sheets (`Goals`, `Transactions`, `AlertLogs` tabs) and rendered immediately on the dashboard.

### 2. AI Financial Recommendations (`GroqService.gs`)
- Calls the **Groq Chat Completions API** (`https://api.groq.com/openai/v1/chat/completions`) using `llama-3.3-70b-versatile`.
- Analyzes progress %, remaining amount, days left, and required daily/weekly/monthly savings pace to return structured guidance: health status, pacing analysis, 3-step weekly action plan, quick win, and portfolio-level strategy.
- Includes a deterministic smart-coach fallback if `GROQ_API_KEY` is not yet configured.

### 3. Automated Deadline Alerts (`EmailService.gs`)
- `dailyGoalAudit()` runs on a daily 9:00 AM Google Apps Script time-driven trigger (`setupDailyTrigger()`).
- Audits all incomplete goals with `emailAlerts === true` that are **approaching (≤ 7 days)** or **overdue**, sends rich HTML reminder emails via `MailApp.sendEmail`, prevents duplicate same-day sends, and logs every alert to `AlertLogs`.
- Includes an interactive **Dry Run Preview** and **Run Audit Now** modal in the UI.

### 4. Financial Dashboard Monitoring (`Code.gs`, `Index.html`)
- Real-time KPI cards: **Total Goals**, **Savings Progress %**, **Active Goals**, **Completed Goals**, and **Overdue Goals**.
- Interactive **Chart.js** stacked bar chart (Saved vs. Remaining per goal) and portfolio status doughnut chart.
- Quick deposit logging (`+ Deposit`), status filters (`All`, `Active`, `Completed`, `Overdue`), edit, and delete.

---

## Project Structure

```text
Save-IO/
├── src/
│   ├── appsscript.json      # GAS V8 runtime & Web App manifest
│   ├── Code.gs              # Web App entry point (doGet) & RPC endpoints
│   ├── SheetService.gs      # Google Sheets CRUD, transactions & analytics
│   ├── GroqService.gs       # Groq AI goal & portfolio coaching
│   ├── EmailService.gs      # Daily deadline audit & Gmail HTML alerts
│   └── Index.html           # HTML5 + Tailwind + Chart.js UI (GAS + Demo mode)
├── tests/
│   └── saveiq.test.js       # Node unit tests for analytics & audit logic
├── SaveIQ_Demo.mp4          # Recorded 2+ minute product demo video
├── .clasp.json.example
└── README.md
```

---

## Quick Deployment to Google Apps Script

1. Create a new Google Sheet (or standalone Apps Script project at [script.google.com](https://script.google.com)).
2. Open **Extensions → Apps Script** and copy the files from `src/` (`Code.gs`, `SheetService.gs`, `GroqService.gs`, `EmailService.gs`, `Index.html`, and `appsscript.json`), or push via `clasp push`.
3. In the Web App UI, click **Groq Key** (or set `GROQ_API_KEY` in **Project Settings → Script Properties**) with your Groq API key.
4. Run `setupDailyTrigger()` once from the Apps Script editor (or **SaveIQ → Install Daily 9 AM Trigger** in the Sheet menu) to enable automated daily Gmail alerts.
5. Click **Deploy → New deployment → Web app** to launch your live SaveIQ URL.

## Local Preview & Tests

```bash
# Run unit tests
node --test tests/saveiq.test.js

# Preview the interactive HTML5 dashboard locally
npx --yes serve src
```
