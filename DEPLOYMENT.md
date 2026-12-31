# RepoPulse Production Deployment Guide

Architecture:
- **Frontend**: Vercel (`apps/web`)
- **Backend API & Socket.IO**: Render (`apps/api`, Node.js 22)
- **Database**: MongoDB Atlas
- **File Storage**: Appwrite Storage (private bucket)

---

## 1. Backend Deployment (Render)

Config file: [`render.yaml`](./render.yaml)

| Setting | Value |
| :--- | :--- |
| **Root Directory** | *(repo root)* |
| **Runtime** | Node.js `22` (`.nvmrc` & `NODE_VERSION=22`) |
| **Build Command** | `npm ci && npm run build` |
| **Start Command** | `npm --workspace apps/api run start` |
| **Health Check Path** | `/api/health` |

> **Important:** Existing Render Web Services created manually do not automatically update when `render.yaml` changes. Update **Build Command** directly in **Render Dashboard → Settings → Build & Deploy**, save, and run **Manual Deploy → Clear build cache & deploy**.

### Required Render Environment Variables
| Key | Value / Notes |
| :--- | :--- |
| `NODE_ENV` | `production` |
| `NODE_VERSION` | `22` |
| `PORT` | `10000` (Render sets `PORT` automatically) |
| `MONGODB_URI` | MongoDB Atlas URI ending in `/repopulse?...` |
| `JWT_SECRET` | Random secret, at least 32 characters (no placeholders) |
| `WEB_ORIGIN` | Your Vercel frontend URL (e.g. `https://repopulse.vercel.app`) |
| `ALLOW_REGISTRATION` | `false` after initial Admin account is created |
| `APPWRITE_ENDPOINT` | `https://sfo.cloud.appwrite.io/v1` |
| `APPWRITE_PROJECT_ID` | Your Appwrite project ID |
| `APPWRITE_API_KEY` | Server API key with Storage `files.read` & `files.write` |
| `APPWRITE_BUCKET_ID` | `repopulse-files` |
| `GITHUB_TOKEN` | *(Optional)* GitHub PAT for private repo metadata |

---

## 2. Frontend Deployment (Vercel)

Config file: [`apps/web/vercel.json`](./apps/web/vercel.json) (SPA rewrite to `/index.html`)

| Setting | Value |
| :--- | :--- |
| **Root Directory** | `apps/web` |
| **Build Command** | `npm run build` |
| **Output Directory** | `dist` |

### Required Vercel Environment Variables
| Key | Value |
| :--- | :--- |
| `VITE_API_URL` | `https://<your-render-service>.onrender.com/api` |

Socket.IO automatically derives its origin from `VITE_API_URL` by stripping `/api`.

---

## 3. Production Health Checks

1. **API + MongoDB Atlas**:
   ```bash
   curl https://<your-render-service>.onrender.com/api/health
   ```
   Expected response:
   ```json
   {"ok":true,"database":"connected"}
   ```
2. **Frontend**: Open your Vercel URL, sign in, create/edit a project, and verify real-time updates across two browser tabs.
3. **File Storage (Appwrite)**: Upload a test deliverable from Project Details, preview/download it, then delete it.

---

## 4. Troubleshooting

- **`TS5108: Option 'moduleResolution=node10' has been removed`**:
  Ensure Render's **Build Command** in the dashboard is `npm ci && npm run build` (not `npm install ...`) so it installs the locked `typescript@5.7.3` from `package-lock.json`.
- **CORS / Socket.IO errors**:
  Confirm `WEB_ORIGIN` in Render matches the exact Vercel URL (including `https://`, no trailing slash).
- **File upload returns `503`**:
  One or more `APPWRITE_*` environment variables are missing in Render. In production, RepoPulse never writes uploads to Render's ephemeral disk.
- **MongoDB `querySrv ECONNREFUSED`**:
  Use the standard non-SRV `mongodb://` connection string from Atlas (Drivers → Node.js 2.2.12 or later) with `/repopulse` before `?`.
