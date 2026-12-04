<p align="center">
  <img src="docs/banner.svg" alt="ScoutIPM - Spot crop pests early. Act with IPM-first guidance." width="100%">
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

![Languages](https://img.shields.io/badge/Speaks-English_%C2%B7_Tagalog-f2a65a?style=flat-square)
![PWA](https://img.shields.io/badge/PWA-Installable_%C2%B7_Offline_Ready-2c9b7f?style=flat-square&logo=pwa&logoColor=white)
![Roles](https://img.shields.io/badge/Roles-Admin_%C2%B7_Scout-2c9b7f?style=flat-square)
![Crops](https://img.shields.io/badge/Crops-Rice_%C2%B7_Corn_%C2%B7_Tomato_%C2%B7_Banana-2c9b7f?style=flat-square)
![Maps](https://img.shields.io/badge/Maps-Leaflet_%2B_OpenStreetMap-8ee6cf?style=flat-square&labelColor=14503f)

<br>

[About](#-about-scoutipm) &nbsp;·&nbsp; [Features](#-features) &nbsp;·&nbsp; [How the AI Works](#-how-the-ai-works) &nbsp;·&nbsp; [Screenshots](#-a-peek-at-the-app) &nbsp;·&nbsp; [Run it](#-run-it-locally) &nbsp;·&nbsp; [Team](#-the-team)

</div>

<img src="docs/divider.svg" width="100%" alt="">

# 🌿 About ScoutIPM

> *Spot crop pests early. Act with IPM-first guidance.* A lightweight, digital replacement for paper scouting logs.

**ScoutIPM** is a **web-based field scouting app** for people who walk the rows. Snap a photo of a damaged leaf, pick the crop and field, rate how bad it is, and ScoutIPM returns an **AI-assisted diagnosis** with a confidence score and **Integrated Pest Management (IPM)** steps, with cultural and biological options considered before chemical ones.

It runs in any phone browser with **no app install required**, can be added to the home screen as a **PWA**, and keeps working when the signal drops. Reports saved offline sync automatically once the phone is back online. Supervisors get a shared activity log, a dashboard, and an **AI Review** queue for results that need a second look.

<table>
<tr>
<td width="62%">

### 🎯 What ScoutIPM is built to do

- 📸 **Report** a pest or disease sighting with a photo, crop, field, severity, GPS, and notes
- 🤖 **Diagnose** with AI that gives a likely cause, a confidence score, and IPM recommendations
- 📶 **Keep scouting offline** and sync automatically when back online
- 🗂️ **Share** one activity log so every scout and manager sees the same picture
- 📊 **Summarize** reports by pest type, crop, severity, and time
- 🚨 **Flag** high-severity cases so supervisors can act quickly
- 🔒 **Control access** with separate admin and scout roles

</td>
<td width="38%" valign="top">

### 👩‍🌾 Who it is for

- Farm scouts and technicians
- Farm supervisors and managers
- Small-to-medium agricultural cooperatives
- Agriculture students and researchers

<sub><i>Built around the crops common in the Philippines: Rice, Corn, Tomato, and Banana, plus an "Other" option.</i></sub>

</td>
</tr>
</table>

> [!WARNING]
> ### 🌾 AI is a decision aid, not an agronomist
> ScoutIPM shows a **confidence score** with every diagnosis. Reports below your confidence threshold are marked **Low confidence** and the scout is asked to confirm with an agronomist before acting, especially before applying any chemical control.

<img src="docs/divider.svg" width="100%" alt="">

# ✨ Features

| | Feature | What it does |
|:---:|---|---|
| 📝 | **Field Report Form** | Pick a field and crop, choose a pest category, rate severity from 1 to 5, add notes, attach a photo, and capture GPS. Use the phone camera directly or upload from the gallery. |
| 🤖 | **AI Diagnosis & IPM Advice** | Each report gets a likely cause, a confidence score, and recommended actions, generated per report from the photo, notes, and crop context. |
| 🛡️ | **On-Topic AI** | Results that are not about crop pests are marked **Not relevant** instead of producing unrelated advice. Failed runs are marked **Failed** and can be retried. |
| 🔍 | **AI Review Queue** | Admins see unreviewed reports with failed, rejected, or low-confidence AI results in one place. |
| 📶 | **Offline Mode** | Reports are saved on the device when signal drops and sync automatically when the connection returns. A banner always shows whether you are online. |
| 📋 | **Shared Activity Log** | All reports in one searchable list with photo, field, crop, pest, severity, AI status, scout, and date. Filter by field, crop, severity, status, and date range. |
| 📊 | **Admin Dashboard** | Reports over time, reports by pest, reports by crop, and key numbers: total reports, active scouts, high-severity cases, average confidence, low-confidence results, and failed diagnoses. |
| 🗺️ | **Reports Map** | Every geotagged report appears on a map, colored by severity. Reports without GPS are counted and left off the map. |
| 🚨 | **High-Severity Cases** | A dedicated table of the most serious sightings with AI confidence and a one-click **Review** action. |
| 📤 | **Monthly CSV Export** | Choose a month and export the data for cooperative records or research. |
| 🌱 | **Field Management** | Register farm fields with crop and location, then edit or remove them. Each field shows how many reports it has. |
| 👥 | **User Management** | Admins create accounts, change roles, and control who can sign in. Public sign-up is closed. |
| ⚙️ | **Admin Settings** | Set the low-confidence threshold, the severity level that triggers alerts, language defaults, and whether new registrations are allowed. |
| 🌐 | **English & Tagalog** | Switch the interface between English and Tagalog. AI diagnosis text can follow the interface language or use its own setting. |
| 🌙 | **Light & Dark Mode** | One-tap theme toggle in the sidebar. |

<img src="docs/divider.svg" width="100%" alt="">

# 🧭 Find Your Way

The sidebar keeps everything one tap away, with **New Report** always at the top.

| | Page | What you will find |
|:---:|---|---|
| ➕ | **New Report** | The field report form with camera and photo upload |
| 📊 | **Dashboard** | Charts, key numbers, the reports map, and high-severity cases |
| 📋 | **Reports** | The shared activity log with filters and search |
| 🌱 | **Fields** | Registered farm fields and crop assignments |
| 👥 | **Users** | Create accounts, change roles, and manage access *(admin)* |
| ✨ | **AI Review** | Reports that need a human to check the AI result *(admin)* |
| ⚙️ | **Settings** | Thresholds, alerts, language defaults, and registration control *(admin)* |

<img src="docs/divider.svg" width="100%" alt="">

# 🤖 How the AI Works

ScoutIPM does not just ask a model "what is this?". It combines what the model **sees** with what the scout **knows**, then grounds the answer in a **Philippine IPM knowledge base** before it reaches the screen.

```mermaid
flowchart TD
    IN["📸 Field input<br/><i>photo + crop + category + severity + notes</i>"]
    IN --> V["👁️ Vision model<br/><i>extracts visual patterns and candidate diagnoses</i>"]
    IN --> M["📝 Metadata and notes<br/><i>crop, plant part, season, location</i>"]
    V --> R
    M --> R["📚 Vector retrieval<br/><i>embedded IPM guides: PhilRice, DA-BPI, PCAARRD</i>"]
    R --> G["🧠 Grounding and reasoning LLM<br/><i>validated cause, confidence, localized IPM steps</i>"]
    G --> C{"Confidence above<br/>the threshold?"}
    C -- "Yes" --> D["✅ Done<br/><i>shown to the scout</i>"]
    C -- "No" --> Q["🔍 AI Review queue<br/><i>marked Low confidence</i>"]
    G -. "unrelated input" .-> N["🚫 Not relevant"]
```

| | Step | What happens |
|:---:|---|---|
| 👁️ | **See** | A vision model reads the photo and proposes likely pests or diseases. |
| 📝 | **Understand** | Crop, plant part, severity, location, and notes narrow the candidates. |
| 📚 | **Ground** | The best matches are checked against embedded IPM guides from PhilRice, DA-BPI, and PCAARRD. |
| 🧠 | **Recommend** | The model returns the likely cause, a confidence score, and IPM steps in three layers: **cultural**, **biological**, and **chemical**. |
| 🛡️ | **Guard** | Low-confidence, failed, and off-topic results are flagged for review instead of being trusted blindly. |

<img src="docs/divider.svg" width="100%" alt="">

# 📸 A Peek at the App

<table>
<tr>
<td align="center">
<img src="docs/screenshots/login.png" alt="Login and welcome screen" width="100%">
<br>
<b>Login</b>
<br>
<sub>Accounts are created by admins, so there is no public sign-up.</sub>
</td>
</tr>
</table>

<table>
<tr>
<td align="center">
<img src="docs/screenshots/dashboard.png" alt="Admin dashboard" width="100%">
<br>
<b>Admin Dashboard</b>
<br>
<sub>Reports over time, by pest, and by crop, with key numbers and monthly CSV export.</sub>
</td>
</tr>
<tr>
<td align="center">
<img src="docs/screenshots/dashboard-map.png" alt="Reports map and high-severity cases" width="100%">
<br>
<b>Map and High-Severity Cases</b>
<br>
<sub>Geotagged reports colored by severity, with one-click review.</sub>
</td>
</tr>
</table>

<details open>
<summary><b>📋 Reports & Fields</b></summary>

<table>
<tr>
<td align="center">
<img src="docs/screenshots/reports.png" alt="Shared reports activity log" width="100%">
<br>
<b>Reports</b>
<br>
<sub>Shared activity log with filters, search, severity, and AI status. Diagnoses can include local names.</sub>
</td>
</tr>
<tr>
<td align="center">
<img src="docs/screenshots/fields.png" alt="Registered fields" width="100%">
<br>
<b>Fields</b>
<br>
<sub>Registered farms with crop, location, and report counts.</sub>
</td>
</tr>
</table>
</details>

<details open>
<summary><b>🛡️ Admin Tools</b></summary>

<table>
<tr>
<td align="center">
<img src="docs/screenshots/ai-review.png" alt="AI Review queue" width="100%">
<br>
<b>AI Review</b>
<br>
<sub>Failed, rejected, and low-confidence results waiting for human review.</sub>
</td>
</tr>
<tr>
<td align="center">
<img src="docs/screenshots/users.png" alt="User management" width="100%">
<br>
<b>Users</b>
<br>
<sub>Create accounts, change roles, and control who can sign in.</sub>
</td>
</tr>
<tr>
<td align="center">
<img src="docs/screenshots/settings.png" alt="Admin settings" width="100%">
<br>
<b>Settings</b>
<br>
<sub>Confidence threshold, severity alerts, language defaults, and registration control.</sub>
</td>
</tr>
</table>
</details>

<img src="docs/divider.svg" width="100%" alt="">

# 🎨 Design & Usability

ScoutIPM is built for people working outdoors on a phone, often in sunlight, with gloves, and with weak signal. The interface stays calm, high-contrast, and quick to scan.

<table>
<tr>
<td width="50%" valign="top">

### 🌿 Look & feel

- **Forest-green palette:** deep green surfaces with bright green accents for actions
- **Color-coded severity:** Low, Mild, Moderate, High, and Critical chips are readable at a glance
- **Clear AI status:** Done, Failed, Low confidence, and Not relevant each have their own badge
- **Light and dark** appearance
- **Bilingual:** English and Tagalog toggle, always in the sidebar

</td>
<td width="50%" valign="top">

### 🧠 Usability choices

- **Phone first:** works in any mobile browser, installable as a PWA
- **Camera ready:** the photo input opens the phone camera directly
- **Always know your connection:** a banner says whether you are online or saving locally
- **Honest limits:** confidence scores and a prompt to confirm with an agronomist
- **Admin control:** thresholds and alerts are adjustable without touching code

</td>
</tr>
</table>

| Screen | Design focus |
|---|---|
| ➕ **New Report** | One short form: field, crop, category, severity, notes, photo |
| 📊 **Dashboard** | The numbers supervisors ask about first, with a map for where problems are |
| 📋 **Reports** | Fast filters and search so one report is easy to find |
| ✨ **AI Review** | A short queue of only the results that need a human |
| 🌱 **Fields** | A table with an always-visible add form beside it |
| ⚙️ **Settings** | Plain-language explanations under every control, such as what the 60% threshold does |

<img src="docs/divider.svg" width="100%" alt="">

# 🏗️ System Architecture

```mermaid
flowchart LR
    U([🧑‍🌾 Scout or Admin]) --> A["📱 ScoutIPM<br/><i>React PWA</i>"]

    A --> AU["🔐 Supabase Auth<br/><i>login and roles</i>"]
    A --> API["⚙️ Express REST API<br/><i>Node.js</i>"]
    A -. "offline" .-> L[("💾 On-device queue<br/><i>syncs when online</i>")]

    API --> DB[("🗄️ PostgreSQL<br/><i>via Prisma</i>")]
    API --> ST["🖼️ Supabase Storage<br/><i>report photos</i>"]
    API --> AI["✨ Gemini API<br/><i>diagnosis and IPM advice</i>"]
    AI --> KB[("📚 IPM knowledge base<br/><i>embedded guides</i>")]
```

**ScoutIPM as a web system**

| | Concern | How ScoutIPM handles it |
|:---:|---|---|
| 📱 | **Client** | React PWA built with Vite, styled with Tailwind CSS, routed with React Router |
| 🔐 | **Accounts** | Supabase Auth with JWT-protected routes and separate admin and scout roles |
| ⚙️ | **API** | Node.js and Express REST API |
| 💾 | **Data** | PostgreSQL with Prisma for users, fields, reports, and diagnoses |
| 🖼️ | **Photos** | Supabase Storage, with images compressed before upload for weak connections |
| 🤖 | **AI** | Gemini API through a dedicated `aiService` module, grounded in an IPM knowledge base |
| 📶 | **Offline** | Service worker caching and a local report queue that syncs automatically |
| 📊 | **Charts** | Recharts or Chart.js for the dashboard, Leaflet and OpenStreetMap for the map |

### 🧰 Tech Stack

| Layer | Technology |
|---|---|
| **Frontend** | React, Vite, Tailwind CSS, React Router |
| **Mobile-friendliness** | PWA (installable, offline caching) |
| **Backend** | Node.js, Express |
| **Database** | PostgreSQL (Supabase or Neon), Prisma ORM |
| **Auth** | Supabase Auth |
| **Image storage** | Supabase Storage |
| **AI** | Gemini API |
| **Charts** | Recharts or Chart.js |
| **Map** | Leaflet, OpenStreetMap |

<details>
<summary><b>📁 Project structure</b></summary>

```
scoutipm/
├── client/                  # React app (Vite)
│   ├── src/
│   │   ├── pages/           # dashboard, reports, new report, fields, users, ai review, settings
│   │   ├── components/      # tables, charts, map, badges, shared UI
│   │   ├── context/         # auth and language
│   │   └── main.jsx
│   └── public/              # PWA manifest and icons
├── server/                  # Express API
│   ├── routes/              # auth, fields, reports, dashboard, users, settings
│   ├── services/
│   │   └── aiService.js     # Gemini diagnosis and IPM recommendations
│   ├── prisma/              # schema and migrations
│   └── index.js
├── docs/                    # README images, screenshots, API contract, proposal
└── README.md
```

> Update this tree to match your real folders.

</details>

<details>
<summary><b>🗄️ Data model (starting point)</b></summary>
<br>

Adjust the names to match your Prisma schema.

| Table | Holds |
|---|---|
| `users` | id, name, email, role (`scout` or `admin`), createdAt |
| `fields` | id, name, crop, location, createdBy |
| `reports` | id, scoutId, fieldId, pestCategory, severity (1 to 5), notes, photoUrl, latitude, longitude, createdAt |
| `diagnoses` | id, reportId, likelyCause, confidence, recommendedAction, rawResponse, createdAt |

</details>

<details>
<summary><b>🔌 API contract</b></summary>
<br>

| Method | Endpoint | Purpose |
|---|---|---|
| `POST` | `/api/auth/register` | Create an account (admin only) |
| `POST` | `/api/auth/login` | Log in and receive a token |
| `GET` | `/api/auth/me` | Current user and role |
| `GET` `POST` | `/api/fields` | List or add fields |
| `GET` | `/api/reports` | List reports with filters: field, crop, severity, date |
| `POST` | `/api/reports` | Create a report with photo upload |
| `POST` | `/api/reports/:id/diagnose` | Run the AI diagnosis for a report |
| `GET` | `/api/dashboard/summary` | Counts by pest, crop, and severity, plus the trend over time |

</details>

<img src="docs/divider.svg" width="100%" alt="">

# 🔒 Safety & Privacy

Field data is a cooperative's working record, so ScoutIPM keeps access deliberate.

- 🔐 People sign in with Supabase Auth, and protected routes require a valid token.
- 🧑‍💼 **Admin and scout roles are separate.** Only admins can manage users, review AI results, and change settings.
- 🚪 **Public sign-up is closed.** Admins create accounts and can turn registration on or off in Settings.
- 🤖 **The AI is checked, not trusted blindly.** Low-confidence, failed, and off-topic results are flagged for review.
- 🌾 **Every diagnosis carries a confidence score** and a reminder to confirm with an agronomist.
- 💸 **Costs are controlled.** Images are resized before upload and AI requests are rate-limited per user.
- 🔑 Keys and credentials stay in environment variables and are never committed.

<img src="docs/divider.svg" width="100%" alt="">

# 🚀 Run It Locally

### 📋 Requirements

- 💚 **Node.js** (LTS) and **npm**
- 🐘 A **PostgreSQL** database from [Supabase](https://supabase.com/) or [Neon](https://neon.tech/)
- 🔐 A **Supabase project** for Auth and Storage
- ✨ A **Gemini API key** from [Google AI Studio](https://aistudio.google.com/)
- 🛠️ **VS Code** or any editor you like

### 🛠️ Setup

**1️⃣ Clone the repository**
```bash
git clone https://github.com/Cjaizee/scoutipm.git
cd scoutipm
```

**2️⃣ Set up the server**
```bash
cd server
npm install
cp .env.example .env     # then fill in your values
npx prisma migrate dev
npm run dev
```

**3️⃣ Set up the client** (in a second terminal)
```bash
cd client
npm install
cp .env.example .env     # then fill in your values
npm run dev
```

Open the address Vite prints, usually `http://localhost:5173`.

**4️⃣ Create the first admin**

Public sign-up is closed, so create your first admin account in your Supabase project (or with your seed script) and set its role to `admin`. After that, admins can add everyone else from **Users → Create account**.

| Variable | Used by | What it is |
|---|---|---|
| `DATABASE_URL` | server | PostgreSQL connection string |
| `SUPABASE_URL` | server, client | Your Supabase project URL |
| `SUPABASE_ANON_KEY` | client | Public Supabase key |
| `SUPABASE_SERVICE_ROLE_KEY` | server only | Private Supabase key, never expose it in the client |
| `GEMINI_API_KEY` | server only | Key for the Gemini API |
| `VITE_API_URL` | client | Address of the Express API |

> These names are examples. Match them to your `.env.example`.

> [!IMPORTANT]
> Never commit `.env` files, API keys, or service role keys to the repository.

<details>
<summary><b>📱 Testing on a real phone</b></summary>
<br>

1. Put your computer and phone on the same Wi-Fi network.
2. Start the client with `npm run dev -- --host` and open the network address on your phone.
3. Photo capture and offline mode work best on a deployed **HTTPS** build, since browsers only allow installing a PWA from a secure address.
4. To test offline mode, switch the phone to airplane mode, save a report, then reconnect and watch it sync.

</details>

<details>
<summary><b>🛠️ Common setup problems</b></summary>
<br>

| Problem | Try this |
|---|---|
| AI diagnosis shows **Failed** | Check `GEMINI_API_KEY`, your quota, and the server logs, then retry the diagnosis |
| Photo upload fails | Confirm the Supabase Storage bucket exists and allows uploads from the server |
| Prisma errors after pulling | Run `npx prisma generate` then `npx prisma migrate dev` |
| "Public sign-up is closed" | This is by design. Ask an admin to create your account |
| Client cannot reach the API | Check `VITE_API_URL` and that the server is running |
| Build errors after pulling | Delete `node_modules`, then run `npm install` again |

</details>

<img src="docs/divider.svg" width="100%" alt="">

# ⚠️ Limitations & Testing

<table>
<tr>
<td width="50%" valign="top">

### ⚠️ Limitations

- AI diagnosis can be wrong, so it always needs human confirmation
- Accuracy depends on photo quality, lighting, and the crops covered
- AI diagnosis needs an internet connection, even though reports can be saved offline
- Reports without GPS cannot appear on the map
- Poor rural connectivity can slow photo uploads
- AI costs depend on usage, so limits and image size caps apply

</td>
<td width="50%" valign="top">

### 🧪 Testing

| Type | Checks |
|---|---|
| ✅ API | Endpoints tested in Postman |
| 📱 Devices | Real Android and iOS browsers |
| 🤖 AI accuracy | Real pest photos of rice, corn, tomato, and banana, with correct results recorded |
| 🎨 Usability | 3 to 5 real or sample users |
| 🔐 Security | Role checks and protected routes |
| 📶 Offline | Save, reconnect, and sync |

</td>
</tr>
</table>

### 🗺️ Roadmap

- [ ] Push alerts for high-severity reports
- [ ] More crops, pests, and diseases in the IPM knowledge base
- [ ] PDF reports for cooperative meetings
- [ ] Smarter offline sync for large photo queues
- [ ] More interface languages

<img src="docs/divider.svg" width="100%" alt="">

# 🤝 Team Workflow

- 🌳 **Branches:** `main` is stable, `dev` is for integration, and features live on branches like `feature/report-form`.
- 🔍 **Pull requests:** every change gets a PR and at least one teammate review.
- 🗓️ **Syncs:** a short weekly sync and a quick integration check every 2 to 3 days.
- 📋 **Tasks:** tracked on GitHub Projects or Trello.
- 📜 **API contract first:** the team agreed on endpoints early and used mock data so nobody was blocked.

<img src="docs/divider.svg" width="100%" alt="">

# 👥 The Team

From first field photo to first AI diagnosis, meet the people behind ScoutIPM.

<table>
<tr>
<td align="center" width="33%">
<a href="https://github.com/Cjaizee"><img src="docs/team/carl.jpg" width="100" alt="Carl John T. Cueto"></a><br>
<b>Carl John T. Cueto</b><br>
<a href="https://github.com/Cjaizee">@Cjaizee</a><br>
<sub>🧠 Full-stack &amp; AI</sub>
</td>
<td align="center" width="33%">
<a href="https://github.com/loyditech"><img src="docs/team/jl.png" width="100" alt="Mark John Loyd Ncinas"></a><br>
<b>Mark John Loyd Ncinas (JL)</b><br>
<a href="https://github.com/loyditech">@your-handle</a><br>
<sub>⚙️ Full-stack &amp; Security</sub>
</td>
<td align="center" width="33%">
<a href="https://github.com/Aiahtots"><img src="docs/team/jc.jpg" width="100" alt="John Christian N. De Castro"></a><br>
<b>John Christian N. De Castro (JC)</b><br>
<a href="https://github.com/Aiahtots">@Aiahtots</a><br>
<sub>🎨 Frontend Developer</sub>
</td>
</tr>
</table>

<img src="docs/divider.svg" width="100%" alt="">

# 🌱 Acknowledgment

Building ScoutIPM was a challenging but meaningful experience, and it would not have come together without the people who supported us.

We sincerely thank our instructors for their guidance at every stage of development, and the scouts, farmers, classmates, and testers who tried ScoutIPM and shared honest feedback. We also thank the teams behind PhilRice, DA-BPI, and PCAARRD, whose published IPM guidance helps make recommendations like these possible.

<br>

<div align="center">

<i>ScoutIPM · Spot crop pests early. Act with IPM-first guidance.</i>
<br><br>
<b>Scout. Diagnose. Protect the harvest.</b> 🌾

</div>