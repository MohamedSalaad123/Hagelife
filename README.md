# MyLife – Personal Life & Money Manager

A private, single-user full-stack personal management system for **finances (USD & SOS)**, **Islamic worship & offline-ready Tasbih**, **daily tasks, habits, goals & notes**, and **health, fitness & nutrition** — configured for `Africa/Mogadishu`, bilingual (**English & Somali**), dual-theme (**Dark & Light**), and installable as a **Progressive Web App (PWA)** on Android, iOS, and Desktop.

---

## Project Folder Structure

```text
├── public/                     # PWA icons (SVG, PNG 192/512/maskable, Apple touch icon)
├── server/
│   ├── db.ts                   # Unified data layer (MongoDB Atlas Mongoose + local persistent fallback)
│   ├── middleware/
│   │   └── auth.ts             # JWT verification, HttpOnly cookie & Bearer auth, CSRF origin checks
│   ├── models/
│   │   └── schemas.ts          # All 19 Mongoose schemas & TypeScript interfaces
│   ├── routes/
│   │   ├── auth.ts             # /api/auth (single-user register, login, logout, profile, password)
│   │   ├── dashboard.ts        # /api/dashboard
│   │   ├── finance.ts          # /api/wallets, /income, /expenses, /savings, /debts, /reports
│   │   ├── worship.ts          # /api/tasbih (with offline deduplicated sync), /prayers, /worship
│   │   ├── life.ts             # /api/tasks, /habits, /goals, /notes
│   │   ├── health.ts           # /api/health, /fitness, /nutrition
│   │   └── settings.ts         # /api/settings (preferences, JSON backup/restore, demo mode, reset)
│   └── utils/
│       ├── timezone.ts         # Africa/Mogadishu date helpers
│       └── validate.ts         # Strict input validation & NoSQL operator sanitization
├── src/
│   ├── components/             # Layout (Sidebar + Mobile Bottom Nav), ConfirmDialog, PWAInstallButton, OfflineIndicator
│   ├── context/AppContext.tsx  # Auth session, theme, language, and user settings provider
│   ├── hooks/                  # usePWAInstall, useOnlineStatus
│   ├── lib/                    # api.ts, format.ts, i18n.ts (English & Somali)
│   ├── pages/                  # AuthPage, DashboardPage, FinancePage, WorshipPage, LifePage, HealthPage, SettingsPage
│   └── types/index.ts          # Shared frontend domain types
├── server.ts                   # Express API + Vite dev/production server on port 3000
├── vite.config.ts              # Vite + Tailwind v4 + VitePWA Workbox configuration
├── .env.example                # Environment variable template
└── package.json                # Full-stack dependencies and scripts
```

---

## MongoDB Atlas Configuration

1. Create a free or dedicated cluster in [MongoDB Atlas](https://www.mongodb.com/atlas).
2. Create a database user with read/write permissions and allow network access from your server IP (or `0.0.0.0/0` for Render).
3. Copy your SRV connection string:
   ```text
   mongodb+srv://<username>:<password>@<cluster>.mongodb.net/mylife?retryWrites=true&w=majority
   ```
4. Set `MONGODB_URI` in your `.env` (local) or Render Environment Variables.
   - *Note*: When `MONGODB_URI` is left blank in local preview, MyLife automatically uses a persistent local file store (`data/mylife.db.json`) so all features and refreshes work out of the box.

---

## Local Development

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and fill in `MONGODB_URI` and a strong `JWT_SECRET`.
3. Run the full-stack development server:
   ```bash
   npm run dev
   ```
4. Open `http://localhost:3000` and create your private single-user account.

---

## Render Deployment Instructions

MyLife runs cleanly as a single unified Render Web Service (serving both the Express `/api/*` backend and the compiled React PWA frontend from the same origin, avoiding CORS issues):

1. Push the repository to GitHub/GitLab.
2. Create a new **Web Service** on [Render](https://render.com).
3. Configure build and start commands:
   - **Build Command**: `npm install && npm run build`
   - **Start Command**: `npm start`
4. Add Environment Variables in Render:
   - `NODE_ENV=production`
   - `MONGODB_URI=<your MongoDB Atlas connection string>`
   - `JWT_SECRET=<64-character random hex secret>`
   - `TZ=Africa/Mogadishu`
5. Deploy! Once live, open the HTTPS URL on Android Chrome to install **MyLife** directly to your home screen as a standalone PWA.
