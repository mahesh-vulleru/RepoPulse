# RepoPulse Weekly History Date Grouping Fix Report

**Date:** 2027-01-01  
**Project:** `D:\EQI_git_projects\RepoPulse`

## Root Cause
`GET /api/projects/weekly-history` previously constructed `monthStart`/`monthEnd` in the server's local timezone (UTC on Render) and formatted `weekStart`/`weekEnd` via `toISOString().slice(0, 10)`, causing Monday `00:00` boundaries to shift to Sunday (`Dec 27, 2026`).

## Fix Applied (`apps/api/src/index.ts`)
- Used explicit **`Asia/Kolkata` (`+05:30`)** Monday `00:00:00` → Sunday `23:59:59.999` boundaries.
- Added `toIstYmd()` and `istStartOfDay()` helpers so `weekStart` and `weekEnd` never shift across UTC/IST midnight.
- Kept grouping strictly on each project's actual `createdAt` timestamp (never modifying existing timestamps or assignments).
- Handled December → January year boundaries cleanly (`nextYear`, `nextMonth`).

## Verification
- Backend build (`npm --workspace apps/api run build`) verified cleanly.
- Nothing pushed to GitHub or deployed automatically.
