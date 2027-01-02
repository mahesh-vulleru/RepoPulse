# RepoPulse Actual Weekly Project Creation Report

**Date:** 2027-01-02  
**Project:** `D:\EQI_git_projects\RepoPulse`

## Implementation
- Both `GET /api/projects/weekly-history` and `GET /api/projects/weekly` in [`apps/api/src/index.ts`](file:///d:/EQI_git_projects/RepoPulse/apps/api/src/index.ts) now group **strictly by MongoDB `createdAt`** inside **Saturday–Friday `Asia/Kolkata` (`+05:30`)** reporting weeks.
- `localFolderModifiedAt`, `startDate`, and `updatedAt` are **never** used for weekly creation grouping.
- Each project appears in **exactly one creation week**; editing a project or changing its status updates weekly statistics without double-counting or moving it to another week.
- Real-time Socket.IO `workspace:updated` events automatically refresh both pages.

## Honest Historical Data Note
The 18 existing records imported during setup carry their actual MongoDB `createdAt` timestamps (`Jan 1–2, 2027`). No historical creation dates were fabricated. Their supplied folder dates remain preserved separately in `localFolderModifiedAt` and displayed in the **`FOLDER DATE`** column.

## Verification
- Backend build (`npm --workspace apps/api run build`) verified cleanly.
- Nothing deployed or pushed to GitHub.
