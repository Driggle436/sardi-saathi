# Changes Log

This log records implementation and UI changes made to the web app. Add an entry after every code or configuration change.

## 2026-12-17

### Local demo API
- Added Next.js API routes for `/api/dashboard`, `/api/replay`, `/api/checkin`, `/api/alerts/[id]/[action]`, and `/api/admin/config`.
- Added deterministic demo state backed by local Good Day and Bad Day scenario JSON files.
- Configured `NEXT_PUBLIC_API_URL=/api` and `NEXT_PUBLIC_HOUSEHOLD_ID=demo-sharma-family` for local use.
- Demo state is in memory and resets when the Next.js server restarts.

### Dashboard layout
- Moved Family plans below the main dashboard columns.
- Kept the Admin/Audit panel directly after Family plans.
- Made the Family plan cards responsive across two and three-column layouts.

### Check-in behavior
- Prevented duplicate submissions using a member, language, and trimmed-message context key.
- Disabled the Send button while a request is pending or for the exact submitted context.
- Added a “Check-in sent” state that resets after message, member, or language changes.

### Alert feed
- Added a separate scroll region with a `32rem` maximum height.
- Open/escalated alerts sort before acknowledged/resolved alerts.
- Acknowledged/resolved alerts sort by newest acknowledged or created time.
- Added acknowledge and escalate inline confirmation prompts with Confirm and Cancel controls.
- Added an acknowledge exit animation that fades and collapses the alert row while remaining alerts move upward.
- Fixed the acknowledged state reset so acknowledged alerts remain visible in the feed.

### Member cards
- Preserved all member tags supplied by the profile data.
- Removed the duplicate tag suffix from plan reason text in the local demo API.

### Validation
- Ran ESLint successfully for the web app.
- Ran `npm run build` successfully for the Next.js app.
