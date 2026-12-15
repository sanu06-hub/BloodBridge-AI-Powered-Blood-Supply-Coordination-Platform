# BloodBridge 🩸

**BloodBridge** is an AI-powered blood supply coordination platform that connects **hospitals, blood banks, and blood donors** on a single real-time network.

The platform helps hospitals raise emergency blood requests, uses AI to prioritize requests, finds compatible donors, sends donor alerts, and provides live blood-bank inventory visibility.

---

## 🚀 Features

### 🏥 Emergency Blood Requests
- Create emergency blood requests with:
  - Patient name
  - Blood group
  - Required units
  - Urgency level
  - Hospital
  - City
  - Clinical notes
- AI automatically analyzes and prioritizes the request.
- Compatible donors are identified based on blood group, city, availability, and donation eligibility.

### 🤖 AI Triage
- Generates an AI priority score from **0–100**.
- Creates a short action summary for coordinators.
- Suggests next actions.
- Alerts compatible eligible donors.
- Supports re-running AI triage for existing requests.

### 🩸 Donor Management
- Donors can view their blood group and city.
- Shows donation eligibility based on a **90-day whole-blood donation interval**.
- Donors can enable/disable emergency alerts.
- View and schedule upcoming blood drives.
- View scheduled donations and mark completed donations.
- AI donation coach provides eligibility and preparation guidance.

### 🏦 Live Blood Inventory
- Blood-bank managers can view inventory by:
  - Blood bank
  - City
  - Blood group
  - Available units
- Low-stock blood groups are highlighted.
- Inventory updates are reflected in dashboards in real time.

### 🔔 Real-Time Donor Alerts
- Compatible donors receive notifications for matching blood requests.
- City-based matching is prioritized.
- If no eligible donor is found in the request's city, the system falls back to eligible donors elsewhere.
- Notifications can be marked as read.

### ✨ BloodBridge AI Assistant
The built-in AI assistant can answer questions using live platform data, such as:
- Which blood types are critically low?
- Which request should be handled first?
- Where can specific blood units be transferred from?

### 📊 Real-Time Dashboard
Requests, inventory, and notifications use Supabase real-time updates so users can work with current information instead of stale data.

---

## 👥 User Roles

BloodBridge supports three main roles:

| Role | Main Capabilities |
|---|---|
| **Donor** | Manage availability, check eligibility, schedule donations, view alerts, use AI donation coach |
| **Hospital Staff** | Create emergency blood requests, view requests, run AI triage, mark requests fulfilled |
| **Blood Bank Manager** | View and update blood inventory |

> **Note:** The "admin" role exists as an internal role and cannot be selected at signup.

---

## 🧠 Blood Compatibility

The application includes blood-group compatibility logic for donor matching.

Examples:

- **O-** → O-
- **O+** → O-, O+
- **A-** → O-, A-
- **A+** → O-, O+, A-, A+
- **B-** → O-, B-
- **B+** → O-, O+, B-, B+
- **AB-** → O-, A-, B-, AB-
- **AB+** → O-, O+, A-, A+, B-, B+, AB-, AB+

The system also checks donor availability and the 90-day donation eligibility window.

---

## 🛠️ Tech Stack

### Frontend
- React 19
- TypeScript
- TanStack Router
- TanStack React Query
- Tailwind CSS
- shadcn/ui / Radix UI
- Lucide React

### Backend & Database
- Supabase
- Supabase Authentication
- PostgreSQL
- Supabase Realtime

### AI
- Vercel AI SDK
- Server-side AI functions
- AI-powered request triage
- AI assistant
- AI donor coach

### Build Tools
- Vite
- TypeScript
- ESLint
- Prettier

---

## 📁 Project Structure

```text
BloodBridge/
├── public/
│   ├── favicon.ico
│   └── robots.txt
│
├── src/
│   ├── components/
│   │   ├── bloodbridge/
│   │   │   ├── AiAssistant.tsx
│   │   │   ├── DonorPanel.tsx
│   │   │   ├── InventoryPanel.tsx
│   │   │   ├── NewRequestDialog.tsx
│   │   │   ├── NotificationsPanel.tsx
│   │   │   └── RequestsPanel.tsx
│   │   │
│   │   └── ui/
│   │       └── Reusable UI components
│   │
│   ├── hooks/
│   │   ├── useAuth.ts
│   │   └── use-mobile.tsx
│   │
│   ├── integrations/
│   │   └── supabase/
│   │       ├── client.ts
│   │       ├── types.ts
│   │       └── auth middleware
│   │
│   ├── lib/
│   │   ├── ai.functions.ts
│   │   └── AI/server utilities
│   │
│   ├── routes/
│   │   ├── index.tsx
│   │   ├── auth.tsx
│   │   ├── __root.tsx
│   │   └── _authenticated/
│   │       └── dashboard.tsx
│   │
│   └── styles.css
│
├── package.json
├── vite.config.ts
├── tsconfig.json
└── README.md
```

---

## ⚙️ Installation

### 1. Clone the repository

```bash
git clone <your-repository-url>
cd BloodBridge
```

### 2. Install dependencies

Using npm:

```bash
npm install
```

Or using Bun:

```bash
bun install
```

### 3. Configure environment variables

Create a `.env` file in the project root.

```env
VITE_SUPABASE_URL=your_supabase_project_url
VITE_SUPABASE_PUBLISHABLE_KEY=your_supabase_publishable_key

SUPABASE_URL=your_supabase_project_url
SUPABASE_PUBLISHABLE_KEY=your_supabase_publishable_key
SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key
LOVABLE_API_KEY=your_lovable_api_key
LOVABLE_CRON_SECRET=your_lovable_cron_secret
LOVABLE_CRON_SECRET_PREVIOUS=your_previous_lovable_cron_secret
```

Do **not** commit secret keys or private credentials to GitHub.

> **Note:** `LOVABLE_API_KEY` is required for AI triage, the AI assistant, and the donor coach features.

All listed variables are read by the application; no uncertain variables were identified.

### 4. Run database migrations

Run the SQL files in `supabase/migrations/` (in order) on your Supabase project. This also creates the demo seed data for inventory, blood drives, and blood requests.

### 5. Start the development server

```bash
npm run dev
```

Then open the local URL shown by Vite, usually:

```text
http://localhost:5173
```

---

## 🔐 Authentication

BloodBridge uses **Supabase Authentication**.

Users can create an account by selecting their role:

- Donor
- Hospital Staff
- Blood Bank Manager

Authenticated routes are protected and redirect unauthenticated users to the login page.

---

## 🗄️ Supabase Database

The application uses Supabase/PostgreSQL tables for core platform data, including:

- `profiles`
- `blood_requests`
- `blood_inventory`
- `notifications`
- `appointments`
- `blood_drives`

Supabase Realtime is used for live updates to requests, inventory, and notifications.

> **Note:** Inventory, requests and drives shown in the app are demo seed data.

---

## 🔄 Application Flow

```text
Hospital Staff
      │
      ▼
Create Blood Request
      │
      ▼
AI Triage
      │
      ├──► Priority Score
      ├──► Action Summary
      └──► Compatible Donor Matching
                    │
                    ▼
             Donor Notifications
                    │
                    ▼
             Donation Scheduling
                    │
                    ▼
              Blood Requirement
                 Fulfilled
```

At the same time:

```text
Blood Bank
    │
    ▼
Update Inventory
    │
    ▼
Supabase Realtime
    │
    ▼
Live Dashboard
```

---

## ⚡ Real-Time Architecture

BloodBridge subscribes to Supabase PostgreSQL changes.

When data changes:

```text
Database Change
      ↓
Supabase Realtime
      ↓
React Query Invalidation
      ↓
Dashboard Refresh
```

This keeps important blood requests, inventory levels, and donor notifications up to date.

---

## 🤖 AI Architecture

AI functionality is implemented through server-side functions. AI calls go through the Lovable AI Gateway (Gemini), and the provider can be swapped in `src/lib/ai-gateway.server.ts`.

### AI Triage

```text
Blood Request
     ↓
Blood Compatibility Check
     ↓
Find Eligible Donors
     ↓
Check Local Donors
     ↓
Read Current Inventory
     ↓
AI Analysis
     ↓
Priority Score + Summary + Actions
     ↓
Notify Compatible Donors
```

### AI Assistant

The assistant receives current inventory and recent blood requests as context and answers operational questions using the available live data.

### Donor Coach

The donor coach considers:
- Last donation date
- Blood group
- Availability
- Open blood requests

and provides eligibility and preparation guidance.

---

## 🧪 Development

Useful commands:

```bash
npm run dev
```

Build the application:

```bash
npm run build
```

Preview the production build:

```bash
npm run preview
```

Run linting:

```bash
npm run lint
```

---

## 🔒 Security Notes

- Row Level Security is enabled on all tables.
- Roles are assigned only by a server-side trigger and only donor, hospital or bloodbank can be chosen at signup.
- Secrets are kept in .env which is git-ignored.
- The application should not be treated as a replacement for professional medical judgment or official blood-bank procedures.

---

## ⚠️ Known Limitations

- All logged-in users can read all blood requests, including patient names and clinical notes.
- User roles are readable by all logged-in users.
- AI features depend on the Lovable AI Gateway.
- Inventory, requests, and drives are demo seed data.

---

## 🌍 Future Improvements

Possible future enhancements:

- 📍 GPS-based nearby donor matching
- 📱 Mobile application
- 📲 Push notifications
- 🏥 Hospital verification
- 🏦 Blood-bank verification
- 📈 Advanced analytics and reports
- 🗺️ Live donor/blood-bank map
- 🌐 Multi-language support
- 📞 Emergency call/SMS integration
- 🧾 Blood request history and audit logs
- 🔐 More granular role-based permissions
- 📊 Admin control panel

---

## 📸 Screenshots

<!-- TODO: Add screenshots here -->

---

## 🎯 Project Goal

The goal of BloodBridge is to reduce the time required to find compatible blood during emergencies by connecting **hospitals, blood banks, and eligible donors** through a real-time, AI-assisted coordination platform.

> **Find the right blood, in the right city, in minutes.**

---

## 👨‍💻 Project

**BloodBridge — AI Blood Supply Coordination Platform**

Built with React, TypeScript, Supabase, TanStack, and AI-powered server functions.
