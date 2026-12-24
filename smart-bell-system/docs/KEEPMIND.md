Here is a clean, copy-pasteable **Workflow & Branching** block you can drop straight into your `README.md`, followed by the exact Git commands so you don't touch `master` and every working piece gets saved immediately.

### Copy into `README.md`

```markdown
## Branching & Release Strategy

- **`master`**: Untouched / retired. Do not push or merge work here.
- **`staging`**: Integration and pre-release testing branch. Every feature/fix lands here first and must pass end-to-end checks before `main`.
- **`main`**: Production-ready branch. Only updated by fast-forward or PR merge from a verified `staging` state.

### Branch Naming Conventions
Use lowercase, kebab-case names that state **what** and **why**:
- `feature/<area>-<short-name>` — e.g. `feature/mcp-byok-assistant`, `feature/bell-zone-mute`
- `fix/<target>-<cause-or-symptom>` — e.g. `fix/oauth-callback-redirect-mismatch`, `fix/rtc-drift-after-reboot`
- `docs/<topic>` — e.g. `docs/readme-mcp-workflow`
- `chore/<cleanup>` — e.g. `chore/remove-unused-env-checks`

## Feature Test-and-Commit Loop

1. Branch off `staging` (`git checkout staging && git pull origin staging && git checkout -b feature/...`).
2. Implement one small slice (e.g., encrypted key save, read-only MCP tool, diff preview).
3. Run tests / manual verification until that slice passes.
4. **Commit immediately** with a scoped message (`feat(mcp): ...` or `fix(auth): ...`) so working progress is never lost.
5. Push the branch, merge into `staging`, test the full flow (auth + rate limit + DB audit), and fix any bugs on a `fix/...` branch.
6. Once `staging` is green, merge `staging` into `main`.

```

---

### Terminal Commands to Execute the Loop

1. **Create/sync `staging` from your current working base (without using `master`)**
```bash
git checkout -B staging
git push -u origin staging

```


*Verification:* `git branch -a` shows `staging` checked out, and `master` is left untouched.
2. **Start a feature or fix branch**
```bash
git checkout -b feature/mcp-byok-assistant
# or for a bug:
git checkout -b fix/oauth-callback-redirect-mismatch

```


*Verification:* `git status` confirms you are on your new `feature/...` or `fix/...` branch.
3. **Test → Save immediately when a slice passes**
```bash
# Run your unit/API/UI check for the slice first
git add -A
git commit -m "feat(mcp): add encrypted tenant key storage and rate limiter"
git push -u origin HEAD

```


*Verification:* `git log -n 2 --oneline` shows your atomic commit, and only working changes are staged.
4. **Promote through `staging` to `main`**
```bash
git checkout staging
git merge --no-ff feature/mcp-byok-assistant
# Run full integration test on staging; if broken, branch fix/... from staging and repeat
git checkout main
git merge --ff-only staging
git push origin staging main

```


*Verification:* `git log --oneline --decorate -n 5` shows `main` pointing to the verified `staging` commit, with zero direct commits on `master`.