# VendorHub Tech Stack

This document lists the technologies used in this localhost project built with **Lovable**, with a **frontend + backend + MySQL Workbench database workflow**.

---

## 1) Frontend Stack

- **React 18 + TypeScript**
  - Main UI framework and typed frontend development.
- **Vite 5**
  - Frontend bundler/dev server for fast local development (`npm run dev` on port 5173).
- **Tailwind CSS 3**
  - Utility-first styling framework.
- **shadcn/ui + Radix UI**
  - Reusable UI component system built on accessible Radix primitives.
- **React Router DOM**
  - Client-side routing for pages/dashboards.
- **TanStack React Query**
  - Data fetching/caching and async state handling.
- **Socket.IO Client**
  - Real-time updates/notifications in the frontend.
- **React Hook Form + Zod**
  - Form handling and schema validation.
- **Recharts**
  - Dashboard and analytics charts.

---

## 2) Backend Stack

- **Node.js + Express**
  - REST API server and application logic (`backend/src/server.js`).
- **Sequelize ORM + sequelize-cli**
  - Database models, migrations, and DB abstraction.
- **MySQL2 driver**
  - Database connectivity to MySQL.
- **JWT (jsonwebtoken) + bcryptjs**
  - Authentication and password hashing.
- **Socket.IO (server)**
  - Real-time event support from backend.
- **node-cron**
  - Scheduled jobs (e.g., RFQ auto-close tasks).
- **CORS + dotenv**
  - Cross-origin API access and environment configuration.

---

## 3) Database Stack

- **MySQL (localhost:3306)**
  - Primary relational database used by the backend.
- **MySQL Workbench**
  - GUI client used to create/manage schema and run SQL queries locally.
- **Sequelize Migrations**
  - Version-controlled schema evolution (`backend/migrations`).

---

## 4) Lovable & Integrations

- **Lovable integration present** (`src/integrations/lovable/index.ts`).
- **@lovable.dev/cloud-auth-js** is included in frontend dependencies.
- **Supabase client package is present** (`@supabase/supabase-js` and `src/integrations/supabase/*`) for integration support in the project structure.

---

## 5) Testing & Quality Tooling

### Frontend
- **Vitest + Testing Library + jsdom**
  - Unit/component testing setup.
- **ESLint (v9) + TypeScript ESLint**
  - Linting and code quality checks.

### Backend
- **Nodemon**
  - Auto-restart during backend development.
- **Utility test/debug scripts** in `backend/` (e.g., `test_security.js`, `inspect-db.js`).

---

## 6) Local Development Runtime

- **Frontend:** `http://localhost:5173`
- **Backend API:** `http://localhost:5000`
- **Database:** `localhost:3306` (MySQL)

---

## 7) Summary (Your Stated Setup)

Based on your setup description, your core stack is:

- **Lovable (project/dev workflow)**
- **Frontend:** React + TypeScript + Vite + Tailwind + shadcn/ui
- **Backend:** Node.js + Express + Sequelize
- **Database:** MySQL (managed through MySQL Workbench)

