![Webtinous by Continous Group — Universal Project Standards](assets/standards-banner-light.svg)

# Webtinous Project Standards

**Documentation owner: Webtinous · by Continous Group**  
**Version 6.0.0 · Updated 2026-11-04 · 14 Markdown guides (navigator + 13 standards)**

## Project index: MAS Attendance

**State on 2026-11-29:** local development foundation built and tested; **not ready for release** ([readiness review](reports/production-readiness-2026-11-29.md): Blocked). Developer and maintainer: Maitreyawira Innovation Technology Club (MITC), co-developed with Webtinous (D-015, D-051). Reviewer not named. Everything below this section describes the standards collection itself.

| Record | What it covers |
| --- | --- |
| [Verification report](reports/foundation-verification.md) | What was tested, what was not, release blockers |
| [Production readiness review](reports/production-readiness-2026-11-29.md) | Gate-by-gate verdict before handover to MITC |
| [Requirements and design](documentation/requirements-and-design.md) | Scope, design, requirements and risks |
| [Decision record](decisions/decision-record.md) | Accepted and pending decisions |
| [Foundation plan](documentation/foundation-plan.md) | What the foundation set out to include |
| [Developer guides](../docs/README.md): setup, architecture, [database](../docs/database.md), desktop builds, deployment | Canonical handover guides for MITC, kept outside this folder at the owner's request (D-052) |
| [Maps](maps/README.md) | The first proposed models (not as built) |
| [Control register](reports/control-evidence-register.md) | Security and privacy controls |
| [Changelog](documentation/CHANGELOG.md) · [Update log](documentation/UPDATELOG.md) | Changes and progress |

**Important limits:** On-device face enrollment and check-in (MediaPipe + SFace) are built and tested with unit/API checks, but a live webcam accuracy and spoof pilot at ~1,000-person scale has not been run yet. Real physical cameras, USB card readers, real password-app scans, Windows, HTTPS, and second-factor admin sign-in remain untested or unbuilt. The two banner images linked by this file are not in `assets/`.

## What this collection does

**Webtinous Project Standards** helps developers and assistants plan, build, document, verify, and release programs with consistent professional quality. It covers scripts, libraries, apps, services, hardware, and relevant media work.

| Core function | What you can do |
| --- | --- |
| Find the right procedure | Start with the required SOP, then select relevant modules and use cases. |
| Build with clear decisions | Define scope, reuse established technology choices, and resolve consequential unknowns. |
| Keep useful project records | Maintain documentation, notes, maps, decisions, versions, changelogs, and update logs. |
| Verify and prepare releases | Apply meaningful quality checks and prepare actual production packages with traceable evidence. |

[Quick start](#quick-start) · [Guide directory](#directory) · [Workspace](#documentation-workspace) · [Production releases](#prepare-a-production-release)

## Quick start

1. Place the supplied `webtinousQA/` folder at the codebase root. Its Markdown files and SVG assets need no installation or new framework.
2. **Read [webtinousstandard.md](webtinousstandard.md) first.** It explains the Webtinous standard, all 14 guides, concrete use cases, procedures, notes, maps, and completion checks.
3. Read [SOFTWARE.MD](standards/SOFTWARE.MD), then the relevant specialist modules. Give those actual files and your task/codebase to the developer or assistant.
4. Maintain the project index and useful generated records here. Expect a clear scope, recorded consequential decisions, actual verification results, and an honest handoff.

For example: “Read webtinousstandard.md first, then apply SOFTWARE.MD and the relevant modules to this codebase. Inspect existing decisions, explain the requested change and completion checks, and complete the work with updated records and actual verification.”

This collection supplies instructions. It does not install tools, enforce developer compliance automatically, or certify an adopting product. Missing relevant guide files, access, or requirements must be resolved before dependent work.

## Start here

**Every developer and assistant MUST first read [webtinousstandard.md](webtinousstandard.md).** It routes tasks to the correct modules and defines notes, decisions, logs, and map directories. Read it before starting work.

Supply **SOFTWARE.MD plus the modules relevant to the task**. The core holds the shared decision policy, five evidence gates, and reverse-prompt intake once. Specialist modules contain subject guidance, examples, and acceptance checks.

Existing project choices continue without repeated questions. New or materially changed projects resolve missing major choices before adoption. Decisions remain scoped to their project.

## Prepare a production release

MD.MD owns the documentation policy for versions, changelogs, update logs, and GitHub releases; BUILD.MD carries out the production release workflow.

Give **standards/BUILD.MD** and the codebase to the assistant and say: “Follow BUILD.MD and prepare the next production release package.” It will establish the current app version, ask for or reuse the release classification, confirm the target, complete applicable production checks, synchronize documentation, package and verify the product, and provide actual artifacts/evidence.

From app version **2.4.7**, a major release becomes **3.0.0**, a minor release **2.5.0**, and a patch **2.4.8**. This collection's version is separate from the app's version. Publication/deployment follows actual user authorization.

## Documentation workspace

Copy this `webtinousQA/` folder into the codebase root. Store documentation, decisions, mind maps, diagrams, reports, and QA evidence generated by the standards inside this folder. Maintain this README as the index and create relevant subfolders only when needed. Tool-required files keep their required locations and are linked here.

### Workspace layout and ownership

The folder name is exactly **`webtinousQA`**, including capitalization. This directory convention is selected by these standards; routine creation does not require repeating a technology-choice question. Use paths relative to the codebase root.

```text
webtinousQA/
  README.md          # index, scope, ownership, current findings
  standards/         # the adopted Webtinous standard files
  documentation/     # generated project guides and specifications
  decisions/         # accepted choices, assumptions, and exceptions
  maps/              # mind maps, architecture maps, editable sources and renders
  reports/           # QA reviews, benchmarks, release and investigation reports
  evidence/          # sanitized check records, screenshots, and supporting artifacts
  assets/            # documentation images, banners, and shared visual assets
```

This is a responsibility map, not a demand for empty folders. Preserve the editable source of a diagram or mind map beside, or clearly linked to, its rendered image. Use formats supported by the accepted tools; a particular mapping application is not required.

Every generated item should be findable from the index or a linked collection index. Record what it covers, the relevant source/version, and material verification limits. Keep generated and hand-maintained material distinguishable. Update affected links when paths change.

For a file that a tool requires at another location, keep its canonical file there and link it from the workspace index with a short explanation. Avoid maintaining two competing copies. Source code, production data, credentials, dependency folders, and runtime caches are not QA documentation and do not belong here merely because these standards were used.

## Directory

| Standard | Purpose |
| --- | --- |
| [webtinousstandard.md](webtinousstandard.md) | Mandatory first-read navigator, full directory, task routes, notes, and mind-map index. |
| [SOFTWARE.MD](standards/SOFTWARE.MD) | Core engineering, decisions, gates, and intake. |
| [CIA.MD](standards/CIA.MD) | Security, reliability, privacy, and evidence. |
| [DESIGN.MD](standards/DESIGN.MD) | Interface, required Webtinous identity and 404, devices, and themes. |
| [MD.MD](standards/MD.MD) | Functional, polished GitHub READMEs; documentation policy; versioning; CHANGELOG/UPDATELOG; GitHub release records. |
| [MAINTENANCE.MD](standards/MAINTENANCE.MD) | Separate refactoring and optimization workflows. |
| [HARDWARE.MD](standards/HARDWARE.MD) | Hardware and embedded systems. |
| [MOTIONVIDEO.MD](standards/MOTIONVIDEO.MD) | Product videos and motion production. |
| [CONTINUOUS.MD](standards/CONTINUOUS.MD) | Contextual assistance and guided help. |
| [MAPPING.MD](standards/MAPPING.MD) | Source-backed system mapping. |
| [REQUIREMENTS.MD](standards/REQUIREMENTS.MD) | Product scope, business rules, and acceptance criteria. |
| [TESTING.MD](standards/TESTING.MD) | Verification strategy, isolated fixtures, regression, acceptance, and evidence. |
| [OPERATIONS.MD](standards/OPERATIONS.MD) | Installation/deployment, monitoring, backup/restore, incidents, and support. |
| [BUILD.MD](standards/BUILD.MD) | Standalone production release, version confirmation, documentation, packaging, and verification. |

## Professional commercial quality

Production claims require release-specific evidence for critical behavior, security, recovery, usability, delivery, and commercial accuracy. CIA.MD adds control-to-evidence coverage and TLS certificate management. Formal certification is not implied by adopting these standards. MAPPING.MD prefers Chen for conceptual ER models and appropriate established notation for other maps, with legends and source-backed validation.

## Assistant intake

```text
Apply SOFTWARE.MD and the relevant Webtinous specialist modules to this project.
Inspect existing implementation and decisions first. Briefly state the outcome,
current state, changes, constraints, and completion checks. Reuse accepted choices.
Ask only about unresolved major decisions or required authorizations.
Record decisions for this project, use proportionate evidence gates, and report
actual results and limitations. Preserve Webtinous by Continous Group attribution
on these standards with required Webtinous branding and truthful third-party/client notices.
```

## Consolidation map

| Previous files | Current location |
| --- | --- |
| UIUX, BRAND, MOBILE, LIGHTDARKMODE, WEBTINOUS | DESIGN.MD, Parts A–E. |
| REFACTOR, OPTIMIZE | MAINTENANCE.MD, Parts A–B. |
| Shared decision policy, gates, reverse-prompt | SOFTWARE.MD. |
| Other specialist files | Retained as individual modules. |

## Help, maintenance, and rights

Use the directory to locate the owning module for a question. Record actual project issues and improvement proposals in the established project tracker or indexed notes. Route unresolved requirements, ownership, assets, or release decisions to the responsible project/standards owner; no public support address or issue tracker is claimed here.

For an adopting project, link its verified contribution, security-reporting, and support routes where available. Preserve accepted project instructions and third-party notices. The documentation owner is **Webtinous · by Continous Group**; this pack does not declare an open-source license or redistribution permission. Obtain applicable terms from the owner rather than inventing a LICENSE badge.

## Required Webtinous branding

These standards belong to Webtinous by Continous Group. **Webtinous branding is required.** These standards and adopting work MUST carry **Webtinous · by Continous Group** attribution and follow the required identity in DESIGN.MD. Preserve accurate product/client names and all third-party rights, licenses, and notices; required Webtinous attribution does not transfer ownership of third-party work. Use appropriate co-branding rather than making false ownership claims. This brand requirement is already selected and must not be presented as an optional technology decision.

Webtinous is mandatory for adopting projects. DESIGN.MD Part E restores the branded 404, required palette/identity, support section, recovery action, and commercial accessibility/security checks. Co-brand accurately where another product/client name or third-party notice must remain.

## Branding and banners

The Markdown banner and document credits identify **Webtinous · by Continous Group**. The collection includes light and dark SVG banners with a discreet ownership mark. Keep the assets folder beside this README; use the dark banner by changing the Markdown image path.

- [Light banner](assets/standards-banner-light.svg)
- [Dark banner](assets/standards-banner-dark.svg)

No compliance, security certification, or passing-test badge is implied by attribution. Do not invent a license for the collection; any redistribution/license terms must come from its owner.

**Webtinous · by Continous Group** — Project Standards · v6.0.0
