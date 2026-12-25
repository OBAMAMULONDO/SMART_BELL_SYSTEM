# PERFORMANCE.md — Performance & Scalability Requirements

**Status:** Target performance specification, preserving established Smart Bell fetch discipline.  
**Cross-references:** `ARCHITECTURE.md` (indexes, store abstraction), `REQUIREMENTS.md`, `design-system/tokens.md` (motion guards).

---

## 1. Initial Load & Request Discipline

- Fire independent reads in parallel with `Promise.all`, using per-request `.catch()` fallbacks for non-critical data (e.g. status). Implemented in `src/App.tsx` `load()`/`refresh()`.
- Single request → standalone `Promise`; never wrap a single call in `Promise.all`.
- Deduplicate concurrent identical in-flight reads (single-flight request key / shared promise).
- Keep payloads lean: `/api/today` returns only sorted active ring times; grid endpoints return hydrated assignments for one `(classId, termId, date)` rather than the entire school.
- Optimistic UI only for reversible states; server remains authoritative for all scheduling writes.

---

## 2. Frontend Rendering Performance

| Technique | Requirement |
| --- | --- |
| Memoization | `React.memo` for `TimetableCell`, `useMemo` for resolved grid and KPI derivations, `useCallback` for drop handlers. |
| Stable keys | `assignment._id`, `period._id`, `teacher._id` — never array index. |
| Efficient grid updates | Patch only affected cell(s) on assignment mutation; avoid rebuilding full 7×N matrix on every hover/drag frame. |
| DnD responsiveness | Throttle/debounce validation preview (~120ms) with `AbortController` to cancel stale requests; keep drag overlay in a portal outside the grid. |
| Large timetables | Virtualize or paginate rows when periods > 20 or classes > 30 in list views; horizontal scroll + sticky Time/Day column for wide grids; day-tab cards on mobile. |
| Lazy-loaded routes | `React.lazy` + `Suspense` for Dashboard, Subjects, Classes, Teachers, Rooms, Periods & Breaks, Builder, Substitutions, Reports, Settings; initialize `driver.js` / `gsap` on demand. |
| Motion guard | Respect `prefers-reduced-motion` via `src/design/motion.ts`; no layout-thrashing animations. |

---

## 3. API Caching & Client State

- Cache hydrated grid and reference entities (subjects, teachers, rooms, periods) with short TTL (`30–60s`) and invalidate on mutation (`timetableId` + `version` key).
- Cache unchanged AI read results for 30–60s (`MCP_SERVICE.md` §5).
- Pair initial hydration with local snapshot fallback so the UI renders immediately while background revalidation completes.
- No `localStorage` for session tokens or API keys (`AUTHENTICATION.md` §3); only theme and sidebar/tour preferences.

---

## 4. Database Indexes & Query Optimization

All indexes prefixed with `tenantId: 1` (full definitions in `ARCHITECTURE.md` §4):
- Assignments: `{ timetableId, version, dayOfWeek, periodId }`, `{ date, periodId, teacherId }`, `{ date, periodId, roomId }`, `{ teacherId, dayOfWeek }` — make conflict checks O(log n) lookups instead of full scans.
- Users: `{ tenantId, email }` unique; Subjects: `{ tenantId, code }` unique; Rooms: `{ tenantId, roomNumber }` unique.
- Substitutions: `{ tenantId, date, status }` — fast "today / this week" KPI queries.
- Audit logs: `{ tenantId, createdAt: -1 }`.
- denormalization rule: store IDs in assignments and hydrate names in one batched `$in` query per entity type (`Promise.all` across the 4 lookups), not per cell.

---

## 5. Scheduling Calculation Performance

- `validateAssignment` is pure and O(k) for targeted lookups using the indexes above; `validateTimetable` runs once per version on publish and caches its report keyed by `(timetableId, version, hash(assignments))`.
- Substitution suggestions rank candidates in memory for the affected teacher's periods (bounded by active teacher count) and validate only the top candidates.
- Publish creates an immutable version snapshot in a transaction; heavy snapshot creation can be deferred to a background job if a school exceeds thousands of assignments.

---

## 6. Pagination & Background Processing

- Paginate management tables (teachers, rooms, subjects, audit logs, substitution history): default `50` rows/page with server-side `skip`/`limit` and total count.
- Reports aggregate in MongoDB pipelines (or batched queries in memory fallback) rather than loading all assignments into the browser.
- Future heavy jobs (bulk import/export, version snapshots, report generation) move to background workers with progress status endpoints.

---

## 7. Error & Loading Feedback

- Skeleton KPI/grid placeholders + `LoadingState` spinner during initial fetch; inline `banner-error`/`ErrorState` with Retry on failure.
- Never block the entire UI on a non-critical request; show `429` retry-after and remaining quota for AI rate limits.
- Targets: initial grid interactive < `1.5s` on local dev, validation preview < `150ms` p95, publish validation < `500ms` for 40 classes × 40 periods.
