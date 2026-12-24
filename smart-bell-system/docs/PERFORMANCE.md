Here is **`docs/PERFORMANCE.md`** for the Smart School Bell System, capturing your initial-load `Promise.all` strategy and the standalone-vs-batched request rules.

```markdown
# PERFORMANCE.md — Smart School Bell System

Performance rules focused on fast first load, minimal request waterfall latency, and strict promise discipline across the React (Vite) client and Express API.

---

## 1. Initial Load: Parallel Fetching (`Promise.all`)

On first app mount, never chain independent reads sequentially. Fire all required initial API calls together with `Promise.all` so total network wait time is bounded by the slowest single request rather than their sum.

```ts
export async function loadInitialDashboardData() {
  const [schedule, status, settings] = await Promise.all([
    fetchSchedule(),       // default_periods + day_overrides
    fetchDeviceStatus(),   // ESP32 / RTC sync + master switch state
    fetchNotificationConfig(),
  ]);

  return { schedule, status, settings };
}

```

* **Partial-failure resilience:** If one non-critical read can fall back to cached state (for example, device status while offline), pair `Promise.all` with per-request `.catch()` fallbacks or validate each resolved value before updating UI state.

---

## 2. Request Batching Rules

* **Multiple independent requests (2+):** Always group them in a single `Promise.all([...])` call (e.g., importing a timetable and refreshing today's resolved bell list + status).
* **Single request (1):** Use a standalone `Promise` directly—do not wrap a single call in `Promise.all`.

```ts
// Good: single endpoint -> standalone Promise
export function fetchTodayBells() {
  return apiClient.get<string[]>("/api/today");
}

// Good: multiple independent endpoints -> Promise.all
export function refreshAfterImport(filePayload: ImportPayload) {
  return apiClient.post("/api/schedule/import", filePayload).then(() =>
    Promise.all([
      apiClient.get("/api/schedule"),
      apiClient.get("/api/today"),
    ])
  );
}

```

---

## 3. Latency & Payload Hygiene

* **Keep `/api/today` tiny:** Return only the sorted array of active ring times (muted periods already stripped) so the ESP32 parses quickly.
* **Avoid duplicate in-flight reads:** Deduplicate concurrent mounts/re-renders using a single shared promise or request key.
* **Lean client bundle:** Keep Vite code-splitting active for secondary routes (`/about`, `/help`, `/privacy-policy`, `/status`), and initialize `driver.js` and `gsap` only when needed.
* **Cache-aware fallback:** Pair initial `Promise.all` hydration with `localStorage` / IndexedDB snapshots so the dashboard renders immediately while background revalidation completes.

```

```