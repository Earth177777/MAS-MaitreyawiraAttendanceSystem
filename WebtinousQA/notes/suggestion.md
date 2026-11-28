Notes · 2026-11-26 · USB camera release and standard feedback
Status: working notes, not decisions. Nothing here is committed, published or deployed. Owner: Webtinous · by Continous Group

1. This project's record problems
Facts observed while building Bear Photobooth Studio 1.4.1:

Too many records for one change. One fix touched docs/changelog.md, webtinousQA/documentation/CHANGELOG.md, docs/known-issues.md, docs/ui.md, docs/testing.md, docs/maps/* and webtinousQA/documentation/UPDATELOG.md.
No single version source. A version bump touched six package.json files, five lockfile entries, packages/design/src/brand.ts, packages/design/src/releaseHistory.ts, the README, and two e2e tests that hard-code the version.
Broken link. README.md linked webtinousQA/reports/releases/1.4.0/README.md, which does not exist.
Ports collide. Playwright hard-codes ports 3199 and 5183; scripts/e2e-server.mjs serves live BPSProAPP source on 5183. Another session's run blocked ours.
Map regeneration includes other work. Running scripts/map-system.mjs also captured other sessions' uncommitted changes.
Partial browser reruns. 345/345 passed before the version change. After it, 28 specs passed on 1.4.1. The record had to explain the scope.
Next action: decide one canonical changelog and one update log, and add a version script. Fix or remove the broken 1.4.0 link.

2. Suggested changes to the general standard (WebtinousQA)
Shared checkouts. Add a section (SOFTWARE.MD or TESTING.MD): test ports from environment variables, no live-source edits during a browser run, isolated copy without .env files, commit only own files.
One version mechanism. BUILD.MD should name a default and require a script that lists every file to change, plus a check that version strings agree.
Records must link to real files. BUILD.MD release gate: every link in release docs resolves.
One canonical changelog. MD.MD should name the canonical path; other locations only point to it.
Reproduce the reported symptom first. TESTING.MD bug-fix route: copy the user's exact words and screenshots, match them to the code, record differences. ("Port is busy" matched no code message; the photos showed "Port not found".)
A "Ready" state needs proof. CIA.MD or SOFTWARE.MD: a ready status comes from a positive check, never from configuration.
Operator-facing messages. DESIGN.MD: say what happened, what to do, and whether it recovers by itself; test that no raw tool output reaches the screen.
Stand-in tests are not hardware proof. HARDWARE.MD: standard "not verified on hardware" wording and a checklist for the real-hardware test.
Scope of reruns. TESTING.MD: state which results are current after any change, including a version-string change.
Maps from a clean revision. MAPPING.MD: generate from a clean commit, or record the revision used.
Navigator length. Give each task route a short checklist naming its required modules.
3. Open questions
Does the general standard already cover any of these in a module not read in full here (SOFTWARE.MD, MD.MD, TESTING.MD)? Check before editing.
Which copy is the source of truth: the general WebtinousQA folder or webtinousQA/ in this project? The project copy has standards/WORKFLOW.MD; the general folder does not.
4. Open items for the camera release (1.4.1)
Test on the real Sony camera, mainly during live view and between photos.
Pro mode: the guest window may be blocked from camera calls (found by reading code, not run). A separate session was proposed to check it. It has not been started.
Do not release the web from this folder: it would report 1.4.1 while the live web is still 1.4.0.
5. Continous: lessons for the CONTINUOUS.MD revision
Working notes, not decisions. Basis: this project's Continous features, read against the general CONTINUOUS.MD (identical in the project copy).

What worked and should be kept as examples

Setup check (booth and studio). Walks the operator through steps in order, reads each step from the app, and stores only skipped and confirmed steps. Says what a reported camera does not prove ("Take a test photo"). Operators find it the most useful part.
Two-tier alerts. Popups only for RAW files, printer blocks and full storage. Everything else is a quiet Continous entry.
Staff guide. Quests open pages and point at controls with Driver.js. It changes nothing.
Driver.js. Shared module packages/design/src/tour.tsx. Setup-check tour falls back to the nearest visible match when a target is missing.
Gaps to fix or write into the standard

Saved setting counted as live evidence. A saved USB address showed Ready on the top bar, observed checks and Setup check. Add to CONTINUOUS.MD section 3: a saved setting is never proof of a live condition. Worked example: the camera incident.
Status not from one source. Three screens computed camera status separately and could disagree. Add a rule: one status source for every screen showing the same condition.
Keyword matching overclaimed. The Continous answers route questions by keyword. Add a line: keyword matching routes questions; it does not understand them (section 4).
Reduced motion missing in one tour. BPSProAPP/src/utils/driverTour.ts sets animate: true in three places with no reduced-motion check. The setup-check tour and staff guide do check it. Fix in code; the standard already requires it (section 5).
Driver.js rules for every codebase. Stable targets (data attributes, not CSS classes); a visible fallback when a target is missing, and the tour says what it could not find; reduced motion in every tour; a test that each tour's targets exist.
Reuse across codebases

Continous exists only where a project adopts CONTINUOUS.MD and builds it. The standard does not install itself (section 2).
Owner's wish (memory continous-reuse-across-codebases): Continous as capable in every future codebase as in this one.
Adopting Driver.js in a new project goes through a decision record (section 1). Here it is already chosen.
Next actions

Draft the CONTINUOUS.MD revision with items 1–3 and 5, and the setup-check examples. Save it in notes first; the general folder changes only on owner approval.
Fix item 4 in driverTour.ts and add a test. Not started.
6. More suggestions for the general WebtinousQA standard
Working notes, not decisions. These come from this project's release and test work. Some overlap with section 2; the new points are 1, 2, 3, 4, 6 and 7 below.

Say what is in a build. The 1.4.1 installers were built from a working tree that also held other sessions' uncommitted staff-web and Android work. BUILD.MD: require a manifest of what the artifact contains and what was left out, or build from a clean commit.
Lint the standard. The general folder has no check that its links, file lists and version strings agree. verification.json says banner and link checks pass when the banner files are missing. Add a script to run before any release of the standard.
The standard follows its own rules. It has no CHANGELOG or UPDATELOG of its own, and its version 6.0.0 is hand-written in about 17 places.
One spelling per name. File CONTINUOUS.MD; product "Continous"; brand "Continous Group". State the spelling once in a glossary.
Packaged apps need a safe test mode. The booth app starts as a locked kiosk, so the packaged 1.4.1 build could not be launched safely. TESTING.MD or OPERATIONS.MD: require a test mode or launch option for checking a packaged app on a test machine.
Pre-run check before browser tests. Port clashes and a second running suite cost time. A short script should confirm the ports are free, no other test run is active, and the source folders are not in use, and fail with a clear message.
"Try it yourself" card for the owner. Any release that needs real hardware should ship a plain-language card: the steps, and what each result means.
Owner summary at the top of each release record. What changed for the person using it, what to try first, and what is not yet verified. Technical detail comes after.
7. Next actions (combined)
Draft the CONTINUOUS.MD revision (sections 1–5) and the general-standard changes (sections 2 and 6). Save drafts here first; the general folder changes only on owner approval.
Fix driverTour.ts reduced motion and add a test (not started).
Test the 1.4.1 installers on the real Sony and printer, then record the results in webtinousQA/reports/releases/1.4.1/README.md.

8. Testing standard revision proposal (2026-11-26)
Status: working proposal in notes, awaiting owner approval before editing standards/.
Audited SOFTWARE.MD, TESTING.MD, and MD.MD (v6.0.0) in full (resolving section 3 item 1 for those three modules).
Recorded six concrete additions for standards/TESTING.MD plus ready-to-merge draft text in notes/testing-md-suggestions.md covering:
- Fast combinatorial (Cartesian / pairwise) matrices and seeded stateful model-based sequences at the contract + disposable production-engine layer (keeping browser/UI checks focused on rendering, accessibility, client storage, and unmocked critical journeys).
- Dirty in-place state transitions (Mode A -> Mode B), populated record duplication, and destructive reset/delete followed by identifier reuse.
- Configuration Write -> Consumer Read truth tables verifying both ON and OFF branches at downstream consumer boundaries.
- Production-engine parity and dual-store consistency assertions (relational tables vs. JSON projections / caches / synced clients).
- Full-surface unstubbed route and metadata walks for multi-tenant/custom-domain and restricted-shell (kiosk / WebView) surfaces.
- Unified shared-checkout isolation, symptom-first reproduction, safe packaged test mode, and exact post-edit rerun scope from sections 2 and 6 above.

9. Non-testing module revision proposals (2026-11-26)
Status: working proposal in notes, awaiting owner approval before editing standards/ or root files.
Audited DESIGN.MD, OPERATIONS.MD, BUILD.MD, HARDWARE.MD, WORKFLOW.MD (project copy), README.md, and verification.json against real project issues.
Recorded six non-testing updates plus ready-to-merge draft text in notes/other-modules-suggestions.md covering:
- Promoting WORKFLOW.MD (parallel session safety, exposed-secret triage, signing-key custody, per-deploy approval) into the master WebtinousQA pack.
- DESIGN.MD white-label / custom-domain brand precedence (tenant vs. platform/Webtinous identity), restricted-shell outbound link handling, and sticky/narrow layout invariants.
- SOFTWARE.MD single write-owner, UI-hiding vs. server enforcement on mode switches, and explicit reset/clone cleanup contracts.
- OPERATIONS.MD bounded on-host deploy/artifact retention and post-switch fingerprint/health verification.
- BUILD.MD cross-surface wire compatibility notes and HARDWARE.MD host-attached commercial peripheral resilience.
- Master repo housekeeping: missing assets/standards-banner-{light,dark}.svg claimed valid in verification.json, and adding notes/ to the workspace trees in README.md, SOFTWARE.MD, and MD.MD.