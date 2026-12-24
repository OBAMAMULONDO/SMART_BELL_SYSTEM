Adding a **BYOK (Bring Your Own Key) MCP assistant** inside your Smart Bell Management System is a strong feature—as long as the AI is treated as a **scoped, rate-limited operator** rather than a raw database agent.

### 1. UX: Where It Lives

* **Connect external parties / tools (Settings page):** A dedicated integration card where a tenant/admin selects their AI provider (e.g., Gemini, OpenAI, Anthropic), pastes an API key, tests the connection, and toggles MCP tools on/off. Once saved, the UI only shows a masked status (e.g., `Connected ••••rSj8`)—never the raw key again.
* **"Ask For Help" button / drawer:** A compact floating button or slide-over panel in the dashboard that opens a scoped chat scoped to the current tenant, active timetable, and developer/system docs.

### 2. Encrypted Key Storage & Backend Execution

* **Encrypt at rest, decrypt only in memory:** Encrypt each user/tenant API key on the backend using **AES-256-GCM** with a server-side master key (or KMS) before saving it to MySQL, storing `ciphertext`, `iv`, and `authTag` alongside a `key_hint` (last 4 chars).
* **Never send secrets to the browser or MCP tool payloads:** The frontend only sends `{ prompt, contextRoute }` authenticated by the user's session/JWT. The Node.js backend decrypts the API key strictly inside the request handler, calls the AI provider, and discards the plaintext key when the request finishes.
* **Tenant isolation:** Every DB read/write inside the MCP server must enforce `tenant_id` from the verified session—never trust a `tenant_id` passed by the model.

### 3. MCP Service: Read vs. Action Tools

Expose narrow, schema-validated MCP tools instead of raw SQL or arbitrary endpoints:

* **Read tools (safe to auto-run):** `get_active_timetable`, `get_period_overrides`, `get_bell_health`, `get_docs_snippet`.
* **Mutation tools (require confirmation):** `draft_timetable_change`, `toggle_period_mute`, `create_day_override`.
* **Human-in-the-loop preview:** When the user asks to *"add a 10-period exam schedule"* or *"shift Friday's break by 10 minutes,"* the AI returns a structured diff/preview in the **"Ask For Help"** drawer first. Nothing commits to the live bell schedule until the user clicks **Approve & Apply**.

### 4. Keeping the AI Inside System & Developer Scope

Prompt instructions alone can be bypassed, so enforce boundaries in **three layers**:

1. **System prompt contract:** Restrict answers to Smart Bell timetables, overrides, relays, API/webhook usage, and architecture/developer docs; refuse unrelated general questions with a short redirect.
2. **Tool allowlist:** Only attach Smart Bell MCP tools (no web search, shell, or unrelated connectors).
3. **Output/topic guard:** Validate tool arguments strictly (e.g., valid `HH:MM` ranges, non-overlapping periods, RBAC role checks) before returning a draft.

### 5. Rate Limiting So You Don't Hit AI Limits

Agent loops can fire multiple tool calls per turn, so layer limits on the backend:

* **Per-user & per-tenant token buckets** (e.g., requests/minute and daily token/call cap per `tenant_id`).
* **Max tool-call loop cap** (e.g., at most 3–5 MCP tool rounds per user message) to stop runaway loops.
* **Per-tool throttling & read caching** (cache unchanged timetables/docs for 30–60s so repeated reads don't burn quota).
* **Graceful `429` handling:** Surface `Retry-After` / remaining quota in the drawer and fall back to deterministic UI links/docs when throttled.

### 6. Minimal Database & Audit Shape

| Table / Field | Purpose |
| --- | --- |
| `tenant_ai_integrations` | `tenant_id`, `provider`, `encrypted_key`, `iv`, `auth_tag`, `key_hint`, `is_enabled`, `updated_at` |
| `ai_usage_buckets` | `tenant_id`, `user_id`, `window_start`, `request_count`, `tool_calls` |
| `ai_action_audit_log` | `tenant_id`, `user_id`, `tool_name`, `payload_hash`, `status` (`draft` / `approved` / `rejected`), `created_at` |

### End-to-End Call Flow

1. User clicks **Ask For Help** and asks to update a timetable.
2. Backend checks RBAC, tenant status, and rate-limit bucket.
3. Backend loads & decrypts the tenant's API key in memory, attaches scoped MCP read/draft tools, and runs the bounded loop.
4. MCP server executes read queries (scoped by `tenant_id`) and returns a diff card in the pop-up.
5. User approves → standard REST/MCP write endpoint applies the schedule and logs the change to `ai_action_audit_log`.