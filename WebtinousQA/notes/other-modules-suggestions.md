# Notes · 2026-11-26 · Proposed Non-Testing `WebtinousQA` Standard Updates

> **WEBTINOUS · BY CONTINOUS GROUP**

**Documentation owner:** Webtinous · **by Continous Group**  
**Status:** Working proposal in `notes/` — awaiting owner approval before editing `standards/`  
**Target files:** [webtinousstandard.md](../webtinousstandard.md), [README.md](../README.md), [DESIGN.MD](../standards/DESIGN.MD), [SOFTWARE.MD](../standards/SOFTWARE.MD), [OPERATIONS.MD](../standards/OPERATIONS.MD), [BUILD.MD](../standards/BUILD.MD), [HARDWARE.MD](../standards/HARDWARE.MD), [MD.MD](../standards/MD.MD), and `standards/WORKFLOW.MD` (proposed new module #15)  
**Companion notes:** [suggestion.md](suggestion.md), [testing-md-suggestions.md](testing-md-suggestions.md)

---

## Summary of 6 proposed updates outside `TESTING.MD`

| # | Area / Module | Why observed in real project work |
| --- | --- | --- |
| **1** | **Promote `WORKFLOW.MD`** (`standards/WORKFLOW.MD` + `webtinousstandard.md §2`) | Currently exists only in a project-local `webtinousQA/standards/` copy; generalizes parallel-session safety, exposed-secret triage, signing-key custody, and live deploy checks for all projects. |
| **2** | **[DESIGN.MD](../standards/DESIGN.MD)** (`Part A §3–§7`, `Part B §3/§6`, `Part E §1–§3`) | Adds white-label / custom-domain brand precedence, fallback tenant monograms, single-origin restricted-shell outbound links, and narrow-screen / sticky-bar layout invariants. |
| **3** | **[SOFTWARE.MD](../standards/SOFTWARE.MD)** (`§5 Data and interfaces`) | Enforces one authoritative write owner during transitions/mirrors, requires server-side enforcement when UI sub-settings are hidden on mode switches, and requires explicit reset/clone semantics. |
| **4** | **[OPERATIONS.MD](../standards/OPERATIONS.MD)** (`§3`, `§4`) | Adds bounded on-host release/artifact retention to prevent silent disk exhaustion, separate from user-data backups, plus post-deploy live fingerprint and health rollback verification. |
| **5** | **[BUILD.MD](../standards/BUILD.MD)** (`§2`, `§6`) & **[HARDWARE.MD](../standards/HARDWARE.MD)** (`§5–§6`) | Adds cross-surface wire-compatibility statements for multi-unit monorepos (`BUILD.MD`) and host-attached commercial peripheral resilience (`HARDWARE.MD`). |
| **6** | **Master repo housekeeping** ([README.md](../README.md), [SOFTWARE.MD](../standards/SOFTWARE.MD), [MD.MD](../standards/MD.MD), [verification.json](../verification.json)) | Fixes missing banner SVGs claimed valid in `verification.json`, adds `notes/` to workspace trees, and pairs with the self-lint check from [suggestion.md](suggestion.md). |

---

## 1. Promote `WORKFLOW.MD` into the master `WebtinousQA` collection

### Gap found
The project-local `webtinousQA/` workspace already carries a practical `standards/WORKFLOW.MD` rulebook (`§1` Deploying a live service, `§2` Work running in parallel, `§3` Saying what was tested, `§4` Checks on real devices, `§5` Versions and signing, `§6` Matching screens and dead ends, `§7` An exposed secret, `§8` Where project details go), whereas the master `WebtinousQA` collection lacks `standards/WORKFLOW.MD` (`suggestion.md §3`, open question #2).

### Proposed action
- Adopt a stack-neutral `standards/WORKFLOW.MD` as module #15 in [webtinousstandard.md](../webtinousstandard.md) `§2` (or merge its operational sections cleanly into [SOFTWARE.MD](../standards/SOFTWARE.MD) and [OPERATIONS.MD](../standards/OPERATIONS.MD) if keeping `guide_count` at 14 is preferred), keeping project-specific ports, paths, and server addresses out of the shared template (`WORKFLOW.MD §8`).
- Key reusable rules to retain in the master standard:
  1. **Parallel sessions / AI agents:** Work in separate checkouts/worktrees with isolated ports, disposable databases, and build directories; never rebuild or edit live source folders while another suite runs against them; inspect `git status` and merge cleanly without overwriting or committing another session's files; stop only processes you started.
  2. **Exposed-secret emergency triage:** Rotate/revoke the exposed secret **first** (removing a file does not undo exposure), clean local copies/history, never repeat the value in logs/notes, and escalate git-history rewriting as an explicit owner decision.
  3. **Signing-key custody:** Keep release keystores/passwords outside the repository with an off-machine backup location documented (never the secret) alongside the upgrade consequence of losing the key (e.g., uninstall required before future updates).
  4. **Deploy-by-deploy authorization & fingerprint check:** An approval for one deploy covers that deploy only; compare the tested build hash against the live deployed artifact before and after switching.

---

## 2. [DESIGN.MD](../standards/DESIGN.MD) — White-label custom-domain precedence, restricted shells, and layout invariants

### Gaps found
1. **`Part B` & `Part E` (`lines 363–413`) define Webtinous identity and mention co-branding, but leave tenant custom domains undefined:** When a white-label platform lets tenants map custom domains, platform branding can accidentally leak onto guest screens, `<title>`, icons, link previews, and shared error components.
2. **Restricted-shell dead ends & mobile flex/sticky traps:** Embedded mobile WebViews locked to one route/origin cannot open external links normally, and narrow (`320px`) workspaces fail when `overflow-x: hidden` breaks `position: sticky` or sibling flex controls lack `gap`, `flex-wrap`, and `min-width: 0`.

### Ready-to-adopt draft text (`DESIGN.MD`)

#### Draft addition to `Part E §1. Required identity` (and `§2` / `§3` for error/fallback surfaces)
> **Multi-tenant and custom-domain branding precedence:** Where an adopting multi-tenant product explicitly provides tenant white-labeling (such as a customer-configured custom domain or branded guest portal), define the boundary clearly between platform-operated surfaces (operator/admin consoles, packaging, system documentation) and tenant-facing guest surfaces. On custom-domain guest surfaces, apply the **tenant's own name, logo/fallback emblem, support contact, page `<title>`, favicon, and share-preview metadata** consistently across every reachable guest route (including queues, tickets, status boards, and recovery pages) instead of leaking the platform's default product name or logo. When a tenant omits an optional icon or preview asset, generate a deterministic tenant fallback (such as an initials mark) rather than reverting to default platform artwork.

#### Draft addition to `Part A §3. Controls and forms` / `§7. Responsive behavior and motion`
> - **No dead-end navigation in restricted shells:** Inside single-origin wrappers, kiosks, or embedded mobile WebViews, every external or unsupported link must either open via the shell's supported external-browser bridge or present a safe copy/fallback action. Do not render inactive links that trap the user.
> - **Narrow-viewport and sticky containment:** Separate sibling actions cleanly with explicit spacing, allow interactive rows to wrap without clipping or collision on narrow screens, and preserve sticky workspace chrome (`overflow-x: clip` rather than hiding overflow on ancestors that break sticky positioning).

---

## 3. [SOFTWARE.MD](../standards/SOFTWARE.MD) (`§5 Data and interfaces`) — Single write-owner, UI-hiding vs. enforcement, and reset/clone contracts

### Gaps found
[SOFTWARE.MD §5](../standards/SOFTWARE.MD#L133) states *"Treat caches and projections as distinct from authoritative records"*, but does not warn against three recurring architectural bugs:
1. Dual persistence drift (legacy JSON blobs coexisting with normalized SQL tables where routes write or delete from one but query both).
2. UI hiding a sub-setting when switching a parent mode while leaving the sub-flag `true` in storage and still enforced by the backend/consumer.
3. Unspecified `reset`, `duplicate/clone`, and `soft-delete` rules leaving orphaned lookup keys or copying runtime flags onto fresh records.

### Ready-to-adopt draft text (`SOFTWARE.MD §5`)
> **Single authoritative owner and transition cleanup:** Assign every persisted field one authoritative source of truth and route legacy projections, caches, or client mirrors through a single synchronization layer rather than scattered ad-hoc writes. Switching a parent mode (for example from a gated workflow to an open one) so dependent UI controls are hidden MUST explicitly clear or override inactive sub-flags on the server — UI hiding never disables stored behavior. Every `reset`, `clone/duplicate`, and `delete` operation MUST explicitly specify which runtime history, active-state flags, lookup/recovery indexes, and derived tables are cleared versus retained.

---

## 4. [OPERATIONS.MD](../standards/OPERATIONS.MD) (`§3`, `§4`) — Bounded host release retention & live health/fingerprint checks

### Gaps found
[OPERATIONS.MD §§3–4](../standards/OPERATIONS.MD#L30-L43) covers deployment order, monitoring, and backup restoration, but lacks explicit **on-host build/release artifact cleanup** (allowing repeated deployments to fill server disks silently) and **post-switch artifact fingerprint verification**.

### Ready-to-adopt draft text (`OPERATIONS.MD §3`)
> **Bounded deployment retention and post-switch verification:** Separate ephemeral deploy artifacts (old release directories, temporary bundles, container/build caches) from durable customer data and verified backups. Retain a small bounded count of previous verified releases on the host for rapid rollback and prune older build artifacts automatically as part of routine deployment cleanup. After switching a live release, verify health checks, inspect error logs for regressions, confirm served asset fingerprints match the tested candidate, and keep an automatic rollback path ready if readiness fails.

---

## 5. [BUILD.MD](../standards/BUILD.MD) (`§2`, `§6`) & [HARDWARE.MD](../standards/HARDWARE.MD) (`§5–§6`) — Cross-surface compatibility & commercial peripheral recovery

### Gaps found
1. **`BUILD.MD` multi-unit monorepos:** `BUILD.MD §2` notes a monorepo can have independently versioned units (web API, desktop installer, mobile companion APK), but `§6` does not ask the release record to state **wire/API compatibility** across units shipped at different cadences.
2. **`HARDWARE.MD` host-attached commercial peripherals:** `HARDWARE.MD` heavily addresses custom PCBs, removable modules, and batteries (`§§2–6`), while commercial software-hardware systems integrating **off-the-shelf USB cameras, thermal/photo printers, or scanners** run into OS exclusive-lock daemons (macOS `ptpcamerad` / USB imaging agents, Windows drivers), flaky USB disconnects needing automatic idle rediscovery (no manual "Refresh" button), and fixed OS buffer/string truncation limits on long camera names.

### Ready-to-adopt draft text

#### Draft addition to `BUILD.MD §2 / §6`
> When independently versioned release units interact (such as a hosted backend, desktop kiosk app, and mobile companion app), record the verified **wire and feature compatibility range** in `reports/releases/<version>/README.md` (identifying any minimum client/server version required or features gated by an undeployed companion update).

#### Draft addition to `HARDWARE.MD §5` / `§6`
> For software integrating host-attached commercial peripherals (cameras, printers, scanners), handle OS exclusive-access conflicts cleanly where supported, normalize or avoid fragile fixed-length string assumptions on vendor/model descriptors, and prefer automatic bounded idle rediscovery after transient cable disconnects so operators are not forced to trigger manual hardware rescans during live use.

---

## 6. Master `WebtinousQA` repository housekeeping

Facts observed inspecting [README.md](../README.md), [webtinousstandard.md](../webtinousstandard.md), [SOFTWARE.MD](../standards/SOFTWARE.MD), [MD.MD](../standards/MD.MD), and [verification.json](../verification.json) on `2026-11-26`:
1. **Broken banner links in `README.md`:** [README.md](../README.md#L1) (`line 1`) and [`lines 134–135`](../README.md#L134-L135) reference `assets/standards-banner-light.svg` and `assets/standards-banner-dark.svg`, which are absent from `assets/` (only `404.html` and `webtinouslogo.webp` exist), even though [verification.json](../verification.json#L27) records `"readme_local_links": true`. Either generate/restore those SVG banners in `assets/` or update `README.md` to reference existing verified assets, and update `verification.json` accurately.
2. **Missing `notes/` in workspace tree diagrams:** [webtinousstandard.md §4](../webtinousstandard.md#L227) defines `notes/`, but the ASCII folder tree blocks in [README.md](../README.md#L56-L66), [SOFTWARE.MD](../standards/SOFTWARE.MD#L47-L57), and [MD.MD](../standards/MD.MD#L30-L40) omit `notes/`. Add `notes/` to all three directory blocks for consistency.
3. **Pack self-verification script & own `CHANGELOG.md` / `UPDATELOG.md`:** Pair the missing banner check with the pre-release standard linter and self-versioning mechanism proposed in [suggestion.md](suggestion.md) `§6` so `verification.json` checks live paths deterministically.

---

**Webtinous · by Continous Group** — Working Proposal · `other-modules-suggestions.md` · `2026-11-26`
