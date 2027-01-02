# RepoPulse Automatic Weekly Project Report

**Date:** 2027-01-02  
**Project:** `D:\EQI_git_projects\RepoPulse`

## Changes Implemented
- **Saturday–Friday Reporting Week (`Asia/Kolkata`)**:
  - Updated `GET /api/projects/weekly-history` and `GET /api/projects/weekly` in [`apps/api/src/index.ts`](file:///d:/EQI_git_projects/RepoPulse/apps/api/src/index.ts) to compute Saturday `00:00:00+05:30` → Friday `23:59:59.999+05:30` boundaries using `diffToSaturday = -((day + 1) % 7)`.
- **Automatic Tracking & Real-Time Sync**:
  - Uses each project's actual MongoDB `createdAt` timestamp (never modified on status updates or edits).
  - Status updates automatically recalculate weekly `activeCount` and `completedCount` without double-counting projects.
  - All mutations broadcast Socket.IO `workspace:updated` so dashboards, **Weekly Project History**, and **Weekly Team Projects** refresh live for Mahesh, Purush, Jagadish, and Nageswari.

## Verification
- Backend build (`npm --workspace apps/api run build`) verified cleanly.
- Nothing deployed or pushed to GitHub.
