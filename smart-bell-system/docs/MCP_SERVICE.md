# MCP_SERVICE.md — AI Assistant & Scoped MCP Service

**Status:** Partially implemented in the Smart Bell slice; this document specifies the target assistant for the Timetable & Substitution Management System.  
**Cross-references:** `AUTHENTICATION.md`, `ARCHITECTURE.md` §4.15 & §7, `REQUIREMENTS.md` §5 & §11, `design-system/UI_DESIGN.md` §10 & `screens-and-states.md` §27, `SYSTEM_OVERRIDE.md` rules 7–9.

---

## 1. Role & Non-Negotiable Boundary

The AI assistant helps administrators author and analyze timetables. **AI must never directly modify published timetables** and must never bypass approval (`SYSTEM_OVERRIDE.md` rule 9).

Every schedule-changing AI operation follows this exact sequence:
1. Read current data through scoped read tools.
2. Generate proposed changes (structured diff).
3. Validate the proposal with the shared `validateAssignment` / `validateTimetable` engine (`ARCHITECTURE.md` §7).
4. Display a diff preview card in the **Ask For Help - Smart Bell AI** drawer (`Approve & Apply` / `Reject`).
5. Require explicit administrator approval (`school_admin` / `super_admin`).
6. Apply approved changes through standard validated endpoints with a fresh server-side validation check.
7. Record an audit entry in `ai_action_audit_log` and `audit_logs`.

---

## 2. Capabilities

Read/analysis (auto-run):
- Draft a timetable proposal for a class/term.
- Recommend teacher assignments (qualified + available + lowest workload).
- Identify teacher conflicts and double-booking.
- Identify room conflicts and type/capacity mismatches.
- Suggest replacement teachers for absences (smart substitutions).
- Find scheduling gaps and under-utilized periods.
- Recommend better period allocation respecting weekly subject requirements.
- Analyze teacher workloads.
- Summarize substitutions for a date/week.

Mutation (draft-only until approved):
- `draft_timetable_change`, `create_assignment_draft`, `draft_substitution`, `move_assignment_draft`, `draft_period_change`.

---

## 3. MCP Tool Allowlist

Only narrow, schema-validated tools are attached — no raw SQL, shell, web search, or arbitrary HTTP.

| Tool | Kind | Scope |
| --- | --- | --- |
| `get_active_timetable` | Read | Current class/term hydrated assignments |
| `get_teacher_schedule` | Read | One teacher's assignments + availability |
| `get_room_availability` | Read | Free/busy rooms by date/period |
| `get_substitutions` | Read | Substitution list/filter |
| `validate_candidate` | Read | Dry-run shared validation engine |
| `draft_timetable_change` | Draft | Proposed assignment/period diff |
| `draft_substitution` | Draft | Proposed replacement diff |
| `get_docs_snippet` | Read | Project docs guidance |

Output/topic guard: validate tool arguments (`HH:MM`, valid IDs, tenant scope, RBAC) before returning a draft; refuse off-topic requests with a short redirect.

---

## 4. Provider Integration & BYOK Security

- Providers: OpenAI, Gemini, Anthropic (configurable in Settings → Connect external parties / tools).
- **AES-256-GCM** encryption at rest via `server/src/utils/crypto.js`; stores `ciphertext`, `iv`, `authTag`, and `keyHint` (last 4 chars). Plaintext key exists only in memory inside the request handler and is discarded immediately.
- Frontend sends only `{ prompt, contextRoute, provider }` with the session cookie; never sends the raw key. UI shows only a masked hint (`••••rSj8`).
- BYOK allowed in non-dev only when the tenant has a saved encrypted enabled key; otherwise deterministic mock fallback (implemented behavior per user adjustment).
- All DB reads/writes enforce `tenantId` from the verified session — never trust a `tenantId` supplied by the model.

---

## 5. Rate Limiting & Tool-Call Limits

- Per-user and per-tenant token buckets (`tenantRateLimit`, implemented limit `20` requests/minute on `/api/ai/assist`).
- Daily token/call cap per tenant (planned).
- Max tool-call loop rounds per user message: `3–5`.
- Read-result cache for unchanged timetable/docs: `30–60s`.
- `429` response surfaces retry-after and remaining quota in the drawer; deterministic UI fallback when throttled.

---

## 6. Persistence & Audit Shape

Implemented models: `AiIntegration`, `AiUsageBucket`, `AiActionAuditLog` (`server/src/models/`).

| Collection | Fields |
| --- | --- |
| `ai_integrations` | `tenantId`, `provider`, `ciphertext`, `iv`, `authTag`, `keyHint`, `isEnabled`, `updatedBy`, `updatedAt` |
| `ai_usage_buckets` | `tenantId`, `userId`, `windowStart`, `requestCount`, `toolCalls` |
| `ai_action_audit_log` | `tenantId`, `userId`, `toolName`, `payloadHash`, `status` (`draft`/`approved`/`rejected`/`applied`), `detail`, `createdAt` |

---

## 7. Implemented Endpoints (Smart Bell Slice)

| Method | Endpoint | Behavior |
| --- | --- | --- |
| `GET` | `/api/ai/integration?provider=` | Masked key hint/config status |
| `POST` | `/api/ai/integration` | Encrypt and save tenant key (admin only) |
| `POST` | `/api/ai/assist` | Rate-limited scoped tool loop returning `reply`, `mode`, `drafts[]` |
| `POST` | `/api/ai/apply` | Applies an approved draft via validated schedule service + audit |
| `GET` | `/api/ai/audit` | Scoped audit history |

**End-to-end flow:** user opens **Ask For Help** → backend checks RBAC + rate limit → decrypts key in memory (or mock fallback) → scoped read/draft tools → diff card shown → admin clicks **Approve & Apply** → standard validated endpoint persists change → audit entry written.
