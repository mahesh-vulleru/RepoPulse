# RepoPulse

RepoPulse is a project and team workspace with a responsive React web app, an Expo mobile app, an Express API, MongoDB persistence, and JWT authentication.

## Prerequisites

- Node.js 20 or newer and npm
- MongoDB Community Server, or a MongoDB Atlas connection string
- Expo Go for running the mobile app on a device (optional)

## First run

1. Copy `.env.example` to `.env` in the repository root. Set `MONGODB_URI` and replace `JWT_SECRET` with a long random value.
2. Install dependencies from the repository root: `npm install`
3. Start MongoDB locally if using the example connection string.
4. Start API and web app together: `npm run dev`
5. Open `http://localhost:5173`. Choose **Create an account** to create the first workspace user. The first registered account is assigned the Admin role; subsequent self-registrations become Members.

The API listens at `http://localhost:4000`. `GET /api/health` reports API and database status. See `apps/api/src/index.ts` for the available REST routes. The web client accepts `VITE_API_URL` (defaults to `http://localhost:4000/api`).

## Mobile app

Set `EXPO_PUBLIC_API_URL` to an address reachable from your device, then run `npm run dev:mobile` from the repository root. For a physical phone, use the computer's LAN IP instead of `localhost`, for example `EXPO_PUBLIC_API_URL=http://192.168.1.20:4000/api`. Open the Expo QR code with Expo Go. The mobile app supports sign in/account creation, dashboard totals, project browsing and status filters, team directory, activity timeline, and report counts. Project registration and team administration are available in the web app.

## Features

- JWT sign in, account creation, and role-protected admin actions
- Projects with name, creator, GitHub URL, start/end dates and Planning, In Progress, Completed, or On Hold status
- Project search, status filtering, registration, and CSV export
- Team directory and admin member management
- Activity timeline, workspace dashboard, and project reports
- Blue and white responsive layouts for desktop and mobile web

## Workspace layout

```text
apps/
  api/       Express + TypeScript REST API
  web/       React + TypeScript + Vite dashboard
  mobile/    React Native + Expo client
packages/
  shared/    Common TypeScript models
```

## Build

`npm run build` compiles the API and creates the optimized web bundle. `npm run dev:mobile` starts Expo separately.

## Security and deployment notes

Keep `.env` out of source control. For production, configure a strong JWT secret, use HTTPS, restrict `WEB_ORIGIN`, and set the mobile API URL to the deployed API. The first-user Admin bootstrap is intended for an empty database; for production, close public registration after workspace setup and create accounts through the Admin team screen.
