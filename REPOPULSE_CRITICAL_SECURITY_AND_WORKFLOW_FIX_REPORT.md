# RepoPulse Critical Security & Workflow Fix Report

**Date:** 2027-01-02  
**Project:** `D:\EQI_git_projects\RepoPulse`

## Fixes Implemented
1. **Appwrite Config / Build Blocker**: Already resolved via lazy `isAppwriteConfigured()` in [`apps/api/src/appwrite.ts`](file:///d:/EQI_git_projects/RepoPulse/apps/api/src/appwrite.ts) and updated callsites in [`apps/api/src/index.ts`](file:///d:/EQI_git_projects/RepoPulse/apps/api/src/index.ts).
2. **`ALLOW_REGISTRATION` Enforcement**: Restored `env.allowRegistration` check on `POST /api/auth/register` (`403` when disabled; forced `role: 'Member'` when enabled — zero self-privilege escalation).
3. **Archive Permission Check**: Added ownership/assigned/Admin verification to `PATCH /api/projects/:id/archive` (`403` for unauthorized members).
4. **Recipient-Scoped Notifications**: Scoped `GET /api/notifications`, `PATCH /api/notifications/:id/read`, and `POST /api/notifications/read-all` to `{ recipient: { $in: ['all', req.user.id] } }`.
5. **Shared Workspace Settings**: Added `WorkspaceSetting` Mongoose model + `GET /api/workspace` (auth) and `PATCH /api/workspace` (auth + Admin). Wired `SettingsPage` to persist/read from MongoDB Atlas instead of browser-only `localStorage`.
6. **Unified Weekly Date Utility**: Extracted [`apps/api/src/weekly.ts`](file:///d:/EQI_git_projects/RepoPulse/apps/api/src/weekly.ts) (`getSaturdayWeekStart`, `toIstYmd`, `istStartOfDay`) used by both `/api/projects/weekly-history` and `/api/projects/weekly`.
7. **Automated Boundary Tests**: Added tests in [`apps/api/src/api.test.ts`](file:///d:/EQI_git_projects/RepoPulse/apps/api/src/api.test.ts) covering Saturday/Friday boundaries, Dec→Jan year transition, and leap year (`2028-02-29`).

## Preserved & Safety
- All 5 users and all 18 existing projects preserved untouched; no passwords changed.
- Nothing deployed or pushed to GitHub.
