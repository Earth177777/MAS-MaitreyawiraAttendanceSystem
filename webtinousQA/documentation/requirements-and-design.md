# MAS Attendance: requirements and design

**Webtinous · by Continous Group**

| Field | Value |
| --- | --- |
| Status | **Accepted as a starting point on 2026-11-29; extended through D-053.** Items P-01 to P-09, P-12, P-14, P-16, and P-17 were accepted at foundation start; P-02 was resolved locally in D-028 (pending pilot). For current built capabilities beyond this baseline, see the [update log](UPDATELOG.md) and [decision record](../decisions/decision-record.md). |
| Date | 2026-11-28 (+08:00) |
| App version | None yet |
| Reviewer | Not named yet |
| Product name | MAS Attendance (working name, not confirmed) |
| Decisions | [Decision record](../decisions/decision-record.md) |
| Maps | [Map directory](../maps/README.md) |
| Security controls | [Control register](../reports/control-evidence-register.md) |

**Status words used here.** **Asked**: the owner said it. **Proposed**: suggested by the assistant, not yet accepted. **Pending**: waits for a decision in the decision record.

## 1. Product brief

**Purpose.** An attendance system for staff, where the check-in screens, the website, the desktop apps and the admin panel share one set of records.

**Why it is needed.** Not stated yet. The problem with how attendance is taken today is unknown.

**Users.**

| Role | What they do | Status |
| --- | --- | --- |
| Staff member | Checks in. About 1,000 expected ("1000 maybe"). | Asked |
| Admin | Uses the admin panel and sets attendance records. | Asked |
| Approver | Approves a manual check-in with a PIN. May be the same person as an admin. | Proposed; **removed (D-046)** |

**Core journeys.** Check in by face, card or manual entry. Keep checking in without internet. Set or correct a record. Register a staff member. Change the idle banner.

**In scope.** Check-in screen, admin panel, shared server and database, website, macOS `.dmg` and Windows `.exe`.

**Not in scope (proposed).** Phone app, check-in from personal phones, payroll, leave approval workflow, in-app assistant (CONTINUOUS.MD: not applicable).

**What would make it a failure (proposed).**

- The wrong person is marked present.
- Check-in stops because the internet is down.
- A record changes and nobody can tell who changed it or why.
- Face data leaks, or stays after it should have been deleted.

**Success conditions.** Not agreed. Needed: an acceptable wrong-match rate, an acceptable check-in time and the length of the busiest arrival period.

## 2. Approaches considered

| Question | Options and trade-offs | Chosen |
| --- | --- | --- |
| Stack | **MERN**: already familiar. **React + Go + PostgreSQL**: Go is new for the server, simple to ship. **React + Rust**: steeper to learn, extra speed not needed here. | React, Go, PostgreSQL |
| Desktop apps | **Wails**: usually smaller, but Mac and Windows use different web engines. **Electron**: bigger, same browser engine on both. | Electron |
| Idle banner | **Left side only**: check-in stays ready. **Whole screen**: bigger banner, needs waking. | Left side only |
| Offline | **Online only**: simplest, outage stops check-in. **Server in the building**: no syncing, outside access needs setup. **Save now, send later**: survives outages, most work. | Save now, send later (pending confirmation, P-01) |

## 3. How it works

See [components and trust boundaries](../maps/system-boundaries.svg) and the [data model](../maps/data-model-chen.svg).

**Two open points change this section.** Whether staff also check out (P-17): this draft and the data model describe check-in only. What the website includes compared with the desktop apps (P-16): "web and app mirror" is the request.

### 3.1 Check-in screen

- Left side: time, date, session and latest check-ins. When idle, the uploaded banner replaces the left side.
- Check-in methods: Face (default), Card, Manual. Going idle returns to Face. (**As built, D-040 and D-043:** one scanner on the left without tabs, face then card then manual entry; information and banners on the right. The lines above describe the first draft.)
- If a face is not recognised or the match is uncertain, offer: try again, card, or manual entry. Never guess. (**As built, D-045:** when partly sure, it first asks the person to turn left, then right.)
- A card tap records attendance without pressing anything. This assumes a USB reader that types like a keyboard (proposed).
- Manual entry needs the card code (D-025; this draft first said staff ID), a reason and an approver PIN. The mockup calls this "Staff PIN". Because everyone checking in is staff, the product should call it **Approver PIN**. (**As built, D-046:** no approver; manual entry needs the card code and a reason.)

### 3.1a Glance-style face check-in (accepted, D-010)

| Behaviour taken from Glance | In this product |
| --- | --- |
| Starts by itself when someone looks | No button to press |
| A small pill expands into a scan animation with success and failure | Shown at the top of the check-in side |
| Liveness over about two seconds: signs of a screen reject; depth, head movement or blinks confirm | To be built and tested. Glance says it does not reliably stop a video of the person. |
| Guided registration while turning the head; several saved looks per person | In the People page, after consent |
| Matching on the device; number lists, not photos, stored encrypted (**encryption not built:** stored unencrypted today) | As in section 3.6 |

Not taken: Glance's code or model. It also unlocks one person's computer, while this system must pick one of about 1,000 staff, so its behaviour says nothing about accuracy here.

### 3.2 Offline and sync (accepted, P-01)

- The check-in computer keeps what it needs to work alone: face data, card numbers, schedule rules and banner. (The first draft also listed a way to check approver PINs; not needed since D-046.)
- It matches faces itself. Matching on the device is used online too, so there is one behaviour to test (proposed).
- Each check-in event gets a unique ID and keeps its original time. Sending it twice must not count it twice.
- Unsent check-ins show **Not updated**. The top bar shows how many are waiting.
- The website cannot see unsent check-ins. It shows **Not updated since [time]** for a screen that has stopped sending. How long counts as stopped is not decided.
- While any screen is not updated, the admin panel warns before anyone is marked absent.
- **Clock risk:** an offline computer's clock can be wrong or changed. The server must record its own receive time too and flag a large difference.

### 3.3 Data rules (proposed)

- A **check-in event** is what a screen captured. It is never edited.
- An **attendance record** is one staff member's status for one session on one date. Statuses: On time, Late, Excused, Absent. "Not checked in" means no status yet.
- A **change** stores who changed a record, when, the old value, the new value and the reason.
- If a delayed check-in arrives after an admin set the record, the admin's value stays and the event is kept in the history.
- Two check-ins for the same person and session: the earliest decides the time in. Both events are kept.
- In the first version the system does not mark anyone Absent by itself. An admin does.

**Face registration (builder's default, change if wrong):** an admin records consent, then registers the face from the People page on a computer with a camera. (**As built, D-035:** the server requires consent and saves who recorded it and when.)

### 3.4 Admin panel

| Page | Purpose |
| --- | --- |
| Today | Live progress bar, Needs-attention queue (`Not checked in`, `Late`, `Clock warnings`) with direct single/bulk record edits, recent feed, clickable class breakdown, offline computer alerts, and same-day `.xlsx` export |
| Attendance | Search/filter records by date and status; set one record or several, with required reason and history |
| Report | Attendance and punctuality for a date range compared with the period before, follow-up list, daily trends, 15-min arrival peaks, class/person tables, CSV downloads of all report data (single or ZIP) and `.xlsx` export (D-039) |
| Data (was People) | Staff/student list (`ID`, `Name`, `Class`, required `Card code`, `Face` status, optional `Photo`) and inline Card code / 5-angle guided Face enrollment dialogs |
| Settings | Group name, schedule times (`Opens`, `Late after`, `Check-out from`), check-in methods, idle timer |
| Screens | Multiple labeled rotating screen keys (add & revoke independently), connected computers, idle banners |
| Institution | Whole admins only: timezone, screen groups, and admin accounts |

The page layout is **proposed**. The request was an admin panel that can set attendance records.

### 3.5 Interface and identity

- Layout and glass style follow the `naspad-pos` interface (asked). Its background and text colours differ from DESIGN.MD Part E: see P-07.
- Required palette: blue `#2b57f5`, purple `#9d3bf2`, pink `#f03aa6`, orange `#ff7b29`.
- **Webtinous · by Continous Group** credit must appear in the footer or About view of the web and desktop apps.
- The routed web app must have the Webtinous 404 page from DESIGN.MD Part E, with working Home and contact links. Contact details are pending (P-10).
- Current mockups have neither the credit nor the 404 page.

### 3.6 Face data

| Topic | Design |
| --- | --- |
| Purpose | Recognising staff at check-in only (proposed) |
| What is stored | Face templates (number lists) and consent date. Whether registration photos are kept is not decided. Proposed: do not keep them. |
| Who can reach it | The Go server and approved check-in computers. No screen in the admin panel shows or exports templates (proposed). |
| No consent | The person uses a card or manual entry, with no penalty built into the system (proposed) |
| Deletion | Proposed: delete when the person leaves or withdraws consent. An offline computer deletes at its next connection. |
| Legal | Not reviewed. Someone responsible must check the privacy rules that apply where this runs. No compliance claim is made. |

A removed or stolen computer that stays offline cannot be wiped by the server. Its local data must be protected on the device.

### 3.7 Card reader and camera (HARDWARE.MD, partly applicable)

Off-the-shelf parts only; no firmware or electronics are designed. Unknown: card type, reader model, camera model, computer specifications. The reader and camera must be tested physically on the real computers. A software simulation does not count.

## 4. Requirements and acceptance

None are implemented or verified.

| ID | Requirement | Passes when | Failure cases to check | Status |
| --- | --- | --- | --- | --- |
| CHK-01 | Face is the default check-in method. | The screen opens and returns from idle on Face, and a registered, consenting person is recorded. | Unregistered face, uncertain match, two faces, poor light, camera missing or blocked | Asked |
| CHK-02 | A printed photo or phone screen must not check someone in. | Agreed spoof attempts are rejected. | Printed photo, photo on a screen, replayed video | Proposed |
| CHK-03 | Card is the second method. | A tap records the card's owner once. | Unknown card, removed card, double tap, typing while the manual form is open | Asked; reader behaviour proposed |
| CHK-04 | Manual entry is the last method. | An entry with card code and reason is recorded as Manual. | No reason, unknown card code, someone else’s card code | Asked; approval removed (D-046). Another person’s code is **not** detected |
| UI-01 | Right side is the chosen method; left side is time and information. | Layout matches on supported screen sizes. | Long names, small window | Asked |
| UI-02 | When idle, the uploaded banner covers the left side only. | Idle shows the banner and check-in stays ready. | No banner, very wide or tall image, oversized or invalid file | Asked |
| UI-03 | Webtinous credit is visible. | Present in web and desktop builds. | Narrow window | Required by standard |
| UI-04 | Unknown web addresses show the Webtinous 404 page. | DESIGN.MD Part E checklist passes. | Direct link, refresh, broken Home link | Required by standard |
| SYNC-01 | Check-in continues without internet. | All three methods work with the network off. | Restart while offline, full disk | Pending P-01 |
| SYNC-02 | Unsent records show Not updated. | Label appears offline and clears only after the server confirms receipt. | Partial send, server error | Pending P-01 |
| SYNC-03 | Resending never duplicates a check-in. | The same event sent twice gives one event. | Connection lost before the reply | Proposed |
| ADM-01 | Admin can set one record or several. | New values show in lists and totals. | No reason, no permission, two admins editing at once | Asked; several at once proposed |
| ADM-02 | Every change keeps who, when, old, new and why. | History is complete and cannot be edited from the product. | Failed save, delayed check-in after a change | Proposed |
| ADM-03 | Admin manages staff, face registration, cards, schedule and screens. | Changes reach approved screens. | Bad import file, duplicate ID or card, offline screen | Proposed |
| LNK-01 | Web, desktop apps, check-in screens and admin share one set of records. | A check-in appears in the admin panel, and a person added by admin can check in after the screen updates. | Offline screen, old app version | Asked |
| PLT-01 | Deliver web, macOS `.dmg` and Windows `.exe`. | Each installs or opens and passes its checks on real computers. | Camera permission refused, reader unplugged | Asked ("prob") |
| SEC-01 | The Go server enforces sign-in and permissions on every protected action. | Direct requests without permission are refused. | Removed user, expired session, another record's ID | Required by standard |
| SEC-02 | Only approved screens can record attendance. | A request from an unapproved or removed device is refused. | Copied device credential, removed screen with unsent records | Proposed |

**Open question inside SEC-02:** what happens to unsent check-ins from a screen that has been removed. Proposed: hold them for an admin to review.

## 5. Other requirements

| Area | Requirement | Status |
| --- | --- | --- |
| Scale | About 1,000 registered staff. PostgreSQL can easily hold this; face matching accuracy at this size is untested. | Estimate |
| Speed | No target agreed. At 5 seconds each, one screen handles about 720 people an hour (arithmetic, not a measurement). | Unknown |
| Accessibility | Proposed target WCAG 2.2 AA (P-12). Card and manual entry give a route for people who cannot use face check-in. | Pending |
| Language | English screens (assumed from the mockups). | Not confirmed |
| Recovery | The database, banner and settings need backups with a tested restore. Frequency, owner and acceptable data loss are not agreed. | Unknown |
| Updates | How desktop apps update, and how old versions behave with a newer server, must be defined before release. | Unknown |
| Support and operations | Hosting, monitoring, certificate owner and incident contact are not decided. | Unknown |

## 6. Main risks

| Risk | Why it matters | What reduces it |
| --- | --- | --- |
| Wrong face match | Each face is compared against about 1,000. Even a small error per comparison adds up. | Pilot test before adopting a face engine (P-02); reject uncertain matches; card fallback |
| Photo spoofing | Free liveness checks are untested here. | CHK-02 tests; consider requiring a card if they fail |
| Lost or stolen check-in computer | It holds face data for offline use. | Protected local store (P-05), operating system disk protection, removal process |
| Registration effort | About 1,000 consents and face registrations | Staged rollout; card works meanwhile |
| Queues | Arrivals bunch together | Measure real check-in time, then choose the number of screens |
| Electron camera behaviour | Same browser engine does not prove the same camera behaviour | Test on a real Mac and a real Windows computer |

## 7. Verification plan

All checks are **Not run**. The mockups were clicked through in a desktop browser with made-up data. That shows layout and flow only, and is not evidence for any requirement.

| Check | Covers | Where | Result |
| --- | --- | --- | --- |
| Face pilot with consenting staff: count wrong-person matches, missed matches and time taken. Pass mark agreed after first measurements and before adoption. | CHK-01, P-02 | Real cameras and lighting | Not run |
| Spoof attempts | CHK-02 | Real cameras | Not run |
| Reader with real cards | CHK-03 | Real Mac and Windows | Not run |
| Rule tests: status, duplicates, admin priority, late cutoff, clock difference | SYNC-03, ADM-01, ADM-02 | Local, made-up data | Not run |
| Cut the network, restart, reconnect | SYNC-01, SYNC-02, SYNC-03 | Real check-in computer | Not run |
| Refused requests sent straight to the server | SEC-01, SEC-02 | Isolated server | Not run |
| Load: about 1,000 staff and a busy arrival period | LNK-01, speed | Isolated server, made-up data | Not run |
| Accessibility and keyboard review | UI-01 to UI-04 | Supported browsers and apps | Not run |
| Backup, then restore into a separate copy | Recovery | Isolated environment | Not run |
| Install and first use | PLT-01 | Real Mac and Windows | Not run |

## 8. Left to the builder

Folder layout, API shapes, database column types, component structure, test file layout and formatting tools, following each language's usual conventions. New major dependencies or services still need a recorded decision.

## 9. Suggested build order (proposed)

1. Face pilot (it can change the design).
2. Server, database, sign-in and staff records.
3. Check-in screen with card and manual entry.
4. Face check-in, if the pilot passes.
5. Offline saving and sync, designed in from step 3.
6. Admin panel pages.
7. Packaging, installers and release checks.

---

**Webtinous · by Continous Group**
