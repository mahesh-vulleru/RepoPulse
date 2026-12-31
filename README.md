# RepoPulse

RepoPulse is a Team Project & GitHub Repository Management Platform with a responsive React web app, an Expo mobile app, an Express + Socket.IO API, MongoDB persistence, and JWT authentication.

## Prerequisites

- Node.js 20 or newer and npm
- MongoDB Atlas connection string (or local MongoDB Community Server)
- Expo Go for running the mobile app on a device (optional)

## Local Development

1. Copy `.env.example` to `.env` in the repository root. Set `MONGODB_URI` and a strong `JWT_SECRET` (32+ random characters).
2. Install dependencies: `npm install`
3. Start API and web app together: `npm run dev`
4. Open `http://localhost:5174` and choose **Create an account**. The first registered account is assigned the **Admin** role; subsequent self-registrations become **Member**.
5. Run backend tests: `npm test`
6. Build API and web bundle: `npm run build`

The API listens at `http://localhost:4000` with health check at `GET /api/health`.

## Mobile App (Expo)

Set `EXPO_PUBLIC_API_URL` to a reachable API address (for a physical phone, use your LAN IP or deployed Render URL, e.g. `https://repopulse-api.onrender.com/api`), then run:

```bash
npm run dev:mobile
```

## Production Deployment

### 1. MongoDB Atlas
1. Create a cluster and database user.
2. Allow network access from your Render service (or `0.0.0.0/0` with strong credentials).
3. Copy the connection string and append the `/repopulse` database name before `?`.

### 2. Render (Backend API)
1. Push this repo to GitHub and connect it to Render using [`render.yaml`](./render.yaml).
2. Set the required environment variables in the Render dashboard:
   - `NODE_ENV=production`
   - `MONGODB_URI` (MongoDB Atlas URI)
   - `JWT_SECRET` (32+ random characters)
   - `WEB_ORIGIN` (your Vercel URL, e.g. `https://repopulse.vercel.app`)
   - `ALLOW_REGISTRATION=false` (recommended after initial Admin setup)
   - Optional: `GITHUB_TOKEN`, `APPWRITE_ENDPOINT`, `APPWRITE_PROJECT_ID`, `APPWRITE_API_KEY`, `APPWRITE_BUCKET_ID`
3. Render uses `/api/health` for health checks.

### 3. Vercel (React Web Frontend)
1. Import this repo in Vercel with **Root Directory** set to `apps/web`.
2. Build command: `npm run build`, Output directory: `dist`.
3. Add environment variable `VITE_API_URL=https://<your-render-service>.onrender.com/api`.
4. [`apps/web/vercel.json`](./apps/web/vercel.json) handles SPA client-side routing.

### 4. Appwrite Storage (Persistent File Storage)
1. Create a private bucket (e.g. `repopulse-files`) in Appwrite Storage.
2. Create a server API key with **Storage** scopes (`files.read`, `files.write`).
3. Configure `APPWRITE_ENDPOINT`, `APPWRITE_PROJECT_ID`, `APPWRITE_API_KEY`, and `APPWRITE_BUCKET_ID` in Render (and local `.env`).
4. Never commit `.env` or expose the Appwrite API key in frontend or mobile code.
