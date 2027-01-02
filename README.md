# RepoPulse

**Team Project Management, Collaboration & GitHub Activity Platform**

[![Node.js](https://img.shields.io/badge/Node.js-22.x-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7.3-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![MongoDB](https://img.shields.io/badge/MongoDB-Atlas-47A248?logo=mongodb&logoColor=white)](https://www.mongodb.com/atlas)
[![Socket.IO](https://img.shields.io/badge/Socket.IO-Realtime-010101?logo=socket.io&logoColor=white)](https://socket.io/)
[![Appwrite](https://img.shields.io/badge/Appwrite-Storage-FD366E?logo=appwrite&logoColor=white)](https://appwrite.io/)

- **Live Web App:** https://repopulse-web.vercel.app
- **Live API:** https://repopulse-api-9b0d.onrender.com/api/health
- **Repository:** https://github.com/mahesh-vulleru/RepoPulse

---

## About RepoPulse

RepoPulse helps engineering teams register projects, track ownership and deadlines, manage tasks and milestones, share project deliverables, and monitor live GitHub repository activity from a single calm, responsive workspace.

## Features

- **Authentication & RBAC:** JWT authentication, bcrypt password hashing, `ALLOW_REGISTRATION` control, role-based Member/Admin access, and show/hide password toggle.
- **Separate Admin & Member Dashboards:**
  - **Admin Workspace:** Admin Overview, All Projects, Team Projects, Weekly Project History, Weekly Team Projects, GitHub Activity, Team Members, Tasks & Milestones, Activities, Calendar, Reports, Notifications, Settings, Help Center.
  - **Member Workspace:** My Overview, My Projects (owned), Team Projects (shared), GitHub Activity, Team Weekly History, My Tasks, My Calendar, Notifications, My Profile, Help Center.
- **Project Management:** Create (defaults to `Planning`, optional `endDate`), edit, archive/restore, duplicate, delete, search, filter, and separate `localFolderModifiedAt` vs `createdAt` tracking.
- **Weekly Project History:** Automatic **Saturday–Friday (`Asia/Kolkata`)** reporting weeks grouped by MongoDB `createdAt`.
- **Tasks & Milestones:** List, drag-and-drop Kanban, and Table views; automatic project progress recalculation; milestone completion and overdue tracking.
- **Collaboration:** Task discussions with validated `@mentions`, recipient-scoped notifications, global search (`GET /api/search`), and live Activity timeline with optional `?projectId=` and `?type=` filters.
- **File Storage:** Private Appwrite Storage uploads, downloads, inline previews, and deletions for both project deliverables and task attachments (never written to Render's ephemeral disk in production).
- **GitHub Integration:** Live repository metadata, commits, pull requests, branches, contributors, rate-limit handling, and HMAC-SHA256 webhook receiver (`POST /api/github/webhooks`).
- **Real-Time Sync:** JWT-authenticated Socket.IO with polling + WebSocket transports, sensible reconnection backoff, and listener cleanup.
- **Shared Workspace Settings:** MongoDB-backed workspace name/description (`GET/PATCH /api/workspace`), live integration status (`GET /api/settings/status`), light/dark theme toggle, and `prefers-reduced-motion` support.

## Architecture

```mermaid
flowchart TD
    Web["React Web App (apps/web · Vercel)"] --> API["Express + TypeScript API (apps/api · Render)"]
    Mobile["Expo Mobile App (apps/mobile)"] --> API
    API --> Mongo["MongoDB Atlas"]
    API --> GitHub["GitHub REST API & Webhooks"]
    API --> Appwrite["Appwrite Storage (Private Bucket)"]
    API --> Socket["Socket.IO (Real-Time Sync)"]
```

## Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Web Frontend** | React 18, TypeScript 5.7.3, Vite, Lucide Icons, Recharts, `socket.io-client` |
| **Backend API** | Node.js 22.x, Express 4, TypeScript 5.7.3, Zod, Helmet, `express-rate-limit`, Multer, Socket.IO |
| **Database** | MongoDB Atlas (Mongoose 8) |
| **Authentication** | JWT (`jsonwebtoken`), `bcryptjs` |
| **File Storage** | Appwrite Storage (`node-appwrite`) |
| **Mobile** | Expo / React Native (`apps/mobile`) |
| **Deployment** | Vercel (web), Render (API), MongoDB Atlas (DB), Appwrite (files) |

## Project Structure

```text
RepoPulse/
├── apps/
│   ├── api/            # Express + TypeScript REST API, Socket.IO & Appwrite service
│   ├── web/            # React + Vite + TypeScript dashboard (Coastal Luxury theme)
│   └── mobile/         # Expo / React Native mobile client
├── packages/
│   └── shared/         # Shared TypeScript interfaces
├── .env.example        # Environment variable template
├── .nvmrc              # Node.js 22 version pin
├── DEPLOYMENT.md       # Production deployment guide
├── render.yaml         # Render service blueprint
└── package.json        # Monorepo workspaces & scripts
```

## Local Setup (Windows PowerShell)

```powershell
# 1. Clone the repository
git clone https://github.com/mahesh-vulleru/RepoPulse.git
cd RepoPulse

# 2. Install workspace dependencies
npm install

# 3. Configure environment variables
Copy-Item .env.example .env
# Edit .env with your MongoDB URI, 32+ char JWT_SECRET, and Appwrite credentials

# 4. Run API and Web app together
npm run dev

# 5. Optional: Run Expo mobile app
npm run dev:mobile
```

### Build & Test Commands

```powershell
npm run build   # Builds @repopulse/api and @repopulse/web
npm test        # Runs backend unit tests (tsx --test src/api.test.ts)
```

## Environment Variables

See [`.env.example`](./.env.example) for the complete template. Never commit `.env` or expose backend secrets in `VITE_*` / `EXPO_PUBLIC_*` variables.

| Variable | Service | Required | Description |
| :--- | :--- | :---: | :--- |
| `NODE_ENV` | API | Yes | `development` or `production` |
| `PORT` | API | Yes | API port (default `4000`, Render sets automatically) |
| `MONGODB_URI` | API | Yes | MongoDB Atlas or local connection string |
| `JWT_SECRET` | API | Yes | Random secret (32+ chars; no placeholders in production) |
| `WEB_ORIGIN` | API | Yes | Allowed CORS / Socket.IO origin(s) |
| `ALLOW_REGISTRATION` | API | Optional | `true` or `false` (`false` for invite-only) |
| `APPWRITE_ENDPOINT` | API | Prod | Appwrite API endpoint |
| `APPWRITE_PROJECT_ID` | API | Prod | Appwrite project ID |
| `APPWRITE_API_KEY` | API | Prod | Appwrite server key (`files.read`, `files.write`) |
| `APPWRITE_BUCKET_ID` | API | Prod | Private Appwrite bucket ID |
| `GITHUB_TOKEN` | API | Optional | GitHub PAT for private repos & higher rate limits |
| `GITHUB_WEBHOOK_SECRET` | API | Optional | Secret for HMAC-SHA256 webhook verification |
| `VITE_API_URL` | Web | Prod | Backend API URL ending in `/api` |
| `EXPO_PUBLIC_API_URL` | Mobile | Optional | Reachable backend API URL ending in `/api` |

## Deployment

See [`DEPLOYMENT.md`](./DEPLOYMENT.md) for step-by-step Render, Vercel, MongoDB Atlas, and Appwrite configuration.

## Contributing

1. Create a feature branch (`feat/short-description`, `fix/short-description`).
2. Keep commits focused and descriptive (`feat: ...`, `fix: ...`, `chore: ...`).
3. Ensure `npm run build` and `npm test` pass before opening a pull request.
