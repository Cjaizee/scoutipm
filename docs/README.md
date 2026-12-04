<p align="center">
  <img src="../client/public/banner.png" alt="ScoutIPM - Spot crop pests early. Act with IPM-first guidance." width="100%">
</p>

<p align="center">
  <i>A mobile-friendly field scouting and pest management companion for Philippine farms<br>
  Photo-first AI diagnosis · IPM-first recommendations · Works offline</i>
</p>

<div align="center">

![React](https://img.shields.io/badge/React-14503f?style=for-the-badge&logo=react&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-1d6b57?style=for-the-badge&logo=vite&logoColor=white)
![Tailwind](https://img.shields.io/badge/Tailwind_CSS-14503f?style=for-the-badge&logo=tailwindcss&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-1d6b57?style=for-the-badge&logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-14503f?style=for-the-badge&logo=express&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-1d6b57?style=for-the-badge&logo=postgresql&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-14503f?style=for-the-badge&logo=prisma&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-1d6b57?style=for-the-badge&logo=supabase&logoColor=white)
![Gemini](https://img.shields.io/badge/Gemini_API-14503f?style=for-the-badge&logo=googlegemini&logoColor=white)


<br>

[About](#-about-scoutipm) &nbsp;·&nbsp; [Features](#-features) &nbsp;·&nbsp; [How the AI Works](#how-the-ai-works) &nbsp;·&nbsp; [System Architecture](#system-architecture) &nbsp;·&nbsp; [Screenshots](#-a-peek-at-the-app) &nbsp;·&nbsp; [Run it](#run-it-locally) &nbsp;·&nbsp; [Team](#the-team)

</div>

---

# 🌿 About ScoutIPM

> *Spot crop pests early. Act with IPM-first guidance.* A lightweight, digital replacement for paper scouting logs.

**ScoutIPM** is a **web-based field scouting app** for people who walk the rows. Snap a photo of a damaged leaf, pick the crop and field, rate how bad it is, and ScoutIPM returns an **AI-assisted diagnosis** with a confidence score when available and **Integrated Pest Management (IPM)** guidance, with cultural and biological options considered before chemical ones.

ScoutIPM runs in a mobile browser. With the app already open, scouts can save reports and photos offline. The app queues uploads in IndexedDB and retries when connectivity returns. Admins can review flagged diagnoses in the AI Review queue.

<table>
<tr>
<td width="62%">

### What ScoutIPM is built to do

- **Report** a pest or disease sighting with a photo, crop, field, severity, GPS, and notes
- **Diagnose** with AI that gives a likely cause, a confidence score, and IPM recommendations
- **Keep scouting offline** and sync automatically when back online
- **Share** one activity log for reports each account is allowed to view
- **Summarize** reports by pest type, crop, severity, and time
- **Flag** high-severity cases so supervisors can act quickly
- **Control access** with separate admin and scout roles

</td>
<td width="38%" valign="top">

### Who it is for

- Farm scouts and technicians
- Farm supervisors and managers
- Small-to-medium agricultural cooperatives
- Agriculture students and researchers

<sub><i>Built around the crops common in the Philippines: Rice, Corn, Tomato, and Banana, plus an "Other" option.</i></sub>

</td>
</tr>
</table>

> [!WARNING]
> ### AI is a decision aid, not an agronomist
> ScoutIPM shows a **confidence score** when available for a completed assessment. Reports below your confidence threshold are marked **Low confidence** and the scout is asked to confirm with an agronomist before acting, especially before applying any chemical control.

---

# ✨ Features

| Feature | What it does |
|---|---|
| **Field Report Form** | Pick a field and crop, choose a pest category, rate severity from 1 to 5, add notes, attach a photo, and capture GPS. Use the phone camera directly or upload from the gallery. |
| **AI Diagnosis & IPM Advice** | Completed assessments can include a likely cause, a confidence score, and recommended actions, generated per report from the photo, notes, and crop context. |
| **On-Topic AI** | Results that are not about crop pests are marked **Not relevant** instead of producing unrelated advice. Failed runs are marked **Failed** and can be retried. |
| **Pest Case Monitoring** | Record follow-up observations, actions taken, severity, and an optional next visit date. Track Open, Monitoring, and Resolved cases. |
| **AI Review Queue** | Admins see unreviewed reports with failed, rejected, or low-confidence AI results in one place. |
| **Offline Mode** | Reports are saved on the device when signal drops and sync automatically when the connection returns. The offline queue shows connection and sync status. |
| **Shared Activity Log** | Visible reports in one searchable list with photo, field, crop, pest, severity, AI status, scout, and date. Filter by field, crop, severity, status, and date range. |
| **Admin Dashboard** | Reports over time, reports by pest, reports by crop, and key numbers: total reports, active scouts, high-severity cases, average confidence, low-confidence results, and failed diagnoses. |
| **Reports Map** | Every geotagged report appears on a map, colored by severity. Reports without GPS are counted and left off the map. |
| **High-Severity Cases** | A dedicated table of the most serious sightings with AI confidence and a one-click **Review** action. |
| **Monthly CSV Export** | Choose a month and export the data for cooperative records or research. |
| **Field Management** | Register farm fields with crop and location, then edit or remove them. Each field shows how many reports it has. |
| **User Management** | Admins create accounts, change roles, and control who can sign in. Self-registration is disabled by default and can be enabled in Admin Settings. |
| **Admin Settings** | Set the low-confidence threshold, the severity level that triggers alerts, language defaults, and whether new registrations are allowed. |
| **English & Tagalog** | Switch the interface between English and Tagalog. AI diagnosis text can follow the interface language or use its own setting. |
| **Light & Dark Mode** | One-tap theme toggle in the sidebar. |

---

# Find Your Way

The sidebar keeps everything one tap away, with **New Report** always at the top.

| Page | What you will find |
|---|---|
| **New Report** | The field report form with camera and photo upload |
| **Dashboard** | Charts, key numbers, the reports map, and high-severity cases |
| **Reports** | The shared activity log with filters and search |
| **Fields** | Registered farm fields and crop assignments |
| **Users** | Create accounts, change roles, and manage access *(admin)* |
| **AI Review** | Reports that need a human to check the AI result *(admin)* |
| **Settings** | Thresholds, alerts, language defaults, and registration control *(admin)* |

---

# How the AI Works

```mermaid
flowchart TD
    IN["Field report<br/><i>Photo, crop, category, severity, and notes</i>"]
    IN --> API["Express API<br/><i>Save report with pending diagnosis</i>"]
    API --> RET{"IPM retrieval configured?"}
    RET -->|Yes| KB["Search Pinecone for matching IPM profiles"]
    RET -->|No| AI["Request Gemini assessment"]
    KB -->|Include matches when available| AI
    AI --> DB["Save diagnosis status<br/><i>Completed, rejected, or failed</i>"]
    DB --> REPORT["Show diagnosis in Report Details"]
    DB -->|Unreviewed and flagged| REVIEW["Admin AI Review<br/><i>Low confidence, rejected, or failed</i>"]
```

The server sends the report photo, crop, category, severity, and notes to Gemini. If Pinecone retrieval is configured, the server looks up relevant IPM profiles using the crop, category, and notes and includes available matches in the Gemini request.

| Step | What happens |
| --- | --- |
| **1. Field report** | The scout submits a photo, crop, category, severity, and notes. |
| **2. Retrieve IPM profiles** | When Pinecone is configured, the API includes relevant profiles if it finds a match. |
| **3. Request an assessment** | Gemini uses the report details and any retrieved profiles to produce an assessment. |
| **4. Save and review** | The report shows the saved result. The Admin AI Review queue surfaces unreviewed low-confidence, failed, and rejected results. |

Completed results can include a likely cause, confidence score, and IPM guidance. Admin AI Review shows unreviewed results that are low-confidence, failed, or rejected.

## Case monitoring

The original rating stays visible alongside the latest follow-up. The timeline below illustrates how one tomato case can change across visits.

| Visit | Status | Severity | Observation |
| --- | --- | --- | --- |
| Nov 20 | Open | 4/5 | Whiteflies observed on tomato leaves. |
| Nov 23 | Monitoring | 2/5 | Fewer whiteflies on the leaves inspected. |
| Nov 27 | Resolved | Unrated | No whiteflies seen during this visit. |

**When does an alert appear?** An active case is flagged when the latest measured severity increases from the previous rating or reaches the threshold in Admin Settings. For example, a rise from **2/5 to 3/5** triggers an alert even if the threshold is **4/5**. The first follow-up uses the original report as its baseline. Unrated visits are skipped in this comparison.

Resolving a case records the date and clears its active monitoring alert. If the issue returns, the scout can reopen the case and keep the previous observations in the timeline.

### Report access

| Capability | Scout | Admin |
| --- | --- | --- |
| View reports | Own reports and reports shared by other scouts | All reports |
| Read the follow-up history and add observations | Own reports | All reports |
| Create fields | Yes | Yes |
| Edit or remove fields | No | Yes |
| Manage accounts, review flagged AI results, and configure thresholds | No | Yes |

The **My reports** view shows only the signed-in scout’s submissions. **Shared reports** includes reports from other scouts. Admin-authored reports are visible to admins only. The photo endpoint checks the same access rules.

---

# 📸 A Peek at the App

<table>
<tr>
<td align="center">
<img src="screenshots/login%20(1).png" alt="Login and welcome screen" width="100%">
<br>
<b>Login</b>
<br>
<sub>Admins can create accounts. Self-registration depends on Admin Settings.</sub>
</td>
</tr>
</table>

<table>
<tr>
<td align="center">
<img src="screenshots/dashboard.png" alt="Admin dashboard" width="100%">
<br>
<b>Admin Dashboard</b>
<br>
<sub>Reports over time, by pest, and by crop, with key numbers and monthly CSV export.</sub>
</td>
</tr>
<tr>
<td align="center">
<img src="screenshots/dashboard-map.png" alt="Reports map and high-severity cases" width="100%">
<br>
<b>Map and High-Severity Cases</b>
<br>
<sub>Geotagged reports colored by severity, with links to open reports.</sub>
</td>
</tr>
</table>

<details open>
<summary><b>Reports &amp; Fields</b></summary>

<table>
<tr>
<td align="center">
<img src="screenshots/reports.png" alt="Shared reports activity log" width="100%">
<br>
<b>Reports</b>
<br>
<sub>Shared activity log with filters, search, severity, and AI status.</sub>
</td>
</tr>
<tr>
<td align="center">
<img src="screenshots/fields.png" alt="Registered fields" width="100%">
<br>
<b>Fields</b>
<br>
<sub>Registered farms with crop, location, and report counts.</sub>
</td>
</tr>
</table>
</details>

<details open>
<summary><b>Admin Tools</b></summary>

<table>
<tr>
<td align="center">
<img src="screenshots/ai-review.png" alt="AI Review queue" width="100%">
<br>
<b>AI Review</b>
<br>
<sub>Failed, rejected, and low-confidence results waiting for human review.</sub>
</td>
</tr>
<tr>
<td align="center">
<img src="screenshots/users.png" alt="User management" width="100%">
<br>
<b>Users</b>
<br>
<sub>Create accounts, change roles, and control who can sign in.</sub>
</td>
</tr>
<tr>
<td align="center">
<img src="screenshots/settings%20(1).png" alt="Admin settings" width="100%">
<br>
<b>Settings</b>
<br>
<sub>Confidence threshold, severity alerts, language defaults, and registration control.</sub>
</td>
</tr>
</table>
</details>

---

# Design & Usability

ScoutIPM is built for people working outdoors on a phone, often in sunlight, with gloves, and with weak signal. The interface stays calm, high-contrast, and quick to scan.

<table>
<tr>
<td width="50%" valign="top">

### Look & feel

- **Forest-green palette:** deep green surfaces with bright green accents for actions
- **Color-coded severity:** Low, Mild, Moderate, High, and Critical chips are readable at a glance
- **Clear AI status:** Done, Failed, Low confidence, and Not relevant each have their own badge
- **Light and dark** appearance
- **Bilingual:** English and Tagalog toggle, always in the sidebar

</td>
<td width="50%" valign="top">

### Usability choices

- **Phone first:** mobile-friendly layouts for reporting and reviewing cases
- **Camera ready:** the photo input opens the phone camera directly
- **Always know your connection:** a banner says whether you are online or saving locally
- **Honest limits:** confidence scores and a prompt to confirm with an agronomist
- **Admin control:** thresholds and alerts are adjustable without touching code

</td>
</tr>
</table>

| Screen | Design focus |
|---|---|
| **New Report** | One short form: field, crop, category, severity, notes, photo |
| **Dashboard** | The numbers supervisors ask about first, with a map for where problems are |
| **Reports** | Fast filters and search so one report is easy to find |
| **AI Review** | A short queue of only the results that need a human |
| **Fields** | A table with an always-visible add form beside it |
| **Settings** | Plain-language explanations under every control, such as what the 60% threshold does |

---

# System Architecture

```mermaid
flowchart LR
    U([Scout or Admin]) --> A["ScoutIPM<br/><i>React and Vite client</i>"]
    A --> API["Express REST API<br/><i>JWT authentication and role permissions</i>"]
    A -.-> L[("IndexedDB<br/><i>Queue new reports while offline</i>")]
    L -.->|Sync after reconnecting| A
    API --> DB[("PostgreSQL via Prisma<br/><i>Accounts, fields, reports, diagnoses, and follow-ups</i>")]
    API --> ST["Private Supabase Storage<br/><i>Report photos</i>"]
    API --> S["Diagnosis service"]
    S --> AI["Gemini API"]
    S -.-> KB[("Optional Pinecone IPM profiles")]
```


**Scout or admin → React client → Express REST API**

| Component | What it connects to |
| --- | --- |
| **React client** | Uses IndexedDB to queue new reports offline and sends them to the API when connectivity returns. |
| **Express REST API** | Verifies account sessions and permissions, reads and writes PostgreSQL through Prisma, and serves authorized photos from Supabase Storage. |
| **Diagnosis service** | Requests assessments from Gemini and can retrieve IPM profiles from Pinecone. |

| Layer | Technology |
| --- | --- |
| Web client | React, Vite, React Router, CSS |
| API and validation | Node.js, Express, Zod |
| Accounts | Server-issued JWTs and bcrypt password hashing |
| Data and photos | PostgreSQL through Prisma, private Supabase Storage |
| Offline queue | IndexedDB |
| Charts and map | Recharts, Leaflet, OpenStreetMap |
| AI | Gemini with optional Pinecone retrieval |

<details>
<summary>Project structure</summary>

```text
client/src/       React app, map, case monitoring, and offline queue
server/src/       Express API, route handlers, and authentication
server/services/  Gemini diagnosis and optional retrieval
server/prisma/    Database schema, migrations, and seed script
docs/             Project documentation
```

</details>

<details>
<summary>API routes</summary>

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/api/auth/login` | Sign in |
| GET | `/api/auth/me` | Get the current account |
| POST | `/api/auth/register` | Self-register when enabled in Settings |
| POST | `/api/admin/users` | Create an account as an admin |
| GET, POST | `/api/fields` | List or create fields |
| GET, POST | `/api/reports` | List visible reports or submit a new report |
| GET | `/api/reports/:id` | View a report |
| GET | `/api/reports/:id/photo` | Retrieve an authorized photo |
| POST | `/api/reports/:id/retry` | Retry diagnosis |
| POST | `/api/reports/:id/review` | Mark an AI result as reviewed |
| GET, POST | `/api/reports/:id/follow-ups` | Read the timeline or save a follow-up |
| GET | `/api/dashboard` | Load dashboard data |

</details>

---

# 🔒 Safety & Privacy

Field data is a cooperative's working record, so ScoutIPM keeps access deliberate.

- The Express API verifies passwords with bcrypt and requires valid JWTs on protected routes.
- **Admin and scout roles are separate.** Only admins can manage users, review AI results, and change settings.
- **Self-registration is disabled by default.** Admins can create accounts and enable registration in Settings.
- **The AI is checked, not trusted blindly.** Low-confidence, failed, and off-topic results are flagged for review.
- **Completed assessments can carry a confidence score** and a reminder to confirm with an agronomist.
- **Costs are controlled.** Images are resized before upload and diagnosis requests are rate-limited.
- Keys and credentials stay in environment variables and are never committed.

---

# Run It Locally

Use Node.js 22.12 or later and npm, a PostgreSQL development database, a Supabase project with a private storage bucket, and a Gemini API key.

### 1. Clone the repository

```bash
git clone https://github.com/Cjaizee/scoutipm.git
cd scoutipm
```

### 2. Configure the server

From the repository root, run the following in PowerShell.

```powershell
cd server
npm install
Copy-Item .env.example .env
```

Fill in `server/.env` before starting the server. Keep credentials out of version control.

| Variables | Purpose |
| --- | --- |
| `DATABASE_URL`, `DIRECT_URL` | Prisma application and migration connections |
| `JWT_SECRET` | Private signing secret for account sessions |
| `SUPABASE_URL`, `SUPABASE_SERVICE_KEY` | Server access to Supabase Storage |
| `SUPABASE_BUCKET` | Private photo bucket, typically `report-photos` |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Gemini credentials and a model available to your project |
| `PORT`, `CLIENT_ORIGIN` | Set to `3002` and `http://localhost:5173` for the included Vite proxy |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME` | Set before seeding the first administrator |

For an empty development database, apply the committed migrations, generate Prisma Client, and seed the first administrator.

```powershell
npx prisma migrate deploy
npx prisma generate
npx prisma db seed
npm run dev
```

### 3. Start the client

Open another terminal at the repository root.

```powershell
cd client
npm install
npm run dev
```

Open [ScoutIPM on localhost](http://localhost:5173). The development server forwards `/api` requests to the Express backend on port 3002.

### Verify the connection

Open [the API health endpoint](http://localhost:3002/api/health) and check the `mode` field. A value of `sandbox` means the server is using in-memory data. For the database-backed workflow, check `DATABASE_URL` and make sure `USE_DEV_SANDBOX` is disabled.

<details>
<summary>Optional IPM knowledge base</summary>

To use an existing Pinecone index of IPM profiles, set `PINECONE_API_KEY`, `PINECONE_INDEX`, and `GEMINI_EMBED_MODEL` on the server. Set `PINECONE_NAMESPACE` if the index uses a namespace. The server can request a Gemini assessment without retrieved profiles.

</details>

---

# Limitations & Testing

### Limitations

- AI diagnosis can be wrong, so it always needs human confirmation
- Accuracy depends on photo quality, lighting, and the crops covered
- AI diagnosis needs an internet connection, even though reports can be saved offline
- Reports without GPS cannot appear on the map
- Poor rural connectivity can slow photo uploads
- AI costs depend on usage, so limits and image size caps apply

### Testing

Run `node --test test/*.test.js` from `server`. Run `npm run test:offline` from `client` to build the app and run the Playwright suite in Chrome. The browser suite covers offline report sync, settings, user management, and case monitoring.

### Roadmap

- [ ] Push alerts for high-severity reports
- [ ] More crops, pests, and diseases in the IPM knowledge base
- [ ] PDF reports for cooperative meetings
- [ ] Smarter offline sync for large photo queues
- [ ] More interface languages

---

# Team Workflow

- **Branches:** `main` is stable, `dev` is for integration, and features live on branches like `feature/report-form`.
- **Pull requests:** every change gets a PR and at least one teammate review.
- **Syncs:** a short weekly sync and a quick integration check every 2 to 3 days.
- **Tasks:** tracked on GitHub Projects or Trello.
- **API contract first:** the team agreed on endpoints early and used mock data so nobody was blocked.

---

# The Team

From first field photo to first AI diagnosis, meet the people behind ScoutIPM.

<table>
<tr>
<td align="center" width="33%">
<a href="https://github.com/Cjaizee"><img src="https://github.com/Cjaizee.png?size=200" width="100" alt="Carl Cueto"></a><br>
<b>Carl Cueto</b><br>
<a href="https://github.com/Cjaizee">@Cjaizee</a><br>
<sub>Full-stack &amp; AI</sub>
</td>
<td align="center" width="33%">
<a href="https://github.com/loyditech"><img src="https://github.com/loyditech.png?size=200" width="100" alt="Mark John Loyd Ncinas"></a><br>
<b>Mark John Loyd Ncinas (JL)</b><br>
<a href="https://github.com/loyditech">@loyditech</a><br>
<sub>Full-stack &amp; Security </sub>
</td>
<td align="center" width="33%">
<a href="https://github.com/Aiahtots"><img src="https://github.com/Aiahtots.png?size=200" width="100" alt="John Christian N. De Castro"></a><br>
<b>John Christian N. De Castro (JC)</b><br>
<a href="https://github.com/Aiahtots">@Aiahtots</a><br>
<sub>Frontend Developer</sub>
</td>
</tr>
</table>

---

# 🌱 Acknowledgment

We would like to thank our instructor for guiding us throughout the development of ScoutIPM. The feedback we received helped us refine the project and think more carefully about how scouts record observations, revisit past reports, and follow up on pest incidents in the field.

We are also grateful to the scouts, farmers, classmates, and testers who took the time to try ScoutIPM and share their honest feedback. Their comments helped us see where the reporting process could be clearer and where the app could better support people working in the field, especially when internet access is limited. We appreciate everyone who contributed their time and experience to help us improve the project.
