# Notes · 2026-11-26 · Proposed `TESTING.MD` Revision (Combinatorial, Stateful & Split-State Verification)

> **WEBTINOUS · BY CONTINOUS GROUP**

**Documentation owner:** Webtinous · **by Continous Group**  
**Status:** Working proposal in `notes/` — awaiting owner approval before editing `standards/`  
**Target standard:** [TESTING.MD](../standards/TESTING.MD) (`v6.0.0`, updated `2026-11-04`)  
**Cross-referenced standards:** [webtinousstandard.md](../webtinousstandard.md), [SOFTWARE.MD](../standards/SOFTWARE.MD) (`§5`, `§8`), [DESIGN.MD](../standards/DESIGN.MD), [MD.MD](../standards/MD.MD) (`§8`), [HARDWARE.MD](../standards/HARDWARE.MD)  
**Related notes:** [suggestion.md](suggestion.md)

---

## 1. Why `TESTING.MD` v6.0.0 needs an update (Sanitized field evidence)

These proposals come from investigating four production-grade defect classes that all slipped past a passing automated suite of 470+ unit tests and 200+ browser E2E scenarios:

1. **Mode-transition stale state (`Mode A → Mode B`):** Switching a workspace/event from Mode A (token-gated / paid QR) to Mode B (free / open) hid Mode A's configuration toggle in the management UI without clearing its stored sub-flag. Automated tests always created fresh clean fixtures for each mode individually (`fresh Free`, `fresh Paid QR`) and never tested mutating an existing record from Mode A into Mode B or duplicating a dirty record.
2. **Dual-store reset drift (`SQL ↔ JSON projection`):** Triggering a destructive reset cleared the live array inside a JSON blob projection while leaving historical records in a relational lookup table (`reservations` / identifier index). Re-entering the same identifier matched the orphaned relational rows and blocked new check-ins. Standard browser E2E ran against the standalone file-backed dev store, skipping the relational persistence branch completely.
3. **Dead configuration toggle (`Admin Write` verified, `Consumer Read` missing):** Turning a collection toggle `OFF` saved cleanly in the database and returned `false` in admin/public API JSON (`TESTING.MD §4` *"not merely a success toast"* satisfied at the management boundary), yet the downstream consumer view and public submission endpoint ignored the flag and kept demanding the disabled input unconditionally.
4. **Single-route tenant/branding stubbing (`Mocked entry` vs. `Full surface`):** Mocking config endpoints on the root route (`/`) passed white-label branding checks while deeper resource routes, ticket/status boards, and server-injected metadata (`<title>`, app manifest/icon/preview fallbacks) continued leaking default platform branding under a custom tenant host.

**Core lesson:** High test counts and clean single-mode E2E scripts systematically miss **state transitions**, **split persistence**, **unwired settings**, and **mock-hidden surfaces** unless the testing standard explicitly specifies *where* combinations run and *what* transitions must be verified.

---

## 2. Audit against current `TESTING.MD` v6.0.0 & `SOFTWARE.MD` v6.0.0

*(Addressing open question #1 in [suggestion.md](suggestion.md): checking `TESTING.MD` and `SOFTWARE.MD` in full before proposing edits.)*

| Topic | What `v6.0.0` already covers | What `v6.0.0` leaves unspecified (the gap) |
| --- | --- | --- |
| **Test depth & value** | `TESTING.MD §1` states test count/percentage is not proof of meaningful behavior. | Gives no allocation rule for running multi-knob configuration matrices (`N × M`) and long transition sequences quickly at the service layer vs. slow UI E2E. |
| **Critical state transitions** | `TESTING.MD §4` lists invalid input, expired/revoked state, duplicate submission, concurrency, cancellation, restart, timeout, and retry. | Does not require **in-place mode transitions**, **duplication/cloning of dirty records**, or **reset/delete followed by re-using the same user identifier**. |
| **Settings & feature flags** | `TESTING.MD §4` requires matching checks to the authoritative outcome, not merely a success toast. | Does not distinguish verifying an **admin save/readback** from verifying the **downstream consumer boundary** for every branch (`ON` and `OFF`). |
| **Persistence parity** | `SOFTWARE.MD §5` says caches/projections are distinct from authoritative records; `TESTING.MD §3–4` separates test doubles from real integration. | Does not require parity runs against the **production storage engine** when a lightweight dev/file mode exists, nor cross-store consistency assertions after mutations. |
| **Multi-surface & white-label routing** | `TESTING.MD §4` + `DESIGN.MD` cover identity, 404 recovery, and mock limits. | Does not require walking **all reachable route classes and metadata** on a custom tenant host or restricted shell (kiosk / WebView) without config stubs. |
| **Shared checkouts, packaged modes & reruns** | `TESTING.MD §3, §5, §6` require isolated fixtures, post-fix rechecks, and honest limitation reporting. | Leaves [suggestion.md](suggestion.md) `§§2 & 6` points out of `TESTING.MD`: exact symptom reproduction, env-configurable ports/pre-run lock checks, packaged test-mode flags, and exact rerun scope after minor/version edits. |

---

## 3. Best-approach verification model (6 concrete additions to `TESTING.MD`)

### T1 · Test-layer allocation & fast combinatorial matrices (`TESTING.MD §2`)
- **Rule:** Put combinatorial matrices and multi-step transition testing at the **lowest authoritative layer where business rules, validation, and real persistence execute** (service/API contract + disposable storage engine), not inside slow GUI browser runners.
- **Method:**
  1. When behavior depends on multiple interacting settings or states, run an **exhaustive Cartesian product** ($N \times M \times \dots$) when tractable, or a **pairwise (all-pairs) matrix** when the parameter space is large.
  2. Pair fixed matrices with **seeded stateful model-based / property-based checks**: generate varied action sequences across roles and check domain invariants after every step. On failure, log the PRNG seed and minimal shrunk step sequence so the defect reproduces deterministically.
  3. Reserve full GUI/browser E2E for visual layout, responsive breakpoints, accessibility, client-side storage/offline behavior, and unmocked critical user journeys.

### T2 · Dirty state transitions & lifecycle resets (`TESTING.MD §4`)
- **Rule:** Never prove a multi-mode system solely with fresh single-mode fixtures. Verify **in-place transitions** on existing populated records.
- **Required negative & lifecycle paths (where applicable):**
  - Switching an active record between mutually exclusive modes (`Mode A → Mode B → Mode A`), especially when switching hides previously enabled sub-controls.
  - Cloning/duplicating an event, workspace, or configuration that already holds runtime history or obsolete flags.
  - Performing `create/register → reset/revoke/delete → re-create/re-register` using the **same user identifier** (phone number, email, username, device ID, or idempotency reference).
  - Running destructive resets on records that contain both active items and completed history, confirming agreed retention vs. clearing boundaries.

### T3 · Configuration Write → Consumer Read truth table (`TESTING.MD §4`)
- **Rule:** Verifying that a setting saves cleanly and reads back in the management payload is only half a test ("Write"). Every user-facing toggle, mode switch, or policy flag MUST have a paired check at the **consumer boundary** ("Read") proving both states (`ON` and `OFF`, or each discrete mode) actually alter downstream UI/API/worker behavior.
- **Practical pattern:** Maintain a concise **truth table** per feature area mapping `(Setting, Value) → (Expected downstream UI behavior, Expected API/CLI/worker enforcement, Allowed/rejected inputs)`.

### T4 · Production-engine parity & dual-store invariants (`TESTING.MD §§3–4` & `SOFTWARE.MD §5`)
- **Rule:** Where a project supports both a standalone/file/in-memory dev mode and a production database or synchronization architecture, critical contract and lifecycle tests MUST execute against a **disposable instance of the real production engine** (including row-level security, constraints, migrations, and triggers) rather than relying solely on the dev store.
- **Dual-store consistency invariant:** Whenever data is mirrored across two representations (e.g., relational tables ↔ JSON document blobs, cached projections, or server ↔ desktop/mobile local stores), integration checks must assert that **both stores agree after every create, update, reset, clone, and delete mutation** — including verifying deleted/reset rows are truly cleared or dissociated from lookup indexes.

### T5 · Full-surface route & metadata walks (`TESTING.MD §4` & `DESIGN.MD`)
- **Rule:** Multi-tenant hosts, white-label custom domains, and restricted shells (embedded WebViews, kiosks, CLI wrappers) MUST verify **every reachable surface class** against real unstubbed configuration responses.
- **Scope where applicable:** Entry pages, deep resource/detail routes, public boards/displays, error & branded 404 pages, server-rendered metadata (`<title>`, icons, previews, manifests), and outbound/external navigation guards (confirming no banned default branding leaks and no dead-end links trap the shell).

### T6 · Reproducibility, shared-checkout isolation & rerun scope (`TESTING.MD §§3, 5, 6`)
*(Consolidates the applicable verification items from [suggestion.md](suggestion.md) `§§2 & 6` so everything stays in one canonical testing policy while remaining tool-neutral.)*
- **Symptom-first reproduction:** For bug fixes, record the user's exact reported message/screenshot alongside the actual code message/path before writing the fix or regression check.
- **Concurrent-safe test environments:** Parameterize test ports, socket names, temporary state directories, and disposable database names via environment variables. Include a fast pre-run guard that fails clearly if a port, runtime folder, or companion process is already active.
- **Safe test entry for locked apps:** Where a packaged desktop, mobile, or embedded application boots into a locked kiosk or restricted production mode, provide an explicit isolated test configuration or launch option (distinct from production build claims) so verification does not rely on live data.
- **Explicit rerun scope:** After any final edit — including version bumps, manifest updates, or documentation/asset changes — record clearly which checks ran on the final revision and which prior results remain bounded to an earlier commit.

---

## 4. Ready-to-adopt draft text for `standards/TESTING.MD` (`v6.1.0` candidate)

> The snippets below match [TESTING.MD](../standards/TESTING.MD)'s terse, stack-neutral style and can be merged into `standards/TESTING.MD` after owner review.

### Draft addition to `§2. Verification plan` (after line 26)
> Match test depth to speed and authority. Run multi-parameter combinations (exhaustive matrices or pairwise coverage) and seeded multi-step state sequences at the fast contract or service layer against disposable storage, logging seeds and minimal failing steps on error. Reserve browser or full-UI suites for rendering, layout, accessibility, client-side state, and unmocked critical journeys.

### Draft addition to `§3. Isolated environments and fixtures` (after line 32)
> Parameterize ports, runtime directories, and disposable databases so parallel runs and shared checkouts do not collide; fail early if an existing process or locked port would contaminate results. Where the product ships a lightweight development store alongside a production database or multi-store engine, run critical contract and lifecycle checks against a disposable instance of the production engine. Where a packaged application normally starts in a locked kiosk or restricted mode, provide a documented isolated test mode for verification without implying live hardware or deployment readiness.

### Draft addition to `§4. Critical behavior and negative cases` (replacing/expanding lines 36–38)
> Verify success, state transitions, and material failure paths. Test in-place mode changes (`Mode A → Mode B`), cloning/duplication of populated records, and destructive resets or deletions followed by reusing the same user identifier — do not test only newly created clean fixtures per mode. Match every setting, toggle, or policy branch (`ON` and `OFF`) at the **downstream consumer boundary**, not only at admin save or readback. Where state exists in both an authoritative table/service and a derived projection, cache, or paired device store, assert after mutations and resets that both remain consistent.
>
> For custom-domain, multi-tenant, or restricted-shell surfaces, walk every reachable route class and rendered metadata/error boundary without stubbing configuration endpoints. Before fixing a reported defect, capture and match the exact user-visible symptom against the code. A test double may isolate a boundary but must not pretend to prove the real integration, storage engine, or client journey it replaces.

### Draft addition to `§5. Regression and user acceptance` (appending to line 42)
> When any post-verification change occurs — including version strings, build packaging, or shared configuration — re-verify affected surfaces and state exact rerun scope in the record.

### Draft additions to `Acceptance checklist`
- **Transitions & toggles:** Mode switches, clones, reset/reuse cycles, and both `ON`/`OFF` consumer outcomes of critical settings are verified.
- **Engine & store parity:** Critical contracts ran against a disposable instance of the real production storage engine where applicable, checking split-store consistency.
- **Unmocked surfaces:** Key end-to-end journeys and multi-route/custom-domain/shell paths are checked without stubbing away config or routing logic.
- **Scope discipline:** Concurrent-safe isolation and exact post-edit rerun scope match the final candidate.

---

**Webtinous · by Continous Group** — Working Proposal · `testing-md-suggestions.md` · `2026-11-26`
